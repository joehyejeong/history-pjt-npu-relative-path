@echo off
chcp 65001 > nul
echo =============================================
echo  역사탐험대 NPU 캐시 사전 생성 도구
echo  납품 후 최초 1회만 실행하세요.
echo =============================================
echo.
echo 실행 중... (5~15분 소요될 수 있습니다)
echo 창을 닫지 마세요.
echo.

cd /d "%~dp0"

REM 주의: Electron 본체 실행 파일도 historyAI_GUI.exe 라서 이름이 같음.
REM 앱 폴더 루트에서 먼저 "같은 폴더의 exe"를 실행하면 Electron만 뜨고 --warm-cache-only 는 무시됨.
REM 반드시 resources 아래 Python 백엔드 exe 를 먼저 찾을 것.

REM 1) Electron 납품(zip 풀린 폴더): Python 백엔드만 실행
if exist "%~dp0resources\python\dist\historyAI_GUI\historyAI_GUI.exe" (
  "%~dp0resources\python\dist\historyAI_GUI\historyAI_GUI.exe" --warm-cache-only
  goto :done
)

REM 2) PyInstaller만 있는 폴더(배치와 exe 가 같은 디렉터리 — Electron 없음)
if exist "%~dp0historyAI_GUI.exe" (
  "%~dp0historyAI_GUI.exe" --warm-cache-only
  goto :done
)

echo [오류] Python 백엔드 historyAI_GUI.exe 를 찾을 수 없습니다.
echo  - Electron 앱이면: 이 배치를 앱 폴더(historyAI_GUI.exe 옆)에 두고 실행하세요.
echo  - PyInstaller만 쓰면: dist\historyAI_GUI\ 폴더에 배치를 두고 실행하세요.
pause
exit /b 1

:done
echo.
echo 완료되었습니다. 이제 창을 닫아도 됩니다.
pause
