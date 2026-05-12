// 모든 핸들러 등록 - History Interview System
// electron/ipc/index.cjs
const { ipcMain, shell } = require('electron');
const { registerAdminHandlers } = require('./admin.cjs');

const bridgeHandlers = require('./bridge.cjs');

function registerAllHandlers() {
    registerAdminHandlers();
    console.log('Registering IPC handlers...');

    // ====================================
    // Python 브리지 제어
    // ====================================
    ipcMain.handle('history:check-connection', bridgeHandlers.checkConnection);
    ipcMain.handle('history:start-python-bridge', bridgeHandlers.startPythonBridge);

    // ====================================
    // 명령 전송 (quit만 유지 — 종료 시 프로세스 정리)
    // ====================================
    const commandHandlers = require('./command.cjs');
    ipcMain.handle('history:quit', commandHandlers.quit);

    // ====================================
    // 로그 전송
    // ====================================
    ipcMain.handle('history:log', (event, message) => {
        console.log('📱 [React]', message);
    });

    // ====================================
    // 셸 (학습자료 열기 등)
    // ====================================
    ipcMain.handle('shell:open-path', async (event, filePath) => {
        if (!filePath || typeof filePath !== 'string') return { error: 'invalid path' };
        try {
            return await shell.openPath(filePath);
        } catch (e) {
            return e.message || 'unknown error';
        }
    });

    console.log('✓ All IPC handlers registered');
}

module.exports = { registerAllHandlers };