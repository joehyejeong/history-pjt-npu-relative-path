import React, { useEffect, useRef } from 'react';
import ChatSet from './ChatSet';

function ChatBox({ characterName = '인물', chatSets = [], selectedHistoryIndex, onSelectHistory, onOpenReference }) {
    const scrollContainerRef = useRef(null);
    const lastChatSetRef = useRef(null);
    const autoScrollEnabledRef = useRef(true);
    const isUserScrollingRef = useRef(false);
    const scrollTimeoutRef = useRef(null);

    useEffect(() => {
        const container = scrollContainerRef.current;
        if (!container) return;

        const handleScroll = () => {
            if (!container) return;
            const { scrollTop, scrollHeight, clientHeight } = container;
            const isNearBottom = scrollHeight - scrollTop - clientHeight < 100;
            isUserScrollingRef.current = true;
            autoScrollEnabledRef.current = isNearBottom;

            if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
            scrollTimeoutRef.current = setTimeout(() => {
                isUserScrollingRef.current = false;
            }, 150);
        };

        container.addEventListener('scroll', handleScroll);
        return () => {
            container.removeEventListener('scroll', handleScroll);
            if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
        };
    }, []);

    useEffect(() => {
        if (scrollContainerRef.current && chatSets.length > 0 && autoScrollEnabledRef.current) {
            const timeoutId = setTimeout(() => {
                if (scrollContainerRef.current && autoScrollEnabledRef.current) {
                    scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
                }
            }, 50);
            return () => clearTimeout(timeoutId);
        }
    }, [chatSets.length]);

    useEffect(() => {
        if (chatSets.length > 0 && autoScrollEnabledRef.current) {
            const lastAnswer = chatSets[chatSets.length - 1]?.answer || '';
            if (lastAnswer !== lastChatSetRef.current) {
                lastChatSetRef.current = lastAnswer;
                const scrollInterval = setInterval(() => {
                    if (scrollContainerRef.current && autoScrollEnabledRef.current) {
                        const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
                        const isNearBottom = scrollHeight - scrollTop - clientHeight < 100;
                        if (isNearBottom) {
                            scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
                        }
                    }
                }, 100);
                return () => clearInterval(scrollInterval);
            }
        }
    }, [chatSets]);

    return (
        <div
            ref={scrollContainerRef}
            className="w-full h-full rounded-[10px] overflow-y-auto custom-scrollbar"
            style={{ backgroundColor: 'var(--bg-chat-beige)', padding: '22px' }}
        >
            {/* 기본 인사 텍스트 */}
            <div className="text-[20px] font-bold text-black mb-[22px] pl-[20px]"
                style={{ fontFamily: 'Noto Sans KR' }}>
                <p>나는 {characterName}이란다.</p>
                <p className="text-[16px] font-normal mt-[10px]">
                    나에게 궁금한 것이 있었다면 얼마든지 물어보거라.
                </p>
            </div>

            {/* ChatSet 컴포넌트들 - index는 1-based (Python history_index와 맞춤) */}
            {chatSets.map((chatSet, index) => (
                <ChatSet
                    key={index}
                    index={index + 1}
                    question={chatSet.question}
                    answer={chatSet.answer}
                    references={chatSet.references}
                    chunkContent={chatSet.chunk_content}
                    referenceSpan={chatSet.reference_span}
                    isSelected={selectedHistoryIndex === index + 1}
                    onSelect={onSelectHistory}
                    onOpenReference={onOpenReference}
                />
            ))}
        </div>
    );
}

export default ChatBox;