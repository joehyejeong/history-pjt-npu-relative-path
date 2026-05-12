# ============================================================
# chunk_documents.py
# Document 리스트를 마크다운 구조(# → ## → ### → .) 기준으로 청킹. 페이지 경계에서 잘리지 않음.
# 전처리: '참고 자료' 구간 제거, 본문 [1] [12] 등을 해당 참고 항목 내용으로 치환.
# 참고 자료는 {1:'내용', ...} 형태로 벡터 DB 경로 + 'd' 파일에 JSON 저장, 청크 metadata에 ref_ids 추가.
# ============================================================

import json
import os
import re
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter


# 마크다운 헤딩·문장 순으로 자르기 (긴 구분자 먼저: ### → ## → # → .)
MARKDOWN_SEPARATORS = [
    "\n### ",
    "\n## ",
    "\n# ",
]


def _split_body_and_references(full_text: str) -> tuple[str, str]:
    """'참고 자료' / '참고자료' / '참고 문헌' 등 이후 구간을 잘라 (본문, 참고자료_원문) 반환."""
    for marker in ["참고 자료", "참고자료", "참고 문헌", "참고문헌", "References"]:
        idx = full_text.find(marker)
        if idx != -1:
            body = full_text[:idx].rstrip()
            ref_section = full_text[idx:].lstrip()
            return body, ref_section
    return full_text, ""


def _parse_references(ref_section: str) -> dict[int, str]:
    """참고자료 구간을 '1.' '1.​' '1.\\n' 등으로 나누어 {번호: 내용} 반환.

    PyMuPDF4LLM 추출 결과에서 점(.) 뒤에 zero-width 공백(예: U+200B)이 끼어드는 케이스가 있어,
    정규식 split 대신 '매치 위치'를 기준으로 블록을 슬라이스한다.
    """
    refs: dict[int, str] = {}
    ref_section = (ref_section or "").replace("\r\n", "\n").strip()
    if not ref_section:
        return refs

    ws = r"[\s\u00a0\u200b\u200c\u200d\u2060\ufeff]*"
    pat = re.compile(rf"(?m)^\s*(\d+)\.{ws}")
    matches = list(pat.finditer(ref_section))
    if not matches:
        return refs

    for idx, m in enumerate(matches):
        num = int(m.group(1))
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(ref_section)
        refs[num] = ref_section[start:end].strip()

    return refs


def _expand_citations(body: str, ref_dict: dict[int, str]) -> str:
    """본문의 [1], [ 12 ], [12 ](숫자 뒤 공백) 등을 [숫자: 해당 참고 항목 내용] 형식으로 치환."""
    def repl(m: re.Match) -> str:
        num = int(m.group(1))
        content = ref_dict.get(num, "")
        if not content:
            return m.group(0)
        return f"[{num}: {content}]"

    # (현재 미사용: 인용을 본문에 확장하지 않고, 청크 끝 [참고자료] 블록으로만 정리함)
    return re.sub(r"\[\s*(\d+)[\s\u00a0]*\]", repl, body)


def _is_header_line(line: str) -> bool:
    """해당 줄이 마크다운 헤더(###, ##, # 로 시작)인지 여부."""
    s = line.strip()
    return s.startswith("#")


def _is_table_line(line: str) -> bool:
    """마크다운 테이블 행(| 포함)이면 True. 형식 유지용."""
    return "|" in line.strip()


def _is_numbered_list_line(line: str) -> bool:
    """'1. ', '2. ' 처럼 숫자 + 점 + 공백으로 시작하면 True. 줄마다 \\n 유지용."""
    return bool(re.match(r"^\s*\d+\.\s", line))


def _collapse_non_header_lines(text: str) -> str:
    """헤더는 유지+빈줄, 테이블은 형식 유지, 1. 2. 3. 은 줄마다 \\n, 나머지는 공백 두 칸+붙이기."""
    lines = text.split("\n")
    result = []
    i = 0
    while i < len(lines):
        if _is_header_line(lines[i]):
            result.append(lines[i].rstrip() + "\n\n")
            i += 1
        elif _is_table_line(lines[i]):
            result.append(lines[i].rstrip() + "\n")
            i += 1
        elif _is_numbered_list_line(lines[i]):
            result.append(lines[i].rstrip() + "\n")
            i += 1
        else:
            block = []
            while i < len(lines) and not _is_header_line(lines[i]) and not _is_table_line(lines[i]) and not _is_numbered_list_line(lines[i]):
                part = lines[i].strip()
                if part:
                    block.append(part)
                i += 1
            if block:
                result.append("  " + " ".join(block) + "\n")
    return "".join(result)


def _extract_urls_from_content(content: str) -> list[str]:
    """참고 항목 내용에서 URL 추출: [text](url) 마크다운, 또는 그냥 https?:// 로 시작하는 문자열."""
    urls = re.findall(r"\]\((https?://[^\)]+)\)", content)
    if not urls:
        urls = re.findall(r"(https?://[^\s\)\]\,]+)", content)
    return urls


def _preprocess_for_vector(full_text: str) -> str:
    """참고 자료 구간 제거 + 본문 인용 [n] 확장 + 헤더 외 줄 붙이기. 벡터에 넣을 본문만 반환."""
    body, ref_section = _split_body_and_references(full_text)
    ref_dict = _parse_references(ref_section)
    body = _expand_citations(body, ref_dict)
    body = _collapse_non_header_lines(body)
    return body


def _preprocess_body_and_refs(full_text: str) -> tuple[str, dict[int, str]]:
    """전처리 후 본문과 참고 자료 딕셔너리 반환 (refs 저장·metadata용)."""
    body, ref_section = _split_body_and_references(full_text)
    ref_dict = _parse_references(ref_section)
    body = _expand_citations(body, ref_dict)
    body = _collapse_non_header_lines(body)
    return body, ref_dict


