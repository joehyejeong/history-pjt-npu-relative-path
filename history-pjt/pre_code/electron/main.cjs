// 진입점 - History Interview System
// electron/main.cjs
const { app, BrowserWindow, protocol } = require('electron');
const path = require('path');

const { attachWindowsConsoleIfNeeded } = require('./utils/win-console.cjs');
attachWindowsConsoleIfNeeded(app);

// 핵심 모듈
const { createWindow } = require('./core/window.cjs');
const { cleanupPythonProcess } = require('./core/python-process.cjs');
const { startPythonBridge } = require('./ipc/bridge.cjs');

// IPC 핸들러 등록
const { registerAllHandlers } = require('./ipc/index.cjs');

// 유틸리티
const { setupUTF8 } = require('./utils/utf8-setup.cjs');

// 전역 변수
global.mainWindow = null;
global.pythonProcess = null;
global.pythonReady = false;
global.npuReady = false;

// 앱 준비 완료
app.whenReady().then(async () => {
    // UTF-8 설정
    await setupUTF8();

    // localfile:// 프로토콜 등록 (로컬 이미지 로드용)
    protocol.registerFileProtocol('localfile', (request, callback) => {
        const filePath = decodeURIComponent(request.url.replace('localfile://', ''));
        callback({ path: filePath });
    });

    // 메뉴 완전 제거
    const { Menu } = require('electron');
    Menu.setApplicationMenu(null);

    // IPC 핸들러 등록
    registerAllHandlers();

    // ✅ 윈도우 먼저 생성 → SplashPage가 이벤트 구독 준비 완료 후 Python 시작
    global.mainWindow = createWindow();

    // ✅ React 로드 완료 후 Python 시작 → history:python-ready 이벤트 놓치지 않음
    global.mainWindow.webContents.once('did-finish-load', async () => {
        console.log('Starting Python bridge from main process...');
        const bridgeResult = await startPythonBridge(null, false);
        if (!bridgeResult.success) {
            global.mainWindow.webContents.send('history:python-start-failed', {
                error: bridgeResult.error || 'Python 브리지를 시작할 수 없습니다.'
            });
        }
    });

    console.log('✓ Application ready');
});

// 모든 윈도우가 닫힐 때
app.on('window-all-closed', () => {
    cleanupPythonProcess();
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// 앱 종료 시
app.on('before-quit', () => {
    console.log('=== App shutting down ===');
    cleanupPythonProcess();
    console.log('✓ Cleanup completed');
});

module.exports = { app };
