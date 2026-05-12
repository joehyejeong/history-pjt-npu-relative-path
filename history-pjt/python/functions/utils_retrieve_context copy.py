# ============================================================
# utils_retrieve_context.py
# ChromaDB Retriever로 관련 청크 검색
#
# [수정] 2단계 검색 + 관련성 임계값 필터
#   1) vectorstore.similarity_search_with_relevance_scores()로 점수 확인
#   2) 최고 점수 < RELEVANCE_THRESHOLD 이면 빈 context 반환 → LLM이 모른다고 답하게 유도
#   3) 통과한 청크에서 질문과 가장 유사한 문장 TOP_SENTENCES개만 추출
# ============================================================

from langchain_core.documents import Document

# ── 설정값 (튜닝 포인트) ──────────────────────────────────
RELEVANCE_THRESHOLD = 0.50   # 이 점수 미만이면 "모르겠다"로 처리
TOP_SENTENCES       = 3      # 청크에서 추출할 문장 수
MIN_SENTENCE_LEN    = 10     # 너무 짧은 문장(헤더 등) 제외


def _cosine_similarity(vec_a: list, vec_b: list) -> float:
    """두 벡터의 코사인 유사도 계산."""
    dot   = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = sum(a * a for a in vec_a) ** 0.5
    norm_b = sum(b * b for b in vec_b) ** 0.5
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


def _extract_top_sentences(
    chunk_text: str,
    query: str,
    embeddings_model,
    top_n: int = TOP_SENTENCES,
) -> str:
    """
    청크를 문장 단위로 분리 후, 질문과 유사도가 높은 상위 top_n 문장만 반환.
    문장 순서는 원본 순서 유지 (점수순이 아닌 위치순).
    """
    # 문장 분리: 마침표·느낌표·물음표 기준, 빈 줄도 구분자로 사용
    import re
    raw_sentences = re.split(r'(?<=[.!?。])\s+|\n{2,}', chunk_text)
    sentences = [s.strip() for s in raw_sentences if len(s.strip()) >= MIN_SENTENCE_LEN]

    if not sentences:
        return chunk_text  # 분리 실패 시 원본 반환

    if len(sentences) <= top_n:
        return "\n".join(sentences)  # 문장 수가 적으면 전체 반환

    # 문장 + 쿼리 임베딩 (한 번에 배치 처리)
    texts_to_embed = sentences + [query]
    try:
        vectors = embeddings_model.embed_documents(texts_to_embed)
    except Exception:
        return "\n".join(sentences[:top_n])  # 임베딩 실패 시 앞 문장 반환

    query_vec    = vectors[-1]
    sentence_vecs = vectors[:-1]

    # 각 문장의 유사도 계산
    scored = [
        (i, _cosine_similarity(sentence_vecs[i], query_vec))
        for i in range(len(sentences))
    ]

    # 상위 top_n 선택 후 원본 순서로 정렬
    top_indices = sorted(
        [idx for idx, _ in sorted(scored, key=lambda x: x[1], reverse=True)[:top_n]]
    )

    return "\n".join(sentences[i] for i in top_indices)


def utils_retrieve_context(
    query: str,
    retriever,
    embeddings_model=None,
) -> tuple:
    """
    Args:
        query: 검색 쿼리
        retriever: LangChain Retriever (vectorstore.as_retriever()로 생성)
        embeddings_model: HuggingFaceEmbeddings 객체
                          None이면 문장 추출 없이 청크 전체 사용

    Returns:
        (context_str, retrieved_docs)
        관련성 없으면 ("", []) 반환 → 호출부에서 "모르겠다" 처리
    """
    # ── 1단계: 유사도 점수 포함 검색 ─────────────────────
    vectorstore = retriever.vectorstore

    results = vectorstore.similarity_search_with_relevance_scores(
        query,
        k=retriever.search_kwargs.get("k", 1),
    )

    if not results:
        return "", []

    # 가장 높은 점수 확인
    best_score = max(score for _, score in results)
    print(f"  🎯 최고 유사도 점수: {best_score:.3f} (임계값: {RELEVANCE_THRESHOLD})")

    # ── 2단계: 임계값 필터 ────────────────────────────────
    if best_score < RELEVANCE_THRESHOLD:
        print(f"  ❌ 유사도 부족 ({best_score:.3f} < {RELEVANCE_THRESHOLD}) → 관련 자료 없음")
        return "", []

    # ── 3단계: 문장 추출 ──────────────────────────────────
    retrieved_docs = [doc for doc, _ in results]

    context_parts = []
    for i, (doc, score) in enumerate(results, 1):
        page = doc.metadata.get("page", "?")

        if embeddings_model is not None:
            # 청크에서 질문과 관련된 문장 TOP_SENTENCES개만 추출
            relevant_text = _extract_top_sentences(
                chunk_text=doc.page_content,
                query=query,
                embeddings_model=embeddings_model,
            )
            print(f"  └ 청크{i} (p.{page}, score:{score:.3f}): 문장 {TOP_SENTENCES}개 추출")
        else:
            # embeddings_model 없으면 청크 전체 사용 (기존 동작 유지)
            relevant_text = doc.page_content
            print(f"  └ 청크{i} (p.{page}, score:{score:.3f}): 전체 사용")

        context_parts.append(f"[문서 {i} | 페이지 {page} | 유사도 {score:.2f}]\n{relevant_text}")

    return "\n\n".join(context_parts), retrieved_docs