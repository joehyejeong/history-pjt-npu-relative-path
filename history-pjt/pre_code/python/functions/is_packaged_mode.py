import sys
import os


def get_openvino_cache_dir() -> str:
    """OpenVINO 컴파일/NPU 캐시 디렉터리 (앱 업데이트 후에도 유지)."""
    d = os.path.join(os.path.expanduser("~"), ".history_explorers", "ov_cache")
    os.makedirs(d, exist_ok=True)
    return d


def is_packaged_mode():
    return getattr(sys, 'frozen', False)


def get_model_root():
    if not is_packaged_mode():
        return None
    exe_dir = os.path.dirname(sys.executable)
    return os.path.join(exe_dir, 'models')


def get_llm_model_path():
    if is_packaged_mode():
        # exe 옆 models/ 우선, 없으면 _internal/models/ 폴백
        exe_dir = os.path.dirname(sys.executable)
        primary = os.path.join(exe_dir, 'models', 'Qwen3-8B-int4')
        fallback = os.path.join(sys._MEIPASS, 'models', 'Qwen3-8B-int4')
        return primary if os.path.isdir(primary) else fallback
    override = os.environ.get("QWEN_MODEL_PATH")
    if override:
        return override
    home = os.path.expanduser("~")
    rel = ("models", "models", "Qwen3-8B-int4")
    candidates = (
        os.path.join(home, "Desktop", *rel),
        os.path.join(home, "OneDrive", "Desktop", *rel),
    )
    for p in candidates:
        if os.path.isdir(p):
            return p
    return candidates[0]


def get_embedding_model_path():
    if is_packaged_mode():
        exe_dir = os.path.dirname(sys.executable)
        primary = os.path.join(exe_dir, 'models', 'bge-m3')
        fallback = os.path.join(sys._MEIPASS, 'models', 'bge-m3')
        return primary if os.path.isdir(primary) else fallback
    override = os.environ.get("EMBEDDING_MODEL_PATH")
    if override:
        return override
    home = os.path.expanduser("~")
    rel = ("models", "models", "bge-m3")
    candidates = (
        os.path.join(home, "Desktop", *rel),
        os.path.join(home, "OneDrive", "Desktop", *rel),
    )
    for p in candidates:
        if os.path.isdir(p):
            return p
    return "BAAI/bge-m3"


def resolve_embedding_device(explicit: str | None = None) -> str:
    """
    임베딩용 torch device (cpu / cuda / mps).
    explicit이 유효하면 우선. 아니면 EMBEDDING_DEVICE, 이후 CUDA/MPS 가능 시 사용.
    """
    if explicit:
        e = str(explicit).strip().lower()
        if e in ("cpu", "cuda", "mps"):
            return e
    env = os.environ.get("EMBEDDING_DEVICE", "").strip().lower()
    if env in ("cpu", "cuda", "mps"):
        return env
    try:
        import torch
        if torch.cuda.is_available():
            return "cuda"
        mps = getattr(torch.backends, "mps", None)
        if mps is not None and mps.is_available():
            return "mps"
    except Exception:
        pass
    return "cpu"


def get_embedding_batch_size() -> int:
    """임베딩 encode 배치 크기(메모리 절약). EMBEDDING_BATCH_SIZE, 기본 8."""
    raw = os.environ.get("EMBEDDING_BATCH_SIZE", "8").strip()
    try:
        return max(1, int(raw))
    except ValueError:
        return 8


def get_hf_embedding_cache_folder():
    """
    임베딩(SentenceTransformers/HF) 캐시 디렉터리.
    개발 모드: 표준 Hugging Face Hub 캐시(HF_HUB_CACHE 또는 HF_HOME/hub).
    패키지 모드: 앱 전용 캐시(기존 chat_1_load_vector_db와 동일 계열).
    """
    if is_packaged_mode():
        return os.path.join(os.path.expanduser("~"), ".history_explorers", "embedding_cache")
    hub_cache = os.environ.get("HF_HUB_CACHE")
    if hub_cache:
        return hub_cache
    hf_home = os.environ.get(
        "HF_HOME",
        os.path.join(os.path.expanduser("~"), ".cache", "huggingface"),
    )
    return os.path.join(hf_home, "hub")