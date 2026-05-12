# main_stdin_bridge.py
# (참고용) 기존 IPC stdin/stdout 브리지 — FastAPI 마이그레이션 후 제거 대상

import sys
import os
import threading
from functions.is_packaged_mode import is_packaged_mode, get_llm_model_path
from functions.send_message import send_message
from functions.listen_for_commands import listen_for_commands


def _preload_llm(bridge):
    try:
        send_message("info", "_preload_llm 스레드 시작됨")
        MODEL_PATH = get_llm_model_path()
        MAX_PROMPT_LEN = 3072
        if not MODEL_PATH or not os.path.isdir(MODEL_PATH):
            send_message("error", f"LLM 모델 경로가 없거나 폴더가 없습니다: {MODEL_PATH}")
            send_message("npu_error", "LLM 모델 폴더를 확인하세요. (번들: _MEIPASS/models/Qwen3-8B-int4-cw-ov)")
            bridge.pipe = None
            return
        send_message("info", f"모델 경로 사용: {MODEL_PATH}")
        from functions.start_load_llm import start_load_llm
        pipe = start_load_llm(model_path=MODEL_PATH, max_prompt_len=MAX_PROMPT_LEN)
        bridge.pipe = pipe
        send_message("info", "LLM preload complete (NPU ready)")
        send_message("npu_ready", "NPU 모델 로딩 완료")
    except Exception as e:
        import traceback
        send_message("error", f"_preload_llm 에러: {e}")
        send_message("error", traceback.format_exc())
        send_message("npu_error", str(e))
        bridge.pipe = None


class HistoryBridge:
    def __init__(self):
        os.chdir(os.path.dirname(os.path.realpath(__file__)))
        self.running = True
        self.pipe = None
        self.rag_chain = None
        self.character_name = None
        self.conversation_history = []
        try:
            from dotenv import load_dotenv
            load_dotenv()
        except Exception:
            pass

    def run(self):
        send_message("ready", "Python bridge is ready")
        if hasattr(sys, '_MEIPASS'):
            libs_path = os.path.join(sys._MEIPASS, 'openvino', 'libs')
            if os.path.isdir(libs_path):
                os.add_dll_directory(os.path.abspath(libs_path))
            genai_path = os.path.join(sys._MEIPASS, 'openvino_genai')
            if os.path.isdir(genai_path):
                os.add_dll_directory(os.path.abspath(genai_path))
        import openvino_genai  # noqa
        t = threading.Thread(target=_preload_llm, args=(self,), daemon=True)
        t.start()
        listen_for_commands(self)


if __name__ == "__main__":
    try:
        bridge = HistoryBridge()
        bridge.run()
    except (KeyboardInterrupt, Exception) as e:
        send_message("error", str(e))
    finally:
        sys.exit(0)
