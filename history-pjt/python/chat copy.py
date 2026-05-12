# ============================================================
# chat.py
# RAG 파이프라인: ChromaDB Retriever + 대화 히스토리 + NPU LLM
# ============================================================
# 필요 패키지 설치:
#   pip install langchain langchain-community langchain-huggingface
#   pip install langchain-chroma chromadb
#   pip install sentence-transformers transformers
#   pip install openvino-genai

import sys
import os
import re

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "functions"))

from start_load_llm                import start_load_llm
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
MODEL_PATH             = os.environ.get("HISTORY_LLM_MODEL_PATH") or ""
CHROMA_BASE_DIR        = os.path.join(BASE_DIR, "chromadb")
PROMPT_PATH            = os.path.join(BASE_DIR, "prompt.txt")
EMBEDDING_MODEL        = "BAAI/bge-m3"
CHARACTER_ID           = "vector_test"
CHARACTER_NAME         = "세종대왕"
MAX_NEW_TOKENS         = 1000
MAX_NEW_TOKENS_ANALYZE = 100
MAX_HISTORY            = 1
MAX_PROMPT_LEN         = 2048

# Electron 브리지용: 캐릭터 이름 -> (chroma 디렉터리명 = persist_directory 하위 폴더, character prompt 파일명)
# ChromaDB 실제 경로: chroma_base_dir / chroma_id → 예) chromadb/vector_test (vector.py에서 저장한 위치)
CHARACTER_MAP = {
    "세종대왕": ("vector_test", "character_king.txt"),
    "장영실":   ("2", "character_male.txt"),
    "신사임당": ("3", "character_female.txt"),
    "이순신":   ("4", "character_male.txt"),
    "이황":     ("5", "character_male.txt"),
    "논개":     ("6", "character_female.txt"),
}


def init_rag_chain_for_bridge(character_name, pipe=None):
    """
    Electron 브리지용: 캐릭터 이름으로 RAG 체인을 구성해 rag_chain(dict)을 반환합니다.
    pipe가 있으면 NPU 재로드 없이 사용하고, 없으면 start_load_llm()으로 로드합니다.
    """
    try:
        if not MODEL_PATH:
            raise RuntimeError("HISTORY_LLM_MODEL_PATH 환경변수가 설정되지 않았습니다.")
        character_id, _ = CHARACTER_MAP.get(character_name, ("vector_test", "character_king.txt"))

        if pipe is None:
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
            character_name=character_name,
        )
        return rag_chain
    except Exception:
        return None


def _parse_h_idx(query: str) -> tuple:
    """
    입력에서 [h-N] 파싱 후 (h_idx, 나머지 쿼리) 반환.
    예) "[h-2] 더 알려줘" → (2, "더 알려줘")
    """
    match = re.search(r'\[h-(\d+)\]', query)
    if match:
        h_idx     = int(match.group(1))
        remaining = re.sub(r'\[h-\d+\]\s*', '', query).strip()
        return h_idx, remaining
    return None, query


def run_chat(character_id: str = CHARACTER_ID):
    """
    RAG 챗봇 전체 파이프라인을 실행합니다.

    Args:
        character_id (str): 페이지(캐릭터)에 부여된 고유 ID
    """
    # 1. LLM 로드
    pipe = start_load_llm(model_path=MODEL_PATH, max_prompt_len=MAX_PROMPT_LEN)

    # 2. ChromaDB 로드 + Retriever 구성
    vectorstore, retriever = chat_1_load_vector_db(
        character_id=character_id,
        chroma_base_dir=CHROMA_BASE_DIR,
        embedding_model_name=EMBEDDING_MODEL,
    )

    # 3. 프롬프트 로드
    system_prompt = chat_2_load_prompt(PROMPT_PATH)

    # 4. RAG 체인 구성
    rag_chain = chat_3_build_rag_chain(
        retriever=retriever,
        pipe=pipe,
        system_prompt=system_prompt,
        tokenizer_name=EMBEDDING_MODEL,
        max_history_tokens=300,
        character_name=CHARACTER_NAME,
    )

    # 5. 대화 루프
    conversation_history: list = []

    print("=" * 60)
    print("RAG 챗봇 시작 (종료: 'exit' 또는 'quit')")
    print("💡 질문                 : 건축사 사무소가 뭐야?")
    print("💡 [h-N] 질문           : [h-2] 그거 더 자세히 알려줘")
    print("💡 h-index              : 히스토리 목록 보기")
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

        # h-index: 히스토리 목록 출력
        if query.lower() == "h-index":
            chat_m_print_history_index(conversation_history)
            continue

        # [h-N] 파싱
        h_idx, user_query = _parse_h_idx(query)

        if h_idx is not None:
            target = chat_m_get_history_by_index(conversation_history, h_idx)
            if target is None:
                print(f"⚠️  [{h_idx}]번 히스토리가 없습니다. 'h-index'로 목록을 확인하세요.")
                continue
            # 지정한 히스토리의 answer를 기준으로 분석하도록
            # 전체 누적 히스토리 뒤에 해당 턴을 임시로 붙여서 전달
            temp_history = conversation_history + [
                {"role": "user",      "content": target[0]},
                {"role": "assistant", "content": target[1]},
            ]
        else:
            temp_history = conversation_history

        conversation_history = chat_m_query(
            user_query=user_query,
            history=temp_history,
            rag_chain=rag_chain,
            max_new_tokens=MAX_NEW_TOKENS,
            max_new_tokens_analyze=MAX_NEW_TOKENS_ANALYZE,
            max_history=MAX_HISTORY,
        )


if __name__ == "__main__":
    run_chat()