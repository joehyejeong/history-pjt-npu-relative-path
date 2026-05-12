import React, { useMemo, useState } from 'react';
import { ERA_OPTIONS } from './AdminPage';

const CRITERIA_OPTIONS = [
    { value: 'all', label: '전체' },
    { value: 'name', label: '이름' },
    { value: 'era', label: '시대' },
];

const SORT_OPTIONS = [
    { value: 'asc', label: '오름차순' },
    { value: 'desc', label: '내림차순' },
];

function AdminChoice({
    characters,
    searchCriteria,
    setSearchCriteria,
    sortOrder,
    setSortOrder,
    eraFilter,
    setEraFilter,
    searchQuery,
    setSearchQuery,
    onOpenUpdate,
    onDeleteClick,
}) {
    const [localSearch, setLocalSearch] = useState('');

    const eraLabels = useMemo(() => {
        const map = {};
        ERA_OPTIONS.forEach((o) => {
            if (o.value) map[o.value] = o.label;
        });
        return map;
    }, []);

    const filteredCharacters = useMemo(() => {
        let list = [...characters];

        if (searchCriteria === 'all') {
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                list = list.filter((c) => c.name.toLowerCase().includes(q));
            }
        } else if (searchCriteria === 'name') {
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                list = list.filter((c) => c.name.toLowerCase().includes(q));
            }
            list.sort((a, b) => {
                const cmp = a.name.localeCompare(b.name, 'ko');
                return sortOrder === 'asc' ? cmp : -cmp;
            });
        } else if (searchCriteria === 'era') {
            if (eraFilter) list = list.filter((c) => c.era === eraFilter);
            const order = ERA_OPTIONS.filter((o) => o.value).map((o) => o.value);
            list.sort((a, b) => {
                const ia = order.indexOf(a.era);
                const ib = order.indexOf(b.era);
                if (ia !== ib) return sortOrder === 'asc' ? ia - ib : ib - ia;
                return a.name.localeCompare(b.name, 'ko');
            });
        }
        return list;
    }, [characters, searchCriteria, searchQuery, eraFilter, sortOrder]);

    const handleSearch = () => {
        setSearchQuery(localSearch);
    };

    return (
        <div className="space-y-4">
            {/* 검색/필터 바 */}
            <div
                className="flex flex-wrap items-center gap-3 rounded-xl p-4"
                style={{ backgroundColor: 'var(--title-beige)' }}
            >
                <select
                    value={searchCriteria}
                    onChange={(e) => setSearchCriteria(e.target.value)}
                    className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-offset-1"
                    style={{
                        backgroundColor: 'var(--point-orange)',
                        color: 'white',
                        fontFamily: 'Noto Sans KR, sans-serif',
                    }}
                >
                    {CRITERIA_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                            {o.label}
                        </option>
                    ))}
                </select>

                {searchCriteria === 'name' && (
                    <select
                        value={sortOrder}
                        onChange={(e) => setSortOrder(e.target.value)}
                        className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-offset-1"
                        style={{
                            backgroundColor: 'var(--point-orange)',
                            color: 'white',
                            fontFamily: 'Noto Sans KR, sans-serif',
                        }}
                    >
                        {SORT_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                )}

                {searchCriteria === 'era' && (
                    <select
                        value={eraFilter}
                        onChange={(e) => setEraFilter(e.target.value)}
                        className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-offset-1 min-w-[200px]"
                        style={{
                            backgroundColor: 'var(--point-orange)',
                            color: 'white',
                            fontFamily: 'Noto Sans KR, sans-serif',
                        }}
                    >
                        {ERA_OPTIONS.filter((o) => o.value).map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                )}

                {searchCriteria === 'era' && (
                    <select
                        value={sortOrder}
                        onChange={(e) => setSortOrder(e.target.value)}
                        className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-offset-1"
                        style={{
                            backgroundColor: 'var(--point-orange)',
                            color: 'white',
                            fontFamily: 'Noto Sans KR, sans-serif',
                        }}
                    >
                        {SORT_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                )}

                <input
                    type="text"
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                    placeholder="검색어를 입력하세요"
                    className="flex-1 min-w-[180px] px-4 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-orange-300"
                    style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                />
                <button
                    type="button"
                    onClick={handleSearch}
                    className="px-5 py-2 rounded-lg text-sm font-bold text-white shadow-[2px_2px_0px_rgba(0,0,0,0.15)]"
                    style={{ backgroundColor: 'var(--button-red)', fontFamily: 'Noto Sans KR, sans-serif' }}
                >
                    검색
                </button>
            </div>

            {/* 인물 목록 */}
            <div
                className="rounded-xl p-4 max-h-[60vh] overflow-y-auto custom-scrollbar"
                style={{ backgroundColor: 'var(--title-beige)' }}
            >
                <div className="space-y-4">
                    {filteredCharacters.length === 0 ? (
                        <p className="text-center py-8 text-gray-500" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                            검색 결과가 없습니다.
                        </p>
                    ) : (
                        filteredCharacters.map((char) => (
                            <div
                                key={char.id}
                                className="flex items-center gap-4 p-3 rounded-xl border border-white/60"
                                style={{ backgroundColor: 'var(--point-light-yellow)' }}
                            >
                                <div
                                    className="w-20 h-20 rounded-lg flex-shrink-0 overflow-hidden flex items-center justify-center bg-white/50"
                                    style={{ border: '1px solid rgba(0,0,0,0.1)' }}
                                >
                                    {(char.imageLendingUrl ?? char.imageUrl) ? (
                                        <img src={char.imageLendingUrl ?? char.imageUrl} alt={char.name} className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-2xl text-gray-400">👤</span>
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-medium text-black truncate" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                        {char.name}
                                    </p>
                                    {char.era && (
                                        <p className="text-sm text-gray-600" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                            {eraLabels[char.era] ?? char.era}
                                        </p>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 flex-shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => onOpenUpdate(char.id)}
                                        className="px-4 py-2 rounded-lg text-sm font-medium text-white"
                                        style={{ backgroundColor: 'var(--point-orange)', fontFamily: 'Noto Sans KR, sans-serif' }}
                                    >
                                        수정하기
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onDeleteClick(char)}
                                        className="px-4 py-2 rounded-lg text-sm font-medium text-white"
                                        style={{ backgroundColor: 'var(--point-gray)', fontFamily: 'Noto Sans KR, sans-serif' }}
                                    >
                                        삭제하기
                                    </button>
                                    <span
                                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-white whitespace-nowrap"
                                        style={{
                                            backgroundColor: char.vectorLearned ? 'var(--point-green)' : 'var(--point-red)',
                                            fontFamily: 'Noto Sans KR, sans-serif',
                                        }}
                                    >
                                        {char.vectorLearned ? '백터 학습 완료!' : '백터 학습 중입니다.'}
                                    </span>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}

export default AdminChoice;
