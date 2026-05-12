# ============================================================
# chat.py
# RAG 파이프라인: ChromaDB Retriever + 대화 히스토리 + NPU LLM
# ============================================================

import sys
import os
import re

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "functions"))

from start_load_llm                import start_load_llm
from is_packaged_mode              import get_llm_model_path, get_embedding_model_path
from chat_1_load_vector_db         import chat_1_load_vector_db
from chat_2_load_prompt            import chat_2_load_prompt
from chat_3_build_rag_chain        import chat_3_build_rag_chain
from chat_6_clear_history          import chat_6_clear_history
from chat_m_query                  import chat_m_query
from chat_m_get_history_by_index   import chat_m_get_history_by_index
from chat_m_print_history_index    import chat_m_print_history_index

# ─────────────────────────────────────────
# 설정
# ─────────────────────────────────────────
BASE_DIR               = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH             = get_llm_model_path()
CHROMA_BASE_DIR        = os.path.join(BASE_DIR, "..", "data", "chromadb")
PROMPT_PATH            = os.path.join(BASE_DIR, "prompt.txt")
EMBEDDING_MODEL        = get_embedding_model_path()
CHARACTER_ID           = "vector_test"
CHARACTER_NAME         = "세종대왕"
MAX_NEW_TOKENS         = 400
MAX_NEW_TOKENS_ANALYZE = 100
MAX_HISTORY            = 1
MAX_PROMPT_LEN         = 4096

CHARACTER_MAP = {
    "세종대왕": ("vector_test", "character_king.txt"),
    "장영실":   ("2", "character_male.txt"),
    "신사임당": ("3", "character_female.txt"),
    "이순신":   ("4", "character_male.txt"),
    "이황":     ("5", "character_male.txt"),
    "논개":     ("6", "character_female.txt"),
}


def init_rag_chain_for_bridge(
    character_name,
    character_names=None,
    pipe=None,
    chroma_path=None,
    collection_name=None,
):
    from functions.send_message import send_message
    try:
        send_message("info", "[RAG 파이프라인] 인터뷰용 RAG 파이프라인 구축 시작")

        if chroma_path and collection_name:
            if not isinstance(chroma_path, str) or not chroma_path.strip():
                raise ValueError("chroma_path가 비어 있습니다.")
            if not os.path.isdir(chroma_path):
                raise FileNotFoundError(f"chroma_path 폴더가 존재하지 않습니다: {chroma_path}")
            if not isinstance(collection_name, str) or not collection_name.strip():
                raise ValueError("collection_name(character_id)이 비어 있습니다.")

        if isinstance(EMBEDDING_MODEL, str) and (os.path.sep in EMBEDDING_MODEL or EMBEDDING_MODEL.startswith("C:\\")):
            if os.path.isdir(EMBEDDING_MODEL):
                send_message("info", f"[Embedding] 로컬 모델 사용: {EMBEDDING_MODEL}")
            else:
                raise FileNotFoundError(f"임베딩 모델 폴더가 없습니다: {EMBEDDING_MODEL}")

        if pipe is None:
            send_message("info", "[RAG 파이프라인] LLM 로드 필요 → start_load_llm 호출")
            pipe = start_load_llm(model_path=MODEL_PATH, max_prompt_len=MAX_PROMPT_LEN)
        else:
            send_message("info", "[RAG 파이프라인] 기존 NPU pipe 재사용")

        send_message("info", "[RAG 파이프라인] 1단계: ChromaDB + Retriever 로드")
        if chroma_path and collection_name:
            vectorstore, retriever, embeddings_model = chat_1_load_vector_db(
                character_id=collection_name,
                chroma_base_dir=CHROMA_BASE_DIR,
                embedding_model_name=EMBEDDING_MODEL,
                chroma_persist_directory=chroma_path,
                collection_name=collection_name,
            )
        else:
            character_id, _ = CHARACTER_MAP.get(character_name, ("vector_test", "character_king.txt"))
            vectorstore, retriever, embeddings_model = chat_1_load_vector_db(
                character_id=character_id,
                chroma_base_dir=CHROMA_BASE_DIR,
                embedding_model_name=EMBEDDING_MODEL,
            )

        send_message("info", "[RAG 파이프라인] 2단계: 프롬프트 로드 + RAG 체인 구성")
        names_for_speech = (
            character_names
            if isinstance(character_names, list) and character_names
            else [character_name] if character_name else []
        )

        # ── 동적 시스템 프롬프트 구성 ─────────────────────
        character_name_str = names_for_speech[0] if names_for_speech else character_name
        system_prompt_base = chat_2_load_prompt(PROMPT_PATH)
        dynamic_prefix = (
                f"너는 {character_name_str}야.\n"
                f"반드시 반말로 아이에게 말하듯 답해. '~습니다' '~입니다' 절대 금지.\n"
                f"말투 예시: '~란다', '~구나', '~했단다', '~해보렴'\n\n"
        )
        system_prompt = dynamic_prefix + system_prompt_base

        rag_chain = chat_3_build_rag_chain(
            retriever=retriever,
            pipe=pipe,
            system_prompt=system_prompt,
            tokenizer_name=EMBEDDING_MODEL,
            max_history_tokens=300,
            character_name=names_for_speech,
            embeddings_model=embeddings_model,
            chroma_dir=chroma_path or "",
        )
        send_message("info", "[RAG 파이프라인] 구축 완료")
        return rag_chain

    except Exception as e:
        import traceback
        send_message("error", f"init_rag_chain_for_bridge failed: {e}")
        send_message("error", traceback.format_exc())
        raise


