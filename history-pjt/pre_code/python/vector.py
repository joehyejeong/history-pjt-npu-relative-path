# ============================================================
# vector.py
# PDF → 청크 → 벡터 변환 → ChromaDB 저장 파이프라인
# ============================================================
# 필요 패키지 설치:
#   pip install langchain langchain-community langchain-huggingface
#   pip install langchain-chroma chromadb
#   pip install pypdf sentence-transformers

import sys
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# functions 폴더를 import 경로에 추가 (실행 위치(cwd)와 무관)
sys.path.insert(0, os.path.join(BASE_DIR, "functions"))

from vector_1_load_pdf_data import vector_1_load_pdf_data
from vector_2_chunk_documents import vector_2_chunk_documents
from vector_3_load_embedding_model import vector_3_load_embedding_model
from vector_4_delete_existing_collection import vector_4_delete_existing_collection
from vector_5_save_to_chroma import vector_5_save_to_chroma
from is_packaged_mode import get_embedding_model_path, resolve_embedding_device

# ─────────────────────────────────────────
# 경로 설정
# ─────────────────────────────────────────
PDF_PATH        = os.path.join(BASE_DIR, "data", "test.pdf")         # 입력 PDF 위치
CHROMA_DIR      = os.path.join(BASE_DIR, "chromadb", "vector_test")  # ChromaDB 저장 위치
COLLECTION_NAME = "vector_test"              # 컬렉션 이름
EMBEDDING_MODEL = get_embedding_model_path()  # 로컬 폴더 또는 BAAI/bge-m3


def run_pipeline(pdf_path: str = PDF_PATH):
    """단일 PDF 경로로 기본 설정 경로에 임베딩 (로컬 테스트용)."""
    docs = vector_1_load_pdf_data(pdf_path)
    chunks = vector_2_chunk_documents(docs)
    embeddings_model = vector_3_load_embedding_model(model_name=EMBEDDING_MODEL)
    vectorstore = vector_5_save_to_chroma(
        chunks=chunks,
        embeddings_model=embeddings_model,
        chroma_dir=CHROMA_DIR,
        collection_name=COLLECTION_NAME,
    )
    return vectorstore


def run_pipeline_for_admin(
    pdf_paths: list,
    chroma_dir: str,
    collection_name: str,
    character_id: str = "",
    device: str | None = None,
    embedding_model: str = EMBEDDING_MODEL,
):
    """
    어드민에서 호출: 여러 PDF → 청크 → 임베딩 → ChromaDB 저장.
    pdf_paths: PDF 파일 경로 목록
    chroma_dir: ChromaDB persist 디렉터리 (전체 경로)
    collection_name: 컬렉션 이름 (예: character_id)
    device: None이면 CUDA/MPS 가능 시 자동(환경변수 EMBEDDING_DEVICE로 고정 가능)
    """
    if not pdf_paths:
        raise ValueError("pdf_paths가 비어 있습니다.")
    if device is None:
        device = resolve_embedding_device()

    # 1단계: PDF 로드 (여러 개)
    all_docs = []
    for p in pdf_paths:
        print(f"[PDF 로드] {p}", flush=True)
        docs = vector_1_load_pdf_data(p)
        all_docs.extend(docs)
    print(f"[총 페이지] {len(all_docs)}", flush=True)

    # 2단계: 청크 분할 (참고자료는 chroma_dir 내 collection_name + 'd.json'으로 별도 저장)
    refs_save_path = os.path.join(chroma_dir, collection_name + "d.json")
    chunks = vector_2_chunk_documents(all_docs, refs_save_path=refs_save_path)
    print(f"[청크 수] {len(chunks)}", flush=True)

    # 3단계: 임베딩 모델 로드
    print(f"[임베딩 device] {device}", flush=True)
    embeddings_model = vector_3_load_embedding_model(
        model_name=embedding_model,
        device=device,
    )

    # 4단계: 기존 컬렉션 삭제
    vector_4_delete_existing_collection(chroma_dir, collection_name)

    # 5단계: ChromaDB에 저장
    vector_5_save_to_chroma(
        chunks=chunks,
        embeddings_model=embeddings_model,
        chroma_dir=chroma_dir,
        collection_name=collection_name,
    )
    print(f"[임베딩 완료] {character_id or collection_name}", flush=True)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--character-id", default="")
    parser.add_argument("--pdf-paths", nargs="+", required=True)
    parser.add_argument("--chroma-dir", required=True)
    parser.add_argument("--collection-name", required=True)
    parser.add_argument("--device", default=None, help="cpu|cuda|mps, 생략 시 자동")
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