# ============================================================
# vector.py
# PDF/DOCX → 청크 → 벡터 변환 → ChromaDB 저장 파이프라인
# ============================================================

import sys
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(BASE_DIR, "functions"))

from vector_1_load_pdf_data       import vector_1_load_pdf_data
from vector_1_load_docx_data      import vector_1_load_docx_data
from vector_2_chunk_documents     import (
    vector_2_chunk_documents,
    extract_titles_and_sentences,
    _split_body_and_references,
    _collapse_non_header_lines,
)
from vector_3_load_embedding_model       import vector_3_load_embedding_model
from vector_4_delete_existing_collection import vector_4_delete_existing_collection
from vector_5_save_to_chroma             import vector_5_save_to_chroma
from is_packaged_mode                    import get_embedding_model_path

PDF_PATH        = os.path.join(BASE_DIR, "data", "test.pdf")
CHROMA_DIR      = os.path.join(BASE_DIR, "chromadb", "vector_test")
COLLECTION_NAME = "vector_test"
EMBEDDING_MODEL = get_embedding_model_path()


def _load_file(path: str) -> list:
    """확장자 보고 PDF/DOCX 분기."""
    ext = os.path.splitext(path)[1].lower()
    if ext == ".pdf":
        return vector_1_load_pdf_data(path)
    elif ext in (".docx", ".doc"):
        return vector_1_load_docx_data(path)
    else:
        print(f"[경고] 지원하지 않는 파일 형식: {ext}, PDF로 시도합니다.", flush=True)
        return vector_1_load_pdf_data(path)

def run_pipeline(pdf_path: str = PDF_PATH):
    docs = _load_file(pdf_path)
    chunks = vector_2_chunk_documents(docs)
    embeddings_model = vector_3_load_embedding_model(model_name=EMBEDDING_MODEL)

    merged_text = "\n\n".join(d.page_content for d in docs)
    body, _ = _split_body_and_references(merged_text)
    body = _collapse_non_header_lines(body)
    title_nodes, paragraph_nodes, mapping = extract_titles_and_sentences(body)

    vectorstore = vector_5_save_to_chroma(
        chunks=chunks,
        embeddings_model=embeddings_model,
        chroma_dir=CHROMA_DIR,
        collection_name=COLLECTION_NAME,
        title_nodes=title_nodes,
        sentence_nodes=paragraph_nodes,
        mapping=mapping,
    )
    return vectorstore


def run_pipeline_for_admin(
    pdf_paths: list,
    chroma_dir: str,
    collection_name: str,
    character_id: str = "",
    device: str = "cpu",
    embedding_model: str = EMBEDDING_MODEL,
):
    if not pdf_paths:
        raise ValueError("pdf_paths가 비어 있습니다.")

    # 1단계: 파일 로드 (PDF/DOCX 분기)
    all_docs = []
    for p in pdf_paths:
        ext = os.path.splitext(p)[1].lower()
        print(f"[파일 로드] {os.path.basename(p)} ({ext})", flush=True)
        docs = _load_file(p)
        all_docs.extend(docs)
    print(f"[총 페이지/문서] {len(all_docs)}", flush=True)

    # 2단계: 청크 분할
    refs_save_path = os.path.join(chroma_dir, collection_name + "d.json")
    chunks = vector_2_chunk_documents(all_docs, refs_save_path=refs_save_path)
    print(f"[청크 수] {len(chunks)}", flush=True)

    # 2-1단계: 제목/문단 분리
    merged_text = "\n\n".join(d.page_content for d in all_docs)
    body, _ = _split_body_and_references(merged_text)
    body = _collapse_non_header_lines(body)
    title_nodes, paragraph_nodes, mapping = extract_titles_and_sentences(body)
    print(f"[제목 노드] {len(title_nodes)}개 | [문단 노드] {len(paragraph_nodes)}개", flush=True)

    # 3단계: 임베딩 모델 로드
    embeddings_model = vector_3_load_embedding_model(
        model_name=embedding_model,
        device=device,
    )

    # 4단계: 기존 컬렉션 삭제
    vector_4_delete_existing_collection(chroma_dir, collection_name)

    # 5단계: ChromaDB 저장
    vector_5_save_to_chroma(
        chunks=chunks,
        embeddings_model=embeddings_model,
        chroma_dir=chroma_dir,
        collection_name=collection_name,
        title_nodes=title_nodes,
        sentence_nodes=paragraph_nodes,
        mapping=mapping,
    )
    print(f"[임베딩 완료] {character_id or collection_name}", flush=True)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--character-id", default="")
    parser.add_argument("--pdf-paths", nargs="+", required=True)
    parser.add_argument("--chroma-dir", required=True)
    parser.add_argument("--collection-name", required=True)
    parser.add_argument("--device", default="cpu")
    args = parser.parse_args()

    try:
        print(f"[임베딩 시작] {args.character_id or args.collection_name}", flush=True)
        run_pipeline_for_admin(
            pdf_paths=args.pdf_paths,
            chroma_dir=args.chroma_dir,
            collection_name=args.collection_name,
            character_id=args.character_id,
            device=args.device,
        )
        sys.exit(0)
    except Exception as e:
        print(f"[오류] {e}", file=sys.stderr, flush=True)
        sys.exit(1)