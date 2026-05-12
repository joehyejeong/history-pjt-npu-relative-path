import React from 'react';
import LeftCard from './LeftCard';
import RightIcons from './RightIcons';

const ChoiceCard = ({
    character,
    isSelected,
    onCardClick,
    onInfoClick,
    onRecordClick,
}) => {
    return (
        <div className="flex items-start" style={{ gap: '8px' }}>
            <LeftCard
                character={character}
                isSelected={isSelected}
                onCardClick={onCardClick}
            />
            <RightIcons
                characterId={character.id}
                onInfoClick={onInfoClick}
                onRecordClick={onRecordClick}
            />
        </div>
    );
};

export default ChoiceCard;