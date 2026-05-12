import { create } from 'zustand';

// 선택된 인물 정보: { id, name, imageChat } (어드민 메타데이터 기반)
const useHistoryStore = create((set, get) => ({
    // 상태
    selectedCharacter: null,
    isPythonReady: false,
    isAIInitialized: false,
    isInterviewActive: false,
    error: null,
    messages: [],
    currentAnswer: '',

    // 액션 (character: { id, name, imageChat } 또는 레거시 문자열 이름)
    setSelectedCharacter: (character) => set({ selectedCharacter: character }),
    setIsPythonReady: (ready) => set({ isPythonReady: ready }),
    setIsAIInitialized: (initialized) => set({ isAIInitialized: initialized }),
    setIsInterviewActive: (active) => set({ isInterviewActive: active }),
    setError: (error) => set({ error }),
    clearError: () => set({ error: null }),

    addMessage: (question, answer) => set((state) => ({
        messages: [...state.messages, {
            question,
            answer,
            id: Date.now() + Math.random(),
            timestamp: new Date().toISOString()
        }]
    })),

    clearMessages: () => set({ messages: [] }),

    setCurrentAnswer: (answer) => set({ currentAnswer: answer }),

    // 캐릭터 정보
    characterInfo: {
        '세종대왕': {
            name: '세종대왕',
            description: '조선 제4대 임금'
        }
    },

    getCharacterName: () => {
        const { selectedCharacter } = get();
        return selectedCharacter;
    },

    // 인터뷰 준비 여부
    getIsReady: () => {
        const state = get();
        return state.isPythonReady && state.isAIInitialized;
    },

    // 인터뷰 종료
    endInterview: () => set({
        isInterviewActive: false,
        isAIInitialized: false,
        selectedCharacter: null,
        messages: [],
        currentAnswer: '',
        error: null
    }),

    // 전체 초기화
    resetAll: () => set({
        selectedCharacter: null,
        isPythonReady: false,
        isAIInitialized: false,
        isInterviewActive: false,
        error: null,
        messages: [],
        currentAnswer: ''
    })
}));

export { useHistoryStore };