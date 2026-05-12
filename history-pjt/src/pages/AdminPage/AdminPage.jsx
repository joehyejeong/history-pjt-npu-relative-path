// AdminPage.jsx - 목업 제거하고 IPC 연동
import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminChoice from './AdminChoice';
import AdminCreate from './AdminCreate';
import AdminUpdate from './AdminUpdate';
import BackIcon from '../../assets/back.svg';

export const ERA_OPTIONS = [
    { value: '', label: '--' },
    { value: 'gojoseon', label: '고조선' },
    { value: 'samtong-nambuk', label: '삼국시대와 남북국시대' },
    { value: 'goryeo', label: '고려 시대' },
    { value: 'joseon-early', label: '조선 전기' },
    { value: 'joseon-late-republic', label: '조선 후기 ~ 대한민국' },
    { value: 'colonial-modern', label: '일제강점기와 현대' },
];

function toLocalFileUrl(p) {
    if (!p) return null;
    if (typeof p !== 'string') return null;
    if (p.startsWith('localfile://')) return p;
    return `localfile://${encodeURIComponent(p)}`;
}

function toUIChar(c) {
    return {
        id: c.id,
        name: c.name,
        era: c.era,
        imageChatUrl: c.image_chat ? toLocalFileUrl(c.image_chat) : null,
        imageLendingUrl: c.image_lending ? toLocalFileUrl(c.image_lending) : null,
        vectorLearned: c.embedded,
        objectives: Array.isArray(c.objectives) ? c.objectives : [],
        dataPdfs: Array.isArray(c.data_pdfs) ? c.data_pdfs : [],
        characterNames: Array.isArray(c.character_names) ? c.character_names : [],
        _raw: c,
    };
}

