# ============================================================
# vector_4_delete_existing_collection.py
# ChromaDB에서 기존 컬렉션 삭제
# ============================================================

import shutil
from pathlib import Path


def vector_4_delete_existing_collection(
    chroma_dir: str,
    collection_name: str,
) -> None:
    
    print("=" * 50)
    print("기존 컬렉션 삭제")
    print("=" * 50)

    target = Path(chroma_dir)

    if target.exists():
        shutil.rmtree(target)
        print(f"삭제 완료: {chroma_dir} (컬렉션: {collection_name})")
    else:
        print(f"삭제 스킵 - 경로 없음: {chroma_dir}")
    print()