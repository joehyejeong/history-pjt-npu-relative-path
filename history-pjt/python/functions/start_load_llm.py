# ============================================================
# start_load_llm.py
# 로컬 AI 모델(NPU LLM)을 로드하여 반환
# ============================================================

import os
import time
import openvino_genai as ov_genai
try:
    from .send_message import send_message
except ImportError:
    from functions.send_message import send_message


def start_load_llm(
    model_path: str,
    device: str = "NPU",
    max_prompt_len: int = 3072,
) -> ov_genai.LLMPipeline:
    import openvino as ov
    try:
        core = ov.Core()
    except Exception as e:
        print(f"[NPU] OpenVINO Core 초기화 실패: {type(e).__name__}: {e!s}", flush=True)
        if not str(e).strip():
            print(f"[NPU] (메시지 없음 repr={e!r})", flush=True)
        raise
    send_message("info", f"사용 가능한 디바이스: {core.available_devices}")
    send_message("info", f"로딩 디바이스: {device}")

    # ↓↓↓ 추가된 부분 ↓↓↓
    cache_dir = os.path.join(os.path.expanduser("~"), ".history_explorers", "ov_cache") #앱 업데이트 시 캐시 보존
    os.makedirs(cache_dir, exist_ok=True)
    send_message("info", f"캐시 경로: {cache_dir}")
    # ↑↑↑ 추가된 부분 ↑↑↑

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