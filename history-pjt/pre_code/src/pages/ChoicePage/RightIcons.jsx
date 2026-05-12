import React from 'react';
import IconButton from '../../components/IconButton';
import Tooltip from '../../components/Tooltip';

const RightIcons = ({ characterId, onInfoClick, onRecordClick }) => {
    return (
        <div className="flex flex-col" style={{ gap: '12px' }}>
            {/* 정보 버튼 */}
            <Tooltip content="질문 리스트" position="right">
                <IconButton
                    color="blue"
                    icon={<span className="text-sm font-bold">i</span>}
                    onClick={onInfoClick}
                    size="w-8 h-8"
                />
            </Tooltip>

            {/* 기록 확인 버튼 */}
            <Tooltip content="보고서 작성하기" position="right">
                <IconButton
                    color="green"
                    icon={
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
                        </svg>
                    }
                    onClick={onRecordClick}
                    size="w-8 h-8"
                />
            </Tooltip>
        </div>
    );
};

export default RightIcons;