# ============================================================
# chat_1_load_vector_db.py
# character_id를 받아 ChromaDB 로드 + Retriever 구성
# 임베딩 모델·(path, collection)별 Chroma 인스턴스는 프로세스 내 캐시로 재사용
# ============================================================
import os
import threading
from langchain_huggingface.embeddings import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from functions.send_message import send_message
from functions.huggingface_st_model_kwargs import get_langchain_embedding_model_kwargs
from functions.is_packaged_mode import (
    get_embedding_batch_size,
    get_hf_embedding_cache_folder,
    get_embedding_model_path,
    resolve_embedding_device,
)

_cache_lock = threading.Lock()
_embeddings_cache: dict[str, HuggingFaceEmbeddings] = {}
_chroma_cache: dict[str, tuple] = {}


def _embedding_cache_key(embedding_model_name: str, device: str) -> str:
    if os.path.isdir(embedding_model_name):
        model_part = os.path.normcase(os.path.abspath(embedding_model_name))
    else:
        model_part = embedding_model_name
    return f"{model_part}\x00{device}"


def _chroma_cache_key(chroma_dir: str, collection_name: str) -> str:
    return f"{os.path.normcase(os.path.abspath(chroma_dir))}\x00{collection_name}"


def _get_or_create_embeddings(
    embedding_model_name: str,
    device: str,
) -> HuggingFaceEmbeddings:
    key = _embedding_cache_key(embedding_model_name, device)
    with _cache_lock:
        if key in _embeddings_cache:
            send_message("info", f"[Embedding] 캐시 재사용 ({embedding_model_name}, {device})")
            return _embeddings_cache[key]
        send_message("info", f"[Embedding] 모델 로드 중... ({embedding_model_name})")
        embeddings_model = HuggingFaceEmbeddings(
            model_name=embedding_model_name,
            model_kwargs=get_langchain_embedding_model_kwargs(device),
            encode_kwargs={
                "normalize_embeddings": True,
                "batch_size": get_embedding_batch_size(),
            },
            cache_folder=get_hf_embedding_cache_folder(),
        )
        send_message("info", "[Embedding] 모델 로드 완료 (캐시에 보관)")
        _embeddings_cache[key] = embeddings_model
        return embeddings_model


def warm_embedding_model_cache(
    embedding_model_name: str | None = None,
    device: str | None = None,
) -> None:
    """
    서버 기동 시 백그라운드에서 호출: 첫 인터뷰 전에 임베딩 가중치를 메모리에 올려 둠.
    """
    model = embedding_model_name if embedding_model_name else get_embedding_model_path()
    dev = device if device is not None else resolve_embedding_device()
    _get_or_create_embeddings(model, dev)


def chat_1_load_vector_db(
    character_id: str,
    chroma_base_dir: str,
    embedding_model_name: str = "BAAI/bge-m3",
    retriever_k: int = 3,
    device: str | None = None,
    chroma_persist_directory: str = None,
    collection_name: str = None,
) -> tuple:

    if device is None:
        device = resolve_embedding_device()

    if chroma_persist_directory and collection_name:
        chroma_dir = chroma_persist_directory
        coll_name = collection_name
        send_message("info", f"[ChromaDB] 로드 시작 (path: {chroma_dir}, collection: {coll_name})")
    else:
        chroma_dir = f"{chroma_base_dir}/{character_id}"
        coll_name = character_id
        send_message("info", f"[ChromaDB] 로드 시작 (character_id: {character_id})")

    chroma_key = _chroma_cache_key(chroma_dir, coll_name)
    with _cache_lock:
        if chroma_key in _chroma_cache:
            send_message("info", f"[ChromaDB] 캐시 재사용 ({chroma_dir}, {coll_name})")
            return _chroma_cache[chroma_key]

    embeddings_model = _get_or_create_embeddings(embedding_model_name, device)

    send_message("info", f"[ChromaDB] 벡터스토어 연결 중... (persist_directory: {chroma_dir})")
    vectorstore = Chroma(
        collection_name=coll_name,
        embedding_function=embeddings_model,
        persist_directory=chroma_dir,
    )
    send_message("info", "[ChromaDB] 벡터스토어 연결 완료")

    send_message("info", f"[Retriever] 구성 중... (k={retriever_k}, similarity)")
    retriever = vectorstore.as_retriever(
        search_type="similarity",
        search_kwargs={"k": retriever_k},
    )

    doc_count = vectorstore._collection.count()
    send_message("info", f"[ChromaDB] 로드 완료 (저장된 청크 수: {doc_count})")

    bundle = (vectorstore, retriever)
    with _cache_lock:
        if chroma_key in _chroma_cache:
            return _chroma_cache[chroma_key]
        _chroma_cache[chroma_key] = bundle
    return bundle