def _save_refs_file(ref_dict: dict[int, str], refs_save_path: str) -> None:
    """참고 자료를 {1: {content, urls}, ...} 형태로 JSON 저장 (벡터 DB 경로 + 'd')."""
    out = {}
    for num, content in ref_dict.items():
        urls = _extract_urls_from_content(content)
        out[str(num)] = {"content": content, "urls": urls}
    d = os.path.dirname(refs_save_path)
    if d:
        os.makedirs(d, exist_ok=True)
    with open(refs_save_path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(f"[참고자료 저장] {refs_save_path}", flush=True)


def _ref_ids_in_chunk(page_content: str) -> list[int]:
    """청크 본문에서 [1], [2] 인용이 있으면 해당 숫자 목록 반환 (순서 유지)."""
    nums = re.findall(r"\[\s*(\d+)[\s\u00a0]*\]", page_content)
    return list(dict.fromkeys(int(n) for n in nums))


def _append_references_section(chunk_content: str, ref_ids: list[int], ref_dict: dict[int, str]) -> str:
    """청크 끝에 [참고자료] + [1] 내용 [2] 내용 ... 블록을 붙여 반환."""
    if not ref_ids or not ref_dict:
        return chunk_content
    lines = ["", "[참고자료]"]
    for i in sorted(ref_ids):
        if i in ref_dict:
            lines.append(f"[{i}] {ref_dict[i]}")
    return chunk_content + "\n".join(lines)


def vector_2_chunk_documents(
    docs: list,
    chunk_size: int = 500,
    chunk_overlap: int = 100,
    separators: list = None,
    refs_save_path: str | None = None,
) -> list:
    print("=" * 50)
    print("2단계: 청크 분할 (마크다운 # → ## → ### 기준)")
    print("=" * 50)

    if not docs:
        print("문서 없음.")
        return []

    separators = separators or MARKDOWN_SEPARATORS
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=separators,
    )

    merged_text = "\n\n".join(d.page_content for d in docs)
    merged_metadata = dict(docs[0].metadata) if docs else {}

    # 참고자료: 제거 전에 먼저 추출 → JSON 저장 → 그 다음 본문만으로 청킹
    body, ref_section = _split_body_and_references(merged_text)
    ref_dict = _parse_references(ref_section)

    if refs_save_path:
        if not ref_dict and ref_section.strip():
            print("[참고자료] 구간은 있으나 '1. 2. 3.' 형식으로 파싱되지 않음. 원문 일부:", ref_section[:500], flush=True)
        elif not ref_section.strip():
            print("[참고자료] '참고 자료' 구간이 없음. refs 파일은 비어 있음.", flush=True)
        _save_refs_file(ref_dict, refs_save_path)

    # 본문만 전처리([1][2]는 그대로 두고, 줄 붙이기만) 후 청킹
    body = _collapse_non_header_lines(body)
    body_only = body

    merged_doc = Document(page_content=body_only, metadata=merged_metadata)
    chunks = text_splitter.split_documents([merged_doc])

    # 각 청크 metadata에만 ref_ids(참고자료 번호) 저장 — 내용은 별도 JSON에서 조회
    for chunk in chunks:
        ref_ids = _ref_ids_in_chunk(chunk.page_content)
        if refs_save_path and ref_ids:
            chunk.metadata["ref_ids"] = ref_ids

    print(f"생성된 청크 수: {len(chunks)}")
    print(f"각 청크의 글자 수: {[len(c.page_content) for c in chunks[:10]]} ...")
    print()

    for i, chunk in enumerate(chunks[:3]):
        print(f"[청크 {i+1}] 글자 수: {len(chunk.page_content)}")
        print(chunk.page_content[:100])
        print("-" * 40)
    print()

    return chunks


if __name__ == "__main__":
    import os
    import sys

    _dir = os.path.dirname(os.path.abspath(__file__))
    if _dir not in sys.path:
        sys.path.insert(0, _dir)
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(_dir, "test.pdf")
    refs_file = os.path.join(_dir, "test_refs_d.json")

    from vector_1_load_pdf_data import vector_1_load_pdf_data

    print("[테스트] PDF 로드 → 전처리(참고자료 제거, [n] 확장) → 청킹 → 참고자료 JSON 저장\n")
    docs = vector_1_load_pdf_data(path)
    print(f"로드된 페이지 수: {len(docs)}\n")
    chunks = vector_2_chunk_documents(docs, refs_save_path=refs_file)

    print("\n" + "=" * 60)
    print("청크별 ref_ids (참고자료 번호)")
    print("=" * 60)
    for i, chunk in enumerate(chunks):
        ref_ids = chunk.metadata.get("ref_ids", [])
        if ref_ids:
            print(f"  청크 {i+1}: ref_ids = {ref_ids}")

    if os.path.isfile(refs_file):
        print("\n" + "=" * 60)
        print("저장된 참고자료 파일 미리보기:", refs_file)
        print("=" * 60)
        with open(refs_file, "r", encoding="utf-8") as f:
            data = json.load(f)
        for k, v in list(data.items())[:3]:
            urls = v.get("urls", [])
            print(f"\n  [{k}] content 길이: {len(v.get('content',''))}, urls: {urls[:2]}{'...' if len(urls) > 2 else ''}")
        if len(data) > 3:
            print(f"  ... 외 {len(data) - 3}개 항목")

    print("\n" + "=" * 60)
    print("전체 청크 목록")
    print("=" * 60)
    for i, chunk in enumerate(chunks):
        print(f"\n[청크 {i+1}/{len(chunks)}] 글자 수: {len(chunk.page_content)}")
        print("-" * 40)
        print(chunk.page_content)
        print()
