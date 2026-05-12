# ============================================================
# utils_retrieve_context.py
# 문장 컬렉션에서 직접 검색 + 키워드 치환
# ============================================================

import json
import os
import re
import sys
from langchain_chroma import Chroma
from langchain_core.documents import Document

SENTENCE_THRESHOLD = 0.12
SENTENCE_TOP_N     = 1


def _clean_text(text: str) -> str:
    """참고자료 번호 [1], [21] 등 제거."""
    return re.sub(r'\[\s*\d+[\s\u00a0]*\]', '', text).strip()


def _load_keywords(chroma_dir: str, collection_name: str) -> list[str]:
    path = os.path.join(chroma_dir, f"{collection_name}_keywords.json")
    if os.path.isfile(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return []


def _edit_distance(a: str, b: str) -> int:
    if a == b:
        return 0
    la, lb = len(a), len(b)
    if abs(la - lb) > 1:
        return 99
    dp = list(range(lb + 1))
    for i in range(1, la + 1):
        new_dp = [i]
        for j in range(1, lb + 1):
            cost = 0 if a[i-1] == b[j-1] else 1
            new_dp.append(min(dp[j] + 1, new_dp[j-1] + 1, dp[j-1] + cost))
        dp = new_dp
    return dp[lb]


def _replace_with_keywords(query: str, keywords: list[str]) -> str:
    if not keywords:
        return query
    words = query.split()
    replaced = []
    for word in words:
        if len(word) < 3:
            replaced.append(word)
            continue
        best_match = None
        for kw in keywords:
            if len(kw) < 3:
                continue
            if word == kw:
                best_match = None
                break
            if abs(len(word) - len(kw)) <= 1 and _edit_distance(word, kw) == 1:
                best_match = kw
                break
        if best_match:
            print(f"  🔄 키워드 치환: '{word}' → '{best_match}'", file=sys.stderr, flush=True)
            replaced.append(best_match)
        else:
            replaced.append(word)
    return " ".join(replaced)


def utils_retrieve_context(
    query: str,
    retriever,
    chroma_dir: str = "",
) -> tuple:

    vectorstore = retriever.vectorstore
    collection_name = vectorstore._collection.name

    if not chroma_dir:
        print("  ⚠️ chroma_dir 없음 → 청크 검색 폴백", file=sys.stderr, flush=True)
        return _fallback_search(query, vectorstore, retriever)

    # ── 키워드 치환 ───────────────────────────────────────
    keywords = _load_keywords(chroma_dir, collection_name)
    query = _replace_with_keywords(query, keywords)

    # ── 문장 컬렉션에서 직접 검색 ────────────────────────
    try:
        sentence_store = Chroma(
            collection_name=f"{collection_name}_sentences",
            embedding_function=vectorstore._embedding_function,
            persist_directory=chroma_dir,
        )
        sentence_results = sentence_store.similarity_search_with_relevance_scores(
            query, k=SENTENCE_TOP_N
        )
    except Exception as e:
        print(f"  ⚠️ 문장 컬렉션 검색 실패: {e}", file=sys.stderr, flush=True)
        return _fallback_search(query, vectorstore, retriever)

    if not sentence_results:
        print("  ❌ 문장 검색 결과 없음", file=sys.stderr, flush=True)
        return "", []

    best_score = max(score for _, score in sentence_results)
    print(f"  🎯 최고 문장 유사도: {best_score:.3f} (임계값: {SENTENCE_THRESHOLD})", file=sys.stderr, flush=True)

    if best_score < SENTENCE_THRESHOLD:
        print(f"  ❌ 유사도 부족 → 관련 자료 없음", file=sys.stderr, flush=True)
        return "", []

    valid_results = [
        (doc, score) for doc, score in sentence_results
        if score >= SENTENCE_THRESHOLD
    ]

    # ── 제목 정보 조회 ────────────────────────────────────
    try:
        title_store = Chroma(
            collection_name=f"{collection_name}_titles",
            embedding_function=vectorstore._embedding_function,
            persist_directory=chroma_dir,
        )
        title_cache: dict[str, str] = {}

        def _get_full_title(title_id: str) -> str:
            if title_id in title_cache:
                return title_cache[title_id]
            try:
                results = title_store.similarity_search(
                    "", k=1, filter={"title_id": title_id}
                )
                if results:
                    title_cache[title_id] = results[0].page_content
                    return results[0].page_content
            except Exception:
                pass
            return title_id

    except Exception:
        def _get_full_title(title_id: str) -> str:
            return title_id

    # ── context 조립 ──────────────────────────────────────
    context_parts = []
    for idx, (sent_doc, sent_score) in enumerate(valid_results, 1):
        title_id   = sent_doc.metadata.get("title_id", "")
        full_title = _get_full_title(title_id)
        clean_text = _clean_text(sent_doc.page_content)

        if not clean_text:
            continue

        print(f"    └ 문장{idx} (score:{sent_score:.3f}): {clean_text[:50]}", file=sys.stderr, flush=True)
        context_parts.append(
            f"{idx}) [제목: {full_title}]\n참고내용: {clean_text}"
        )

    if not context_parts:
        return "", []

    context = "\n\n".join(context_parts)
    dummy_doc = Document(page_content=context, metadata={"page": 0})
    return context, [dummy_doc]


def _fallback_search(query: str, vectorstore, retriever) -> tuple:
    print("  ↩️  폴백: 청크 검색 사용", file=sys.stderr, flush=True)
    results = vectorstore.similarity_search_with_relevance_scores(
        query, k=retriever.search_kwargs.get("k", 1)
    )
    if not results:
        return "", []
    best_score = max(score for _, score in results)
    if best_score < SENTENCE_THRESHOLD:
        return "", []
    retrieved_docs = [doc for doc, _ in results]
    context_parts = []
    for i, (doc, score) in enumerate(results, 1):
        clean_content = _clean_text(doc.page_content)
        context_parts.append(
            f"{i}) [유사도: {score:.2f}]\n참고내용: {clean_content}"
        )
    return "\n\n".join(context_parts), retrieved_docs