import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import ChoiceList from './ChoiceList';
import ChoiceBackground from './ChoiceBackground';
import Modal from '../../components/Modal';
import FlagIcon from '../../assets/flag.svg';
import AdminButtonIcon from '../../assets/admin_button.svg';
import { useHistoryStore } from '../../store/useHistoryStore';

/** 이름 받침 여부: 있으면 '과', 없으면 '와' */
function getJosa(name) {
    if (!name || typeof name !== 'string') return '와';
    const last = name.charCodeAt(name.length - 1);
    if (last < 0xAC00 || last > 0xD7A3) return '와';
    return (last - 0xAC00) % 28 === 0 ? '와' : '과';
}

function toLocalFileUrl(p) {
    if (!p) return null;
    if (typeof p !== 'string') return null;
    if (p.startsWith('localfile://')) return p;
    return `localfile://${encodeURIComponent(p)}`;
}

const ChoicePage = () => {
    const navigate = useNavigate();
    const [selectedEra, setSelectedEra] = useState('joseon-early');
    const [selectedCharacter, setSelectedCharacter] = useState(null);
    const [isNpuReady, setIsNpuReady] = useState(false);
    const [npuError, setNpuError] = useState(null);
    const [characters, setCharacters] = useState([]);
    const [reportModalOpen, setReportModalOpen] = useState(false);
    const [reportCharacter, setReportCharacter] = useState(null);
    const [interviewModalCharacter, setInterviewModalCharacter] = useState(null);
    const { setIsPythonReady } = useHistoryStore();

    // 어드민에 등록된 인물 목록 로드
    useEffect(() => {
        if (!window.electronAPI?.admin?.getAllCharacters) return;
        window.electronAPI.admin.getAllCharacters().then((res) => {
            if (res.success && res.characters) {
                setCharacters(res.characters);
            }
        });
    }, []);

    useEffect(() => {
        if (!window.electronAPI) return;

        const cleanupPython = window.electronAPI.history.on('history:python-ready', (data) => {
            console.log('Python ready:', data);
            setIsPythonReady(true);
        });

        // npu-ready 이벤트 리스너 (ChoicePage 진입 전에 이벤트가 온 경우를 대비해 폴링도 병행)
        const cleanupNpu = window.electronAPI.history.on('history:npu-ready', (data) => {
            console.log('NPU ready 이벤트:', data);
            setNpuError(null);
            setIsNpuReady(true);
        });
        const cleanupNpuError = window.electronAPI.history.on('history:npu-error', (data) => {
            console.error('NPU error:', data?.error);
            setNpuError(data?.error || '모델 로딩 실패');
        });
        const cleanupPythonStartFailed = window.electronAPI.history.on('history:python-start-failed', (data) => {
            const msg = data?.error || 'Python 브리지를 시작할 수 없습니다.';
            setNpuError(msg);
        });

        // 2초마다 폴링 (이벤트를 놓친 경우 대비)
        const poll = setInterval(() => {
            window.electronAPI.history.checkConnection().then((status) => {
                console.log('폴링 결과:', status);  // 추가
                if (status.npuReady) {
                    console.log('NPU ready 폴링 감지');
                    setIsNpuReady(true);
                    clearInterval(poll);
                }
            });
        }, 2000);

        return () => {
            cleanupPython();
            cleanupNpu();
            if (cleanupNpuError) cleanupNpuError();
            if (cleanupPythonStartFailed) cleanupPythonStartFailed();
            clearInterval(poll);
        };
    }, [setIsPythonReady]);

    // 선택한 시대의 인물만 필터, 카드용 형태로 변환 (이미지는 file:// URL)
    const characterList = characters
        .filter((c) => c.era === selectedEra)
        .map((c) => ({
            id: c.id,
            name: c.name,
            image: c.image_lending ? toLocalFileUrl(c.image_lending) : null,
            description: Array.isArray(c.objectives) && c.objectives[0] ? c.objectives[0] : '',
            embedded: !!c.embedded,
        }));

    const handleEraSelect = (eraId) => {
        setSelectedEra(eraId);
        setSelectedCharacter(null);
    };

    const handleCharacterSelect = (character) => {
        setSelectedCharacter(character?.id ?? null);
        setInterviewModalCharacter(character ?? null);
    };

    const handleInfoClick = (characterId) => {
        console.log('정보 보기:', characterId);
    };

    const handleInterviewModalClose = () => setInterviewModalCharacter(null);

    const handleInterviewGo = () => {
        if (!interviewModalCharacter) return;
        navigate(`/loading?character=${encodeURIComponent(interviewModalCharacter.id)}`);
        setInterviewModalCharacter(null);
    };

    const handleRecordClick = (characterId) => {
        const char = characters.find((c) => c.id === characterId);
        if (!char) return;
        setReportCharacter(char);
        setReportModalOpen(true);
    };

    return (
        <div className="min-h-screen p-6" style={{ backgroundColor: 'var(--bg-yellow)' }}>
            <div className="max-w-7xl mx-auto">
                <div className="w-full">
                    <div className="flex justify-center items-center mt-[10px] w-full">
                        <div
                            className="w-[400px] h-[86px] rounded-[50px] flex justify-between items-center px-5 shadow-[4px_4px_0px_rgba(0,0,0,0.25)]"
                            style={{ backgroundColor: 'var(--title-beige)' }}
                        >
                            <img src={FlagIcon} alt="태극기" className="w-[50px] h-[30px] flex-shrink-0 rounded-full" />
                            <h1 className="text-[40px] font-bold text-black whitespace-nowrap">AI 역사 탐험대</h1>
                            <img src={FlagIcon} alt="태극기" className="w-[50px] h-[30px] flex-shrink-0 rounded-full" />
                        </div>
                       
                    </div>
                </div>

                <div className="flex flex-col items-center">
                    {/* 어드민 버튼 줄 + NPU 안내: 노란 박스 왼쪽 끝에 NPU 메시지, 오른쪽 끝에 버튼, 한 줄로 표시 */}
                    <div className="flex items-center gap-8 mb-2.5">
                        <div className="w-[263px] flex-shrink-0" />
                        <div className="w-[769px] flex items-center gap-2 flex-shrink-0 min-w-0">
                            {!isNpuReady && (
                                <div className="flex items-center gap-2 px-4 py-2 rounded-[20px] flex-shrink-0 whitespace-nowrap"
                                    style={{ backgroundColor: npuError ? 'rgba(255,78,78,0.15)' : 'var(--title-beige)' }}>
                                    {npuError ? null : (
                                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-600 flex-shrink-0" />
                                    )}
                                    <span className="text-[14px]" style={{ fontFamily: 'Noto Sans KR', color: npuError ? 'var(--point-red)' : undefined }}>
                                        {npuError
                                            ? `모델 로딩 실패: ${npuError}`
                                            : 'AI 모델 준비 중... (인터뷰는 준비 완료 후 이용 가능합니다)'}
                                    </span>
                                </div>
                            )}
                            <div className="flex-1 min-w-0" />
                            <button
                                type="button"
                                onClick={() => navigate('/admin')}
                                className="flex-shrink-0 w-[49px] h-[42px] p-0 border-0 bg-transparent cursor-pointer"
                                aria-label="어드민"
                            >
                                <img src={AdminButtonIcon} alt="어드민" className="w-[49px] h-[42px] object-contain" />
                            </button>
                        </div>
                    </div>
                    <div className="flex justify-center items-center gap-8">
                        <div className="flex-shrink-0">
                            <ChoiceList selectedEra={selectedEra} onEraSelect={handleEraSelect} />
                        </div>
                        <div className="flex-shrink-0">
                            <ChoiceBackground
                                characters={characterList}
                                selectedCharacter={selectedCharacter}
                                onCardClick={handleCharacterSelect}
                                onInfoClick={handleInfoClick}
                                onRecordClick={handleRecordClick}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* 인물 클릭 시 인터뷰 준비 모달 */}
            <Modal
                isOpen={!!interviewModalCharacter}
                onClose={handleInterviewModalClose}
                message={interviewModalCharacter
                    ? `${interviewModalCharacter.name}${getJosa(interviewModalCharacter.name)} 대화할 준비가 되셨나요?\n'시작' 버튼을 누르면 인터뷰 페이지로 이동합니다.`
                    : ''}
                secondaryLabel="취소"
                secondaryOnClick={handleInterviewModalClose}
                primaryLabel="이동"
                primaryOnClick={handleInterviewGo}
                primaryDisabled={!isNpuReady}
            />
        </div>
    );
};

export default ChoicePage;