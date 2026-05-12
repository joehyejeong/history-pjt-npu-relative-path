# start_program.py
# Python 실행파일 실행시키기
# load_llm() 호출하고, llm 모델 객체를 bridge_instance.llm에 저장 -> build_rag_chain()에서 llm을 가져오기 위해 

import sys
import os
from functions.is_packaged_mode import is_packaged_mode
from functions.send_message import send_message


class ProgramInitializer:
    """프로그램 초기화 클래스"""

    def __init__(self):
        """브리지 초기화"""
        # 현재 디렉토리 설정
        os.chdir(os.path.dirname(os.path.realpath(__file__)))

        # 빌드 모드 확인
        if is_packaged_mode():
            send_message("info", "Running in packaged mode (PyInstaller)")
        else:
            send_message("info", "Running in development mode")

        # env 파일 로드
        try:
            from dotenv import load_dotenv
            load_dotenv()
            send_message("info", ".env file loaded successfully")
        except Exception as e:
            send_message("warning", f"Could not load .env file: {e}")

        send_message("info", "Program initialization completed")
