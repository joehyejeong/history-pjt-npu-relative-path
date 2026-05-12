# FastAPI 마이그레이션 가이드

> History Explorers · IPC stdin/stdout → FastAPI + WebSocket 전환

---

## 목차

1. [전체 구조 변화](#1-전체-구조-변화)
2. [파일별 처리 방향](#2-파일별-처리-방향)
3. [Python FastAPI 폴더 구조](#3-python--fastapi-폴더-구조)
4. [코드 변경 상세 — Python](#4-코드-변경-상세--python)
5. [코드 변경 상세 — Electron](#5-코드-변경-상세--electron)
6. [React 호출 방식 변경](#6-react-호출-방식-변경)
7. [PyInstaller spec — hiddenimports 추가](#7-pyinstaller-spec--hiddenimports-추가)
8. [마이그레이션 순서](#8-마이그레이션-순서)
9. [주의사항](#9-주의사항)

---

## 1. 전체 구조 변화

**현재 (IPC stdin/stdout)**
```
React  →  IPC  →  main.js  →  python-process.cjs (stdin/stdout)
                                  └→ JSON 라인 파싱 (python-stdout.cjs)
                                  └→ 각 이벤트별 webContents.send()
```

**변경 후 (FastAPI + WebSocket)**
```
React  →  fetch / WebSocket  →  127.0.0.1:8000 (FastAPI)
main.js  →  spawn(python exe)  →  /health 폴링으로 준비 감지
Electron IPC  →  파일 CRUD / 윈도우 제어만 담당
```

---

## 2. 파일별 처리 방향

### 삭제 / 대폭 간소화

| 파일 | 현재 역할 | 변경 방향 |
|------|----------|----------|
| `core/python-process.cjs` | spawn + stdin/stdout 파이프 | `stdio: 'ignore'` 로 변경, `sendPythonCommand` 삭제 |
| `core/python-stdout.cjs` | stdout JSON 파싱·이벤트 분기 | 파일 거의 삭제 → `/health` 폴링 함수로 교체 |
| `ipc/bridge.cjs` | `startPythonBridge` / `checkConnection` | HTTP fetch 로 교체 |
| `ipc/ai.cjs` | `initialize_ai` IPC 핸들러 | **파일 삭제** (FastAPI로 이전) |
| `ipc/command.cjs` | `sendQuestion` / `endInterview` | **파일 삭제** (FastAPI로 이전) |
| `ipc/admin.cjs` | CRUD + `runPythonEmbed` | `runPythonEmbed` 만 삭제, 파일 CRUD는 유지 |

### 그대로 유지

| 파일 | 이유 |
|------|------|
| `core/window.cjs` | BrowserWindow 생성/관리 — Electron 전용 API |
| `utils/path-resolver.cjs` | Python 실행파일 경로 탐색 — 빌드 경로 계산 필요 |
| `utils/utf8-setup.cjs` | Windows 레지스트리 UTF-8 설정 |
| `ipc/admin.cjs` (CRUD 부분) | 이미지/PDF 복사, `metadata.json` — fs 작업은 Electron이 유리 |
| `ipc/config.cjs` | `config.json` 읽기/쓰기 |
| `shell:open-path` | 학습자료 파일 열기 — Electron shell API |
| `localfile://` 프로토콜 | 로컬 이미지 로드 — Electron protocol API |

### IPC 핸들러 매핑

| 삭제할 IPC 채널 | 대체 엔드포인트 | 방식 |
|----------------|----------------|------|
| `history:initialize-ai` | `POST /api/ai/initialize` | fetch |
| `history:send-question` | `WS /ws/chat` | WebSocket |
| `history:end-interview` | `POST /api/interview/end` | fetch |
| `admin:embed-character` | `POST /api/admin/embed` | fetch |

---

## 3. Python — FastAPI 폴더 구조

```
python/
├── main.py               ← FastAPI 진입점 (lifespan: NPU + 모델 로드)
├── api/
│   ├── __init__.py
│   ├── ai.py             ← POST /api/ai/initialize
│   ├── chat.py           ← WS  /ws/chat  (LLM 스트리밍)
│   └── admin.py          ← POST /api/admin/embed
├── core/
│   ├── rag_pipeline.py   ← 기존 RAG 로직 그대로
│   └── npu_loader.py     ← 기존 NPU 로직 그대로
└── config.json
```

> 기존 `core/` 로직은 그대로 유지하고, `api/` 폴더만 새로 추가하는 구조

---

## 4. 코드 변경 상세 — Python

### `python/main.py` — 신규 작성

```python
from contextlib import asynccontextmanager
from fastapi import FastAPI
from api.ai    import router as ai_router
from api.chat  import router as chat_router
from api.admin import router as admin_router
import uvicorn

@asynccontextmanager
async def lifespan(app: FastAPI):
    # 서버 시작 시 한 번만 실행 — NPU + 모델 로드
    print("NPU 초기화 중...")
    await init_npu()      # 기존 NPU 로드 로직
    await load_model()    # 기존 모델 로드 로직
    print("✓ 준비 완료")
    yield
    cleanup()             # 종료 시 정리

app = FastAPI(lifespan=lifespan)
app.include_router(ai_router,    prefix="/api/ai")
app.include_router(chat_router)  # WebSocket — prefix 없음
app.include_router(admin_router, prefix="/api/admin")

@app.get("/health")
async def health():
    return {"status": "ok", "npu_ready": state.npu_ready}

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)
```

---

### `python/api/chat.py` — WebSocket 스트리밍

```python
from fastapi import APIRouter, WebSocket
router = APIRouter()

@router.websocket("/ws/chat")
async def chat_stream(websocket: WebSocket):
    await websocket.accept()
    data    = await websocket.receive_json()
    message = data["message"]

    async for token in llm_stream(message):   # 기존 스트리밍 로직
        await websocket.send_text(token)

    await websocket.send_json({"type": "done"})
```

---

### `python/api/ai.py` — AI 초기화

```python
from fastapi import APIRouter
from pydantic import BaseModel
router = APIRouter()

class InitPayload(BaseModel):
    character_id:    str
    chroma_path:     str
    character_names: list[str] = []

@router.post("/initialize")
async def initialize_ai(payload: InitPayload):
    await do_initialize(          # 기존 초기화 로직
        payload.character_id,
        payload.chroma_path,
        payload.character_names
    )
    return {"success": True}
```

---

### `python/api/admin.py` — 임베딩만 이전

```python
from fastapi import APIRouter
from pydantic import BaseModel
router = APIRouter()

class EmbedPayload(BaseModel):
    character_id: str
    pdf_paths:    list[str]
    chroma_dir:   str

@router.post("/embed")
async def embed_character(payload: EmbedPayload):
    # 기존 admin_embed 로직을 여기로 이동
    result = await run_embedding(
        payload.character_id,
        payload.pdf_paths,
        payload.chroma_dir
    )
    return {"success": result.success, "error": result.error}

# 나머지 CRUD (get/create/update/delete) 는
# Electron ipc/admin.cjs 에 그대로 유지
```

---

## 5. 코드 변경 상세 — Electron

### `core/python-process.cjs` — 간소화

```js
// 변경 전
global.pythonProcess = spawn(pythonPath, [], {
    stdio: ['pipe', 'pipe', 'pipe'],  // stdin/stdout/stderr 모두 파이프
    ...
});

// 변경 후
global.pythonProcess = spawn(pythonPath, [], {
    stdio: 'ignore',   // ← pipe → ignore
    cwd: pythonWorkingDir,
    env: packagedEnv,
    windowsHide: false
});

// 아래 항목 삭제
// - sendPythonCommand 함수
// - stdout.on('data') 핸들러
// - stderr.on('data') 핸들러
```

---

### `core/python-stdout.cjs` → `waitForPythonReady` 로 교체

```js
// 기존 파일 내용 거의 삭제, 아래로 교체

async function waitForPythonReady() {
    for (let i = 0; i < 60; i++) {
        try {
            const res  = await fetch('http://127.0.0.1:8000/health');
            const data = await res.json();
            if (data.status === 'ok') {
                global.pythonReady = true;
                global.npuReady    = data.npu_ready;
                global.mainWindow.webContents.send('history:python-ready', { ready: true });
                return;
            }
        } catch { /* 아직 서버 안 뜸 */ }
        await new Promise(r => setTimeout(r, 500));  // 0.5초 간격, 최대 30초
    }
    global.mainWindow.webContents.send('history:python-start-failed',
        { error: '서버 시작 타임아웃 (30초)' });
}

module.exports = { waitForPythonReady };
```

---

### `main.cjs` — `did-finish-load` 부분 변경

```js
// 변경 전
global.mainWindow.webContents.once('did-finish-load', async () => {
    const bridgeResult = await startPythonBridge(null, false);
    if (!bridgeResult.success) { ... }
});

// 변경 후
global.mainWindow.webContents.once('did-finish-load', async () => {
    const exe = getPythonPath();
    const cwd = getPythonWorkingDir();

    global.pythonProcess = spawn(exe, [], { stdio: 'ignore', cwd });

    // stdout 파싱 대신 /health 폴링으로 준비 감지
    await waitForPythonReady();
});
```

---

### `ipc/index.cjs` — 삭제되는 핸들러

```js
// 아래 3줄 삭제
ipcMain.handle('history:initialize-ai', aiHandlers.initializeAI);
ipcMain.handle('history:send-question', commandHandlers.sendQuestion);
ipcMain.handle('history:end-interview', commandHandlers.endInterview);

// 유지
ipcMain.handle('history:check-connection', ...);  // health fetch 로 내부 구현 변경
ipcMain.handle('history:quit', ...);
ipcMain.handle('history:log', ...);
ipcMain.handle('shell:open-path', ...);
ipcMain.handle('admin:get-all-characters', ...);
ipcMain.handle('admin:get-character', ...);
ipcMain.handle('admin:create-character', ...);
ipcMain.handle('admin:update-character', ...);
ipcMain.handle('admin:delete-character', ...);
```

---

## 6. React 호출 방식 변경

### AI 초기화

```js
// 변경 전 (IPC)
const result = await window.electronAPI.initializeAI({ characterId, chromaPath });

// 변경 후 (fetch)
const result = await fetch('http://127.0.0.1:8000/api/ai/initialize', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ character_id, chroma_path, character_names })
}).then(r => r.json());
```

### LLM 스트리밍 (WebSocket)

```js
// 변경 전 (IPC 이벤트)
window.electronAPI.sendQuestion(message);
window.electronAPI.on('history:ai-response-chunk', (chunk) => { ... });

// 변경 후 (WebSocket)
const ws = new WebSocket('ws://127.0.0.1:8000/ws/chat');

ws.onopen = () => {
    ws.send(JSON.stringify({ message: userInput }));
};

ws.onmessage = (e) => {
    const data = JSON.parse(e.data);
    if (data.type === 'done') { ws.close(); return; }
    setResponse(prev => prev + e.data);  // 토큰 누적
};

ws.onerror = (err) => { console.error('WS error:', err); };
```

### 임베딩 요청

```js
// 변경 전 (IPC)
await window.electronAPI.embedCharacter(characterId);

// 변경 후 (fetch + 기존 IPC 혼용)
// 임베딩 자체는 FastAPI, 파일 CRUD는 기존 IPC 유지
const result = await fetch('http://127.0.0.1:8000/api/admin/embed', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ character_id, pdf_paths, chroma_dir })
}).then(r => r.json());
```

---

## 7. PyInstaller spec — hiddenimports 추가

uvicorn이 dynamic import를 많이 사용하므로 아래를 모두 명시해야 합니다.

```python
hiddenimports = [
    # 기존 목록 유지 +
    'uvicorn',
    'uvicorn.logging',
    'uvicorn.loops',
    'uvicorn.loops.auto',
    'uvicorn.protocols',
    'uvicorn.protocols.http',
    'uvicorn.protocols.http.auto',
    'uvicorn.protocols.http.httptools_impl',
    'uvicorn.protocols.http.h11_impl',
    'uvicorn.protocols.websockets',
    'uvicorn.protocols.websockets.auto',
    'uvicorn.protocols.websockets.websockets_impl',
    'uvicorn.lifespan',
    'uvicorn.lifespan.on',
    'fastapi',
    'starlette',
    'starlette.routing',
    'websockets',
    'anyio',
    'anyio._backends._asyncio',
    'h11',
]
```

> ⚠️ hiddenimports 누락이 빌드 후 가장 흔한 오류입니다. 목록 전체를 포함하세요.

---

## 8. 마이그레이션 순서

한 번에 바꾸지 않고 단계별로 검증하면서 진행하세요.

### Step 1 — FastAPI 서버 기동 확인
- `main.py` + `/health` 엔드포인트 작성
- Python 서버 단독 실행 후 `curl http://127.0.0.1:8000/health` 테스트

### Step 2 — Electron spawn + 폴링 교체
- `python-process.cjs` → `stdio: 'ignore'`
- `python-stdout.cjs` → `waitForPythonReady` 함수로 교체
- 앱 시작 시 `history:python-ready` 이벤트 수신 확인

### Step 3 — AI 초기화 이전
- `POST /api/ai/initialize` 구현
- React 호출 IPC → fetch 변경
- `ipc/ai.cjs` 삭제

### Step 4 — LLM 스트리밍 이전
- `WS /ws/chat` 구현
- React WebSocket 연결 코드 작성
- `ipc/command.cjs` 삭제

### Step 5 — 임베딩 이전
- `POST /api/admin/embed` 구현
- `ipc/admin.cjs` 에서 `runPythonEmbed` 삭제

### Step 6 — spec 업데이트 및 빌드 검증
- `hiddenimports` 추가 후 PyInstaller 빌드
- 패키지 앱 동작 확인

---

## 9. 주의사항

- **포트 충돌** — 8000번 포트가 이미 사용 중이면 서버 기동 실패. 앱 시작 전 포트 확인 로직 추가 권장
- **hiddenimports 누락** — uvicorn 관련 항목 전체 포함 필수. 빌드 후 가장 흔한 오류
- **로컬 전용 바인딩** — `127.0.0.1` 만 사용. `0.0.0.0` 사용 금지 (보안 + WiFi 없는 환경 대응)
- **전역 변수 정리** — `global.pythonEventEmitter`, `sendPythonCommand` 를 참조하는 코드 전부 제거
- **admin CRUD 유지** — 이미지/PDF 복사, `metadata.json` 관련 작업은 계속 Electron IPC 담당