import subprocess
import psutil
import os
import sys
from fastapi import APIRouter, UploadFile, File
from dotenv import load_dotenv

load_dotenv()

router = APIRouter()

def get_npu_usage():
    try:
        # Windows: PowerShell 출력이 CP949/OEM일 수 있음. text=True만 쓰면 UTF-8로만 디코딩되어
        # 한글 환경에서 UnicodeDecodeError(_readerthread)가 날 수 있음.
        ps_enc = "cp949" if sys.platform == "win32" else "utf-8"
        result = subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                '(Get-Counter "\\GPU Engine(*)\\Utilization Percentage" -SampleInterval 1 -MaxSamples 1).CounterSamples | Where-Object {$_.InstanceName -like "*0x00010*" -and $_.InstanceName -notlike "*0x0000ff*" -and $_.InstanceName -notlike "*0x00010365*"} | Measure-Object -Property CookedValue -Sum | Select-Object -ExpandProperty Sum',
            ],
            capture_output=True,
            text=True,
            encoding=ps_enc,
            errors="replace",
            timeout=8,
        )
        val = (result.stdout or "").strip()
        return round(float(val), 1) if val else 0.0
    except Exception as e:
        print(f"NPU error: {e}")
        return None

@router.post("/performance/update")
async def update_performance(data: dict):
    from state import state
    state["last_response_time"] = data.get("response_time")
    state["last_token_speed"] = data.get("token_speed")
    state["last_answer"] = data.get("last_answer")  # ← 추가
    return {"ok": True}

@router.post("/api/performance/score")
async def score_document(file: UploadFile = File(...)):
    import pymupdf4llm
    import asyncio

    content = await file.read()
    with tempfile.NamedTemporaryFile(delete=False, suffix='.pdf') as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        # PDF 텍스트 추출
        text = pymupdf4llm.to_markdown(tmp_path)[:2000]

        def run_score():
            stub = get_stub()
            session_id = chat.init_chat_session(stub)
            prompt = f"다음 문서를 역사적 정확도 기준으로 0~100점 평가해주세요:\n\n{text}"
            response_iterator = chat.set_chat_request(stub, prompt, session_id)
            response = chat.get_chat_response(response_iterator)
            chat.remove_session(stub, session_id)
            return response

        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(None, run_score)
        return {"score": response}

    finally:
        try:
            os.unlink(tmp_path)
        except:
            pass


@router.get("/performance")
async def get_performance():
    cpu_percent = psutil.cpu_percent(interval=0.5)
    npu_percent = get_npu_usage()

    from state import state
    npu_ready = state.get("npu_ready", False)
    device = "NPU" if npu_ready else "CPU"
    response_time = state.get("last_response_time", None)
    token_speed = state.get("last_token_speed", None)

    return {
        "cpu_percent": cpu_percent,
        "npu_percent": npu_percent,
        "device": device,
        "response_time": response_time,
        "token_speed": token_speed,
    }