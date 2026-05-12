import React from 'react';

/**
 * 공통 모달 (AdminPage, ChatPage와 동일한 형식)
 * - 배경: bg-black/50
 * - 버튼: 호버 시 색상 변화 (opacity)
 */
const Modal = ({
    isOpen,
    onClose,
    title,
    message,
    primaryLabel,
    primaryOnClick,
    primaryDisabled = false,
    secondaryLabel,
    secondaryOnClick,
    showCloseButton = true,
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div
                className="relative w-[480px] rounded-[20px] p-6 shadow-xl"
                style={{ backgroundColor: 'white' }}
            >
                {showCloseButton && (
                    <button
                        type="button"
                        onClick={onClose}
                        className="absolute top-4 right-4 text-black text-xl leading-none hover:opacity-70"
                        aria-label="닫기"
                    >
                        ✕
                    </button>
                )}
                {title && (
                    <p className="text-[18px] text-center mb-2 text-black" style={{ fontFamily: 'Noto Sans KR' }}>
                        {title}
                    </p>
                )}
                {message && (
                    <p className={`text-center mb-6 text-black whitespace-pre-line ${title ? 'text-[14px] text-gray-600' : 'text-[18px]'}`} style={{ fontFamily: 'Noto Sans KR' }}>
                        {message}
                    </p>
                )}
                <div className="flex gap-3 justify-center">
                    {secondaryLabel && secondaryOnClick && (
                        <button
                            type="button"
                            onClick={secondaryOnClick}
                            className="px-8 py-3 rounded-[50px] text-[16px] font-bold shadow-[2px_2px_0px_rgba(0,0,0,0.15)] transition-all duration-200 hover:opacity-90"
                            style={{ backgroundColor: 'var(--point-gray)', color: 'white', fontFamily: 'Noto Sans KR' }}
                        >
                            {secondaryLabel}
                        </button>
                    )}
                    {primaryLabel && primaryOnClick && (
                        <button
                            type="button"
                            onClick={primaryDisabled ? undefined : primaryOnClick}
                            disabled={primaryDisabled}
                            className={`px-8 py-3 rounded-[50px] text-[16px] font-bold shadow-[2px_2px_0px_rgba(0,0,0,0.15)] transition-all duration-200 ${primaryDisabled ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-90'}`}
                            style={{ backgroundColor: 'var(--point-red)', color: 'white', fontFamily: 'Noto Sans KR' }}
                        >
                            {primaryLabel}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Modal;
