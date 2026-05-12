# functions/listen_for_commands.py
# Electron으로부터 명령 수신

import sys
import json
import unicodedata
from .send_message import send_message
from .setup_ai import setup_ai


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

                # AI 초기화
                if command_type == "initialize_ai":
                    character_name = command_data.get("character_name", "세종대왕")
                    send_message("info", f"Initializing AI for {character_name}...")
                    
                    bridge_instance.rag_chain = setup_ai(character_name)
                    bridge_instance.character_name = character_name
                    
                    if bridge_instance.rag_chain:
                        send_message("ai_initialized", f"AI initialized for {character_name}")
                    else:
                        send_message("error", "AI initialization failed")

                # 사용자 질문 처리
                elif command_type == "question":
                    question = command_data.get("message", "")
                    
                    if not bridge_instance.rag_chain:
                        send_message("error", "AI not initialized")
                        continue
                    
                    if not question:
                        send_message("error", "Empty question")
                        continue
                    
                    try:
                        send_message("info", f"Processing question: {question[:50]}...")
                        # 문장 단위 스트리밍으로 응답 받기
                        full_response = ""
                        sentence_buffer = ""
                        sentence_endings = ['.', '!', '?', '。', '！', '？', '\n']
                        min_chunk_size = 30  # 최소 청크 크기 (문자 수)
                        
                        def send_buffer_if_ready():
                            """버퍼가 전송 조건을 만족하면 전송"""
                            nonlocal sentence_buffer
                            if not sentence_buffer:
                                return False
                            
                            # 조건 1: 문장 끝 문자로 끝나는 경우
                            if sentence_buffer[-1] in sentence_endings:
                                send_message("ai_response_chunk", sentence_buffer)
                                sentence_buffer = ""
                                return True
                            
                            # 조건 2: 일정 길이 이상인 경우
                            if len(sentence_buffer) >= min_chunk_size:
                                # 문장 끝을 찾아서 그 전까지 전송
                                last_sentence_end = -1
                                for i in range(len(sentence_buffer) - 1, -1, -1):
                                    if sentence_buffer[i] in sentence_endings:
                                        last_sentence_end = i
                                        break
                                
                                if last_sentence_end >= 0:
                                    # 문장 끝까지 전송
                                    send_message("ai_response_chunk", sentence_buffer[:last_sentence_end + 1])
                                    sentence_buffer = sentence_buffer[last_sentence_end + 1:]
                                else:
                                    # 문장 끝이 없으면 공백이나 쉼표를 기준으로 전송
                                    last_space = sentence_buffer.rfind(' ')
                                    last_comma = sentence_buffer.rfind(',')
                                    last_korean_comma = sentence_buffer.rfind('，')
                                    split_pos = max(last_space, last_comma, last_korean_comma)
                                    
                                    if split_pos > min_chunk_size // 2:
                                        send_message("ai_response_chunk", sentence_buffer[:split_pos + 1])
                                        sentence_buffer = sentence_buffer[split_pos + 1:]
                                    else:
                                        # 분리할 곳이 없으면 그냥 전송
                                        send_message("ai_response_chunk", sentence_buffer)
                                        sentence_buffer = ""
                                return True
                            
                            return False
                        
                        for chunk in bridge_instance.rag_chain.stream(question):
                            if chunk:
                                # AIMessageChunk에서 content 추출
                                if hasattr(chunk, 'content'):
                                    chunk_text = chunk.content
                                else:
                                    chunk_text = str(chunk)
                                
                                if chunk_text:
                                    full_response += chunk_text
                                    sentence_buffer += chunk_text
                                    
                                    # 버퍼 전송 조건 확인
                                    send_buffer_if_ready()
                        
                        # 마지막에 남은 버퍼도 전송
                        if sentence_buffer:
                            send_message("ai_response_chunk", sentence_buffer)
                        
                        # 스트리밍 완료 신호
                        send_message("ai_response_complete", "")
                    except Exception as e:
                        send_message("error", f"Error processing question: {e}")

                # 인터뷰 종료
                elif command_type == "end_interview":
                    send_message("info", "Ending interview...")
                    bridge_instance.rag_chain = None
                    bridge_instance.character_name = None
                    send_message("interview_ended", "Interview ended successfully")

                # 종료
                elif command_type == "quit":
                    bridge_instance.running = False
                    break

            except json.JSONDecodeError as json_error:
                send_message("error", f"JSON decode error: {json_error}")

        except Exception as e:
            send_message("error", f"Input processing error: {e}")
