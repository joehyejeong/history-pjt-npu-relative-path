# POST /api/admin/embed — PDF 임베딩 (ChromaDB 저장)

import asyncio
import os
import sys
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()

_python_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _python_dir not in sys.path:
    sys.path.insert(0, _python_dir)


def _run_embed(character_id: str, pdf_paths: list[str], chroma_dir: str):
    from functions.is_packaged_mode import resolve_embedding_device
    from vector import run_pipeline_for_admin

    run_pipeline_for_admin(
        pdf_paths=pdf_paths,
        chroma_dir=chroma_dir,
        collection_name=character_id,
        character_id=character_id,
        device=resolve_embedding_device(),
    )

    # ── 임베딩 완료 직후 ChromaDB 캐시에 미리 올리기 ──
    try:
        from functions.chat_1_load_vector_db import chat_1_load_vector_db
        from functions.is_packaged_mode import get_embedding_model_path, resolve_embedding_device
        chat_1_load_vector_db(
            character_id=character_id,
            chroma_base_dir=chroma_dir,
            embedding_model_name=get_embedding_model_path(),
            chroma_persist_directory=chroma_dir,
            collection_name=character_id,
            device=resolve_embedding_device(),
        )
    except Exception:
        pass  # 워밍업 실패해도 embed 결과에는 영향 없음


class EmbedPayload(BaseModel):
    character_id: str
    pdf_paths: list[str]
    chroma_dir: str


@router.post("/embed")
async def embed_character(payload: EmbedPayload):
    if not payload.pdf_paths:
        return {"success": False, "error": "PDF 파일이 없습니다."}
    if not payload.chroma_dir:
        return {"success": False, "error": "chroma_dir가 필요합니다."}
    loop = asyncio.get_event_loop()
    try:
        await loop.run_in_executor(
            None,
            _run_embed,
            payload.character_id,
            payload.pdf_paths,
            payload.chroma_dir,
        )
        return {"success": True}
    except Exception as e:
        import traceback
        return {
            "success": False,
            "error": str(e),
            "detail": traceback.format_exc(),
        }