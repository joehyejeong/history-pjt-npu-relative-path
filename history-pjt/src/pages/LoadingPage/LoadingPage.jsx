import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useHistoryStore } from '../../store/useHistoryStore';

function toLocalFileUrl(p) {
    if (!p) return null;
    if (typeof p !== 'string') return null;
    if (p.startsWith('localfile://')) return p;
    return `localfile://${encodeURIComponent(p)}`;
}

function LoadingPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const characterId = searchParams.get('character') || '';
    const initializedRef = useRef(false);
    const [characterName, setCharacterName] = useState('인물');

    const {
        setIsAIInitialized,
        setIsInterviewActive,
        setSelectedCharacter,
        setError
    } = useHistoryStore();

    useEffect(() => {
        if (initializedRef.current) return;
        initializedRef.current = true;
        initializeInterview();
    }, []);

    const initializeInterview = async () => {
        try {
            if (!window.electronAPI) {
                setError('Electron API not available');
                setTimeout(() => navigate('/'), 2000);
                return;
            }
            if (!characterId) {
                setError('인물 정보가 없습니다.');
                setTimeout(() => navigate('/'), 2000);
                return;
            }

            // 어드민에서 인물 정보 조회 (chroma_path, name, image_chat)
            const res = await window.electronAPI.admin.getCharacter(characterId);
            if (!res.success || !res.character) {
                setError(res.error || '인물을 찾을 수 없습니다.');
                setTimeout(() => navigate('/'), 2000);
                return;
            }
            const char = res.character;
            const name = char.name || '인물';
            setCharacterName(name);

            setSelectedCharacter({
                id: char.id,
                name,
                imageChat: char.image_chat ? toLocalFileUrl(char.image_chat) : null,
                objectives: Array.isArray(char.objectives) ? char.objectives : [],
            });
            const characterNames = Array.isArray(char.character_names) ? char.character_names : [name];
            console.log('[인터뷰 준비] ChromaDB + RAG 구축 시작 -', name, 'chroma:', char.chroma_path, 'characterNames:', characterNames);

            // Python ChromaDB/RAG 파이프라인 로그 (uvicorn connection open/closed 등 노이즈 제외)
            const cleanupOutput = window.electronAPI.history.on('history:python-output', (data) => {
                const type = data?.type ?? 'info';
                const msg = data?.message ?? String(data);
                if (/connection (open|closed)/i.test(msg)) return;
                const prefix = '[인터뷰 준비]';
                if (type === 'error') {
                    console.error(prefix, msg);
                } else if (type === 'warning') {
                    console.warn(prefix, msg);
                } else {
                    console.log(prefix, msg);
                }
            });

            // FastAPI: Chroma + RAG 초기화
            const initRes = await fetch('http://127.0.0.1:8000/api/ai/initialize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    character_id: char.id,
                    chroma_path: char.chroma_path || '',
                    character_names: characterNames,
                }),
            });
            const initText = await initRes.text();
            let initData = null;
            try {
                initData = JSON.parse(initText);
            } catch {
                initData = { success: false, error: 'Invalid JSON from /api/ai/initialize', raw: initText };
            }

            if (!initRes.ok) {
                console.error('[인터뷰 준비] /api/ai/initialize HTTP error', initRes.status, initData);
            } else {
                console.log('[인터뷰 준비] /api/ai/initialize response', initData);
            }
            if (!initData.success) {
                // detail이 있으면 같이 표시(서버 traceback 포함)
                const errMsg = initData.detail
                    ? `${initData.error || 'AI 초기화 실패'}\n\n${initData.detail}`
                    : (initData.error || 'AI 초기화 실패');
                setError(errMsg);
                setTimeout(() => navigate('/'), 2000);
                return;
            }
            console.log('[인터뷰 준비] AI initialized (ChromaDB + RAG 완료)');
            setIsAIInitialized(true);
            setIsInterviewActive(true);
            navigate('/chat');

            return () => {
                cleanupOutput();
            };

        } catch (error) {
            console.error('Interview initialization error:', error);
            setError(error?.message || '오류가 발생했습니다.');
            setTimeout(() => navigate('/'), 2000);
        }
    };

    return (
        <div className="w-full h-screen flex flex-col items-center justify-center"
            style={{ backgroundColor: 'var(--bg-yellow)' }}>
            <div className="text-center">
                <h2 className="text-[48px] font-bold mb-8" style={{ fontFamily: 'Noto Sans KR' }}>
                    인터뷰 준비 중...
                </h2>
                <p className="text-[24px] mb-2" style={{ fontFamily: 'Noto Sans KR' }}>
                    {characterName}님과의 인터뷰를 준비하고 있습니다
                </p>
                <p className="text-[16px] mb-8 opacity-60" style={{ fontFamily: 'Noto Sans KR' }}>
                    지식 데이터베이스를 연결하는 중입니다
                </p>
                <div className="flex justify-center">
                    <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-blue-600"></div>
                </div>
            </div>
        </div>
    );
}

export default LoadingPage;