def _parse_h_idx(query: str) -> tuple:
    match = re.search(r'\[h-(\d+)\]', query)
    if match:
        h_idx     = int(match.group(1))
        remaining = re.sub(r'\[h-\d+\]\s*', '', query).strip()
        return h_idx, remaining
    return None, query


def run_chat(character_id: str = CHARACTER_ID):
    """CLI 전용 실행 함수"""
    pipe = start_load_llm(model_path=MODEL_PATH, max_prompt_len=MAX_PROMPT_LEN)

    vectorstore, retriever, embeddings_model = chat_1_load_vector_db(
        character_id=character_id,
        chroma_base_dir=CHROMA_BASE_DIR,
        embedding_model_name=EMBEDDING_MODEL,
    )

    character_name_str = CHARACTER_NAME
    system_prompt_base = chat_2_load_prompt(PROMPT_PATH)
    dynamic_prefix = (
        f"당신은 {character_name_str}입니다.\n"
        f"어른이 아이에게 설명하듯, 친근하고 따뜻하게 역사적 사실을 쉽게 풀어서 말하세요.\n\n"
    )
    system_prompt = dynamic_prefix + system_prompt_base

    rag_chain = chat_3_build_rag_chain(
        retriever=retriever,
        pipe=pipe,
        system_prompt=system_prompt,
        tokenizer_name=EMBEDDING_MODEL,
        max_history_tokens=300,
        character_name=CHARACTER_NAME,
        embeddings_model=embeddings_model,
        chroma_dir="",
    )

    conversation_history: list = []

    print("=" * 60)
    print("RAG 챗봇 시작 (종료: 'exit' 또는 'quit')")
    print("=" * 60)

    while True:
        print()
        query = input("▶ 질문: ").strip()

        if not query:
            continue
        if query.lower() in ("exit", "quit"):
            conversation_history = chat_6_clear_history(conversation_history)
            print("종료합니다.")
            break

        if query.lower() == "h-index":
            chat_m_print_history_index(conversation_history)
            continue

        h_idx, user_query = _parse_h_idx(query)

        if h_idx is not None:
            target = chat_m_get_history_by_index(conversation_history, h_idx)
            if target is None:
                print(f"⚠️  [{h_idx}]번 히스토리가 없습니다.")
                continue
            temp_history = conversation_history + [
                {"role": "user",      "content": target[0]},
                {"role": "assistant", "content": target[1]},
            ]
        else:
            temp_history = conversation_history

        conversation_history, _ = chat_m_query(
            user_query=user_query,
            history=temp_history,
            rag_chain=rag_chain,
            max_new_tokens=MAX_NEW_TOKENS,
            max_new_tokens_analyze=MAX_NEW_TOKENS_ANALYZE,
            max_history=MAX_HISTORY,
        )


if __name__ == "__main__":
    run_chat()