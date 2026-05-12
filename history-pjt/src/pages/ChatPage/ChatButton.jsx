import React from 'react';

function ChatButton({ keyword, onClick }) {
    return (
        <button
            onClick={onClick}
            className="w-[140px] h-[50px] rounded-[10px] flex items-center justify-center"
            style={{
                backgroundColor: 'var(--bg-chat-beige)',
                fontFamily: 'Noto Sans KR'
            }}
        >
            <span className="text-[20px] font-bold text-black">
                {keyword}
            </span>
        </button>
    );
}

export default ChatButton;
