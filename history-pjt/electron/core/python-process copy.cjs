// Python 프로세스 관리 (FastAPI 서버 — stdio 미사용)
// electron/core/python-process.cjs
const fs = require('fs');
const { spawn } = require('child_process');
const { getPythonPath, getPythonWorkingDir } = require('../utils/path-resolver.cjs');

function sendToRenderer(type, message) {
    if (global.mainWindow && !global.mainWindow.isDestroyed()) {
        global.mainWindow.webContents.send('history:python-output', { type, message });
    }
}

function getDevPythonExe() {
    // 우선순위:
    // 1) 환경변수 HISTORY_PYTHON_EXE (프로젝트별로 고정 가능)
    // 2) Conda 활성화된 터미널이면 CONDA_PREFIX 기반 python.exe
    // 3) 시스템 PATH의 python / python3
    const fromEnv = process.env.HISTORY_PYTHON_EXE;
    if (fromEnv && String(fromEnv).trim()) return String(fromEnv).trim();

    const condaPrefix = process.env.CONDA_PREFIX;
    if (condaPrefix && String(condaPrefix).trim()) {
        return `${String(condaPrefix).trim()}\\python.exe`;
    }

    return process.platform === 'win32' ? 'python' : 'python3';
}

function getDevPythonEnv() {
    return {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUNBUFFERED: '1',
        PYTHONUTF8: '1',
    };
}

function startPythonProcess() {
    const pythonPath = getPythonPath();
    const pythonWorkingDir = getPythonWorkingDir();

    console.log('Starting Python (FastAPI) process...');

    const { app } = require('electron');

    if (app.isPackaged) {
        if (!fs.existsSync(pythonPath)) {
            console.error('Python exe not found:', pythonPath);
            sendToRenderer('error', `Python 실행 파일을 찾을 수 없습니다: ${pythonPath}`);
            return;
        }
        if (!fs.existsSync(pythonWorkingDir)) {
            console.error('Python working dir not found:', pythonWorkingDir);
            sendToRenderer('error', `작업 폴더를 찾을 수 없습니다: ${pythonWorkingDir}`);
            return;
        }
        const packagedEnv = {
            ...process.env,
            PYTHONIOENCODING: 'utf-8',
            PYTHONUNBUFFERED: '1',
            PYTHONUTF8: '1'
        };
        global.pythonProcess = spawn(pythonPath, [], {
            stdio: 'ignore',
            cwd: pythonWorkingDir,
            env: packagedEnv,
            detached: false,
            windowsHide: true
        });
    } else {
        const devPythonExe = getDevPythonExe();
        global.pythonProcess = spawn(devPythonExe, [pythonPath], {
            stdio: ['ignore', 'pipe', 'pipe'],
            cwd: pythonWorkingDir,
            env: getDevPythonEnv(),
            windowsHide: true
        });
    }

    global.pythonReady = false;
    global.npuReady = false;

    global.pythonProcess.on('error', (error) => {
        console.error('Python process error:', error);
        sendToRenderer('error', `Python 실행 실패: ${error.message}`);
    });

    global.pythonProcess.on('spawn', () => {
        console.log('✓ Python process spawned (PID:', global.pythonProcess.pid, ')');
    });

    if (global.pythonProcess.stderr) {
        global.pythonProcess.stderr.setEncoding('utf8');
        global.pythonProcess.stderr.on('data', (data) => {
            const text = data.toString('utf8').trim();
            if (!text) return;
            let type = 'error';
            let msg = text;
            if (/^\s*INFO\s*:/.test(text)) {
                type = 'info';
                msg = text.replace(/^\s*INFO\s*:\s*/, '');
            } else if (/^\s*WARNING\s*:/.test(text)) {
                type = 'warning';
                msg = text.replace(/^\s*WARNING\s*:\s*/, '');
            }
            if (type === 'error') console.error('[Python stderr]', text);
            sendToRenderer(type, msg);
        });
    }

    global.pythonProcess.on('close', (code, signal) => {
        console.log(`Python process closed (code: ${code}, signal: ${signal})`);
        if (code !== 0 && code !== null) {
            sendToRenderer('error', `Python 프로세스가 종료되었습니다 (코드: ${code}).`);
        }
        global.pythonProcess = null;
        global.pythonReady = false;
        global.npuReady = false;
    });
}

function cleanupPythonProcess() {
    if (global.pythonProcess) {
        try {
            global.pythonProcess.kill();
        } catch (error) {
            console.error('Error closing Python process:', error);
        }
        global.pythonProcess = null;
        global.pythonReady = false;
        global.npuReady = false;
    }
}

module.exports = {
    startPythonProcess,
    cleanupPythonProcess
};
