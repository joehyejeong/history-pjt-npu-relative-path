# 환경 설정 가이드

이 프로젝트를 다른 환경에서 사용하기 위한 설정 가이드입니다.

## 필수 요구사항

- Python 3.10 이상
- Ollama (로컬에서 실행되어야 함)
- GPU (선택사항, CPU도 가능하지만 느림)

## 방법 1: Conda 환경 사용 (권장)

### 1. Conda 환경 생성

```bash
# Python 3.10으로 새 환경 생성
conda create -n history-ai python=3.10 -y

# 환경 활성화
conda activate history-ai
```

### 2. 필수 패키지 설치

```bash
# pip 업그레이드
pip install --upgrade pip

# 핵심 패키지 설치
pip install langchain==0.3.27
pip install langchain-chroma==0.2.6
pip install langchain-core==0.3.76
pip install langchain-ollama==0.1.0
pip install chromadb==1.1.0
pip install python-dotenv==1.1.1
```

또는 `requirements.txt` 사용:

```bash
pip install -r requirements.txt
```

### 3. Ollama 설치 및 모델 다운로드

#### Ollama 설치
- Windows: https://ollama.com/download/windows
- Linux/Mac: https://ollama.com/download

#### 필요한 모델 다운로드

```bash
# Embedding 모델
ollama pull bge-m3

# LLM 모델
ollama pull gemma3
```

### 4. 환경 변수 설정

프로젝트 루트에 `.env` 파일 생성:

```env
# .env 파일 (필요한 경우에만 설정)
# 대부분의 경우 기본값으로 동작합니다
```

### 5. 벡터 데이터베이스 준비

벡터 데이터베이스가 이미 있다면 `history-pjt/python/chroma/` 폴더를 복사하세요.

없다면 `index_data.py`를 실행하여 생성:

```bash
cd history-pjt/python
python index_data.py
```

## 방법 2: 기존 environment.yml 사용

프로젝트 루트에 있는 `environment.yml` 파일을 사용할 수도 있습니다:

```bash
# 환경 생성 및 설치
conda env create -f environment.yml

# 환경 활성화
conda activate rag-chatbot
```

**주의**: 이 방법은 특정 경로에 하드코딩되어 있을 수 있으므로, 필요시 `environment.yml`의 `prefix` 부분을 수정하세요.

## 방법 3: 가상환경 사용 (venv)

```bash
# 가상환경 생성
python -m venv venv

# 활성화
# Windows:
venv\Scripts\activate
# Linux/Mac:
source venv/bin/activate

# 패키지 설치
pip install -r requirements.txt
```

## 확인

설치가 완료되면 다음 명령으로 테스트:

```bash
cd history-pjt/python
python main.py
```

## 문제 해결

### ChromaDB 오류
- ChromaDB는 SQLite를 사용하므로 별도 설치가 필요 없습니다.

### Ollama 연결 오류
- Ollama가 실행 중인지 확인: `ollama list`
- 모델이 다운로드되었는지 확인: `ollama list`

### GPU 사용
- GPU를 사용하려면 CUDA가 설치되어 있어야 합니다.
- `setup_ai.py`에서 `num_gpu=1`로 설정되어 있습니다.
- GPU가 없으면 `num_gpu=0`으로 변경하세요.

## 최소 설치 (CPU만 사용)

GPU가 없는 경우:

```bash
conda create -n history-ai python=3.10 -y
conda activate history-ai
pip install -r requirements.txt
```

그리고 `setup_ai.py`에서:
- `num_gpu=1` → `num_gpu=0`으로 변경

