# POST /api/ai/initialize — AI(Chroma + RAG) 초기화

import asyncio
import os
import sys
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()

_api_dir = os.path.dirname(os.path.abspath(__file__))
_python_dir = os.path.dirname(_api_dir)
if _python_dir not in sys.path:
    sys.path.insert(0, _python_dir)


class InitPayload(BaseModel):
    character_id: str = ""
    chroma_path: str = ""
    character_names: list[str] = []


def _do_initialize(character_name: str, character_names: list, pipe, chroma_path: str | None, collection_name: str | None):
    from chat import init_rag_chain_for_bridge
    return init_rag_chain_for_bridge(
        character_name=character_name,
        character_names=character_names,
        pipe=pipe,
        chroma_path=chroma_path,
        collection_name=collection_name,
    )


@router.post("/initialize")
async def initialize_ai(payload: InitPayload):
    from state import state

    character_name = (payload.character_names[0] if payload.character_names else "") or "세종대왕"
    character_names = payload.character_names if payload.character_names else [character_name]

    # NPU pipe 로딩 완료까지 대기 (최대 120초)
    for _ in range(120):
        if state.get("pipe") is not None:
            break
        await asyncio.sleep(1)
    if state.get("pipe") is None:
        return {"success": False, "error": "NPU 모델 로딩 타임아웃 (120초 초과)"}

    loop = asyncio.get_event_loop()
    try:
        rag_chain = await loop.run_in_executor(
            None,
            _do_initialize,
            character_name,
            character_names,
            state["pipe"],
            payload.chroma_path or None,
            payload.character_id or None,
        )
        state["rag_chain"] = rag_chain
        state["character_name"] = character_name
        state["conversation_history"] = []
        state["chroma_dir"] = payload.chroma_path or ""
        state["collection_name"] = payload.character_id or ""
        if rag_chain is None:
            return {"success": False, "error": "AI initialization failed"}
        return {"success": True}
    except Exception as e:
        import traceback
        state["rag_chain"] = None
        return {"success": False, "error": str(e), "detail": traceback.format_exc()}
