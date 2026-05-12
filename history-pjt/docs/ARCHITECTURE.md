# History Explorers Architecture

## setup_ai → chat.py 반영 여부

| 구분 | 상태 | 비고 |
|------|------|------|
| **실제 앱 경로** | ✅ 반영됨 | `main.py` → `functions/listen_for_commands.py` → `chat.init_rag_chain_for_bridge` 사용. `setup_ai` 미사용 |
| **Electron** | ✅ 반영됨 | `ai.cjs`는 `initialize_ai` 명령만 전송. Python 쪽 구현은 `chat.py` 기준 |
| **ChatPage** | ✅ 반영됨 | `sendQuestion` 호출만 담당. AI 초기화/질의 구현은 Python(chat.py)에 있음 |
| **python/pre_functions/** | ⚠️ 미사용 | 예전 `setup_ai` 기반 코드. 앱은 `python/functions/` 만 사용 |

## 프로젝트 구조

### ID 체계 (DB PK와 매칭)

캐릭터는 숫자 ID로 관리됩니다:

```javascript
const CHARACTER_ID_MAP = {
  '1': '세종대왕',
  '2': '장영실',
  '3': '신사임당',
  '4': '이순신',
  '5': '이황',
  '6': '논개'
}
```

### 파일 구조

```
history-pjt/
├── electron/              # Electron 메인 프로세스
│   ├── main.cjs          # 앱 진입점
│   ├── preload.cjs        # IPC 브릿지
│   ├── core/
│   │   └── python-stdout.cjs  # Python 출력 처리
│   ├── ipc/
│   │   ├── index.cjs      # 핸들러 등록
│   │   ├── bridge.cjs     # Python 브리지 제어
│   │   ├── ai.cjs         # AI 초기화
│   │   └── command.cjs    # 명령 전송
│   └── utils/
│       └── path-resolver.cjs  # 경로 관리
│
├── python/
│   ├── main.py            # Python 브리지 진입점
│   ├── historyAI_GUI.py   # GUI 엔트리포인트 (Electron이 실행)
│   ├── chat.py            # RAG 파이프라인 + init_rag_chain_for_bridge (AI 초기화/질의)
│   ├── functions/
│   │   ├── send_message.py       # Electron 통신 (stdout JSON)
│   │   ├── listen_for_commands.py # 명령 수신 (stdin → chat.py 연동)
│   │   └── is_packaged_mode.py   # 패키징 모드 확인
│   ├── prompts/
│   │   └── character_{ID}_prompt.txt  # 프롬프트 파일
│   ├── chroma/            # 벡터 DB 저장소
│   │   └── chroma-{ID}/   # 캐릭터별 컬렉션
│   └── data/
│       └── documents/
│           └── {ID}.json  # 캐릭터별 RAG 데이터
│
└── src/
    ├── App.jsx            # 라우터 설정
    ├── store/
    │   └── useHistoryStore.jsx  # Zustand 상태 관리
    └── pages/
        ├── ChoicePage/    # 인물 선택
        ├── LoadingPage/   # AI 초기화 로딩
        └── ChatPage/      # 인터뷰 화면
```

## 데이터 흐름

### 1. 앱 시작
```
Electron 시작 → Python 프로세스 자동 시작 → ChoicePage 표시
```

### 2. 인터뷰 시작
```
ChoicePage → LoadingPage → Python: AI 초기화 → ChatPage
```

### 3. 채팅 처리 (상세: 파일 기준 순서)

**1단계 — 사용자 입력 → Electron**

| 순서 | 파일 | 역할 |
|------|------|------|
| 1 | `src/pages/ChatPage/ChatPage.jsx` | `handleSendMessage(message)` 호출. 새 ChatSet 추가 후 `window.electronAPI.history.sendQuestion(message)` 호출 |
| 2 | `electron/preload.cjs` | `history:send-question` IPC로 메인에 전달 |
| 3 | `electron/ipc/command.cjs` | `sendQuestion` 핸들러. `sendPythonCommand({ type: "question", message })` 로 Python stdin에 JSON 한 줄 전송 |
| 4 | `electron/core/python-process.cjs` | `global.pythonProcess.stdin.write(JSON + '\n')` |

**2단계 — Python 수신 → RAG → 스트리밍 출력**

| 순서 | 파일 | 역할 |
|------|------|------|
| 5 | `python/historyAI_GUI.py` | 엔트리. `ready` 전송 후 `main.HistoryBridge` 실행 |
| 6 | `python/main.py` | `HistoryBridge.run()` → `listen_for_commands(self)` 로 stdin 대기 |
| 7 | `python/functions/listen_for_commands.py` | 질문 수신만 담당. **스트리머 없음** (이전에는 여기서 `rag_chain.stream()` 호출). `chat_m_query(..., on_token=...)` 호출 → 내부에서 스트리밍 |
| 8 | `python/chat.py` | (초기화 시) `init_rag_chain_for_bridge(character_name)` → LLM·Chroma·프롬프트 로드 후 `rag_chain` dict 반환. (질의는 listen → chat_m_query에서 처리) |
| 9 | `python/functions/chat_m_query.py` | 2단계 RAG: 의도 분석 → 검색 → **`chat_4_stream_response`** 호출 시 `on_token` 콜백으로 토큰 전달 |
| 10 | `python/functions/chat_4_stream_response.py` | **실제 스트리머.** LLM `pipe.generate(..., streamer=_streamer)` 로 토큰마다 `on_token(token)` 호출 |
| 11 | `python/functions/send_message.py` | `on_token` 콜백에서 `send_message("ai_response_chunk", token)` → stdout JSON. 완료 시 listen에서 `send_message("ai_response_complete","")` |

**3단계 — Electron이 Python stdout → 렌더러로 전달**

| 순서 | 파일 | 역할 |
|------|------|------|
| 12 | `electron/core/python-process.cjs` | `pythonProcess.stdout.on('data', handlePythonStdout)` 로 JSON 라인 수신 |
| 13 | `electron/core/python-stdout.cjs` | `handleJsonMessage`: `ai_response_chunk` → `mainWindow.webContents.send('history:ai-response-chunk', { chunk })`, `ai_response_complete` → `history:ai-response-complete` |

**4단계 — UI에 답변 표시**

| 순서 | 파일 | 역할 |
|------|------|------|
| 14 | `electron/preload.cjs` | `ipcRenderer.on('history:ai-response-chunk', ...)` 등으로 렌더러에 노출 |
| 15 | `src/pages/ChatPage/ChatPage.jsx` | `history:ai-response-chunk` 리스너에서 마지막 ChatSet의 `answer`에 청크 누적 후 `setChatSets(updated)`. `history:ai-response-complete` 시 스토어에 저장. `ChatBox`가 `chatSets` 렌더링 |

요약: **ChatPage → preload → command.cjs → python-process (stdin) → historyAI_GUI → main → listen_for_commands → chat_m_query → chat_4_stream_response → send_message (stdout) → python-process (stdout) → python-stdout.cjs → preload → ChatPage**

**스트리밍:** 예전에는 `listen_for_commands`에서 `rag_chain.stream()` 등으로 스트리밍했으나, 현재는 **chat.py 파이프라인**에서 `chat_m_query` → **`chat_4_stream_response.py`** 가 유일한 스트리머(LLM `streamer` 콜백). `listen_for_commands`는 `on_token`으로 받은 토큰을 Electron으로 전달만 함.

### 4. 종료
```
인터뷰 종료 → 초기화
앱 종료 → Python 프로세스 종료
```

## 주요 기능

### Electron ↔ Python 통신

- **IPC 채널**: `history:*`
- **이벤트 타입**:
  - `ready`: Python 준비 완료
  - `ai_initialized`: AI 초기화 완료
  - `ai_response`: AI 응답
  - `interview_ended`: 인터뷰 종료

### RAG 시스템

- **Embedding**: OpenAI `text-embedding-3-large`
- **Vector DB**: Chroma (collection: `chroma-{ID}`)
- **LLM**: Ollama `gemma3`
- **Retrieval**: Top-3 유사 문서

## 확장 계획

- [ ] DB 연동 (PK 기반)
- [ ] 여러 인물 추가
- [ ] 인터뷰 기록 저장
- [ ] 시대별 분류
