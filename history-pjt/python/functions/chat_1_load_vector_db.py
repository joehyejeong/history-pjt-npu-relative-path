# ============================================================
# chat_1_load_vector_db.py
# character_id를 받아 ChromaDB 로드 + Retriever 구성
# ============================================================
import os
from langchain_huggingface.embeddings import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from functions.send_message import send_message
from functions.is_packaged_mode import get_embedding_model_path, get_hf_cache_folder


def chat_1_load_vector_db(
    character_id: str,
    chroma_base_dir: str,
    embedding_model_name: str | None = None,
    retriever_k: int = 3,
    device: str = "cpu",
    chroma_persist_directory: str = None,
    collection_name: str = None,
) -> tuple:

    if chroma_persist_directory and collection_name:
        chroma_dir = chroma_persist_directory
        coll_name = collection_name
        send_message("info", f"[ChromaDB] 로드 시작 (path: {chroma_dir}, collection: {coll_name})")
    else:
        chroma_dir = f"{chroma_base_dir}/{character_id}"
        coll_name = character_id
        send_message("info", f"[ChromaDB] 로드 시작 (character_id: {character_id})")

    if not embedding_model_name:
        embedding_model_name = get_embedding_model_path()

    send_message("info", f"[Embedding] 모델 로드 중... ({embedding_model_name})")
    
    is_local_dir = isinstance(embedding_model_name, str) and os.path.isdir(embedding_model_name)
    embed_kwargs = dict(
        model_name=embedding_model_name,
        model_kwargs={"device": device},
        encode_kwargs={"normalize_embeddings": True},
    )
    # Hub ID면 models/models 아래 캐시를 사용하도록 유도
    if not is_local_dir:
        embed_kwargs["cache_folder"] = get_hf_cache_folder()

    embeddings_model = HuggingFaceEmbeddings(**embed_kwargs)
    send_message("info", "[Embedding] 모델 로드 완료")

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

    return vectorstore, retriever, embeddings_model