import React, { useState, useEffect, useRef } from 'react';

function ChatSet({ question, answer, references = [], chunkContent = '', referenceSpan = null, index, isSelected, onSelect, onOpenReference }) {
    const [displayedText, setDisplayedText] = useState('');
    const typingTimerRef = useRef(null);
    const targetTextRef = useRef('');
    const currentIndexRef = useRef(0);

    const hasReferences = Array.isArray(references) && references.length > 0;
    // 백엔드가 references/chunk_content를 비워도 reference_span만 올 수 있어 버튼이 안 보이는 케이스가 있어 함께 체크
    const hasChunk = typeof chunkContent === 'string' && chunkContent.trim().length > 0;
    const hasRefSpan = referenceSpan != null;
    const showRefButton = !!(answer && answer.trim()) && (hasReferences || hasChunk || hasRefSpan);

    useEffect(() => {
        if (answer !== targetTextRef.current) {
            targetTextRef.current = answer;

            if (typingTimerRef.current) {
                clearInterval(typingTimerRef.current);
            }

            const typeNextChar = () => {
                if (currentIndexRef.current < targetTextRef.current.length) {
                    setDisplayedText(targetTextRef.current.slice(0, currentIndexRef.current + 1));
                    currentIndexRef.current += 1;
                } else {
                    if (typingTimerRef.current) {
                        clearInterval(typingTimerRef.current);
                        typingTimerRef.current = null;
                    }
                }
            };

            if (currentIndexRef.current > targetTextRef.current.length) {
                currentIndexRef.current = targetTextRef.current.length;
                setDisplayedText(targetTextRef.current);
            } else if (currentIndexRef.current < targetTextRef.current.length) {
                typingTimerRef.current = setInterval(typeNextChar, 30);
            }
        }

        return () => {
            if (typingTimerRef.current) {
                clearInterval(typingTimerRef.current);
            }
        };
    }, [answer]);

    const handleClick = () => {
        // 답변이 완성된 경우만 선택 가능
        if (answer && onSelect) {
            onSelect(isSelected ? null : index);
        }
    };

    return (
        <div
            className="w-full flex flex-col rounded-[10px] cursor-pointer transition-all"
            style={{
                marginBottom: '10px',
                borderRadius: '10px',
                padding: '4px',
            }}
            onClick={handleClick}
        >
            {/* 질문칸 */}
            <div className="self-start">
                <div
                    className="inline-block rounded-[10px] px-[20px] py-[10px]"
                    style={{ backgroundColor: 'var(--question-beige)' }}
                >
                    <div className="text-[20px] font-bold text-black whitespace-pre-wrap break-words"
                        style={{ fontFamily: 'Noto Sans KR' }}>
                        {question || ''}
                    </div>
                </div>
            </div>

            {/* 답변칸 */}
            <div className="w-auto flex items-start relative px-[20px] py-[10px] rounded-[10px]">
                <div className="flex-1">
                    <div className="text-[16px] text-black whitespace-pre-wrap break-words"
                        style={{ fontFamily: 'Noto Sans KR' }}>
                        {displayedText || ''}
                    </div>
                </div>
            </div>

            {/* 참고자료: 답변이 있고 참고자료/청크가 있을 때만 표시 */}
            {showRefButton && (
                <div className="mt-2 pl-[20px] pb-2 flex flex-col gap-2" onClick={(e) => e.stopPropagation()}>
                    <div className="text-[14px] font-bold text-black" style={{ fontFamily: 'Noto Sans KR' }}>
                        [참고자료]
                    </div>
                    <button
                        type="button"
                        className="rounded-[5px] font-bold text-black transition-opacity hover:opacity-90"
                        style={{
                            width: '108px',
                            height: '45px',
                            backgroundColor: '#FAEACE',
                            fontFamily: 'Noto Sans KR',
                        }}
                        onClick={() => {
                            if (onOpenReference) {
                                onOpenReference({
                                    chunkContent: (chunkContent && chunkContent.trim()) ? chunkContent.trim() : '',
                                    references: references || [],
                                    answer: answer || '',
                                });
                            }
                        }}
                    >
                        참고자료 보기
                    </button>
                </div>
            )}
        </div>
    );
}

export default ChatSet;