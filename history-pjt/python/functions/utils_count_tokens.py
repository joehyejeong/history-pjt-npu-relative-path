# ============================================================
# utils_count_tokens.py
# 토크나이저로 텍스트의 토큰 수 계산
# ============================================================


def utils_count_tokens(text: str, tokenizer) -> int:

    return len(tokenizer.encode(text))