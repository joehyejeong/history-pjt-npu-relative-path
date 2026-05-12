// /health 폴링으로 Python(FastAPI) 준비 감지
// electron/core/python-stdout.cjs

async function waitForPythonReady() {
    for (let i = 0; i < 60; i++) {
        try {
            const res = await fetch('http://127.0.0.1:8000/health');
            const data = await res.json();
            if (data.status === 'ok') {
                global.pythonReady = true;
                global.npuReady = data.npu_ready === true;
                if (global.mainWindow && !global.mainWindow.isDestroyed()) {
                    global.mainWindow.webContents.send('history:python-ready', { ready: true });
                }
                return;
            }
        } catch (_) {
            /* 서버 아직 안 뜸 */
        }
        await new Promise(r => setTimeout(r, 500));
    }
    global.pythonReady = false;
    global.npuReady = false;
    if (global.mainWindow && !global.mainWindow.isDestroyed()) {
        global.mainWindow.webContents.send('history:python-start-failed', {
            error: '서버 시작 타임아웃 (30초)'
        });
    }
}

module.exports = { waitForPythonReady };
