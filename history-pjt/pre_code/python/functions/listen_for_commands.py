# functions/listen_for_commands.py
# Electron으로부터 명령 수신 (stdin JSON 라인)
#
# 스트리밍: 스트리머는 여기 없고, chat_m_query → chat_4_stream_response에서 수행.
# on_token으로 토큰을 받아 send_message("ai_response_chunk", token) 전송만 함.

import sys
import os
import json
import time
import unicodedata
from .send_message import send_message

_parent = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _parent not in sys.path:
    sys.path.insert(0, _parent)


def listen_for_commands(bridge_instance):
    """Electron으로부터 명령 수신"""
    while bridge_instance.running:
        try:
            line = sys.stdin.readline()
            if not line:
                break

            try:
                if isinstance(line, bytes):
                    line = line.decode('utf-8', errors='replace')
                line = line.strip()
                if not line:
                    continue
                line = unicodedata.normalize('NFC', line)
            except (UnicodeDecodeError, UnicodeError) as unicode_error:
                send_message("error", f"Unicode decode error: {unicode_error}")
                continue

            try:
                command_data = json.loads(line)
                command_type = command_data.get("type")

                # AI 초기화: 백그라운드에서 로드한 pipe 재사용, chroma_path/collection_name 있으면 어드민 등록 Chroma 사용
                if command_type == "initialize_ai":
                    character_name = command_data.get("character_name", "세종대왕")
                    character_id = command_data.get("character_id", "")
                    chroma_path = command_data.get("chroma_path", "")
                    character_names = command_data.get("character_names")
                    if not isinstance(character_names, list):
                        character_names = [character_name] if character_name else []
                    send_message("info", f"Initializing AI for {character_name}...")

                    # NPU pipe 로딩 완료까지 대기 (최대 120초)
                    if getattr(bridge_instance, "pipe", None) is None:
                        send_message("info", "NPU 모델 로딩 대기 중...")
                        waited = 0
                        while getattr(bridge_instance, "pipe", None) is None and waited < 120:
                            time.sleep(1)
                            waited += 1
                        if bridge_instance.pipe is None:
                            send_message("error", "NPU 모델 로딩 타임아웃 (120초 초과)")
                            continue
                        send_message("info", f"NPU 모델 준비 완료 (대기: {waited}초)")

                    try:
                        from chat import init_rag_chain_for_bridge
                        bridge_instance.rag_chain = init_rag_chain_for_bridge(
                            character_name=character_name,
                            character_names=character_names,
                            pipe=bridge_instance.pipe,
                            chroma_path=chroma_path or None,
                            collection_name=character_id or None,
                        )
                        bridge_instance.character_name = character_name
                        bridge_instance.conversation_history = []
                    except Exception as e:
                        import traceback
                        send_message("error", f"AI initialization error: {e}")
                        send_message("error", traceback.format_exc())
                        bridge_instance.rag_chain = None

                    if bridge_instance.rag_chain:
                        send_message("ai_initialized", f"AI initialized for {character_name}")
                    else:
                        send_message("error", "AI initialization failed")

                # 질문 처리: chat_m_query → chat_4_stream_response 스트리밍, on_token으로 청크 전송
                elif command_type == "question":
                    question = command_data.get("message", "")
                    print("[ChatFlow-06] listen_for_commands: question 수신", flush=True)

                    if not bridge_instance.rag_chain:
                        send_message("error", "AI not initialized")
                        send_message("ai_response", "AI가 아직 준비되지 않았습니다. 잠시 후 다시 시도해 주세요.")
                        continue

                    if not question:
                        send_message("error", "Empty question")
                        send_message("ai_response", "질문 내용이 비어 있습니다.")
                        continue

                    try:
                        send_message("info", f"Processing question: {question[:50]}...")
                        print("[ChatFlow-07] listen_for_commands: chat_m_query 호출 직전", flush=True)

                        from chat import MAX_NEW_TOKENS, MAX_NEW_TOKENS_ANALYZE, MAX_HISTORY
                        from .chat_m_query import chat_m_query
                        from .chat_m_get_history_by_index import chat_m_get_history_by_index

                        def on_token(token: str):
                            send_message("ai_response_chunk", token)

                        history_index = command_data.get("history_index", None)
                        if history_index is not None:
                            target = chat_m_get_history_by_index(
                                bridge_instance.conversation_history, history_index
                            )
                            if target is not None:
                                temp_history = bridge_instance.conversation_history + [
                                    {"role": "user", "content": target[0]},
                                    {"role": "assistant", "content": target[1]},
                                ]
                            else:
                                send_message("info", f"history_index {history_index} 없음 → 전체 히스토리 사용")
                                temp_history = bridge_instance.conversation_history
                        else:
                            temp_history = bridge_instance.conversation_history

                        new_history, _ = chat_m_query(
                            user_query=question,
                            history=temp_history,
                            rag_chain=bridge_instance.rag_chain,
                            max_new_tokens=MAX_NEW_TOKENS,
                            max_new_tokens_analyze=MAX_NEW_TOKENS_ANALYZE,
                            max_history=MAX_HISTORY,
                            on_token=on_token,
                        )
                        bridge_instance.conversation_history = new_history

                        print("[ChatFlow-10] listen_for_commands: ai_response_complete 전송", flush=True)
                        send_message("ai_response_complete", "")

                    except Exception as e:
                        import traceback
                        send_message("error", f"Error processing question: {e}")
                        send_message("ai_response", f"응답 생성 중 오류가 발생했습니다: {e}")
                        send_message("error", traceback.format_exc())

                # 인터뷰 종료
                elif command_type == "end_interview":
                    send_message("info", "Ending interview...")
                    bridge_instance.rag_chain = None
                    bridge_instance.character_name = None
                    bridge_instance.conversation_history = []
                    send_message("interview_ended", "Interview ended successfully")

                # 어드민 임베딩 (PDF 저장 경로 기반으로 vector 파이프라인 실행)
                elif command_type == "admin_embed":
                    request_id = command_data.get("request_id", "")
                    character_id = command_data.get("character_id", "")
                    pdf_paths = command_data.get("pdf_paths", []) or []
                    chroma_dir = command_data.get("chroma_dir", "")
                    collection_name = command_data.get("collection_name", character_id or "")
                    device = command_data.get("device")
                    if device is None or device == "":
                        from is_packaged_mode import resolve_embedding_device
                        device = resolve_embedding_device()
                    else:
                        device = str(device).strip().lower()

                    try:
                        if not character_id:
                            raise ValueError("character_id is required")
                        if not pdf_paths:
                            raise ValueError("pdf_paths is empty")
                        if not chroma_dir:
                            raise ValueError("chroma_dir is required")
                        if not collection_name:
                            raise ValueError("collection_name is required")

                        import os
                        missing = [p for p in pdf_paths if not os.path.exists(p)]
                        if missing:
                            raise FileNotFoundError(f"PDF 파일을 찾을 수 없습니다: {missing[0]}")

                        send_message("info", f"[admin_embed] start id={character_id}, pdfs={len(pdf_paths)}, chroma={chroma_dir}")

                        from vector import run_pipeline_for_admin

                        run_pipeline_for_admin(
                            pdf_paths=pdf_paths,
                            chroma_dir=chroma_dir,
                            collection_name=collection_name,
                            character_id=character_id,
                            device=device,
                        )

                        send_message("admin_embed_done", {
                            "request_id": request_id,
                            "character_id": character_id,
                            "success": True,
                            "chroma_dir": chroma_dir,
                            "collection_name": collection_name,
                        })
                    except Exception as e:
                        import traceback
                        send_message("error", f"[admin_embed] failed: {e}")
                        send_message("error", traceback.format_exc())
                        send_message("admin_embed_done", {
                            "request_id": request_id,
                            "character_id": character_id,
                            "success": False,
                            "error": str(e),
                        })

                # 종료
                elif command_type == "quit":
                    bridge_instance.running = False
                    break

            except json.JSONDecodeError as json_error:
                send_message("error", f"JSON decode error: {json_error}")

        except Exception as e:
            send_message("error", f"Input processing error: {e}")