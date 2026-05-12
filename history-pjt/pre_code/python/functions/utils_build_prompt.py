# ============================================================
# utils_build_prompt.py
# 프롬프트 문자열 조립
# ============================================================

from utils_trim_front_tokens import utils_trim_front_tokens


def utils_build_prompt(
    query: str,
    context: str,
    history: list,
    system_prompt: str,
    tokenizer,
    max_history_tokens: int,
) -> str:

    prompt = f"<|im_start|>system\n{system_prompt}\n<|im_end|>\n"

    for turn in history:
        role = turn["role"]
        content = (
            turn["content"]
            if role == "user"
            else utils_trim_front_tokens(turn["content"], tokenizer, max_history_tokens)
        )
        prompt += f"<|im_start|>{role}\n{content}\n<|im_end|>\n"

    if context:
        user_content = f"[참고 문서]\n{context}\n\n[질문]\n{query}"
    else:
        user_content = f"{query} /no_think"

    prompt += f"<|im_start|>user\n{user_content}\n<|im_end|>\n"
    prompt += "<|im_start|>assistant\n"
    return prompt