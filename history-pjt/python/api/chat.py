# WebSocket /ws/chat — LLM 스트리밍

import asyncio
import os
import sys
from fastapi import APIRouter, WebSocket

router = APIRouter()

_python_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _python_dir not in sys.path:
    sys.path.insert(0, _python_dir)


@router.websocket("/ws/chat")
async def chat_stream(websocket: WebSocket):
    await websocket.accept()
    try:
        data = await websocket.receive_json()
    except Exception:
        await websocket.send_json({"type": "error", "message": "Invalid JSON"})
        await websocket.close()
        return

    message = data.get("message", "").strip()
    history_index = data.get("history_index")

    from state import state
    if not state.get("rag_chain"):
        await websocket.send_json({"type": "error", "message": "AI가 초기화되지 않았습니다."})
        await websocket.close()
        return
    if not message:
        await websocket.send_json({"type": "error", "message": "질문 내용이 비어 있습니다."})
        await websocket.close()
        return

    queue = asyncio.Queue()
    loop = asyncio.get_event_loop()

    def run_query():
        from chat import MAX_NEW_TOKENS, MAX_NEW_TOKENS_ANALYZE, MAX_HISTORY
        from functions.chat_m_query import chat_m_query
        from functions.chat_m_get_history_by_index import chat_m_get_history_by_index

        history = list(state["conversation_history"])
        if history_index is not None:
            target = chat_m_get_history_by_index(history, history_index)
            if target is not None:
                temp_history = history + [
                    {"role": "user", "content": target[0]},
                    {"role": "assistant", "content": target[1]},
                ]
            else:
                temp_history = history
        else:
            temp_history = history

        def on_token(token: str):
            loop.call_soon_threadsafe(queue.put_nowait, token)

        try:
            new_history, retrieved_docs, ref_span, answer_clean = chat_m_query(
                user_query=message,
                history=temp_history,
                rag_chain=state["rag_chain"],
                max_new_tokens=MAX_NEW_TOKENS,
                max_new_tokens_analyze=MAX_NEW_TOKENS_ANALYZE,
                max_history=MAX_HISTORY,
                on_token=on_token,
            )
            state["conversation_history"] = new_history
            docs = retrieved_docs or []
            state["last_retrieved_docs"] = [doc.page_content for doc in docs[:3]]
            state["last_chunk_content"] = docs[0].page_content if docs else ""
            state["last_ref_ids"] = list(docs[0].metadata.get("ref_ids", [])) if docs else []
            state["last_reference_span"] = ref_span
            state["last_answer_clean"] = answer_clean
        except Exception as e:
            import traceback
            traceback.print_exc()
            state["last_reference_span"] = None
            state["last_answer_clean"] = None
            loop.call_soon_threadsafe(queue.put_nowait, ("error", str(e)))
        finally:
            loop.call_soon_threadsafe(queue.put_nowait, None)

    future = loop.run_in_executor(None, run_query)

    while True:
        item = await queue.get()
        if item is None:
            break
        if isinstance(item, tuple) and item[0] == "error":
            await websocket.send_json({"type": "error", "message": item[1]})
            break
        await websocket.send_text(item)

    await future
    chunk_content = state.get("last_chunk_content", "")
    ref_ids = state.get("last_ref_ids", [])
    chroma_dir = state.get("chroma_dir", "")
    collection_name = state.get("collection_name", "")

    references = []
    if ref_ids and chroma_dir and collection_name:
        import json
        refs_path = os.path.join(chroma_dir, collection_name + "d.json")
        try:
            if os.path.isfile(refs_path):
                with open(refs_path, "r", encoding="utf-8") as f:
                    refs_data = json.load(f)
                for rid in ref_ids:
                    key = str(rid)
                    if key in refs_data:
                        refs_data[key].setdefault("urls", [])
                        references.append({
                            "id": rid,
                            "content": refs_data[key].get("content", ""),
                            "urls": refs_data[key].get("urls", []),
                        })
        except Exception:
            pass

    reference_span = state.pop("last_reference_span", None)
    answer_clean = state.pop("last_answer_clean", None)
    state["last_retrieved_docs"] = []
    state["last_chunk_content"] = ""
    state["last_ref_ids"] = []
    payload = {
        "type": "done",
        "references": references,
        "chunk_content": chunk_content,
        "reference_span": reference_span,
        "answer_clean": answer_clean,
    }
    await websocket.send_json(payload)
    await websocket.close()
