# ============================================================
# utils_build_prompt.py
# 프롬프트 문자열 조립
# Kanana (Llama 기반) - apply_chat_template 사용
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

    messages = [{"role": "system", "content": system_prompt}]

    for turn in history:
        role = turn["role"]
        content = (
            turn["content"]
            if role == "user"
            else utils_trim_front_tokens(turn["content"], tokenizer, max_history_tokens)
        )
        messages.append({"role": role, "content": content})

    if context:
        user_content = f"[참고 문서]\n{context}\n\n[질문]\n{query}"
    else:
        user_content = query

    messages.append({"role": "user", "content": user_content})

    prompt = tokenizer.apply_chat_template(
        messages,
        tokenize=False,
        add_generation_prompt=True,
    )

    return prompt