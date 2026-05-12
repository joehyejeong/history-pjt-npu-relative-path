import sys
sys.path.insert(0, '.')
from langchain_chroma import Chroma
from functions.chat_1_load_vector_db import chat_1_load_vector_db
from transformers import AutoTokenizer

vs, retriever, em = chat_1_load_vector_db(
    character_id='4_8',
    chroma_base_dir='chromadb',
    chroma_persist_directory=r'C:\Users\csgmo\Desktop\AI역사인물채팅\history_pjt_0420\history-explorers-npu-fastapi\history-pjt\data\chromadb\4_8',
    collection_name='4_8',
)

tokenizer = AutoTokenizer.from_pretrained(r'C:\Users\csgmo\Desktop\models\models\KURE-v1')

sentence_store = Chroma(
    collection_name='4_8_sentences',
    embedding_function=vs._embedding_function,
    persist_directory=r'C:\Users\csgmo\Desktop\AI역사인물채팅\history_pjt_0420\history-explorers-npu-fastapi\history-pjt\data\chromadb\4_8',
)

all_docs = sentence_store.get()
for i, doc in enumerate(all_docs['documents']):
    tokens = len(tokenizer.encode(doc))
    print(f'문단{i+1}: {tokens}토큰 | {doc[:50]}')