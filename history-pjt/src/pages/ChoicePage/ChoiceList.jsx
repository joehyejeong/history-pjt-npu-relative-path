import React from 'react';

// Admin ERA_OPTIONS와 동일한 id 사용 (필터 연동)
const ERA_LIST = [
    { id: 'gojoseon', name: '고조선', subtitle: '' },
    { id: 'samtong-nambuk', name: '삼국시대와 남북국시대', subtitle: '' },
    { id: 'goryeo', name: '고려 시대', subtitle: '' },
    { id: 'joseon-early', name: '조선 전기', subtitle: '(건국 ~ 임진왜란)' },
    { id: 'joseon-late-republic', name: '조선 후기 ~ 대한민국', subtitle: '(임진왜란 이후 ~ 경술국치)' },
    { id: 'colonial-modern', name: '일제강점기와 현대', subtitle: '' }
];

const ChoiceList = ({ selectedEra, onEraSelect }) => {
    const eras = ERA_LIST;

    return (
        <div className="relative">
            {/* 상단 장식 원 */}
            <div
                className="absolute w-10 h-10 rounded-full -top-5 left-1/2 transform -translate-x-1/2"
                style={{
                    backgroundColor: 'var(--point-orange)',
                    boxShadow: '2px 2px 0px rgba(0, 0, 0, 0.25)'
                }}
            />

            {/* 메인 컨테이너 */}
            <div
                className="w-[290px] h-[538px] bg-white rounded-[20px] p-6"
                style={{
                    boxShadow: '2px 2px 0px rgba(0, 0, 0, 0.25)'
                }}
            >
                {/* 시대 목록 */}
                <div className="space-y-1">
                    {eras.map((era) => (
                        <div key={era.id}>
                            <button
                                onClick={() => onEraSelect(era.id)}
                                className={`
                                    w-full text-left p-3 rounded-lg transition-all duration-200
                                    ${selectedEra === era.id
                                        ? 'text-black font-bold'
                                        : 'text-[#B1B1B1] hover:text-black hover:bg-gray-50'
                                    }
                                `}
                                style={{
                                    backgroundColor: selectedEra === era.id ? 'var(--point-light-yellow)' : 'transparent',
                                    fontSize: '20px'
                                }}
                            >
                                <div className="flex items-center justify-between">
                                    <div>
                                        <div className="font-bold" style={{ fontFamily: 'Noto Sans KR' }}>
                                            {era.name}
                                        </div>
                                        {era.subtitle && (
                                            <div
                                                className="mt-1"
                                                style={{
                                                    fontSize: '16px',
                                                    fontFamily: 'Noto Sans KR',
                                                    color: selectedEra === era.id ? '#666' : '#B1B1B1'
                                                }}
                                            >
                                                {era.subtitle}
                                            </div>
                                        )}
                                    </div>
                                    {selectedEra === era.id && (
                                        <div className="text-2xl" style={{ color: 'var(--point-orange)' }}>
                                            <svg
                                                className="w-6 h-6"
                                                fill="currentColor"
                                                viewBox="0 0 24 24"
                                            >
                                                <path d="M8.59 16.59L13.17 12L8.59 7.41L10 6L16 12L10 18L8.59 16.59Z" />
                                            </svg>
                                        </div>
                                    )}
                                </div>
                            </button>
                            {era.id !== eras[eras.length - 1].id && (
                                <div className="h-px bg-gray-200 my-1" />
                            )}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default ChoiceList;
