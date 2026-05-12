# ============================================================
# vector_1_load_docx_data.py
# DOCX 파일을 마크다운 형식으로 변환 후 Document 리스트 반환
# ============================================================

import re
from docx import Document as DocxDocument
from langchain_core.documents import Document


def _heading_to_markdown(paragraph) -> str:
    """워드 헤딩 스타일을 마크다운 헤더로 변환."""
    style_name = paragraph.style.name.lower()
    text = paragraph.text.strip()
    if not text:
        return ""
    if "heading 1" in style_name or "제목 1" in style_name:
        return f"# {text}"
    elif "heading 2" in style_name or "제목 2" in style_name:
        return f"## {text}"
    elif "heading 3" in style_name or "제목 3" in style_name:
        return f"### {text}"
    elif "heading 4" in style_name or "제목 4" in style_name:
        return f"#### {text}"
    return text


def _table_to_markdown(table) -> str:
    """워드 테이블을 마크다운 테이블로 변환."""
    rows = []
    for i, row in enumerate(table.rows):
        cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
        rows.append("| " + " | ".join(cells) + " |")
        if i == 0:
            rows.append("| " + " | ".join(["---"] * len(cells)) + " |")
    return "\n".join(rows)


def vector_1_load_docx_data(docx_path: str) -> list:
    """DOCX를 마크다운으로 변환 후 Document 리스트 반환 (1개 문서)."""
    doc = DocxDocument(docx_path)
    lines = []

    for block in doc.element.body:
        tag = block.tag.split("}")[-1] if "}" in block.tag else block.tag

        if tag == "p":
            # 문단
            from docx.oxml.ns import qn
            para = None
            for p in doc.paragraphs:
                if p._element is block:
                    para = p
                    break
            if para is None:
                continue
            md = _heading_to_markdown(para)
            if md:
                lines.append(md)

        elif tag == "tbl":
            # 테이블
            for t in doc.tables:
                if t._element is block:
                    lines.append(_table_to_markdown(t))
                    break

    content = "\n\n".join(lines)

    return [
        Document(
            page_content=content,
            metadata={"page": 0, "source": docx_path},
        )
    ]


if __name__ == "__main__":
    import sys
    path = sys.argv[1] if len(sys.argv) > 1 else "test.docx"
    docs = vector_1_load_docx_data(path)
    print(f"로드된 문서 수: {len(docs)}")
    print(docs[0].page_content[:500])