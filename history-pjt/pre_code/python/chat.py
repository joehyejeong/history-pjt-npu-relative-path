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
CHROMA_BASE_DIR        = os.path.join(BASE_DIR, "chromadb")
PROMPT_PATH            = os.path.join(BASE_DIR, "prompt.txt")
EMBEDDING_MODEL        = get_embedding_model_path()
CHARACTER_ID           = "vector_test"
CHARACTER_NAME         = "세종대왕"
MAX_NEW_TOKENS         = 1000
MAX_NEW_TOKENS_ANALYZE = 100
MAX_HISTORY            = 1
MAX_PROMPT_LEN         = 3072

CHARACTER_MAP = {
    "세종대왕": ("vector_test", "character_king.txt"),
    "장영실":   ("2", "character_male.txt"),
    "신사임당": ("3", "character_female.txt"),
    "이순신":   ("4", "character_male.txt"),
    "이황":     ("5", "character_male.txt"),
    "논개":     ("6", "character_female.txt"),
}


def init_rag_chain_for_bridge(character_name, character_names=None, pipe=None, chroma_path=None, collection_name=None):
    """
    Electron 브리지용: RAG 체인을 구성해 rag_chain(dict)을 반환합니다.
    chroma_path, collection_name이 있으면 어드민에서 등록한 Chroma DB를 사용하고,
    없으면 CHARACTER_MAP 기반 경로를 사용합니다.
    pipe가 있으면 NPU 재로드 없이 사용합니다.
    character_names: 1인칭(나/내가/나는)으로 변환할 이름 리스트. 없으면 [character_name] 사용.
    """
    from functions.send_message import send_message
    try:
        send_message("info", "[RAG 파이프라인] 인터뷰용 RAG 파이프라인 구축 시작")
        if pipe is None:
            send_message("info", "[RAG 파이프라인] LLM 로드 필요 → start_load_llm 호출")
            pipe = start_load_llm(model_path=MODEL_PATH, max_prompt_len=MAX_PROMPT_LEN)
        else:
            send_message("info", "[RAG 파이프라인] 기존 NPU pipe 재사용")

        send_message("info", "[RAG 파이프라인] 1단계: ChromaDB + Retriever 로드")
        if chroma_path and collection_name:
            vectorstore, retriever = chat_1_load_vector_db(
                character_id=collection_name,
                chroma_base_dir=CHROMA_BASE_DIR,
                embedding_model_name=EMBEDDING_MODEL,
                chroma_persist_directory=chroma_path,
                collection_name=collection_name,
            )
        else:
            character_id, _ = CHARACTER_MAP.get(character_name, ("vector_test", "character_king.txt"))
            vectorstore, retriever = chat_1_load_vector_db(
                character_id=character_id,
                chroma_base_dir=CHROMA_BASE_DIR,
                embedding_model_name=EMBEDDING_MODEL,
            )

        send_message("info", "[RAG 파이프라인] 2단계: 프롬프트 로드 + RAG 체인 구성")
        names_for_speech = character_names if isinstance(character_names, list) and len(character_names) else [character_name] if character_name else []
        system_prompt = chat_2_load_prompt(PROMPT_PATH)
        rag_chain = chat_3_build_rag_chain(
            retriever=retriever,
            pipe=pipe,
            system_prompt=system_prompt,
            tokenizer_name=EMBEDDING_MODEL,
            max_history_tokens=300,
            character_name=names_for_speech,
        )
        send_message("info", "[RAG 파이프라인] 구축 완료")
        return rag_chain
    except Exception as e:
        import traceback
        from functions.send_message import send_message
        send_message("error", f"init_rag_chain_for_bridge failed: {e}")
        send_message("error", traceback.format_exc())
        return None


def _parse_h_idx(query: str) -> tuple:
    match = re.search(r'\[h-(\d+)\]', query)
    if match:
        h_idx     = int(match.group(1))
        remaining = re.sub(r'\[h-\d+\]\s*', '', query).strip()
        return h_idx, remaining
    return None, query


def run_chat(character_id: str = CHARACTER_ID):
    """CLI 전용 실행 함수 (python chat.py로 직접 실행 시 사용)"""
    pipe = start_load_llm(model_path=MODEL_PATH, max_prompt_len=MAX_PROMPT_LEN)

    vectorstore, retriever = chat_1_load_vector_db(
        character_id=character_id,
        chroma_base_dir=CHROMA_BASE_DIR,
        embedding_model_name=EMBEDDING_MODEL,
    )

    system_prompt = chat_2_load_prompt(PROMPT_PATH)

    rag_chain = chat_3_build_rag_chain(
        retriever=retriever,
        pipe=pipe,
        system_prompt=system_prompt,
        tokenizer_name=EMBEDDING_MODEL,
        max_history_tokens=300,
        character_name=CHARACTER_NAME,
    )

    conversation_history: list = []

    print("=" * 60)
    print("RAG 챗봇 시작 (종료: 'exit' 또는 'quit')")
    print("💡 질문       : 한글을 왜 만들었어?")
    print("💡 [h-N] 질문 : [h-2] 그거 더 자세히 알려줘")
    print("💡 h-index    : 히스토리 목록 보기")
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
                print(f"⚠️  [{h_idx}]번 히스토리가 없습니다. 'h-index'로 목록을 확인하세요.")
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