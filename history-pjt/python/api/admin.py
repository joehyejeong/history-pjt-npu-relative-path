# POST /api/admin/embed — PDF 임베딩 + LLM 키워드 추출

import asyncio
import json
import os
import sys
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()

_python_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _python_dir not in sys.path:
    sys.path.insert(0, _python_dir)


class EmbedPayload(BaseModel):
    character_id: str
    pdf_paths: list[str]
    chroma_dir: str


def _run_embed(character_id: str, pdf_paths: list[str], chroma_dir: str):
    from vector import run_pipeline_for_admin
    run_pipeline_for_admin(
        pdf_paths=pdf_paths,
        chroma_dir=chroma_dir,
        collection_name=character_id,
        character_id=character_id,
        device="cpu",
    )


def _run_extract_keywords(character_id: str, chroma_dir: str, pipe):
    """LLM으로 청크별 키워드 추출 후 JSON 저장."""
    from functions.chat_1_load_vector_db import chat_1_load_vector_db
    from functions.chat_4_stream_response import chat_4_stream_response
    from functions.utils_build_prompt import utils_build_prompt
    from functions.is_packaged_mode import get_embedding_model_path
    from transformers import AutoTokenizer

    print(f"[키워드 추출] 시작: {character_id}", flush=True)

    try:
        vs, _, _ = chat_1_load_vector_db(
            character_id=character_id,
            chroma_base_dir="chromadb",
            chroma_persist_directory=chroma_dir,
            collection_name=character_id,
        )
        result = vs.get()
        documents = result.get("documents", [])
    except Exception as e:
        print(f"[키워드 추출] 청크 로드 실패: {e}", flush=True)
        return

    if not documents:
        print("[키워드 추출] 청크 없음", flush=True)
        return

    embedding_model = get_embedding_model_path()
    try:
        tokenizer = AutoTokenizer.from_pretrained(embedding_model)
    except Exception as e:
        print(f"[키워드 추출] 토크나이저 로드 실패: {e}", flush=True)
        return

    all_keywords = set()

    for i, doc_text in enumerate(documents):
        try:
            prompt_text = (
                f"다음 텍스트에서 고유명사, 기구명, 제도명, 인물명 등 핵심 키워드를 10개 추출해줘.\n"
                f"쉼표로 구분해서 한 줄로만 답해. 설명 없이 키워드만.\n"
                f"/no_think\n\n"
                f"{doc_text[:500]}"
            )

            prompt = utils_build_prompt(
                query=prompt_text,
                context="",
                history=[],
                system_prompt="키워드만 추출하는 AI입니다. 한국어로 키워드만 쉼표로 구분해서 답하세요.",
                tokenizer=tokenizer,
                max_history_tokens=100,
            )

            response, _ = chat_4_stream_response(
                prompt=prompt,
                pipe=pipe,
                max_new_tokens=60,
                character_name="",
                on_token=None,
            )

            keywords = [k.strip() for k in response.split(",") if len(k.strip()) >= 2]
            all_keywords.update(keywords)
            print(f"[키워드 추출] 청크{i+1}: {keywords}", flush=True)

        except Exception as e:
            print(f"[키워드 추출] 청크{i+1} 실패: {e}", flush=True)
            continue

    keywords_path = os.path.join(chroma_dir, f"{character_id}_keywords.json")
    try:
        with open(keywords_path, "w", encoding="utf-8") as f:
            json.dump(sorted(all_keywords), f, ensure_ascii=False, indent=2)
        print(f"[키워드 저장] {keywords_path} ({len(all_keywords)}개)", flush=True)
    except Exception as e:
        print(f"[키워드 저장 실패] {e}", flush=True)


@router.post("/embed")
async def embed_character(payload: EmbedPayload):
    if not payload.pdf_paths:
        return {"success": False, "error": "PDF 파일이 없습니다."}
    if not payload.chroma_dir:
        return {"success": False, "error": "chroma_dir가 필요합니다."}

    loop = asyncio.get_event_loop()
    try:
        # 1단계: 임베딩
        await loop.run_in_executor(
            None,
            _run_embed,
            payload.character_id,
            payload.pdf_paths,
            payload.chroma_dir,
        )

        # 2단계: 키워드 추출
        from state import state
        pipe = state.get("pipe")
        if pipe:
            await loop.run_in_executor(
                None,
                _run_extract_keywords,
                payload.character_id,
                payload.chroma_dir,
                pipe,
            )
        else:
            print("[키워드 추출] NPU pipe 없음 → 생략", flush=True)

        return {"success": True}
    except Exception as e:
        import traceback
        return {
            "success": False,
            "error": str(e),
            "detail": traceback.format_exc(),
        }