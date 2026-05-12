import React from 'react';

/**
 * 인물 보고서 모달.
 * ChoicePage에서 초록 버튼(보고서) 클릭 시 열리는 모달 래퍼.
 */
function ReportPage({ open, character, onClose }) {
    if (!open) return null;
    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
            <div
                className="rounded-[20px] p-6 shadow-xl max-w-2xl w-full max-h-[80vh] overflow-y-auto"
                style={{ backgroundColor: 'white' }}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-[20px] font-bold" style={{ fontFamily: 'Noto Sans KR' }}>
                        {character?.name ? `${character.name} 보고서` : '보고서'}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-gray-500 hover:text-black"
                        aria-label="닫기"
                    >
                        ✕
                    </button>
                </div>
                <p className="text-[14px] text-gray-600" style={{ fontFamily: 'Noto Sans KR' }}>
                    보고서 내용을 입력할 수 있는 영역입니다.
                </p>
            </div>
        </div>
    );
}

export default ReportPage;
