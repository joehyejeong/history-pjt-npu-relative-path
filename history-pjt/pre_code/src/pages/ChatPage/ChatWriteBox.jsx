import React, { useState } from 'react';
import ChatButton from './ChatButton';
import IconButton from '../../components/IconButton';

function ChatWriteBox({
    objectives = [],
    onSendMessage,
    responseTime,
    tokenSpeed,
    showPerformancePanel,
    onTogglePerformancePanel,
}) {
    const [message, setMessage] = useState('');
    const [showObjectives, setShowObjectives] = useState(false);

    const DEFAULT_FOLLOW_UP = {
        keyword: '이어서',
        question: '이어서 설명해주세요',
        objective: '직전 답변을 더 자세히 이어서 질문합니다.',
    };

    const keywords = (Array.isArray(objectives) ? objectives : [])
        .filter((o) => o && typeof o === 'object' && o.keyword && o.question)
        .map((o) => ({ keyword: String(o.keyword).trim(), question: String(o.question).trim() }))
        .filter((o) => o.keyword && o.question)
        .filter((o, idx, arr) => arr.findIndex((x) => x.keyword === o.keyword) === idx);

    const handleKeywordClick = (keywordData) => {
        if (keywordData && keywordData.question) {
            setMessage(keywordData.question);
        } else {
            const foundKeyword = keywords.find(k => k.keyword === keywordData);
            if (foundKeyword) {
                setMessage(foundKeyword.question);
            }
        }
    };

    const handleSend = () => {
        if (message.trim()) {
            onSendMessage(message);
            setMessage('');
        }
    };

    const isSendDisabled = !message.trim();

    return (
        <div
            className="w-full h-[156px] mx-auto rounded-[10px] flex flex-col"
            style={{ maxWidth: '1176px', backgroundColor: 'var(--question-beige)' }}
        >
            {/* 텍스트 입력 영역 */}
            <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="질문을 입력하세요"
                className="flex-1 px-[20px] pt-[20px] resize-none border-none outline-none chat-textarea"
                style={{
                    backgroundColor: 'transparent',
                    fontFamily: 'Noto Sans KR',
                    fontSize: '20px',
                    fontWeight: 'normal',
                    color: 'rgba(0, 0, 0)'
                }}
            />
            <style>{`
                .chat-textarea::placeholder {
                    color: rgba(0, 0, 0, 0.5);
                }
            `}</style>

            {/* 키워드 버튼들과 전송 버튼 - 채팅창 하단 */}
            <div className="flex justify-between items-center gap-3 px-[10px] pb-[10px]">
                {/* 키워드 버튼들 */}
                <div className="flex gap-[10px] flex-shrink-0">
                    {keywords.map((keywordData, index) => (
                        <ChatButton
                            key={index}
                            keyword={keywordData.keyword}
                            onClick={() => handleKeywordClick(keywordData)}
                        />
                    ))}
                </div>

                {/* 학습목표 가로 스크롤 */}
                {Array.isArray(objectives) && objectives.filter((o) => o && (o.keyword || o.question)).length > 0 && (
                    <div
                        className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto py-1 custom-scrollbar"
                        style={{ fontFamily: 'Noto Sans KR' }}
                    >
                        {objectives
                            .filter((o) => o && (o.keyword || o.question))
                            .map((o, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                        if (o.question) setMessage(String(o.question));
                                    }}
                                    className="flex-shrink-0 px-3 py-2 rounded-lg border border-amber-200 hover:bg-amber-50/80 text-left max-w-[280px]"
                                    style={{ backgroundColor: 'rgba(255,255,255,0.7)' }}
                                >
                                    <span className="text-[13px] font-bold text-black block truncate">
                                        {o.keyword ? `키워드: ${o.keyword}` : `학습목표 ${idx + 1}`}
                                    </span>
                                    {o.question && (
                                        <span className="text-[12px] text-gray-700 block truncate mt-0.5">
                                            예시: {o.question}
                                        </span>
                                    )}
                                </button>
                            ))}
                    </div>
                )}

                {/* 아이콘 버튼과 전송 버튼 */}
                <div className="flex items-center gap-[10px] flex-shrink-0">
                    {/* 학습목표 아이콘 버튼 */}
                    <IconButton
                        color="blue"
                        icon={<span className="text-sm font-bold">i</span>}
                        onClick={() => setShowObjectives(true)}
                    />

                    {/* 성능 모니터 버튼 */}
                    <button
                        type="button"
                        onClick={() => onTogglePerformancePanel?.()}
                        className="w-[52px] h-[52px] rounded-[10px] flex items-center justify-center border border-gray-200 hover:bg-gray-50 transition-colors"
                        style={{
                            backgroundColor: showPerformancePanel ? 'rgba(255, 247, 237, 1)' : 'white',
                        }}
                        title="성능 모니터"
                    >
                        <span className="text-lg">⚡</span>
                    </button>

                    {/* 전송 버튼 */}
                    <button
                        onClick={handleSend}
                        disabled={isSendDisabled}
                        className={`w-[108px] h-[52px] rounded-[10px] flex items-center justify-center transition-opacity ${isSendDisabled ? 'opacity-50 cursor-not-allowed' : 'opacity-100'}`}
                        style={{
                            backgroundColor: 'var(--button-red)',
                            fontFamily: 'Noto Sans KR'
                        }}
                    >
                        <span className="text-[24px] font-bold text-white">
                            전송
                        </span>
                    </button>
                </div>
            </div>

            {/* 학습목표 모달 */}
            {showObjectives && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="w-[520px] max-w-[90vw] rounded-[20px] p-6 shadow-xl" style={{ backgroundColor: 'white' }}>
                        <div className="flex items-center justify-between mb-4">
                            <p className="text-[18px] font-bold text-black" style={{ fontFamily: 'Noto Sans KR' }}>
                                학습목표 / 키워드 / 예시질문
                            </p>
                            <button
                                type="button"
                                onClick={() => setShowObjectives(false)}
                                className="text-black text-xl leading-none hover:opacity-70"
                                aria-label="닫기"
                            >
                                ✕
                            </button>
                        </div>

                        {Array.isArray(objectives) && objectives.length > 0 ? (
                            <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-2">
                                <div className="rounded-xl border border-gray-200 p-3">
                                    <div className="text-[14px] font-bold text-black" style={{ fontFamily: 'Noto Sans KR' }}>
                                        키워드: {DEFAULT_FOLLOW_UP.keyword}
                                    </div>
                                    <div className="text-[13px] text-gray-800 mt-1 whitespace-pre-wrap" style={{ fontFamily: 'Noto Sans KR' }}>
                                        목표: {DEFAULT_FOLLOW_UP.objective}
                                    </div>
                                    <button
                                        type="button"
                                        className="mt-2 text-left w-full rounded-lg px-3 py-2 hover:bg-gray-50 border border-gray-100"
                                        onClick={() => {
                                            setMessage(DEFAULT_FOLLOW_UP.question);
                                            setShowObjectives(false);
                                        }}
                                        style={{ fontFamily: 'Noto Sans KR' }}
                                    >
                                        <div className="text-[13px] text-gray-600">예시질문</div>
                                        <div className="text-[14px] text-black font-bold whitespace-pre-wrap">
                                            {DEFAULT_FOLLOW_UP.question}
                                        </div>
                                    </button>
                                </div>

                                {objectives.map((o, idx) => (
                                    <div key={idx} className="rounded-xl border border-gray-200 p-3">
                                        <div className="text-[14px] font-bold text-black" style={{ fontFamily: 'Noto Sans KR' }}>
                                            {o?.keyword ? `키워드: ${o.keyword}` : `학습목표 ${idx + 1}`}
                                        </div>
                                        {o?.objective && (
                                            <div className="text-[13px] text-gray-800 mt-1 whitespace-pre-wrap" style={{ fontFamily: 'Noto Sans KR' }}>
                                                목표: {o.objective}
                                            </div>
                                        )}
                                        {o?.question && (
                                            <button
                                                type="button"
                                                className="mt-2 text-left w-full rounded-lg px-3 py-2 hover:bg-gray-50 border border-gray-100"
                                                onClick={() => {
                                                    setMessage(String(o.question));
                                                    setShowObjectives(false);
                                                }}
                                                style={{ fontFamily: 'Noto Sans KR' }}
                                            >
                                                <div className="text-[13px] text-gray-600">예시질문</div>
                                                <div className="text-[14px] text-black font-bold whitespace-pre-wrap">
                                                    {o.question}
                                                </div>
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <div className="rounded-xl border border-gray-200 p-3">
                                    <div className="text-[14px] font-bold text-black" style={{ fontFamily: 'Noto Sans KR' }}>
                                        키워드: {DEFAULT_FOLLOW_UP.keyword}
                                    </div>
                                    <div className="text-[13px] text-gray-800 mt-1 whitespace-pre-wrap" style={{ fontFamily: 'Noto Sans KR' }}>
                                        목표: {DEFAULT_FOLLOW_UP.objective}
                                    </div>
                                    <button
                                        type="button"
                                        className="mt-2 text-left w-full rounded-lg px-3 py-2 hover:bg-gray-50 border border-gray-100"
                                        onClick={() => {
                                            setMessage(DEFAULT_FOLLOW_UP.question);
                                            setShowObjectives(false);
                                        }}
                                        style={{ fontFamily: 'Noto Sans KR' }}
                                    >
                                        <div className="text-[13px] text-gray-600">예시질문</div>
                                        <div className="text-[14px] text-black font-bold whitespace-pre-wrap">
                                            {DEFAULT_FOLLOW_UP.question}
                                        </div>
                                    </button>
                                </div>
                                <p className="text-[14px] text-gray-600" style={{ fontFamily: 'Noto Sans KR' }}>
                                    어드민에서 학습목표(키워드/예시질문)를 추가로 등록하면 여기와 하단 버튼에 함께 표시됩니다.
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default ChatWriteBox;