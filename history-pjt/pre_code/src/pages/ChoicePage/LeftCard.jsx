import React, { useState } from 'react';

const LeftCard = ({ character, isSelected, onCardClick }) => {
    const [isHovered, setIsHovered] = useState(false);
    const isHighlight = isHovered;

    return (
        <div
            className="relative w-[168px] h-[192px] rounded-[10px] cursor-pointer transition-all duration-200"
            style={{
                backgroundColor: isHighlight ? 'var(--button-red)' : 'white',
                border: isHighlight ? '5px solid white' : 'none',
                boxShadow: '4px 4px 0px rgba(0, 0, 0, 0.25)'
            }}
            onClick={onCardClick}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            {/* 캐릭터 이미지 */}
            <div
                className="w-[144px] h-[108px] rounded-[10px] overflow-hidden mx-auto bg-gray-200 flex items-center justify-center"
                style={{ marginTop: '12px' }}
            >
                {character.image ? (
                    <img
                        src={character.image}
                        alt={character.name}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <span className="text-gray-400 text-sm" style={{ fontFamily: 'Noto Sans KR' }}>이미지 없음</span>
                )}
            </div>

            {/* 캐릭터 이름 */}
            <div
                className="absolute"
                style={{
                    bottom: '20px',
                    left: '50%',
                    transform: 'translateX(-50%)'
                }}
            >
                <div
                    className="rounded-[50px] shadow-sm"
                    style={{
                        width: '140px',
                        height: '35px',
                        backgroundColor: isHighlight ? 'white' : 'var(--button-red)',
                        boxShadow: '4px 4px 0px rgba(0, 0, 0, 0.25)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingLeft: '25px',
                        paddingRight: '25px'
                    }}
                >
                    <span
                        className="font-bold text-gray-800 whitespace-nowrap overflow-hidden"
                        style={{
                            fontSize: '20px',
                            fontFamily: 'Noto Sans KR'
                        }}
                    >
                        {character.name}
                    </span>
                </div>
            </div>
        </div>
    );
};

export default LeftCard;
