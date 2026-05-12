# HuggingFaceEmbeddings → SentenceTransformer 로 전달할 model_kwargs 생성 (버전 호환)
# - flat 로 low_cpu_mem_usage 를 넣으면 구버전 ST에서 TypeError 남
# - meta 텐서 이슈는 transformers 쪽에 low_cpu_mem_usage=False 를 넣어야 해서, ST가 지원할 때만
#   model_kwargs={ "model_kwargs": { "low_cpu_mem_usage": False } } 형태로 전달

import inspect


def get_langchain_embedding_model_kwargs(device: str) -> dict:
    out: dict = {"device": device}
    try:
        from sentence_transformers import SentenceTransformer

        sig = inspect.signature(SentenceTransformer.__init__)
        if "model_kwargs" not in sig.parameters:
            return out
        # 내부 dict는 AutoModel.from_pretrained 로 전달됨
        out["model_kwargs"] = {"low_cpu_mem_usage": False}
    except Exception:
        pass
    return out
