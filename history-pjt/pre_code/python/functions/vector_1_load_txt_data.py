# ============================================================
# vector_1_load_txt_data.py
# TXT 파일을 로드하여 Document 리스트로 반환
# ============================================================

from langchain_community.document_loaders import TextLoader


def vector_1_load_txt_data(txt_path: str, encoding: str = "utf-8") -> list:
    """
    TXT 파일을 로드하여 Document 리스트로 반환합니다.

    Args:
        txt_path (str): TXT 파일 경로
        encoding (str): 파일 인코딩 (기본값: utf-8)

    Returns:
        list: LangChain Document 객체 리스트
    """
    print("=" * 50)
    print("1단계: TXT 로드")
    print("=" * 50)

    loader = TextLoader(txt_path, encoding=encoding)
    docs = loader.load()

    print(f"불러온 문서 수: {len(docs)}")
    print(f"내용 미리보기:\n{docs[0].page_content[:200]}")
    print()

    return docs