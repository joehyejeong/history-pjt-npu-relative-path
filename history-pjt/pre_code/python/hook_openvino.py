# hook_openvino.py (python/ 폴더에 생성)
import os
import sys

if hasattr(sys, '_MEIPASS'):
    # openvino/libs 경로를 DLL 검색 경로에 강제 추가
    libs_path = os.path.join(sys._MEIPASS, 'openvino', 'libs')
    if os.path.isdir(libs_path):
        os.add_dll_directory(os.path.abspath(libs_path))
    
    genai_path = os.path.join(sys._MEIPASS, 'openvino_genai')
    if os.path.isdir(genai_path):
        os.add_dll_directory(os.path.abspath(genai_path))