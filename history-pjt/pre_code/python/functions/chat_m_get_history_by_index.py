# ============================================================
# chat_m_get_history_by_index.py
# 인덱스(h-N)로 히스토리 Q+A 조회
# ============================================================


def chat_m_get_history_by_index(history: list, idx: int) -> tuple | None:

    history_idx = (idx - 1) * 2
    if history_idx + 1 >= len(history):
        return None
    return (
        history[history_idx]["content"],
        history[history_idx + 1]["content"],
    )