# ============================================================
# vector_3_load_embedding_model.py
# HuggingFace 임베딩 모델 로드
# ============================================================

from langchain_huggingface.embeddings import HuggingFaceEmbeddings

from huggingface_st_model_kwargs import get_langchain_embedding_model_kwargs
from is_packaged_mode import get_embedding_batch_size, get_hf_embedding_cache_folder


def vector_3_load_embedding_model(
    model_name: str = "BAAI/bge-m3",
    device: str = "cpu",
    normalize_embeddings: bool = True,
) -> HuggingFaceEmbeddings:

    print("=" * 50)
    print("3단계: 임베딩 모델 로드")
    print("=" * 50)

    embeddings_model = HuggingFaceEmbeddings(
        model_name=model_name,
        model_kwargs=get_langchain_embedding_model_kwargs(device),
        encode_kwargs={
            "normalize_embeddings": normalize_embeddings,
            "batch_size": get_embedding_batch_size(),
        },
        cache_folder=get_hf_embedding_cache_folder(),
    )

    return embeddings_model