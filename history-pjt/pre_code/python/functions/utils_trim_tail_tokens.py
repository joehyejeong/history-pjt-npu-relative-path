# ============================================================
# utils_trim_tail_tokens.py
# 텍스트 뒷부분을 max_tokens 이내로 자르기
# ============================================================


def utils_trim_tail_tokens(text: str, tokenizer, max_tokens: int) -> str:
  
    tokens = tokenizer.encode(text)
    if len(tokens) > max_tokens:
        return tokenizer.decode(tokens[-max_tokens:], skip_special_tokens=True)
    return text