import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHistoryStore } from '../../store/useHistoryStore';
import FlagIcon from '../../assets/flag.svg';

function SplashPage() {
    const navigate = useNavigate();
    const { setIsPythonReady, setError } = useHistoryStore();

    useEffect(() => {
        if (!window.electronAPI) {
            console.warn('Electron API not available');
            // Electron API가 없어도 일정 시간 후 랜딩 페이지로 이동
            setTimeout(() => {
                navigate('/choice');
            }, 2000);
            return;
        }

        // Python ready 이벤트 리스너
        const cleanup = window.electronAPI.history.on('history:python-ready', (data) => {
            console.log('Python ready event received in SplashPage:', data);
            setIsPythonReady(true);

            // 짧은 딜레이 후 랜딩 페이지로 이동
            setTimeout(() => {
                navigate('/choice');
            }, 500);
        });

        // Python 시작 실패(타임아웃 포함) 이벤트를 처리하지 않으면 스플래시가 무한 로딩됨
        const cleanupFailed = window.electronAPI.history.on('history:python-start-failed', (data) => {
            const msg = data?.error || 'Python 서버 시작에 실패했습니다.';
            console.error('Python start failed in SplashPage:', msg);
            setError(msg);
            // 에러를 ChoicePage 상단 배너로 보여주고, 사용자가 재시도/확인할 수 있게 이동
            setTimeout(() => {
                navigate('/choice');
            }, 500);
        });

        // 이미 ready 상태인지 확인
        window.electronAPI.history.checkConnection().then((status) => {
            if (status.success && status.pythonReady) {
                console.log('Python bridge already ready');
                setIsPythonReady(true);
                setTimeout(() => {
                    navigate('/choice');
                }, 500);
            }
        });

        return () => {
            cleanup();
            cleanupFailed();
        };
    }, [navigate, setError, setIsPythonReady]);

    return (
        <div className="w-full h-screen flex flex-col items-center justify-center"
            style={{ backgroundColor: 'var(--bg-yellow)' }}>
            <div className="text-center">
                {/* 로고/타이틀 영역 */}
                <div className="flex justify-center items-center mb-8">
                    <div
                        className="w-[355px] h-[86px] rounded-[50px] flex justify-center items-center shadow-[4px_4px_0px_rgba(0,0,0,0.25)]"
                        style={{ backgroundColor: 'var(--title-beige)' }}
                    >
                        <h1 className="text-[40px] font-bold text-black">
                            AI 역사 탐험대
                        </h1>
                    </div>
                    <img src={FlagIcon} alt="태극기" className="w-[105px] h-[75px] ml-[17px]" />
                </div>

                {/* 로딩 메시지 */}
                <p className="text-[24px] mb-8" style={{ fontFamily: 'Noto Sans KR' }}>
                    앱을 준비하는 중입니다...
                </p>

                {/* 로딩 스피너 */}
                <div className="flex justify-center">
                    <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-blue-600"></div>
                </div>
            </div>
        </div>
    );
}

export default SplashPage;

