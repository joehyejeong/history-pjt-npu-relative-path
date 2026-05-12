# functions/setup_ai.py
# AI 초기화 - RAG 시스템 구축

from .send_message import send_message
from langchain_chroma import Chroma
from langchain_ollama import ChatOllama, OllamaEmbeddings
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser
from dotenv import load_dotenv

# 환경 설정
load_dotenv()


def setup_ai(character_name):
    """AI 모델 설정 및 초기화"""
    try:
        send_message("info", f"Initializing AI for {character_name}...")

        # Embedding 모델 로드 (로컬 Ollama 모델 사용, GPU 활성화)
        embedding = OllamaEmbeddings(
            model='bge-m3:latest',
            num_gpu=1  # GPU 사용 (1개 GPU 사용, 0이면 CPU만 사용)
        )
        send_message("info", "✓ Embedding model loaded (Ollama: bge-m3, GPU enabled)")

        # 캐릭터 이름을 숫자 ID로 변환 (데이터셋과 매칭)
        # DB PK와 동일한 ID 체계 사용
        CHARACTER_ID_MAP = {
            '세종대왕': '1',
            '장영실': '2',
            '신사임당': '3',
            '이순신': '4',
            '이황': '5',
            '논개': '6'
        }
        
        character_id = CHARACTER_ID_MAP.get(character_name, '1')
        send_message("info", f"Character ID: {character_id}")

        # Chroma 벡터 DB 로드 (기존 컬렉션 재사용)
        collection_name = f'chroma-{character_id}'
        
        # 기존 컬렉션이 있는지 확인
        try:
            # Chroma 클라이언트로 기존 컬렉션 확인
            import chromadb
            client = chromadb.PersistentClient(path="./chroma")
            collections = client.list_collections()
            collection_exists = any(col.name == collection_name for col in collections)
            
            if not collection_exists:
                send_message("error", f"Collection '{collection_name}' not found. Please run index_data.py first to create the vector database.")
                return None
            
            send_message("info", f"Found existing collection: {collection_name}")
        except Exception as e:
            send_message("warning", f"Could not verify collection existence: {e}. Attempting to load anyway...")
        
        # 기존 컬렉션 로드 (새로 만들지 않음)
        database = Chroma(
            collection_name=collection_name,
            persist_directory="./chroma",
            embedding_function=embedding
        )
        
        # 컬렉션에 문서가 있는지 확인
        try:
            doc_count = database._collection.count()
            if doc_count == 0:
                send_message("error", f"Collection '{collection_name}' exists but is empty. Please run index_data.py to index the data.")
                return None
            send_message("info", f"✓ Vector database loaded (collection: {collection_name}, documents: {doc_count})")
        except Exception as e:
            send_message("warning", f"Could not verify document count: {e}")
            send_message("info", f"✓ Vector database loaded (collection: {collection_name})")

        # Retriever 설정
        retriever = database.as_retriever(search_kwargs={"k": 3})
        send_message("info", "✓ Retriever configured")

        # LLM 설정 (정확한 답변 최적화, GPU 활성화)
        llm = ChatOllama(
            model='gemma3:latest',
            temperature=0.7,  
            num_predict=512,  # 최대 토큰 수 제한 (답변 길이 제한)
            top_p=0.9,  # nucleus sampling
            top_k=40,  # top-k sampling
            num_gpu=1  # GPU 사용 (1개 GPU 사용, 0이면 CPU만 사용)
        )
        send_message("info", "✓ LLM loaded (3, GPU enabled, optimized for accuracy)")

        # 프롬프트 파일 로드
        prompt_file = f"./prompts/character_{character_id}_prompt.txt"
        
        try:
            with open(prompt_file, "r", encoding='UTF8') as f:
                system_prompt = f.read()
            send_message("info", f"✓ Prompt file loaded: {prompt_file}")
        except FileNotFoundError:
            # 기본 프롬프트 사용
            send_message("warning", f"Prompt file not found: {prompt_file}, using default")
            # {}를 에스케이프하여 템플릿 변수로 사용
            system_prompt = f"""You are {character_name}.

**Answer Guidelines:**
1. Use only information provided in the reference materials
2. If information is not available, say "I do not know"
3. Speak in first person
4. Be concise and clear
5. Speak to a student aged 10-13

**Reference Materials:**
{{context}}

**Question:** {{question}}

**Answer:**"""

        prompt = ChatPromptTemplate.from_template(system_prompt)

        # RAG Chain 구성
        def format_docs(docs):
            formatted = "\n\n".join(doc.page_content for doc in docs)
            send_message("info", f"Retrieved {len(docs)} documents for context")
            send_message("info", f"Context preview: {formatted[:200]}...")
            return formatted

        # RAG Chain 구성 (스트리밍을 위해 StrOutputParser 제거)
        rag_chain = (
            {"context": retriever | format_docs, "question": RunnablePassthrough()}
            | prompt
            | llm
        )

        # 모델 워밍업 (첫 응답 속도 개선)
        # LLM과 Embedding 모델을 메모리에 미리 로드
        try:
            send_message("info", "Warming up models (LLM + Embedding)...")
            
            # 1. Embedding 모델 워밍업 (간단한 텍스트로 임베딩 계산)
            try:
                embedding.embed_query("워밍업")
                send_message("info", "✓ Embedding model warmed up")
            except Exception as embed_error:
                send_message("warning", f"Embedding warmup skipped: {embed_error}")
            
            # 2. LLM 모델 워밍업 (간단한 더미 호출)
            try:
                llm.invoke("안녕")
                send_message("info", "✓ LLM model warmed up")
            except Exception as llm_error:
                send_message("warning", f"LLM warmup skipped: {llm_error}")
                
        except Exception as e:
            send_message("warning", f"Could not warm up models: {e}")

        send_message("success", f"AI initialized for {character_name}")
        return rag_chain

    except Exception as e:
        send_message("error", f"Failed to setup AI: {e}")
        return None
