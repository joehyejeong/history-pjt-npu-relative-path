# ============================================================
# chat_6_clear_history.py
# 채팅 종료 시 history 초기화
# ============================================================

from functions.send_message import send_message


def chat_6_clear_history(history: list) -> list:

    history.clear()
    send_message("info", "히스토리가 초기화되었습니다.")
    return history