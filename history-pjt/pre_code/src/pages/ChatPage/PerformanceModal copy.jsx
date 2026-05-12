// src/pages/ChatPage/PerformanceModal.jsx

import React, { useState, useEffect, useRef } from 'react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid,
    Tooltip, Legend, ResponsiveContainer
} from 'recharts';

function PerformanceModal({ onClose }) {
    const [perfData, setPerfData] = useState(null);
    const [perfHistory, setPerfHistory] = useState([]);
    const [responseTime, setResponseTime] = useState(null);
    const [tokenSpeed, setTokenSpeed] = useState(null);
    const intervalRef = useRef(null);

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
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div
                className="w-[440px] max-w-[90vw] rounded-[20px] p-6 shadow-xl"
                style={{ backgroundColor: 'white' }}
            >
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