# hook_openvino.py — PyInstaller runtime_hook (openvino import 전에 실행됨)
import os
import sys

if hasattr(sys, "_MEIPASS"):
    base = sys._MEIPASS

    def _prepend_path(*rel_parts):
        p = os.path.join(base, *rel_parts)
        if os.path.isdir(p):
            os.environ["PATH"] = os.path.abspath(p) + os.pathsep + os.environ.get("PATH", "")
            try:
                os.add_dll_directory(os.path.abspath(p))
            except (OSError, AttributeError):
                pass
            return p
        return None

    # Windows: 일부 플러그인 DLL은 add_dll_directory만으로는 부족하고 PATH 선두에 있어야 함
    _prepend_path("openvino", "libs")
    _prepend_path("openvino_genai")
    _prepend_path("openvino_tokenizers")
    _prepend_path("openvino_tokenizers", "lib")

    # 진단 로그(너무 시끄러우면 주석 처리)
    if os.environ.get("OPENVINO_LOG_LEVEL") is None:
        os.environ["OPENVINO_LOG_LEVEL"] = "INFO"

    # plugins.xml → cache.json 으로 변경 (OpenVINO 2025.x)
    px = os.path.join(base, "openvino", "libs", "cache.json")
    print(f"[OpenVINO] bundled cache.json: {os.path.isfile(px)} — {px}", flush=True)
