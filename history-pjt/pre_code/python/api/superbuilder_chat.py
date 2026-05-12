# history-pjt/python/api/superbuilder_chat.py

import asyncio
import tempfile, os
import sys
import grpc
from fastapi import APIRouter, WebSocket, UploadFile, File

router = APIRouter()

SUPERBUILDER_PATH = r'C:\Users\csgmo\Desktop\intel_ai_super_builder\intel-ai-super-builder\example\python'
if SUPERBUILDER_PATH not in sys.path:
    sys.path.insert(0, SUPERBUILDER_PATH)

import helpers.mw as mw
import helpers.chat as chat
import helpers.rag as rag

_channel = None
_stub = None

def get_stub():
    global _channel, _stub
    _stub = None
    _channel = None
    import time
    _channel = grpc.insecure_channel('localhost:5006')
    success, _stub = mw.connect(_channel)
    if not success:
        raise Exception("Super Builder 연결 실패")
    chat.warmup(_stub)
    time.sleep(3)
    return _stub

@router.post("/api/performance/score")
async def score_document(file: UploadFile = File(...)):
    content = await file.read()

    with tempfile.NamedTemporaryFile(delete=False, suffix='.pdf') as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        loop = asyncio.get_event_loop()

        def run_score(path):
            import time
            from state import state

            last_answer = state.get("last_answer", "")
            if not last_answer:
                return "아직 AI 답변이 없어요. 먼저 인터뷰를 진행해주세요."

            stub = get_stub()
            time.sleep(2)

            session_id = chat.init_chat_session(stub)

            prompt_options = chat.get_prompt_options({
                'name': 'ScoreDocumentsPrompt',
                'is_scoring_criteria': True,
                'include_reasoning': True
            })

            response_iterator = chat.set_chat_request(
                stub,
                last_answer[:500],
                session_id,
                attachments=[path],
                prompt_options=prompt_options
            )
            response = chat.get_chat_response(response_iterator)
            chat.remove_session(stub, session_id)
            return response

        response = await loop.run_in_executor(None, run_score, tmp_path)
        return {"score": response}
    finally:
        try:
            os.unlink(tmp_path)
        except:
            pass

@router.websocket("/ws/superbuilder-chat")
async def superbuilder_chat(websocket: WebSocket):
    await websocket.accept()
    try:
        data = await websocket.receive_json()
    except Exception:
        await websocket.send_json({"type": "error", "message": "Invalid JSON"})
        await websocket.close()
        return

    message = data.get("message", "").strip()
    pdf_path = data.get("pdf_path", "")

    if not message:
        await websocket.send_json({"type": "error", "message": "질문이 비어있습니다."})
        await websocket.close()
        return

    loop = asyncio.get_event_loop()

    def run_superbuilder():
        stub = get_stub()

        if pdf_path:
            rag.upload_file_to_knowledge_base(stub, [pdf_path])

        session_id = chat.init_chat_session(stub)
        response_iterator = chat.set_chat_request(
            stub, message, session_id,
            attachments=[pdf_path] if pdf_path else None
        )
        response = chat.get_chat_response(response_iterator)

        if pdf_path:
            rag.remove_uploaded_file(stub, [pdf_path])
        chat.remove_session(stub, session_id)
        return response

    try:
        response = await loop.run_in_executor(None, run_superbuilder)
        await websocket.send_json({"type": "done", "answer": response})
    except Exception as e:
        await websocket.send_json({"type": "error", "message": str(e)})

    await websocket.close()