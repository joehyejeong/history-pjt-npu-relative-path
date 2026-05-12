# ============================================================
# chat_m_print_history_index.py
# 히스토리 목록을 인덱스와 함께 출력 (h-index 명령)
# ============================================================


def chat_m_print_history_index(history: list) -> None:

    if not history:
        print("저장된 히스토리가 없습니다.")
        return

    print("\n📋 히스토리 목록:")
    for i in range(0, len(history), 2):
        idx = i // 2 + 1
        q   = history[i]["content"][:50]
        a   = history[i + 1]["content"][:50] if i + 1 < len(history) else ""
        print(f"  [{idx}] Q: {q}...")
        print(f"       A: {a}...")
    print()