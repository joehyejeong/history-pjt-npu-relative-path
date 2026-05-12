# ============================================================
# chat_5_add_history.py
# 사용자 질문 + AI 응답을 history에 추가 (전체 누적)
# ============================================================
# ※ 히스토리는 자르지 않고 전체 누적합니다.
#    LLM 전달 시 슬라이싱은 chat.py에서 처리합니다.
#    예) trimmed_history = conversation_history[-(MAX_HISTORY * 2):]


def chat_5_add_history(
    history: list,
    user_query: str,
    assistant_response: str,
) -> list:

    history.append({"role": "user",      "content": user_query})
    history.append({"role": "assistant", "content": assistant_response})
    return history