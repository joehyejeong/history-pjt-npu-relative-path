# ============================================================
# vector_5_save_to_chroma.py
# 청크 문서를 ChromaDB에 벡터로 저장
# ============================================================

from pathlib import Path
from langchain_chroma import Chroma


def vector_5_save_to_chroma(
    chunks: list,
    embeddings_model,
    chroma_dir: str,
    collection_name: str,
) -> Chroma:
    
    print("=" * 50)
    print("4단계: ChromaDB 벡터 저장소 저장")
    print("=" * 50)

    # 저장 디렉토리 생성
    Path(chroma_dir).mkdir(parents=True, exist_ok=True)

    # 청크 → 임베딩 → ChromaDB 저장
    vectorstore = Chroma.from_documents(
        documents=chunks,
        embedding=embeddings_model,
        collection_name=collection_name,
        persist_directory=chroma_dir,
    )

    saved_count = vectorstore._collection.count()
    print(f"벡터 저장소에 저장된 문서(청크) 수: {saved_count}")
    print(f"저장 위치: {chroma_dir}")
    print()

    return vectorstore