import React, { useState, useEffect, useRef } from 'react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid,
    Tooltip, Legend, ResponsiveContainer
} from 'recharts';

function PerformanceModal({ onClose }) {
    const [perfData, setPerfData] = useState(null);
    const [perfHistory, setPerfHistory] = useState([]);
    const intervalRef = useRef(null);

    // 점수 관련
    const [scorePdf, setScorePdf] = useState(null);
    const [scoreResult, setScoreResult] = useState(null);
    const [scoring, setScoring] = useState(false);

    const fetchPerformance = async () => {
        try {
            const res = await fetch('http://127.0.0.1:8000/api/performance');
            const data = await res.json();
            setPerfData(data);

            const now = new Date().toLocaleTimeString('ko-KR', {
                hour: '2-digit', minute: '2-digit', second: '2-digit'
            });
            setPerfHistory(prev => {
                const newEntry = {
                    time: now,
                    cpu: data.cpu_percent,
                    npu: data.npu_percent ?? 0,
                };
                const updated = [...prev, newEntry];
                return updated.length > 20 ? updated.slice(-20) : updated;
            });
        } catch (e) {
            console.error('성능 데이터 오류:', e);
        }
    };

    const handleScoreDocument = async () => {
        if (!scorePdf) return;
        setScoring(true);
        setScoreResult(null);

        const formData = new FormData();
        formData.append('file', scorePdf);

        try {
            const res = await fetch('http://127.0.0.1:8000/api/performance/score', {
                method: 'POST',
                body: formData
            });
            const data = await res.json();
            setScoreResult(data.score);
        } catch (e) {
            console.error('점수 측정 오류:', e);
            setScoreResult('오류가 발생했습니다.');
        } finally {
            setScoring(false);
        }
    };

    useEffect(() => {
        fetchPerformance();
        intervalRef.current = setInterval(fetchPerformance, 3000);
        return () => clearInterval(intervalRef.current);
    }, []);

    const handleClose = () => {
        clearInterval(intervalRef.current);
        onClose();
    };

    return (
        <div
            className="w-full h-full min-h-0 flex flex-col rounded-[10px] bg-white overflow-hidden border border-gray-200 shadow-sm"
            style={{ maxHeight: '100%' }}
        >
            <div className="flex-1 min-h-0 overflow-y-auto p-4">
                {/* 헤더 */}
                <div className="flex items-center justify-between mb-4">
                    <p className="text-[18px] font-bold text-black" style={{ fontFamily: 'Noto Sans KR' }}>
                        ⚡ 성능 모니터
                    </p>
                    <button
                        type="button"
                        onClick={handleClose}
                        className="text-black text-xl leading-none hover:opacity-70"
                    >
                        ✕
                    </button>
                </div>

                {perfData ? (
                    <>
                        {/* 수치 목록 */}
                        <div className="space-y-3" style={{ fontFamily: 'Noto Sans KR' }}>
                            <div className="flex items-center justify-between p-3 rounded-xl border border-gray-100">
                                <span className="text-[15px] text-gray-700">⏱️ 응답 속도</span>
                                <span className="text-[15px] font-bold text-black">
                                    {perfData.response_time ? `${perfData.response_time}초` : '-'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-xl border border-gray-100">
                                <span className="text-[15px] text-gray-700">🚀 토큰 속도</span>
                                <span className="text-[15px] font-bold text-black">
                                    {perfData.token_speed ? `${perfData.token_speed} tok/s` : '-'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-xl border border-gray-100">
                                <span className="text-[15px] text-gray-700">🖥️ 추론 장치</span>
                                <span className={`text-[15px] font-bold ${perfData.device === 'NPU' ? 'text-blue-600' : 'text-gray-600'}`}>
                                    {perfData.device} {perfData.device === 'NPU' ? '✅' : ''}
                                </span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-xl border border-gray-100">
                                <span className="text-[15px] text-gray-700">🧠 NPU 사용률</span>
                                <span className="text-[15px] font-bold text-blue-600">
                                    {perfData.npu_percent !== null && perfData.npu_percent !== undefined
                                        ? `${Math.min(perfData.npu_percent, 100)}%`
                                        : '-'}
                                </span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-xl border border-gray-100">
                                <span className="text-[15px] text-gray-700">📊 CPU 사용률</span>
                                <span className="text-[15px] font-bold text-black">
                                    {perfData.cpu_percent}%
                                </span>
                            </div>
                        </div>

                        {/* 실시간 그래프 */}
                        {perfHistory.length > 1 && (
                            <div className="mt-4">
                                <p className="text-[13px] text-gray-500 mb-2" style={{ fontFamily: 'Noto Sans KR' }}>
                                    실시간 사용률
                                </p>
                                <ResponsiveContainer width="100%" height={160}>
                                    <LineChart data={perfHistory}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                        <XAxis
                                            dataKey="time"
                                            tick={{ fontSize: 10 }}
                                            tickFormatter={(val) => val.slice(-5)}
                                        />
                                        <YAxis
                                            domain={[0, 100]}
                                            tick={{ fontSize: 10 }}
                                            tickFormatter={(val) => `${val}%`}
                                        />
                                        <Tooltip
                                            formatter={(value, name) => [
                                                `${value}%`,
                                                name === 'cpu' ? 'CPU' : 'NPU'
                                            ]}
                                        />
                                        <Legend
                                            formatter={(val) => val === 'cpu' ? 'CPU' : 'NPU'}
                                        />
                                        <Line
                                            type="monotone"
                                            dataKey="cpu"
                                            stroke="#f97316"
                                            strokeWidth={2}
                                            dot={false}
                                            name="cpu"
                                        />
                                        <Line
                                            type="monotone"
                                            dataKey="npu"
                                            stroke="#3b82f6"
                                            strokeWidth={2}
                                            dot={false}
                                            name="npu"
                                        />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                        )}

                        {/* 구분선 */}
                        <div className="my-4 border-t border-gray-100" />

                        {/* 답변 퀄리티 점수 */}
                        <div style={{ fontFamily: 'Noto Sans KR' }}>
                            <p className="text-[15px] font-bold text-black mb-3">
                                ⭐ 답변 퀄리티 점수
                            </p>

                            {/* PDF 업로드 */}
                            <div className="flex items-center gap-2 mb-3">
                                <label
                                    className="flex-1 py-2 px-3 rounded-xl border border-dashed border-gray-300 text-[13px] text-gray-500 cursor-pointer hover:bg-gray-50 text-center"
                                    htmlFor="score-pdf-input"
                                >
                                    {scorePdf ? `📄 ${scorePdf.name}` : '📎 PDF 파일 선택'}
                                </label>
                                <input
                                    id="score-pdf-input"
                                    type="file"
                                    accept=".pdf"
                                    className="hidden"
                                    onChange={(e) => {
                                        setScorePdf(e.target.files[0]);
                                        setScoreResult(null);
                                    }}
                                />
                                <button
                                    onClick={handleScoreDocument}
                                    disabled={!scorePdf || scoring}
                                    className={`py-2 px-4 rounded-xl text-[13px] font-bold text-white transition-opacity ${!scorePdf || scoring ? 'opacity-50 cursor-not-allowed' : 'opacity-100'}`}
                                    style={{ backgroundColor: 'var(--button-red, #ef4444)' }}
                                >
                                    {scoring ? '분석 중...' : '점수 측정'}
                                </button>
                            </div>

                            {/* 점수 결과 */}
                            {scoring && (
                                <div className="p-3 rounded-xl bg-blue-50 text-center">
                                    <p className="text-[14px] text-blue-600">
                                        🔄 Super Builder가 문서를 분석 중입니다...
                                    </p>
                                </div>
                            )}
                            {scoreResult && !scoring && (
                                <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                                    <p className="text-[13px] text-gray-500 mb-1">분석 결과</p>
                                    <p className="text-[14px] text-black whitespace-pre-wrap">
                                        {scoreResult}
                                    </p>
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <p className="text-center text-gray-500 py-8" style={{ fontFamily: 'Noto Sans KR' }}>
                        로딩 중...
                    </p>
                )}

                {/* 새로고침 버튼 */}
                <button
                    onClick={fetchPerformance}
                    className="mt-4 w-full py-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-[14px] text-gray-600"
                    style={{ fontFamily: 'Noto Sans KR' }}
                >
                    🔄 새로고침
                </button>
            </div>
        </div>
    );
}

export default PerformanceModal;