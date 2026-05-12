// IPC 브릿지 - History Interview System
// electron/preload.cjs
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    history: {
        startPythonBridge: (forceRestart = false) =>
            ipcRenderer.invoke('history:start-python-bridge', forceRestart),
        checkConnection: () =>
            ipcRenderer.invoke('history:check-connection'),

        quit: () =>
            ipcRenderer.invoke('history:quit'),

        log: (message) =>
            ipcRenderer.invoke('history:log', message),

        on: (channel, callback) => {
            const validChannels = [
                'history:python-ready',
                'history:python-start-failed',
                'history:npu-ready',
                'history:npu-error',
                'history:python-output',
                'history:ai-initialized',
                'history:ai-response',
                'history:ai-response-chunk',
                'history:ai-response-complete',
                'history:interview-started',
                'history:interview-ended',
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
    },
    admin: {
        getAllCharacters: () =>
            ipcRenderer.invoke('admin:get-all-characters'),

        getCharacter: (characterId) =>
            ipcRenderer.invoke('admin:get-character', characterId),

        createCharacter: (formData) =>
            ipcRenderer.invoke('admin:create-character', formData),

        embedCharacter: (characterId) =>
            ipcRenderer.invoke('admin:embed-character', characterId),

        updateCharacter: (characterId, formData) =>
            ipcRenderer.invoke('admin:update-character', characterId, formData),

        deleteCharacter: (characterId) =>
            ipcRenderer.invoke('admin:delete-character', characterId),
    },
    shell: {
        openPath: (filePath) => ipcRenderer.invoke('shell:open-path', filePath),
    },
});
