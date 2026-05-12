# ============================================================
# chat_3_build_rag_chain.py
# retriever + llm + prompt + tokenizer + character_name → RAG 체인 딕셔너리 구성
# ============================================================

from transformers import AutoTokenizer
from functions.send_message import send_message


def chat_3_build_rag_chain(
    retriever,
    pipe,
    system_prompt: str,
    tokenizer_name: str = "BAAI/bge-m3",
    max_history_tokens: int = 300,
    character_name: str | list = "",
) -> dict:
    """
    Retriever + LLM + Prompt + Tokenizer + character_name을 묶은 RAG 체인 딕셔너리를 구성합니다.

    Args:
        retriever: LangChain Retriever 객체 (chat_1_load_vector_db 반환값)
        pipe: LLMPipeline 객체 (start_load_llm 반환값)
        system_prompt (str): 시스템 프롬프트 문자열 (chat_2_load_prompt 반환값)
        tokenizer_name (str): 토크나이저 모델명 (기본값: BAAI/bge-m3)
        max_history_tokens (int): 히스토리 assistant 턴 최대 토큰 수 (기본값: 300)
        character_name (str | list): 1인칭으로 변환할 인물명 하나 또는 [이름, ...] 리스트 (기본값: "" → 변환 생략)

    Returns:
        dict: RAG 체인 구성 요소 딕셔너리
            {
                "retriever": retriever,
                "pipe": pipe,
                "system_prompt": system_prompt,
                "tokenizer": tokenizer,
                "max_history_tokens": max_history_tokens,
                "character_name": character_name,
            }
    """
    send_message("info", "[RAG 체인] 구성 시작 (Retriever + LLM + 프롬프트 + 토크나이저)")
    print("RAG 체인 구성 중...")

    send_message("info", f"[RAG 체인] 토크나이저 로드 중... ({tokenizer_name})")
    tokenizer = AutoTokenizer.from_pretrained(tokenizer_name)
    send_message("info", "[RAG 체인] 토크나이저 로드 완료")

    rag_chain = {
        "retriever":          retriever,
        "pipe":               pipe,
        "system_prompt":      system_prompt,
        "tokenizer":          tokenizer,
        "max_history_tokens": max_history_tokens,
        "character_name":     character_name,
    }

    send_message("info", "[RAG 체인] 구성 완료")
    print("✅ RAG 체인 구성 완료!")
    return rag_chain