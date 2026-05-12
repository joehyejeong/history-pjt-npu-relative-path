# ============================================================
# chat_m_query.py
# 통합 RAG 파이프라인
# ============================================================

import os
import re

from utils_retrieve_context  import utils_retrieve_context
from utils_build_prompt      import utils_build_prompt
from utils_get_last_fragment import utils_get_last_fragment
from chat_2_load_prompt      import chat_2_load_prompt
from chat_4_stream_response  import chat_4_stream_response
from chat_5_add_history      import chat_5_add_history

_BASE_DIR   = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROMPT_PATH = os.path.join(_BASE_DIR, "prompt.txt")

CORRUPT_REPEAT_WINDOW = 10
CORRUPT_REPEAT_COUNT  = 5
CORRUPT_MIN_LENGTH    = 20

# ── 인사말 감지 ───────────────────────────────────────────
GREETINGS = ["안녕", "hello", "hi", "반가워", "ㅎㅇ", "헬로", "하이"]


def _is_corrupt_response(text: str) -> bool:
    if not text or len(text) < CORRUPT_MIN_LENGTH:
        return False
    window = CORRUPT_REPEAT_WINDOW
    for i in range(len(text) - CORRUPT_REPEAT_COUNT):
        ch = text[i]
        if ch.strip() and all(text[i + j] == ch for j in range(CORRUPT_REPEAT_COUNT)):
            return True
    n = len(text)
    if n >= window * CORRUPT_REPEAT_COUNT:
        chunk = text[-window:]
        match = 0
        for i in range(1, CORRUPT_REPEAT_COUNT):
            prev = text[-(window * (i + 1)):-(window * i)]
            if prev == chunk:
                match += 1
        if match >= CORRUPT_REPEAT_COUNT - 1:
            return True
    return False


def _build_history_text(history: list) -> str:
    if not history:
        return ""
    lines = []
    for turn in history:
        role = "[사용자]" if turn["role"] == "user" else "[AI]"
        lines.append(f"{role} {turn['content']}")
    return "\n".join(lines)


def _expand_query(user_query: str, pipe, tokenizer, max_history_tokens: int) -> str:
    expand_prompt_text = (
        f"다음 질문과 관련된 한국어 키워드를 3~5개 추출해줘. "
        f"쉼표로 구분해서 한 줄로만 답해. 설명 없이 키워드만.\n"
        f"질문: {user_query}"
    )

    expand_prompt = utils_build_prompt(
        query=expand_prompt_text,
        context="",
        history=[],
        system_prompt="키워드만 추출하는 AI입니다. 한국어로 키워드만 쉼표로 구분해서 답하세요.",
        tokenizer=tokenizer,
        max_history_tokens=max_history_tokens,
    )

    expanded, _ = chat_4_stream_response(
        prompt=expand_prompt,
        pipe=pipe,
        max_new_tokens=30,
        character_name="",
        on_token=None,
    )

    keywords = expanded.strip()
    if keywords:
        print(f"🔑 확장 키워드: {keywords}")
        return f"{user_query} {keywords}"
    return user_query


