//진입점 (간소화)
// electron/main.cjs
const { app, BrowserWindow } = require('electron');
const path = require('path');

// 핵심 모듈
const { createWindow } = require('./core/window.cjs');
const { startPythonProcess, cleanupPythonProcess } = require('./core/python-process.cjs');

// IPC 핸들러 등록
const { registerAllHandlers } = require('./ipc/index.cjs');

// 유틸리티
const { setupUTF8 } = require('./utils/utf8-setup.cjs');

// 전역 변수
global.mainWindow = null;
global.pythonProcess = null;
global.pythonReady = false;
global.jikkoConnected = false;

// 개발 환경 확인
const isDev = process.env.NODE_ENV === 'development';

// 앱 준비 완료
app.whenReady().then(async () => {
    // UTF-8 설정
    await setupUTF8();

    // 메뉴 완전 제거
    const { Menu } = require('electron');
    Menu.setApplicationMenu(null);

    // IPC 핸들러 등록
    registerAllHandlers();

    // 윈도우 생성
    global.mainWindow = createWindow();
    // Python 브리지 자동 시작
    await startPythonProcess();

    console.log('✓ Application ready');
});

// 모든 윈도우가 닫힐 때
app.on('window-all-closed', () => {
    cleanupPythonProcess();
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// macOS에서 독 아이콘 클릭 시
app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        global.mainWindow = createWindow();
    }
});

// 앱 종료 시
app.on('before-quit', () => {
    console.log('=== App shutting down ===');
    cleanupPythonProcess();
    console.log('✓ Cleanup completed');
});

module.exports = { app };