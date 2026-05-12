# main.py — FastAPI 진입점 (History Interview)
# 앱 시작 시 NPU 모델 백그라운드 로드, /health 로 준비 상태 제공

import sys
import os
import json
import ctypes
import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


# 작업 디렉터리를 스크립트 기준으로 설정
_SCRIPT_DIR = os.path.dirname(os.path.realpath(__file__))
os.chdir(_SCRIPT_DIR)
if _SCRIPT_DIR not in sys.path:
    sys.path.insert(0, _SCRIPT_DIR)

from state import state


def _setup_openvino_env():
    """OV_CACHE_DIR 환경변수 + DLL 경로 설정 (OpenVINO import 전 호출)."""
    try:
        from functions.is_packaged_mode import get_openvino_cache_dir
        os.environ["OV_CACHE_DIR"] = get_openvino_cache_dir()
    except Exception:
        pass

    if hasattr(sys, "_MEIPASS"):
        libs_path = os.path.join(sys._MEIPASS, "openvino", "libs")
        if os.path.isdir(libs_path):
            os.add_dll_directory(os.path.abspath(libs_path))
        genai_path = os.path.join(sys._MEIPASS, "openvino_genai")
        if os.path.isdir(genai_path):
            os.add_dll_directory(os.path.abspath(genai_path))

    try:
        import openvino_genai  # noqa  # DLL 충돌 방지용 메인 스레드 import
    except Exception:
        pass


def _preload_embeddings():
    try:
        from functions.chat_1_load_vector_db import warm_embedding_model_cache
        warm_embedding_model_cache()
        state["embedding_ready"] = True
    except Exception:
        state["embedding_ready"] = False


def _preload_llm():
    try:
        from functions.is_packaged_mode import get_llm_model_path
        MODEL_PATH = get_llm_model_path()
        MAX_PROMPT_LEN = 3072
        if not MODEL_PATH or not os.path.isdir(MODEL_PATH):
            state["pipe"] = None
            return
        from functions.start_load_llm import start_load_llm
        pipe = start_load_llm(model_path=MODEL_PATH, max_prompt_len=MAX_PROMPT_LEN)
        state["pipe"] = pipe
        state["npu_ready"] = True
    except Exception:
        state["pipe"] = None
        state["npu_ready"] = False


def _get_metadata_path() -> str | None:
    """Electron DATA_ROOT 기준 metadata.json 경로 탐색."""
    data_root = os.environ.get("HISTORY_DATA_ROOT")
    if data_root:
        p = os.path.join(data_root, "metadata.json")
        if os.path.isfile(p):
            return p

    candidates = [
        os.path.join(_SCRIPT_DIR, "..", "data", "metadata.json"),
        os.path.join(_SCRIPT_DIR, "data", "metadata.json"),
    ]
    for p in candidates:
        norm = os.path.normpath(p)
        if os.path.isfile(norm):
            return norm

    return None


def _preload_chroma():
    """서버 시작 시 metadata.json의 embedded 캐릭터 전체를 ChromaDB 캐시에 올림."""
    try:
        from functions.chat_1_load_vector_db import chat_1_load_vector_db
        from functions.is_packaged_mode import get_embedding_model_path, resolve_embedding_device

        metadata_path = _get_metadata_path()
        if not metadata_path:
            state["chroma_ready"] = True
            return

        with open(metadata_path, "r", encoding="utf-8") as f:
            metadata = json.load(f)

        characters = metadata.get("characters", [])
        if not characters:
            state["chroma_ready"] = True
            return

        embedding_model = get_embedding_model_path()
        device = resolve_embedding_device()

        for char in characters:
            char_id = char.get("id")
            chroma_path = char.get("chroma_path")
            embedded = char.get("embedded", False)

            if not char_id or not chroma_path:
                continue
            if not embedded:
                continue
            if not os.path.isdir(chroma_path):
                continue

            try:
                chat_1_load_vector_db(
                    character_id=char_id,
                    chroma_base_dir=chroma_path,
                    embedding_model_name=embedding_model,
                    chroma_persist_directory=chroma_path,
                    collection_name=char_id,
                    device=device,
                )
            except Exception:
                pass

        state["chroma_ready"] = True
    except Exception:
        state["chroma_ready"] = False


def _run_warm_cache_only():
    """
    --warm-cache-only 모드:
    NPU 모델 + 임베딩을 로드해 캐시를 생성한 뒤 종료.
    """
    print("=" * 50)
    print("[캐시 사전 생성 모드]")
    print("NPU 모델과 임베딩 모델을 로드합니다.")
    print("처음 실행 시 5~15분 소요될 수 있습니다.")
    print("=" * 50)

    _setup_openvino_env()

    emb_thread = threading.Thread(target=_preload_embeddings, daemon=False)
    emb_thread.start()

    print("\n[1/2] NPU 모델 로딩 중...")
    _preload_llm()
    if state["npu_ready"]:
        print("[1/2] NPU 모델 로딩 완료 ✓")
    else:
        print("[1/2] NPU 모델 로딩 실패 — 모델 경로를 확인하세요.")

    print("[2/2] 임베딩 모델 로딩 중...")
    emb_thread.join()
    if state.get("embedding_ready"):
        print("[2/2] 임베딩 모델 로딩 완료 ✓")
    else:
        print("[2/2] 임베딩 모델 로딩 실패 — 경로를 확인하세요.")

    print("\n" + "=" * 50)
    if state["npu_ready"] and state.get("embedding_ready"):
        print("캐시 생성 완료! 이제 앱 첫 실행도 빠릅니다.")
    else:
        print("일부 캐시 생성에 실패했습니다. 위 메시지를 확인하세요.")
    print("=" * 50)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        from dotenv import load_dotenv
        load_dotenv()
    except Exception:
        pass

    _setup_openvino_env()

    # ── 디버그: ov.Core() 상세 에러 출력 ──────────────────────────
    try:
        import openvino as ov
        _core = ov.Core()
        print(f"[NPU] Core(메인 스레드) OK — devices={_core.available_devices}", flush=True)
    except Exception as e:
        import traceback
        print(f"[NPU] Core 실패 타입: {type(e)}", flush=True)
        print(f"[NPU] Core 실패 메시지: {repr(e)}", flush=True)
        print(f"[NPU] Core 실패 args: {e.args}", flush=True)
        print(f"[NPU] LastError: {ctypes.GetLastError()}", flush=True)
        traceback.print_exc()
    # ──────────────────────────────────────────────────────────────

    threading.Thread(target=_preload_llm, daemon=True).start()
    threading.Thread(target=_preload_embeddings, daemon=True).start()
    threading.Thread(target=_preload_chroma, daemon=True).start()

    yield


app = FastAPI(title="History Interview API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
)

from api.ai import router as ai_router
from api.chat import router as chat_router
from api.interview import router as interview_router
from api.admin import router as admin_router
from api.superbuilder_chat import router as superbuilder_router
from api.performance import router as performance_router

app.include_router(ai_router, prefix="/api/ai")
app.include_router(chat_router)
app.include_router(interview_router, prefix="/api/interview")
app.include_router(admin_router, prefix="/api/admin")
app.include_router(superbuilder_router)
app.include_router(performance_router, prefix="/api")


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "npu_ready": state["npu_ready"],
        "embedding_ready": state.get("embedding_ready", False),
        "chroma_ready": state.get("chroma_ready", False),
    }


if __name__ == "__main__":
    if "--warm-cache-only" in sys.argv:
        _run_warm_cache_only()
    else:
        import uvicorn
        uvicorn.run(app, host="127.0.0.1", port=8000)