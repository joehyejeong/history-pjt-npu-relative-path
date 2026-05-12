// node 보안을 위해 사용
// electron/preload.cjs
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    jikko: {
        // ✅ Python 브리지 제어
        startPythonBridge: (forceRestart = false) =>
            ipcRenderer.invoke('jikko:start-python-bridge', forceRestart),
        checkConnection: () =>
            ipcRenderer.invoke('jikko:check-connection'),

        // ✅ 포트 감지
        getPorts: () =>
            ipcRenderer.invoke('jikko:get-ports'),

        // ✅ AI 초기화
        initializeAI: (deviceType) =>
            ipcRenderer.invoke('jikko:initialize-ai', deviceType),

        // ✅ 하드웨어 연결
        connect: (deviceType, port) =>
            ipcRenderer.invoke('jikko:connect', deviceType, port),
        disconnect: () =>
            ipcRenderer.invoke('jikko:disconnect'),
        getPorts: () =>
            ipcRenderer.invoke('jikko:get-ports'),

        // ✅ 디바이스 변경 (Python 재시작)
        reconnectDevice: (newDevice, port) =>
            ipcRenderer.invoke('jikko:reconnect-device', newDevice, port),

        // ✅ 사용자 명령 전송
        sendCommand: (message) =>
            ipcRenderer.invoke('jikko:send-command', message),

        // ✅ 코드 실행 중단
        stopExecution: () =>
            ipcRenderer.invoke('jikko:stop-execution'),

        // ✅ 프로그램 종료
        quit: () =>
            ipcRenderer.invoke('jikko:quit'),

        // ✅ 설정 관리
        getConfig: () =>
            ipcRenderer.invoke('jikko:get-config'),
        saveConfig: (config) =>
            ipcRenderer.invoke('jikko:save-config', config),
        checkUTF8Setting: () =>
            ipcRenderer.invoke('jikko:check-utf8-setting'),
        setupUTF8: () =>
            ipcRenderer.invoke('jikko:setup-utf8'),

        // ✅ 로그 전송 (터미널에서 확인 가능)
        log: (message) =>
            ipcRenderer.invoke('jikko:log', message),
    },

    // ✅ 이벤트 리스너
    on: (channel, callback) => {
        const validChannels = [
            'jikko:python-ready',
            'jikko:python-output',
            'jikko:connection-status',
            'jikko:connection-failed',
            'jikko:serial-error',
            'jikko:ai-response',
            'jikko:code-extracted',
            'jikko:ai-initialized',
            'jikko:code-stopped',
        ];

        if (validChannels.includes(channel)) {
            const wrappedCallback = (event, ...args) => {
                console.log(`📨 [${channel}]`, args);
                callback(...args);
            };
            ipcRenderer.on(channel, wrappedCallback);
            return () => ipcRenderer.removeListener(channel, wrappedCallback);
        }

        console.warn('❌ Invalid channel:', channel);
        return () => { };
    }
});