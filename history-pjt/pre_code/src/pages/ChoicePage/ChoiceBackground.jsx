import React, { useState } from 'react';
import ChoiceCard from './ChoiceCard';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import BearIcon from '../../assets/bear.svg';

const ChoiceBackground = ({
    characters,
    selectedCharacter,
    onCardClick,
    onInfoClick,
    onRecordClick,
}) => {
    const PER_PAGE = 6;
    const [currentPage, setCurrentPage] = useState(1);
    const totalPages = Math.max(1, Math.ceil(characters.length / PER_PAGE));
    const start = (currentPage - 1) * PER_PAGE;
    const pageChars = characters.slice(start, start + PER_PAGE);
    const topRowCharacters = pageChars.slice(0, 3);
    const bottomRowCharacters = pageChars.slice(3, 6);

    const handleNextPage = () => {
        if (currentPage < totalPages) setCurrentPage(currentPage + 1);
    };

    const handlePrevPage = () => {
        if (currentPage > 1) setCurrentPage(currentPage - 1);
    };

    return (
        <div className="relative">
            <div className="relative w-[769px] h-[541px] bg-[var(--bg-dark-yellow)] rounded-[20px]">
                <div className="absolute w-[768px] h-[42px] bg-[var(--point-orange)] rounded-[5px] shadow-[2px_2px_0px_rgba(0,0,0,0.25)] bottom-[284px] left-0" />
                <div className="absolute w-[768px] h-[42px] bg-[var(--point-orange)] rounded-[5px] shadow-[2px_2px_0px_rgba(0,0,0,0.25)] bottom-[58px] left-0" />

                {/* 상단 카드들(1~3번): 왼쪽부터 순서대로, 화면 위쪽 */}
                <div className="absolute w-full flex justify-start items-center gap-6 pl-6 bottom-[305px] z-10">
                    {topRowCharacters.length === 0 ? (
                        <p className="text-[18px] text-gray-500" style={{ fontFamily: 'Noto Sans KR' }}>
                            이 시대에 등록된 인물이 없습니다. 어드민에서 추가해 주세요.
                        </p>
                    ) : topRowCharacters.map((character) => (
                        <ChoiceCard
                            key={character.id}
                            character={character}
                            isSelected={selectedCharacter === character.id}
                            onCardClick={() => onCardClick(character)}
                            onInfoClick={() => onInfoClick(character.id)}
                            onRecordClick={() => onRecordClick(character.id)}
                        />
                    ))}
                </div>

                {/* 하단 카드들(4~6번): 왼쪽부터 순서대로, 화면 아래쪽 */}
                <div className="absolute w-full flex justify-start items-center gap-6 pl-6 bottom-[79px] z-10">
                    {bottomRowCharacters.map((character) => (
                        <ChoiceCard
                            key={character.id}
                            character={character}
                            isSelected={selectedCharacter === character.id}
                            onCardClick={() => onCardClick(character)}
                            onInfoClick={() => onInfoClick(character.id)}
                            onRecordClick={() => onRecordClick(character.id)}
                        />
                    ))}
                </div>

                {/* 페이지네이션 */}
                <div className="absolute bottom-[11px] left-0 right-0 flex items-center justify-center">
                    {currentPage > 1 && (
                        <button onClick={handlePrevPage}
                            className="absolute left-1/2 -translate-x-[calc(100%+30px)] text-[20px] font-['Noto_Sans_KR'] bg-transparent border-none cursor-pointer flex items-center">
                            이전 목록
                            <ChevronLeft size={20} className="ml-1" style={{ color: 'var(--button-blue)' }} />
                        </button>
                    )}
                    <span className="text-[20px] font-['Noto_Sans_KR']">{currentPage}/{totalPages}</span>
                    {currentPage < totalPages && (
                        <button onClick={handleNextPage}
                            className="absolute left-1/2 translate-x-[30px] text-[20px] font-['Noto_Sans_KR'] bg-transparent border-none cursor-pointer flex items-center">
                            <ChevronRight size={20} className="mr-1" style={{ color: 'var(--button-blue)' }} />
                            다음 목록
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ChoiceBackground;