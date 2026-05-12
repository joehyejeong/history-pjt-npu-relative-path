# functions/is_packaged_mode.py
# 패키징 모드 확인

import sys


def is_packaged_mode():
    """PyInstaller로 패키징된 모드인지 확인"""
    return getattr(sys, 'frozen', False)