function AdminPage() {
    const navigate = useNavigate();
    const [characters, setCharacters] = useState([]);
    const [searchCriteria, setSearchCriteria] = useState('all');
    const [sortOrder, setSortOrder] = useState('asc');
    const [eraFilter, setEraFilter] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showUpdateModal, setShowUpdateModal] = useState(false);
    const [editingCharacterId, setEditingCharacterId] = useState(null);
    const [deleteConfirm, setDeleteConfirm] = useState(null);
    const [embeddingIds, setEmbeddingIds] = useState(new Set());
    const [npuReady, setNpuReady] = useState(false);

    // ── NPU 준비 상태 폴링 ──
    useEffect(() => {
        let cancelled = false;

        const checkNpu = async () => {
            try {
                const res = await fetch('http://127.0.0.1:8000/health');
                const data = await res.json();
                if (!cancelled && data.npu_ready) {
                    setNpuReady(true);
                }
            } catch (e) {}
        };

        checkNpu();
        const interval = setInterval(() => {
            if (npuReady) return;
            checkNpu();
        }, 3000);

        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [npuReady]);

    // ── 모달 핸들러 ──
    const handleOpenCreate = useCallback(() => setShowCreateModal(true), []);
    const handleCloseCreate = useCallback(() => setShowCreateModal(false), []);

    const handleOpenUpdate = useCallback((id) => {
        setEditingCharacterId(id);
        setShowUpdateModal(true);
    }, []);
    const handleCloseUpdate = useCallback(() => {
        setEditingCharacterId(null);
        setShowUpdateModal(false);
    }, []);

    const handleDeleteClick = useCallback((char) => {
        setDeleteConfirm({ id: char.id, name: char.name });
    }, []);
    const handleDeleteCancel = useCallback(() => setDeleteConfirm(null), []);

    // ── 초기 로드 ──
    useEffect(() => {
        loadCharacters();
    }, []);

    const loadCharacters = async () => {
        const res = await window.electronAPI.admin.getAllCharacters();
        if (res.success) {
            setCharacters(res.characters.map(toUIChar));
        } else {
            console.error('인물 목록 로드 실패:', res.error);
        }
    };

    // ── 추가 ──
    const handleSaveCreate = useCallback(async (formData) => {
        const imageChatPath = formData.imageChatFile?.path || null;
        const imageLendingPath = formData.imageLendingFile?.path || null;
        const dataPdfPaths = formData.dataFiles?.map(f => f.path).filter(Boolean) || [];

        const res = await window.electronAPI.admin.createCharacter({
            name: formData.name,
            era: formData.era,
            imageChatPath,
            imageLendingPath,
            objectives: formData.objectives,
            dataPdfPaths,
            characterNames: Array.isArray(formData.characterNames) ? formData.characterNames : [],
        });

        if (!res.success) {
            alert('저장 실패: ' + res.error);
            return;
        }

        setShowCreateModal(false);

        if (dataPdfPaths.length > 0) {
            if (!npuReady) {
                alert('NPU 모델이 아직 준비되지 않았습니다. 잠시 후 다시 시도해주세요.');
                setCharacters(prev => [...prev, toUIChar({ ...res.character, embedded: false })]);
                return;
            }

            const newId = res.character.id;
            setCharacters(prev => [...prev, toUIChar({ ...res.character, embedded: false })]);
            setEmbeddingIds(prev => new Set([...prev, newId]));

            const embedRes = await window.electronAPI.admin.embedCharacter(newId);
            setEmbeddingIds(prev => {
                const next = new Set(prev);
                next.delete(newId);
                return next;
            });

            if (embedRes.success) {
                setCharacters(prev =>
                    prev.map(c => c.id === newId ? { ...c, vectorLearned: true } : c)
                );
            } else {
                alert('임베딩 실패: ' + embedRes.error);
            }
        } else {
            setCharacters(prev => [...prev, toUIChar(res.character)]);
        }
    }, [npuReady]);

    // ── 수정 ──
    const handleSaveUpdate = useCallback(async (formData) => {
        if (!editingCharacterId) return;

        const imageChatPath = formData.imageChatFile?.path || null;
        const imageLendingPath = formData.imageLendingFile?.path || null;
        const dataPdfPaths = formData.dataFiles?.map(f => f.path).filter(Boolean) || [];

        const res = await window.electronAPI.admin.updateCharacter(editingCharacterId, {
            name: formData.name,
            era: formData.era,
            imageChatPath,
            imageLendingPath,
            objectives: formData.objectives,
            dataPdfPaths,
            characterNames: Array.isArray(formData.characterNames) ? formData.characterNames : [],
        });

        if (!res.success) {
            alert('수정 실패: ' + res.error);
            return;
        }

        setEditingCharacterId(null);
        setShowUpdateModal(false);

        if (dataPdfPaths.length > 0) {
            if (!npuReady) {
                alert('NPU 모델이 아직 준비되지 않았습니다. 잠시 후 다시 시도해주세요.');
                setCharacters(prev =>
                    prev.map(c => c.id === editingCharacterId
                        ? { ...toUIChar(res.character), vectorLearned: false }
                        : c
                    )
                );
                return;
            }

            setCharacters(prev =>
                prev.map(c => c.id === editingCharacterId
                    ? { ...toUIChar(res.character), vectorLearned: false }
                    : c
                )
            );
            setEmbeddingIds(prev => new Set([...prev, editingCharacterId]));

            const embedRes = await window.electronAPI.admin.embedCharacter(editingCharacterId);
            setEmbeddingIds(prev => {
                const next = new Set(prev);
                next.delete(editingCharacterId);
                return next;
            });

            if (embedRes.success) {
                setCharacters(prev =>
                    prev.map(c => c.id === editingCharacterId ? { ...c, vectorLearned: true } : c)
                );
            } else {
                alert('재임베딩 실패: ' + embedRes.error);
            }
        } else {
            setCharacters(prev =>
                prev.map(c => c.id === editingCharacterId ? toUIChar(res.character) : c)
            );
        }
    }, [editingCharacterId, npuReady]);

    // ── 삭제 ──
    const handleDeleteConfirm = useCallback(async () => {
        if (!deleteConfirm) return;

        const res = await window.electronAPI.admin.deleteCharacter(deleteConfirm.id);
        if (!res.success) {
            alert('삭제 실패: ' + res.error);
            return;
        }

        setCharacters(prev => prev.filter(c => c.id !== deleteConfirm.id));
        setDeleteConfirm(null);
    }, [deleteConfirm]);

    const editingCharacter = characters.find(c => c.id === editingCharacterId);

    return (
        <div
            className="min-h-screen p-6"
            style={{ backgroundColor: 'var(--bg-chat-beige)', fontFamily: 'Noto Sans KR, sans-serif' }}
        >
            <div className="max-w-5xl mx-auto">
                {/* 헤더 */}
                <div className="flex items-center justify-between mb-6">
                    <div
                        className="flex-1 max-w-md rounded-[30px] flex justify-center items-center py-4 shadow-[4px_4px_0px_rgba(0,0,0,0.25)]"
                        style={{ backgroundColor: 'var(--title-beige)' }}
                    >
                        <h1 className="text-2xl font-bold text-black">인물 추가 페이지</h1>
                    </div>
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="ml-4 w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 hover:opacity-90"
                        style={{
                            backgroundColor: 'var(--question-beige)',
                            boxShadow: '0 4px 0 rgba(0,0,0,0.25)',
                        }}
                        aria-label="뒤로 가기"
                    >
                        <img src={BackIcon} alt="" className="w-6 h-6" />
                    </button>
                </div>

                {/* 새 인물 추가 버튼 + NPU 상태 */}
                <div
                    className="rounded-2xl p-4 mb-6 flex items-center justify-between"
                    style={{ backgroundColor: 'var(--title-beige)' }}
                >
                    <span
                        className="px-3 py-1 rounded-full text-xs font-medium text-white"
                        style={{
                            backgroundColor: npuReady ? 'var(--point-green)' : 'var(--point-red)',
                            fontFamily: 'Noto Sans KR, sans-serif',
                        }}
                    >
                        {npuReady ? '✓ NPU 준비 완료' : '⏳ NPU 준비 중...'}
                    </span>
                    <button
                        type="button"
                        onClick={handleOpenCreate}
                        className="flex items-center gap-2 px-6 py-3 rounded-xl border-2 border-white/80 text-black font-medium hover:opacity-90"
                        style={{ backgroundColor: 'var(--point-light-yellow)' }}
                    >
                        <span className="text-xl">+</span>
                        <span>새로운 인물을 추가하기</span>
                    </button>
                </div>

                {/* 검색/필터 + 인물 목록 */}
                <AdminChoice
                    characters={characters}
                    searchCriteria={searchCriteria}
                    setSearchCriteria={setSearchCriteria}
                    sortOrder={sortOrder}
                    setSortOrder={setSortOrder}
                    eraFilter={eraFilter}
                    setEraFilter={setEraFilter}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    onOpenUpdate={handleOpenUpdate}
                    onDeleteClick={handleDeleteClick}
                    npuReady={npuReady}
                    embeddingIds={embeddingIds}
                />
            </div>

            {/* 모달: 인물 추가 */}
            {showCreateModal && (
                <AdminCreate
                    onClose={handleCloseCreate}
                    onSave={handleSaveCreate}
                    eraOptions={ERA_OPTIONS}
                />
            )}

            {/* 모달: 인물 수정 */}
            {showUpdateModal && editingCharacter && (
                <AdminUpdate
                    character={editingCharacter}
                    onClose={handleCloseUpdate}
                    onSave={handleSaveUpdate}
                    eraOptions={ERA_OPTIONS}
                />
            )}

            {/* 모달: 삭제 확인 */}
            {deleteConfirm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div
                        className="relative w-[400px] rounded-[20px] p-6 shadow-xl"
                        style={{ backgroundColor: 'white' }}
                    >
                        <button
                            type="button"
                            onClick={handleDeleteCancel}
                            className="absolute top-4 right-4 text-black text-xl leading-none hover:opacity-70"
                            aria-label="닫기"
                        >
                            ✕
                        </button>
                        <p className="text-[18px] text-center mb-2 text-black" style={{ fontFamily: 'Noto Sans KR' }}>
                            {deleteConfirm.name}님 관련 인물 데이터를 모두 삭제하시겠습니까?
                        </p>
                        <p className="text-[14px] text-center mb-6 text-gray-600" style={{ fontFamily: 'Noto Sans KR' }}>
                            &apos;삭제&apos;를 누르면 모든 내용이 삭제됩니다.
                        </p>
                        <div className="flex gap-3 justify-center">
                            <button
                                type="button"
                                onClick={handleDeleteConfirm}
                                className="px-8 py-3 rounded-[50px] text-[16px] font-bold shadow-[2px_2px_0px_rgba(0,0,0,0.15)]"
                                style={{ backgroundColor: 'var(--point-gray)', color: 'white', fontFamily: 'Noto Sans KR' }}
                            >
                                삭제
                            </button>
                            <button
                                type="button"
                                onClick={handleDeleteCancel}
                                className="px-8 py-3 rounded-[50px] text-[16px] font-bold shadow-[2px_2px_0px_rgba(0,0,0,0.15)]"
                                style={{ backgroundColor: 'var(--point-red)', color: 'white', fontFamily: 'Noto Sans KR' }}
                            >
                                취소
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminPage;