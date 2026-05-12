import sys
import os


def is_packaged_mode():
    return getattr(sys, 'frozen', False)


def get_model_root():
    if not is_packaged_mode():
        return None
    exe_dir = os.path.dirname(sys.executable)
    return os.path.join(exe_dir, 'models')


def get_llm_model_path():
    env_path = os.environ.get("HISTORY_LLM_MODEL_PATH")
    if env_path:
        env_path = os.path.expandvars(os.path.expanduser(env_path))
        if os.path.isdir(env_path):
            return env_path

    if is_packaged_mode():
        # exe 옆 models/ 우선, 없으면 _internal/models/ 폴백
        exe_dir = os.path.dirname(sys.executable)
        primary = os.path.join(exe_dir, 'models', 'Qwen3-8B-int4')
        fallback = os.path.join(sys._MEIPASS, 'models', 'Qwen3-8B-int4')
        return primary if os.path.isdir(primary) else fallback
    # 개발 모드: 모델 경로는 환경변수로 지정 (로컬 개발환경마다 위치가 다름)
    # 예) setx HISTORY_LLM_MODEL_PATH "D:\models\Qwen3-8B-int4"
    raise RuntimeError(
        "개발 모드에서 LLM 모델 경로가 설정되지 않았습니다. "
        "환경변수 HISTORY_LLM_MODEL_PATH 를 모델 폴더(예: Qwen3-8B-int4)로 지정하세요."
    )


def get_embedding_model_path():
    env_path = os.environ.get("HISTORY_EMBEDDING_MODEL_PATH")
    if env_path:
        env_path = os.path.expandvars(os.path.expanduser(env_path))
        # 임베딩 모델은 HF 리포지토리 문자열도 올 수 있어서, 폴더면 그대로 쓰고 아니면 문자열 반환
        if os.path.isdir(env_path):
            return env_path
        if env_path.strip():
            return env_path.strip()

    if is_packaged_mode():
        exe_dir = os.path.dirname(sys.executable)
        primary = os.path.join(exe_dir, 'models', 'bge-m3')
        fallback = os.path.join(sys._MEIPASS, 'models', 'bge-m3')
        return primary if os.path.isdir(primary) else fallback
    return "BAAI/bge-m3"