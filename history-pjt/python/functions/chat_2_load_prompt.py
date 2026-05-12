# ============================================================
# chat_2_load_prompt.py
# 프롬프트 파일 로드
# ============================================================

import os
from functions.send_message import send_message


def chat_2_load_prompt(prompt_path: str) -> str:

    default_prompt = (
        f"\n\n"
    )

    if not os.path.exists(prompt_path):
        send_message("warning", f"[프롬프트] 파일 없음: {prompt_path} → 기본 프롬프트 사용")
        return default_prompt

    with open(prompt_path, "r", encoding="utf-8") as f:
        prompt = f.read().strip()

    send_message("info", f"[프롬프트] 로드 완료: {prompt_path}")
    return prompt