# python/admin_embed.py
import argparse
import sys
from pathlib import Path

# 기존 함수들 재사용 (경로는 실제 프로젝트 구조에 맞게 조정)
sys.path.insert(0, str(Path(__file__).parent))

from functions.vector_1_load_pdf_data import vector_1_load_pdf_data
from functions.vector_2_chunk_documents import vector_2_chunk_documents
from functions.vector_3_load_embedding_model import vector_3_load_embedding_model
from functions.vector_4_delete_existing_collection import vector_4_delete_existing_collection
from functions.vector_5_save_to_chroma import vector_5_save_to_chroma
from functions.is_packaged_mode import get_embedding_model_path, resolve_embedding_device


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--character-id', required=True)
    parser.add_argument('--pdf-paths', nargs='+', required=True)
    parser.add_argument('--chroma-dir', required=True)
    parser.add_argument('--collection-name', required=True)
    parser.add_argument('--device', default=None, help='cpu|cuda|mps, 생략 시 자동')
    args = parser.parse_args()

    try:
        print(f"[임베딩 시작] {args.character_id}", flush=True)

        # 1. 기존 컬렉션 삭제
        vector_4_delete_existing_collection(args.chroma_dir, args.collection_name)

        # 2. PDF 로드 (여러 개 지원)
        all_docs = []
        for pdf_path in args.pdf_paths:
            print(f"[PDF 로드] {pdf_path}", flush=True)
            docs = vector_1_load_pdf_data(pdf_path)
            all_docs.extend(docs)
        print(f"[총 페이지] {len(all_docs)}", flush=True)

        # 3. 청크 분할
        chunks = vector_2_chunk_documents(all_docs)
        print(f"[청크 수] {len(chunks)}", flush=True)

        # 4. 임베딩 모델 로드 (로컬 폴더 또는 Hub ID)
        dev = resolve_embedding_device(args.device)
        print(f"[임베딩 device] {dev}", flush=True)
        embeddings_model = vector_3_load_embedding_model(
            model_name=get_embedding_model_path(),
            device=dev,
        )

        # 5. ChromaDB 저장
        vector_5_save_to_chroma(
            chunks=chunks,
            embeddings_model=embeddings_model,
            chroma_dir=args.chroma_dir,
            collection_name=args.collection_name,
        )

        print(f"[임베딩 완료] {args.character_id}", flush=True)
        sys.exit(0)

    except Exception as e:
        print(f"[오류] {e}", file=sys.stderr, flush=True)
        sys.exit(1)


if __name__ == '__main__':
    main()