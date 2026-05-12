# ============================================================
# vector_3_load_embedding_model.py
# HuggingFace 임베딩 모델 로드
# ============================================================

import os
from functions.is_packaged_mode import get_embedding_model_path
from functions.is_packaged_mode import get_hf_cache_folder
from langchain_huggingface.embeddings import HuggingFaceEmbeddings


def vector_3_load_embedding_model(
    model_name: str | None = None,
    device: str = "cpu",
    normalize_embeddings: bool = True,
) -> HuggingFaceEmbeddings:

    print("=" * 50)
    print("3단계: 임베딩 모델 로드")
    print("=" * 50)

    if not model_name:
        model_name = get_embedding_model_path()

    # model_name이 로컬 폴더면 HF 캐시를 쓰지 않도록 cache_folder를 지정하지 않음
    is_local_dir = isinstance(model_name, str) and os.path.isdir(model_name)
    kwargs = dict(
        model_name=model_name,
        model_kwargs={"device": device},
        encode_kwargs={"normalize_embeddings": normalize_embeddings},
    )
    if not is_local_dir:
        kwargs["cache_folder"] = get_hf_cache_folder()

    embeddings_model = HuggingFaceEmbeddings(**kwargs)

    return embeddings_model