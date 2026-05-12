# ============================================================
# utils_goal_from_embedding.py
# 대화 텍스트와 학습목표 문자열들을 임베딩으로 비교해 가장 가까운 목표 인덱스 반환
# ============================================================

def goal_index_from_embedding(embedding_model, text: str, objective_strings: list) -> int:
    """
    text와 objective_strings를 임베딩해 코사인 유사도로 가장 가까운 목표 인덱스를 반환.
    objective_strings가 비어 있으면 0 반환.
    """
    if not objective_strings or not text or not embedding_model:
        return 0
    try:
        query_emb = embedding_model.embed_query(text)
        doc_embs = embedding_model.embed_documents(objective_strings)
        if not doc_embs:
            return 0
        # 코사인 유사도 (이미 normalize된 경우 내적 = 유사도)
        best_i = 0
        best_score = -2.0
        for i, demb in enumerate(doc_embs):
            score = sum(a * b for a, b in zip(query_emb, demb))
            if score > best_score:
                best_score = score
                best_i = i
        return best_i
    except Exception:
        return 0
