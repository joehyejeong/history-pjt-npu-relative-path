# POST /api/interview/end — 인터뷰 종료 (RAG/히스토리 초기화)

from fastapi import APIRouter

router = APIRouter()


@router.post("/end")
async def end_interview():
    from state import state
    state["rag_chain"] = None
    state["character_name"] = None
    state["conversation_history"] = []
    return {"success": True}
