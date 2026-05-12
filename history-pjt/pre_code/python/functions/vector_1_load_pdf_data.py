# ============================================================
# vector_1_load_pdf_data.py
# PDF 파일을 pymupdf4llm으로 마크다운 추출 후 Document 리스트 반환
# (langchain-pymupdf4llm 미사용 — langchain-core 1.x와 충돌 방지)
# ============================================================

import pymupdf4llm
from langchain_core.documents import Document


def vector_1_load_pdf_data(pdf_path: str) -> list:
    """PDF를 pymupdf4llm으로 페이지별 마크다운 추출 후 Document 리스트 반환."""
    chunks = pymupdf4llm.to_markdown(pdf_path, page_chunks=True)
    docs = []
    for chunk in chunks:
        meta = chunk.get("metadata", {})
        page_number = meta.get("page_number", len(docs) + 1)  # 1-based
        docs.append(
            Document(
                page_content=chunk.get("text", ""),
                metadata={
                    "page": page_number - 1,  # 0-based for compatibility
                    "source": pdf_path,
                },
            )
        )
    return docs


if __name__ == "__main__":
    import os
    import sys
    _dir = os.path.dirname(os.path.abspath(__file__))
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(_dir, "test.pdf")
    docs = vector_1_load_pdf_data(path)
    print(f"로드된 문서 수: {len(docs)} 페이지\n")
    for i, doc in enumerate(docs):
        page_num = doc.metadata.get("page", i) + 1
        print("=" * 60)
        print(f"[페이지 {page_num}]")
        print("=" * 60)
        print(doc.page_content)
        print()
