# ============================================================
# utils_remove_think_tags.py
# <think>...</think> 태그와 내용 제거
# ============================================================

import re


def utils_remove_think_tags(text: str) -> str:
  
    return re.sub(r'<think>.*?</think>\s*', '', text, flags=re.DOTALL).strip()