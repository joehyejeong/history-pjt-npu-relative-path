# ============================================================
# vector_5_save_to_chroma.py
# 청크 문서를 ChromaDB에 벡터로 저장
#
# [수정] 제목/문장 분리 임베딩 지원
#   - {collection_name}_titles 컬렉션: 리프 제목 임베딩
#   - {collection_name}_sentences 컬렉션: 문장 임베딩
#   - 매핑 JSON 저장
# ============================================================

import os
import json
from pathlib import Path
from langchain_chroma import Chroma
from langchain_core.documents import Document


def vector_5_save_to_chroma(
    chunks: list,
    embeddings_model,
    chroma_dir: str,
    collection_name: str,
    title_nodes: list = None,
    sentence_nodes: list = None,
    mapping: dict = None,
) -> Chroma:

    print("=" * 50)
    print("4단계: ChromaDB 벡터 저장소 저장")
    print("=" * 50)

    Path(chroma_dir).mkdir(parents=True, exist_ok=True)

    # ── 기존 청크 컬렉션 저장 ────────────────────────────
    vectorstore = Chroma.from_documents(
        documents=chunks,
        embedding=embeddings_model,
        collection_name=collection_name,
        persist_directory=chroma_dir,
    )
    print(f"[청크] 저장 완료: {vectorstore._collection.count()}개", flush=True)

    # ── 제목 컬렉션 저장 ─────────────────────────────────
    if title_nodes:
        title_docs = [
            Document(
                page_content=node["text"],
                metadata={
                    "title_id": node["id"],
                    "leaf_text": node["leaf_text"],
                    "level": node["level"],
                },
            )
            for node in title_nodes
        ]
        title_store = Chroma.from_documents(
            documents=title_docs,
            embedding=embeddings_model,
            collection_name=f"{collection_name}_titles",
            persist_directory=chroma_dir,
        )
        print(f"[제목] 저장 완료: {title_store._collection.count()}개", flush=True)

    # ── 문장 컬렉션 저장 ─────────────────────────────────
    if sentence_nodes:
        sentence_docs = [
            Document(
                page_content=node["text"],
                metadata={
                    "sentence_id": node["id"],
                    "title_id": node["title_id"],
                },
            )
            for node in sentence_nodes
        ]
        sentence_store = Chroma.from_documents(
            documents=sentence_docs,
            embedding=embeddings_model,
            collection_name=f"{collection_name}_sentences",
            persist_directory=chroma_dir,
        )
        print(f"[문장] 저장 완료: {sentence_store._collection.count()}개", flush=True)

    # ── 매핑 JSON 저장 ────────────────────────────────────
    if mapping:
        mapping_path = os.path.join(chroma_dir, f"{collection_name}_mapping.json")
        with open(mapping_path, "w", encoding="utf-8") as f:
            json.dump(mapping, f, ensure_ascii=False, indent=2)
        print(f"[매핑] 저장 완료: {mapping_path}", flush=True)

    print(f"저장 위치: {chroma_dir}", flush=True)
    return vectorstore