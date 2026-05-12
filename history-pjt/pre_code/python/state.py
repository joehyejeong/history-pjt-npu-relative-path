# 전역 상태 (FastAPI + 라우터 공유)
# NPU/모델, RAG 체인, 대화 히스토리

state = {
    "npu_ready": False,
    "embedding_ready": False,
    "chroma_ready": False,        # 서버 시작 시 ChromaDB 워밍업 완료 여부
    "pipe": None,
    "rag_chain": None,
    "character_name": None,
    "conversation_history": [],
    "last_retrieved_docs": [],  # k=3 참고자료 (페이지 내용), /ws/chat done 시 클라이언트로 전달
}