def chat_m_query(
    user_query: str,
    history: list,
    rag_chain: dict,
    max_new_tokens: int = 300,
    max_new_tokens_analyze: int = 80,
    max_history: int = 1,
    use_history: bool = False,
    on_token=None,
) -> list:
    retriever          = rag_chain["retriever"]
    pipe               = rag_chain["pipe"]
    prompt_path        = rag_chain.get("prompt_path") or PROMPT_PATH
    system_prompt      = chat_2_load_prompt(prompt_path)
    tokenizer          = rag_chain["tokenizer"]
    character_name     = rag_chain["character_name"]
    max_history_tokens = rag_chain["max_history_tokens"]
    chroma_dir         = rag_chain.get("chroma_dir", "")

    # ── 인사말 감지 → 조기 반환 ──────────────────────────
    if any(g in user_query.lower() for g in GREETINGS):
        greeting = "반갑구나! 궁금한 게 있으면 무엇이든 물어보렴."
        if on_token:
            for ch in greeting:
                on_token(ch)
        history = chat_5_add_history(history, user_query, greeting)
        return history, [], None, greeting

    # ── 히스토리 준비 ──────────────────────────────────────
    history_text  = ""
    prev_answer   = ""
    last_fragment = ""

    if use_history and history:
        prev_answer = history[-1]["content"]
        if _is_corrupt_response(prev_answer):
            print("⚠️  이전 응답 오염 감지 → 히스토리 참고 생략")
            prev_answer = ""
        else:
            recent_history = history[-(max_history * 2):]
            history_text   = _build_history_text(recent_history)
            last_fragment  = utils_get_last_fragment(prev_answer)
            if last_fragment:
                print(f"✂️  마지막 문장: '{last_fragment}'")

    if use_history and history_text:
        print("\n🔎 질문 분석 중...")

        analyze_query = (
            f"[현재 질문]\n{user_query}\n\n"
            f"[이전 히스토리]\n{history_text}\n\n"
            f"현재 질문을 바탕으로 사용자의 질문을 한 줄로 요약해줘.\n"
            f"만약 질문이 아니라 이전 AI 응답에 대한 대답이거나 심화된 질문이라면, "
            f"이전 히스토리를 참고해서 요약해줘."
        )

        analyze_prompt = utils_build_prompt(
            query=analyze_query,
            context="",
            history=[],
            system_prompt="당신은 질문을 분석하는 AI입니다. 한국어로 간결하게 답하세요.",
            tokenizer=tokenizer,
            max_history_tokens=max_history_tokens,
        )

        analyze_response, _ = chat_4_stream_response(
            prompt=analyze_prompt,
            pipe=pipe,
            max_new_tokens=max_new_tokens_analyze,
            character_name="",
            on_token=on_token,
        )
        print()

        analyzed_topic = analyze_response.strip() if analyze_response.strip() else user_query
        print(f"📌 분석된 주제: {analyzed_topic[:60]}")
        base_query = f"{user_query} {analyzed_topic}"
    else:
        base_query = user_query
        if use_history:
            print("ℹ️  히스토리 없음 → user_query로 검색")

    # ── 쿼리 확장 ────────────────────────────────────────
    print("\n🔎 쿼리 확장 중...")
    search_query = _expand_query(base_query, pipe, tokenizer, max_history_tokens)
    print(f"🔍 최종 검색 쿼리: '{search_query[:80]}'")

    # ── 유사도 검색 ────────────────────────────────────────
    context, retrieved_docs = utils_retrieve_context(
        search_query,
        retriever,
        chroma_dir=chroma_dir,
    )

    print(f"검색된 청크 수: {len(retrieved_docs)}")
    for i, doc in enumerate(retrieved_docs, 1):
        print(f"  └ 청크{i} (p.{doc.metadata.get('page', '?')}): {doc.page_content[:60]}...")

    # ── 관련 자료 없을 때 조기 반환 ──────────────────────
    if not context:
        print("  ℹ️  관련 자료 없음 → 모른다고 답변")
        no_context_response = "이 부분은 잘 모르겠구나. 선생님에게 물어보는 게 좋겠구나."

        if on_token:
            for ch in no_context_response:
                on_token(ch)

        history = chat_5_add_history(history, user_query, no_context_response)

        print("-" * 60)
        print(f"📝 누적 히스토리: {len(history) // 2}턴 (관련 자료 없음)")
        print("=" * 60)
        return history, [], None, no_context_response

    # ── 2단계: 최종 답변 생성 ─────────────────────────────
    history_section = (
        f"[이전 히스토리]\n{history_text}\n\n"
        if history_text else ""
    )
    last_fragment_section = (
        f"[마지막 문장]\n{last_fragment}\n\n"
        if last_fragment else ""
    )

    final_query = (
        f"[현재 질문]\n{user_query}\n\n"
        f"{history_section}"
        f"{last_fragment_section}"
    )

    final_prompt = utils_build_prompt(
        query=final_query,
        context=context,
        history=[],
        system_prompt=system_prompt,
        tokenizer=tokenizer,
        max_history_tokens=max_history_tokens,
    )

    print("\n💬 답변:")
    full_response, elapsed = chat_4_stream_response(
        prompt=final_prompt,
        pipe=pipe,
        max_new_tokens=max_new_tokens,
        character_name=character_name,
        on_token=on_token,
        presence_penalty=1.5,
    )

    print(f"\n\n⏱️  생성 시간: {elapsed:.2f}초 | 답변 길이: {len(full_response)}자")

    ref_span     = None
    answer_clean = full_response
    ref_match    = re.search(r"\[REF:([^|]*)\|([^\]]*)\]", full_response, re.DOTALL)
    if ref_match:
        ref_span = {
            "first_sentence": ref_match.group(1).strip(),
            "last_sentence":  ref_match.group(2).strip(),
        }
        answer_clean  = re.sub(r"\n?\[REF:.+?\|.+?\]\s*$", "", full_response, flags=re.DOTALL).rstrip()
        full_response = answer_clean

    if _is_corrupt_response(full_response):
        print("⚠️  오염 응답 감지 → 히스토리 저장 생략")
        print("-" * 60)
        print(f"📝 누적 히스토리: {len(history) // 2}턴 (오염으로 인해 이번 턴 미저장)")
        print("=" * 60)
        return history, retrieved_docs, None, full_response

    history = chat_5_add_history(
        history=history,
        user_query=user_query,
        assistant_response=full_response,
    )

    print("-" * 60)
    print(f"📝 누적 히스토리: {len(history) // 2}턴 | 히스토리 모드: {use_history}")
    print("=" * 60)

    return history, retrieved_docs, ref_span, answer_clean