# ============================================================
# vector_2_chunk_documents.py
# Document 리스트를 마크다운 구조 기준으로 청킹.
#
# [수정] 제목/문단 분리 임베딩 지원
#   - extract_titles_and_sentences() → 문단 단위로 저장
#   - 제목: 리프 노드만, 조상 제목 포함 전체 경로
#   - 문단: ### 기준으로 나눈 텍스트 덩어리
# ============================================================

import json
import os
import re
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

MARKDOWN_SEPARATORS = ["\n### ", "\n## ", "\n# "]


def _split_body_and_references(full_text: str) -> tuple[str, str]:
    for marker in ["참고 자료", "참고자료", "참고 문헌", "참고문헌", "References"]:
        idx = full_text.find(marker)
        if idx != -1:
            return full_text[:idx].rstrip(), full_text[idx:].lstrip()
    return full_text, ""


def _parse_references(ref_section: str) -> dict[int, str]:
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
    def repl(m: re.Match) -> str:
        num = int(m.group(1))
        content = ref_dict.get(num, "")
        return f"[{num}: {content}]" if content else m.group(0)
    return re.sub(r"\[\s*(\d+)[\s\u00a0]*\]", repl, body)


def _is_header_line(line: str) -> bool:
    return line.strip().startswith("#")


def _is_table_line(line: str) -> bool:
    return "|" in line.strip()


def _is_numbered_list_line(line: str) -> bool:
    return bool(re.match(r"^\s*\d+\.\s", line))


def _collapse_non_header_lines(text: str) -> str:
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
    urls = re.findall(r"\]\((https?://[^\)]+)\)", content)
    if not urls:
        urls = re.findall(r"(https?://[^\s\)\]\,]+)", content)
    return urls


def _save_refs_file(ref_dict: dict[int, str], refs_save_path: str) -> None:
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
    nums = re.findall(r"\[\s*(\d+)[\s\u00a0]*\]", page_content)
    return list(dict.fromkeys(int(n) for n in nums))


def _get_header_level(line: str) -> int:
    m = re.match(r'^(#{1,6})\s', line.strip())
    return len(m.group(1)) if m else 0


def _get_header_text(line: str) -> str:
    return re.sub(r'^#{1,6}\s*', '', line.strip()).strip()


def _is_meaningful_paragraph(text: str) -> bool:
    """너무 짧은 문단만 제외. 테이블 포함."""
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    if not lines:
        return False
    total_text = " ".join(lines)
    return len(total_text) >= 30


def extract_titles_and_sentences(body: str) -> tuple[list[dict], list[dict], dict]:
    """
    마크다운 본문에서 제목과 문단을 분리합니다.
    문단 = 각 리프 제목(###) 아래의 전체 텍스트

    Returns:
        title_nodes: [{"id": "1-2-3", "text": "큰제목 > 중제목 > 소제목", ...}]
        paragraph_nodes: [{"id": "1-2-3-p", "title_id": "1-2-3", "text": "문단 전체 텍스트"}]
        mapping: {"1-2-3": {"title": "...", "paragraph_id": "1-2-3-p"}}
    """
    lines = body.split("\n")

    header_stack: list[tuple[int, str]] = []
    title_map: dict[str, dict] = {}
    level_counters: dict[int, int] = {1: 0, 2: 0, 3: 0}
    current_title_id = None
    current_lines: list[str] = []

    def _flush_paragraph(tid, para_lines):
        if tid and para_lines:
            text = "\n".join(para_lines).strip()
            if text:
                title_map[tid]["paragraph"] = text

    for line in lines:
        level = _get_header_level(line)
        if level > 0:
            _flush_paragraph(current_title_id, current_lines)
            current_lines = []

            header_text = _get_header_text(line)
            header_stack = [(l, t) for l, t in header_stack if l < level]
            header_stack.append((level, header_text))

            level_counters[level] = level_counters.get(level, 0) + 1
            for l in list(level_counters.keys()):
                if l > level:
                    level_counters[l] = 0

            current_title_id = "-".join(
                str(level_counters[l]) for l, _ in header_stack
            )

            ancestors = [t for _, t in header_stack]
            title_map[current_title_id] = {
                "text": header_text,
                "ancestors": ancestors,
                "level": level,
                "paragraph": "",
            }
        else:
            line_text = line.strip()
            if line_text:
                current_lines.append(line_text)

    _flush_paragraph(current_title_id, current_lines)

    # 리프 노드만 추출
    all_ids = set(title_map.keys())
    non_leaf = set()
    for tid in all_ids:
        parts = tid.split("-")
        for length in range(1, len(parts)):
            non_leaf.add("-".join(parts[:length]))
    leaf_ids_ordered = [tid for tid in title_map.keys() if tid not in non_leaf]

    title_nodes = []
    paragraph_nodes = []
    mapping = {}

    for tid in leaf_ids_ordered:
        info = title_map[tid]
        full_title = " > ".join(info["ancestors"])
        paragraph_text = info.get("paragraph", "")

        title_nodes.append({
            "id": tid,
            "text": full_title,
            "leaf_text": info["text"],
            "level": info["level"],
            "ancestors": info["ancestors"],
        })

        # 의미있는 문단만 저장
        if _is_meaningful_paragraph(paragraph_text):
            p_id = f"{tid}-p"
            paragraph_nodes.append({
                "id": p_id,
                "title_id": tid,
                "text": paragraph_text,
            })
            mapping[tid] = {
                "title": full_title,
                "leaf_title": info["text"],
                "paragraph_id": p_id,
            }
        else:
            mapping[tid] = {
                "title": full_title,
                "leaf_title": info["text"],
                "paragraph_id": None,
            }

    print(f"[제목 노드] {len(title_nodes)}개 (리프)", flush=True)
    print(f"[문단 노드] {len(paragraph_nodes)}개", flush=True)

    return title_nodes, paragraph_nodes, mapping


def save_title_sentence_mapping(mapping: dict, save_path: str) -> None:
    d = os.path.dirname(save_path)
    if d:
        os.makedirs(d, exist_ok=True)
    with open(save_path, "w", encoding="utf-8") as f:
        json.dump(mapping, f, ensure_ascii=False, indent=2)
    print(f"[매핑 저장] {save_path}", flush=True)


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

    body, ref_section = _split_body_and_references(merged_text)
    ref_dict = _parse_references(ref_section)

    if refs_save_path:
        if not ref_dict and ref_section.strip():
            print("[참고자료] 구간은 있으나 파싱 안 됨.", flush=True)
        elif not ref_section.strip():
            print("[참고자료] 구간 없음.", flush=True)
        _save_refs_file(ref_dict, refs_save_path)

    body = _collapse_non_header_lines(body)
    merged_doc = Document(page_content=body, metadata=merged_metadata)
    chunks = text_splitter.split_documents([merged_doc])

    for chunk in chunks:
        ref_ids = _ref_ids_in_chunk(chunk.page_content)
        if refs_save_path and ref_ids:
            chunk.metadata["ref_ids"] = ref_ids

    print(f"생성된 청크 수: {len(chunks)}", flush=True)
    print(f"각 청크의 글자 수: {[len(c.page_content) for c in chunks[:10]]} ...", flush=True)

    return chunks