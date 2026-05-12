import sys
import os


def is_packaged_mode():
    return getattr(sys, 'frozen', False)

def _expand(p: str) -> str:
    return os.path.expandvars(os.path.expanduser(p))


def get_hf_cache_folder() -> str:
    """
    HuggingFace 캐시 폴더.
    개발 모드에서는 models/models 아래로 유도하고, 배포 모드는 기본값 사용.
    """
    override = (
        os.environ.get("HISTORY_HF_CACHE_FOLDER")
        or os.environ.get("HUGGINGFACE_HUB_CACHE")
        or os.environ.get("TRANSFORMERS_CACHE")
        or os.environ.get("HF_HOME")
    )
    if override:
        return _expand(override)
    home = os.path.expanduser("~")
    # 기본: Desktop/models/models/hf_cache
    return os.path.join(home, "Desktop", "models", "models", "hf_cache")


def _looks_like_hf_model_dir(p: str) -> bool:
    """
    로컬 HF 모델 디렉터리로 보이는지 최소 조건 체크.
    (손상된/다른 포맷의 pytorch_model.bin 같은 경우를 early fail하기 위함)
    """
    if not p or not os.path.isdir(p):
        return False
    cfg = os.path.join(p, "config.json")
    if not os.path.isfile(cfg):
        return False
    # safetensors 또는 pytorch_model.bin 중 하나는 있어야 함
    st = os.path.join(p, "model.safetensors")
    binp = os.path.join(p, "pytorch_model.bin")
    return os.path.isfile(st) or os.path.isfile(binp)


def get_model_root():
    if not is_packaged_mode():
        return None
    exe_dir = os.path.dirname(sys.executable)
    return os.path.join(exe_dir, 'models')


def get_llm_model_path():
    if is_packaged_mode():
        exe_dir = os.path.dirname(sys.executable)
        primary = os.path.join(exe_dir, 'models', 'Kanana-2.1B-int4')
        fallback = os.path.join(sys._MEIPASS, 'models', 'Kanana-2.1B-int4')
        return primary if os.path.isdir(primary) else fallback
    override = os.environ.get("QWEN_MODEL_PATH") or os.environ.get("HISTORY_LLM_MODEL_PATH")
    if override:
        return os.path.expandvars(os.path.expanduser(override))
    home = os.path.expanduser("~")
    rel = ("models", "models", "Kanana-2.1B-int4")
    candidates = (
        os.path.join(home, "Desktop", *rel),
        os.path.join(home, "OneDrive", "Desktop", *rel),
        r"C:\Users\csgmo\Desktop\models\models\Kanana-2.1B-int4",
    )
    for p in candidates:
        if os.path.isdir(p):
            return p
    return candidates[0]

    # 개발/배포 폴백: Desktop/OneDrive Desktop 후보 순으로 탐색 (성공 케이스 방식)
    home = os.path.expanduser("~")
    rel = ("models", "models", "Qwen3-8B-int4-cw-ov")
    candidates = (
        os.path.join(home, "Desktop", *rel),
        os.path.join(home, "OneDrive", "Desktop", *rel),
        r"C:\Users\csgmo\Desktop\models\models\Qwen3-8B-int4-cw-ov",
    )
    for p in candidates:
        if os.path.isdir(p):
            return p
    return candidates[0]


def get_embedding_model_path():
    if is_packaged_mode():
        exe_dir = os.path.dirname(sys.executable)
        primary = os.path.join(exe_dir, 'models', 'KURE-v1')
        fallback = os.path.join(sys._MEIPASS, 'models', 'KURE-v1')
        return primary if os.path.isdir(primary) else fallback
    override = os.environ.get("EMBEDDING_MODEL_PATH") or os.environ.get("HISTORY_EMBEDDING_MODEL_PATH")
    if override:
        return _expand(override)
    home = os.path.expanduser("~")
    rel = ("models", "models", "KURE-v1")
    candidates = (
        os.path.join(home, "Desktop", *rel),
        os.path.join(home, "OneDrive", "Desktop", *rel),
        r"C:\Users\csgmo\Desktop\models\models\KURE-v1",
    )
    for p in candidates:
        if _looks_like_hf_model_dir(p):
            return p
    return "nlpai-lab/KURE-v1"