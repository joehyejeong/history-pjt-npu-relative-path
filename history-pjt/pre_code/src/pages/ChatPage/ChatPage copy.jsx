import React, { useState, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useHistoryStore } from '../../store/useHistoryStore';
import ChatBox from './ChatBox';
import ChatWriteBox from './ChatWriteBox';
import ReferencePanel from './ReferencePanel';

// 인물 이미지 import
import chatImage1 from '../../assets/chat/1.png';
import chatImage2 from '../../assets/chat/2.png';
import chatImage3 from '../../assets/chat/3.png';
import chatImage4 from '../../assets/chat/4.png';
import chatImage5 from '../../assets/chat/5.png';
import chatImage6 from '../../assets/chat/6.png';

function ChatPage() {
    const navigate = useNavigate();
    const [showExitModal, setShowExitModal] = useState(false);
    const [chatSets, setChatSets] = useState([]);
    const [selectedHistoryIndex, setSelectedHistoryIndex] = useState(null); // 클릭한 Q&A (1-based, LLM 참고용)
    const [referencePanelData, setReferencePanelData] = useState(null); // { chunkContent, references, referenceSpan } | null → 참고자료 패널 열면 왼쪽 이미지 대신 표시
    const chatSetsRef = useRef([]); // 최신 상태를 추적하기 위한 ref
    const { selectedCharacter, isAIInitialized, addMessage } = useHistoryStore();

    // chatSets가 변경될 때마다 ref 업데이트
    useEffect(() => {
        chatSetsRef.current = chatSets;
    }, [chatSets]);

    // 인물 이름을 ID로 변환하는 매핑
    const characterNameToIdMap = {
        '세종대왕': '1',
        '장영실': '2',
        '신사임당': '3',
        '이순신': '4',
        '이황': '5',
        '논개': '6'
    };

    // 인물 ID에 따른 이미지 매핑
    const characterImageMap = {
        '1': chatImage1,
        '2': chatImage2,
        '3': chatImage3,
        '4': chatImage4,
        '5': chatImage5,
        '6': chatImage6
    };

    // 선택된 인물 정보 (store에서 객체 { id, name, imageChat } 또는 레거시 문자열)
    const isCharacterObject = selectedCharacter && typeof selectedCharacter === 'object';
    const characterName = isCharacterObject ? selectedCharacter.name : (selectedCharacter || '세종대왕');
    const characterId = isCharacterObject ? String(selectedCharacter.id) : (characterNameToIdMap[characterName] || '1');
    const characterImage = isCharacterObject && selectedCharacter.imageChat
        ? selectedCharacter.imageChat
        : (characterImageMap[characterId] || chatImage1);

    const characterInfo = {
        name: characterName,
        image: characterImage
    };

    useEffect(() => {
        // AI 초기화 확인
        if (!isAIInitialized) {
            console.warn('AI not initialized, redirecting to home');
            navigate('/');
        }
    }, [isAIInitialized, navigate]);

    const handleExit = () => {
        setShowExitModal(true);
    };

    const confirmExit = async () => {
        try {
            await fetch('http://127.0.0.1:8000/api/interview/end', { method: 'POST' }).catch(() => {});
            useHistoryStore.getState().endInterview();
            setShowExitModal(false);
            navigate('/');
        } catch (error) {
            console.error('Exit error:', error);
            setShowExitModal(false);
            navigate('/');
        }
    };

    const cancelExit = () => {
        setShowExitModal(false);
    };

    const handleSelectHistory = (index) => {
        setSelectedHistoryIndex(index);
    };

    const handleSendMessage = async (message) => {
        if (!message.trim()) return;

        const historyIndexToSend = selectedHistoryIndex ?? undefined;

        const newChatSet = { question: message, answer: '' };
        setChatSets(prev => [...prev, newChatSet]);
        setSelectedHistoryIndex(null);

        if (!isAIInitialized) {
            setChatSets(prev => {
                const updated = [...prev];
                updated[updated.length - 1].answer = 'AI가 초기화되지 않았습니다.';
                return updated;
            });
            return;
        }

        try {
            const ws = new WebSocket('ws://127.0.0.1:8000/ws/chat');
            const streamingAnswerRef = { current: '' };
            const setLastAnswer = (updater) => {
                setChatSets(prev => {
                    if (prev.length === 0) return prev;
                    const updated = [...prev];
                    const last = updated.length - 1;
                    const next = updater(updated[last].answer || '');
                    streamingAnswerRef.current = next;
                    updated[last] = { ...updated[last], answer: next };
                    return updated;
                });
            };

            ws.onopen = () => {
                ws.send(JSON.stringify({
                    message: message.trim(),
                    ...(historyIndexToSend != null && { history_index: historyIndexToSend }),
                }));
            };

            ws.onmessage = (e) => {
                const data = e.data;
                try {
                    const parsed = JSON.parse(data);
                    if (parsed.type === 'done') {
                        if (streamingAnswerRef.current) {
                            addMessage(message.trim(), streamingAnswerRef.current);
                        }
                        const refs = Array.isArray(parsed.references) ? parsed.references : [];
                        const chunkContent = typeof parsed.chunk_content === 'string' ? parsed.chunk_content : '';
                        const referenceSpan = parsed.reference_span ?? null;
                        const answerClean = typeof parsed.answer_clean === 'string' ? parsed.answer_clean : null;
                        setChatSets(prev => {
                            if (prev.length === 0) return prev;
                            const updated = [...prev];
                            const last = updated[updated.length - 1];
                            updated[updated.length - 1] = {
                                ...last,
                                references: refs,
                                chunk_content: chunkContent,
                                reference_span: referenceSpan,
                                answer: answerClean != null ? answerClean : last.answer,
                            };
                            return updated;
                        });
                        ws.close();
                        return;
                    }
                    if (parsed.type === 'error') {
                        setLastAnswer(() => parsed.message || '오류가 발생했습니다.');
                        ws.close();
                        return;
                    }
                } catch {
                    setLastAnswer(prev => prev + data);
                }
            };

            ws.onerror = () => {
                setLastAnswer(() => '죄송합니다. 연결 오류가 발생했습니다.');
            };

            ws.onclose = () => { };
        } catch (error) {
            console.error('WebSocket error:', error);
            setChatSets(prev => {
                const updated = [...prev];
                updated[updated.length - 1].answer = '죄송합니다. 오류가 발생했습니다.';
                return updated;
            });
        }
    };

    return (
        <div className="w-full h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-yellow)' }}>
            {/* 상단 버튼 영역 */}
            <div
                className="flex justify-between items-center mx-auto w-full flex-shrink-0"
                style={{ maxWidth: '1176px', marginTop: '20px', marginBottom: '20px' }}
            >
                {/* 왼쪽 버튼 - 클릭불가 */}
                <div
                    className="w-[534px] h-[62px] rounded-[30px] flex items-center justify-center"
                    style={{ backgroundColor: 'var(--title-beige)' }}
                >
                    <span className="text-[32px] font-bold text-black" style={{ fontFamily: 'Noto Sans KR' }}>
                        {characterName}님과의 인터뷰
                    </span>
                </div>

                {/* 오른쪽 버튼 - 클릭가능 */}
                <button
                    onClick={handleExit}
                    className="w-[242px] h-[62px] rounded-[30px] flex items-center justify-center"
                    style={{ backgroundColor: 'var(--title-beige)' }}
                >
                    <span className="text-[24px] font-bold text-black flex items-center gap-[14px]" style={{ fontFamily: 'Noto Sans KR' }}>
                        인터뷰 종료하기
                        <span className="material-symbols-outlined text-black" style={{ width: '24px', height: '24px' }}>
                            chevron_right
                        </span>
                    </span>
                </button>
            </div>

            {/* 메인 컨텐츠 - 왼쪽: 참고자료 패널 또는 인물 이미지 / 오른쪽: ChatBox */}
            <div
                className="flex justify-between mx-auto w-full flex-1 mb-[20px] overflow-hidden"
                style={{ maxWidth: '1176px', gap: '20px', minHeight: 0 }}
            >
                {/* 왼쪽: 참고자료 패널 열림 시 패널, 아니면 인물 이미지 */}
                <div className="flex-shrink-0 h-full flex items-start" style={{ width: '502px' }}>
                    {referencePanelData ? (
                        <ReferencePanel
                            chunkContent={referencePanelData.chunkContent}
                            references={referencePanelData.references}
                            answer={referencePanelData.answer}
                            onClose={() => setReferencePanelData(null)}
                        />
                    ) : (
                        <img
                            src={characterInfo.image}
                            alt={characterInfo.name}
                            className="w-full h-full rounded-[10px] object-cover"
                        />
                    )}
                </div>

                {/* 오른쪽 ChatBox */}
                <div className="flex-1 h-full overflow-hidden">
                    <ChatBox
                        characterName={characterName}
                        chatSets={chatSets}
                        selectedHistoryIndex={selectedHistoryIndex}
                        onSelectHistory={handleSelectHistory}
                        onOpenReference={setReferencePanelData}
                    />
                </div>
            </div>

            {/* 하단 입력 영역 */}
            <div className="w-full flex justify-center pb-[20px] mb-[20px] flex-shrink-0" style={{ height: '156px' }}>
                <ChatWriteBox
                    objectives={isCharacterObject && Array.isArray(selectedCharacter.objectives) ? selectedCharacter.objectives : []}
                    onSendMessage={handleSendMessage}
                />
            </div>

            {/* 종료 확인 모달 */}
            {showExitModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div
                        className="w-[400px] rounded-[20px] p-6 shadow-xl"
                        style={{ backgroundColor: 'white' }}
                    >
                        <p className="text-[18px] text-center mb-6 text-black whitespace-pre-wrap" style={{ fontFamily: 'Noto Sans KR' }}>
                            {characterName}님과의 인터뷰를 종료하시겠습니까?{'\n'}저장되지 않은 인터뷰 내용은 삭제됩니다.
                        </p>
                        <div className="flex gap-3 justify-center">
                            <button
                                onClick={confirmExit}
                                className="px-8 py-3 rounded-[50px] text-[16px] font-bold shadow-[2px_2px_0px_rgba(0,0,0,0.15)]"
                                style={{ backgroundColor: 'var(--point-gray)', color: 'white', fontFamily: 'Noto Sans KR' }}
                            >
                                종료
                            </button>
                            <button
                                onClick={cancelExit}
                                className="px-8 py-3 rounded-[50px] text-[16px] font-bold shadow-[2px_2px_0px_rgba(0,0,0,0.15)]"
                                style={{ backgroundColor: 'var(--point-red)', color: 'white', fontFamily: 'Noto Sans KR' }}
                            >
                                취소
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ChatPage;
