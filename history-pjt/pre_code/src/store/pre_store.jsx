import { create } from 'zustand';

export const useJikkoStore = create((set, get) => ({
    // 상태
    selectedDevice: '선택 안됨', // 기본값 설정
    selectedPort: '선택 안됨', // 기본값 설정
    isConnected: false,
    isConnecting: false,
    isPythonReady: false,
    isReady: false,
    error: null,
    messages: [],
    currentCode: '',
    outputLog: [],

    // 액션
    setSelectedDevice: (device) => set({ selectedDevice: device }),
    setSelectedPort: (port) => set({ selectedPort: port }),
    setIsConnected: (connected) => set({ isConnected: connected }),
    setIsConnecting: (connecting) => set({ isConnecting: connecting }),
    setIsPythonReady: (ready) => set({ isPythonReady: ready }),
    setIsReady: (ready) => set({ isReady: ready }), // 추가
    setError: (error) => set({ error }),
    clearError: () => set({ error: null }),

    addMessage: (message) => set((state) => ({
        messages: [...state.messages, { ...message, id: Date.now() + Math.random() }]
    })),

    clearMessages: () => set({ messages: [] }),

    setCurrentCode: (code) => set({ currentCode: code }),

    addLogMessage: (type, message) => set((state) => ({
        outputLog: [...state.outputLog, {
            id: Date.now() + Math.random(),
            type,
            message,
            timestamp: new Date().toLocaleTimeString()
        }]
    })),

    clearLog: () => set({ outputLog: [] }),

    // 디바이스 타입 매핑
    deviceMapping: {
        'jikko': '1',
        'kiwi': '2',
        'robot': '3'
    },

    getDeviceTypeByKey: (deviceKey) => {
        const { deviceMapping } = get();
        return deviceMapping[deviceKey];
    },

    // 디바이스 이름 매핑
    deviceNameMapping: {
        'jikko': '직코베이직',
        'kiwi': '직코 키위 드론',
        'robot': '직코 4축 로봇팔'
    },

    getDeviceNameByKey: (deviceKey) => {
        const { deviceNameMapping } = get();
        return deviceNameMapping[deviceKey] || '알 수 없는 디바이스';
    },

    // isReady 계산 (isConnected && isPythonReady)
    getIsReady: () => {
        const state = get();
        return state.isConnected && state.isPythonReady;
    },

    // 재설정 함수들
    resetDevice: (newDevice) => set((state) => ({
        selectedDevice: newDevice,
        isConnected: false,
        isConnecting: false,
        isPythonReady: false,
        isReady: false,
        error: null,
        messages: [],
        currentCode: '',
        outputLog: []
    })),

    resetPort: (newPort) => set((state) => ({
        selectedPort: newPort,
        isConnected: false,
        isConnecting: false,
        isPythonReady: false,
        isReady: false,
        error: null,
        messages: [],
        currentCode: '',
        outputLog: []
    })),

    resetAll: () => set({
        selectedDevice: null,
        selectedPort: null,
        isConnected: false,
        isConnecting: false,
        isPythonReady: false,
        isReady: false,
        error: null,
        messages: [],
        currentCode: '',
        outputLog: []
    })
}));