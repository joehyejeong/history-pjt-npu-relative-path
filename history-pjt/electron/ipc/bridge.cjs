// Python 브리지 제어 (FastAPI 서버 spawn + /health 폴링)
// electron/ipc/bridge.cjs
const { app } = require('electron');
const { execSync } = require('child_process');
const { startPythonProcess } = require('../core/python-process.cjs');
const { waitForPythonReady } = require('../core/python-stdout.cjs');

const FASTAPI_PORT = 8000;

/** 포트 8000 사용 중인 프로세스 종료 (이전 uvicorn 등) — Windows */
function freePort8000() {
    try {
        if (process.platform !== 'win32') return;
        const out = execSync(`netstat -ano | findstr :${FASTAPI_PORT}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
        if (!out) return;
        const myPid = process.pid;
        const lines = out.split('\n').map(s => s.trim()).filter(Boolean);
        const pids = new Set();
        for (const line of lines) {
            const parts = line.split(/\s+/);
            const pid = parts[parts.length - 1];
            if (/^\d+$/.test(pid) && parseInt(pid, 10) !== myPid) pids.add(pid);
        }
        for (const pid of pids) {
            try {
                execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore', timeout: 3000 });
                console.log('[Bridge] Killed process on port', FASTAPI_PORT, 'PID:', pid);
            } catch (_) { /* 이미 종료됨 */ }
        }
    } catch (e) {
        if (e.status !== 1) console.warn('[Bridge] freePort8000:', e.message);
    }
}

async function checkConnection() {
    try {
        const res = await fetch('http://127.0.0.1:8000/health').catch(() => null);
        if (!res || !res.ok) {
            return {
                success: true,
                connected: false,
                pythonReady: false,
                npuReady: false,
                message: 'Python not ready'
            };
        }
        const data = await res.json();
        const ok = data.status === 'ok';
        return {
            success: true,
            connected: ok,
            pythonReady: ok,
            npuReady: data.npu_ready === true,
            message: ok ? 'Python ready' : 'Python not ready'
        };
    } catch (error) {
        console.error('Connection check error:', error);
        return { success: false, error: error.message };
    }
}

async function startPythonBridge(event, forceRestart = false) {
    console.log('=== Starting Python Bridge ===');

    try {
        if (!forceRestart && global.pythonProcess && !global.pythonProcess.killed && global.pythonReady) {
            console.log('Python bridge already running');
            return { success: true, message: 'Python bridge already running' };
        }

        if (global.pythonProcess) {
            try {
                global.pythonProcess.removeAllListeners();
                global.pythonProcess.kill('SIGTERM');
                await new Promise(resolve => setTimeout(resolve, 100));
                if (global.pythonProcess && !global.pythonProcess.killed) {
                    global.pythonProcess.kill('SIGKILL');
                }
            } catch (killError) {
                console.error('Error killing process:', killError);
            }
            global.pythonProcess = null;
            global.pythonReady = false;
            global.npuReady = false;
        }

        freePort8000();
        await new Promise(r => setTimeout(r, 500));
        console.log('🚀 Starting new Python (FastAPI) process...');
        startPythonProcess();

        if (app.isPackaged && !global.pythonProcess) {
            const err = 'Python 실행 파일을 찾을 수 없습니다. resources\\python\\dist\\historyAI_GUI 경로를 확인하세요.';
            console.error('❌', err);
            return { success: false, error: err };
        }

        await waitForPythonReady();
        if (!global.pythonReady) {
            return { success: false, error: '서버 시작 타임아웃' };
        }
        console.log('✓ Python (FastAPI) ready');
        return { success: true, message: 'Python bridge ready' };

    } catch (error) {
        console.error('❌ Error in startPythonBridge:', error);
        return { success: false, error: error.message };
    }
}

module.exports = { checkConnection, startPythonBridge };
