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
    embeddings_model=None,
    chroma_dir: str = "",
) -> dict:

    send_message("info", "[RAG 체인] 구성 시작 (Retriever + LLM + 프롬프트 + 토크나이저)")
    print("RAG 체인 구성 중...")

    # ── LLM 토크나이저 로드 (Kanana용 chat_template 지원) ──
    from functions.is_packaged_mode import get_llm_model_path
    llm_model_path = get_llm_model_path()

    send_message("info", f"[RAG 체인] LLM 토크나이저 로드 중... ({llm_model_path})")
    try:
        tokenizer = AutoTokenizer.from_pretrained(llm_model_path)
        send_message("info", "[RAG 체인] LLM 토크나이저 로드 완료")
    except Exception as e:
        send_message("info", f"[RAG 체인] LLM 토크나이저 실패 → 임베딩 토크나이저 사용: {e}")
        tokenizer = AutoTokenizer.from_pretrained(tokenizer_name)

    rag_chain = {
        "retriever":          retriever,
        "pipe":               pipe,
        "system_prompt":      system_prompt,
        "tokenizer":          tokenizer,
        "max_history_tokens": max_history_tokens,
        "character_name":     character_name,
        "embeddings_model":   embeddings_model,
        "chroma_dir":         chroma_dir,
    }

    send_message("info", "[RAG 체인] 구성 완료")
    print("✅ RAG 체인 구성 완료!")
    return rag_chain