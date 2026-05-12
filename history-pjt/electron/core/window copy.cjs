//윈도우 생성/관리
// electron/core/window.js
const { BrowserWindow, app } = require('electron');
const path = require('path');

function isPackaged() {
    return app.isPackaged;
}

function createWindow() {
    const mainWindow = new BrowserWindow({
        width: 1200,
        height: 800,
        backgroundColor: '#FEF9EB', // 스플래시 배경색과 동일
        show: false, // 기본은 숨김 (개발 모드에서는 아래에서 즉시 표시)
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            enableRemoteModule: false,
            preload: path.resolve(__dirname, '../preload.cjs')
        },
        icon: path.join(__dirname, '../../build-resources/icon.ico'),
        titleBarStyle: 'default',
        autoHideMenuBar: true // 메뉴바 자동 숨김
    });

    // 로딩
    if (isPackaged()) {
        mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
    } else {
        mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools();
        // 개발 중엔 ready-to-show가 안 오는 케이스(캐시/로드 이슈)도 있어, 창은 우선 띄워서 원인을 확인한다.
        mainWindow.show();
    }

    // 로드 이벤트
    mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
        console.log('Failed to load:', validatedURL, 'Error:', errorDescription);
        // 로드 실패라도 창을 띄워서(흰 화면이라도) 디버깅 가능하게 한다.
        if (!mainWindow.isVisible()) mainWindow.show();
    });

    mainWindow.webContents.on('did-finish-load', () => {
        console.log('Successfully loaded React app');
    });

    // 컨텐츠가 준비되면 윈도우 표시 (흰 화면 깜빡임 방지)
    mainWindow.once('ready-to-show', () => {
        if (!mainWindow.isVisible()) mainWindow.show();
    });

    // 윈도우 닫힐 때
    mainWindow.on('closed', () => {
        const { cleanupPythonProcess } = require('./python-process.cjs');
        cleanupPythonProcess();
        global.mainWindow = null;
    });

    return mainWindow;
}

module.exports = { createWindow };