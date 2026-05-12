# ============================================================
# start_load_llm.py
# 로컬 AI 모델(NPU LLM)을 로드하여 반환
# ============================================================

import os
import time
import openvino_genai as ov_genai
try:
    from .send_message import send_message
    from .is_packaged_mode import get_openvino_cache_dir
except ImportError:
    from functions.send_message import send_message
    from functions.is_packaged_mode import get_openvino_cache_dir


def start_load_llm(
    model_path: str,
    device: str = "NPU",
    max_prompt_len: int = 3072,
) -> ov_genai.LLMPipeline:
    import openvino as ov
    core = ov.Core()
    send_message("info", f"사용 가능한 디바이스: {core.available_devices}")
    send_message("info", f"로딩 디바이스: {device}")

    cache_dir = get_openvino_cache_dir()
    # OpenVINO Core / 플러그인이 컴파일된 그래프를 재사용하도록 동일 경로를 환경에 고정
    os.environ["OV_CACHE_DIR"] = cache_dir
    send_message("info", f"캐시 경로 (OV_CACHE_DIR / LLMPipeline): {cache_dir}")

    send_message("info", "NPU 모델 로딩 중...")
    load_start = time.time()

    pipe = ov_genai.LLMPipeline(
        model_path,
        device,
        MAX_PROMPT_LEN=max_prompt_len,
        CACHE_DIR=cache_dir,   # ← 핵심
    )

    load_time = time.time() - load_start
    send_message("info", f"모델 로딩 완료! ({load_time:.2f}초)")

    return pipe