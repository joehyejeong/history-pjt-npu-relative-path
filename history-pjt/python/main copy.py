# main.py
# History Interview Bridge
# 앱 시작 시 NPU 모델을 백그라운드에서 미리 로드하고, 채팅 페이지 진입 시에는 Chroma/프롬프트만 로드.

import sys
import os
import threading
from functions.is_packaged_mode import is_packaged_mode
from functions.send_message import send_message
from functions.listen_for_commands import listen_for_commands


def _preload_llm(bridge):
    """백그라운드에서 NPU LLM 로드 후 bridge.pipe에 저장. 앱 시작 직후 한 번만 호출."""
    send_message("info", "_preload_llm 스레드 시작됨")  # 추가
    try:
        from functions.start_load_llm import start_load_llm
        from chat import MODEL_PATH, MAX_PROMPT_LEN
        pipe = start_load_llm(model_path=MODEL_PATH, max_prompt_len=MAX_PROMPT_LEN)
        bridge.pipe = pipe
        send_message("info", "LLM preload complete (NPU ready)")
    except Exception as e:
        send_message("error", f"LLM preload failed: {e}")
        bridge.pipe = None


class HistoryBridge:
    """History Interview Bridge 클래스"""

    def __init__(self):
        """브리지 초기화"""
        # 현재 디렉토리 설정
        os.chdir(os.path.dirname(os.path.realpath(__file__)))

        # 빌드 모드 확인
        if is_packaged_mode():
            send_message("info", "Running in packaged mode (PyInstaller)")
        else:
            send_message("info", "Running in development mode")

        # 상태 초기화
        self.running = True  # 앱 실행 상태
        self.pipe = None  # 앱 시작 시 백그라운드에서 로드한 NPU LLM (있으면 채팅 진입 시 재사용)
        self.rag_chain = None  # RAG 파이프라인
        self.character_name = None  # 현재 캐릭터
        self.conversation_history = []  # 대화 히스토리 (chat_m_query용)

        # env 파일 로드
        try:
            from dotenv import load_dotenv
            load_dotenv()
            send_message("info", ".env file loaded successfully")
        except Exception as e:
            send_message("warning", f"Could not load .env file: {e}")

        send_message("info", "Program initialization completed")

    def run(self):
        """브리지 실행"""
        send_message("ready", "Python bridge is ready")
        # 앱 시작 직후 백그라운드에서 NPU 모델 로드 (채팅 페이지 진입 시 대기 없이 Chroma/프롬프트만 로드)
        t = threading.Thread(target=_preload_llm, args=(self,), daemon=True)
        t.start()
        print("[ChatFlow-05] main: listen_for_commands 시작", flush=True)
        # 명령 수신 시작
        listen_for_commands(self)
        
        send_message("info", "Python bridge shutting down...")


if __name__ == "__main__":
    try:
        bridge = HistoryBridge()
        bridge.run()
    except KeyboardInterrupt:
        send_message("info", "Interrupted by user")
    except Exception as e:
        send_message("error", f"Fatal error: {e}")
        import traceback
        send_message("error", traceback.format_exc())
    finally:
        sys.exit(0)
