# historyAI_GUI (History Interview System)

Electron + React + Python(NPU LLM/RAG) 앱.

- **AI 모델 설치**: 앱 설치본에 모델이 포함되지 않습니다. [MODEL_SETUP.md](./MODEL_SETUP.md) 에서 zip 위치 및 풀기 방법을 확인하세요.

---

## 개발 환경(로컬) 경로 설정

개발 모드에서 경로는 PC마다 달라서 하드코딩하지 않습니다. 아래 환경변수로 동작을 제어합니다.

- **`HISTORY_PYTHON_EXE`**: Electron(개발 모드)이 사용할 Python 실행 파일 경로 (미설정 시 `CONDA_PREFIX\\python.exe` 또는 `python` 사용)
- **`HISTORY_LLM_MODEL_PATH`**: LLM 모델 폴더 경로 (예: `Qwen3-8B-int4` 폴더)
- **`HISTORY_EMBEDDING_MODEL_PATH`**: (선택) 임베딩 모델 폴더 경로 또는 HF 모델명 (기본: `BAAI/bge-m3`)
- **`HISTORY_DATA_ROOT`**: (선택) `metadata.json`, `images/`, `pdfs/`, `chromadb/`가 저장될 데이터 루트 (미설정 시 개발 모드에서는 `history-pjt/data`)

예시(Windows PowerShell):

```powershell
$env:HISTORY_PYTHON_EXE="C:\path\to\python.exe"
$env:HISTORY_LLM_MODEL_PATH="D:\models\Qwen3-8B-int4"
$env:HISTORY_DATA_ROOT="C:\path\to\history-pjt\data"
```

---

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
