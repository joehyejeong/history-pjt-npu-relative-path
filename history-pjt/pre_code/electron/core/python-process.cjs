// Python 프로세스 관리 (FastAPI 서버 — stdio 미사용)
// electron/core/python-process.cjs
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { getPythonPath, getPythonWorkingDir } = require('../utils/path-resolver.cjs');

/** Anaconda env `npu_test` (dev). Override with NPU_CONDA_ENV_PATH if conda is not under %USERPROFILE%\anaconda3. */
function getNpuCondaEnvPath() {
    if (process.env.NPU_CONDA_ENV_PATH) {
        return path.normalize(process.env.NPU_CONDA_ENV_PATH);
    }
    const home = process.env.USERPROFILE || process.env.HOME || '';
    return path.join(home, 'anaconda3', 'envs', 'npu_test');
}

function sendToRenderer(type, message) {
    if (global.mainWindow && !global.mainWindow.isDestroyed()) {
        global.mainWindow.webContents.send('history:python-output', { type, message });
    }
}

/** Electron `admin.cjs` 의 DATA_ROOT 와 동일 — main.py `_get_metadata_path` / Chroma 워밍업용 */
function getHistoryDataRoot() {
    const { app } = require('electron');
    if (process.env.HISTORY_DATA_ROOT) {
        return path.normalize(process.env.HISTORY_DATA_ROOT);
    }
    if (app.isPackaged) {
        return path.join(app.getPath('userData'), 'data');
    }
    return path.join(__dirname, '../../data');
}

function buildRagTestEnv(ragTestEnvPath) {
    return {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUNBUFFERED: '1',
        PYTHONUTF8: '1',
        HISTORY_DATA_ROOT: getHistoryDataRoot(),
        CONDA_DEFAULT_ENV: 'npu_test',
        PATH: [
            ragTestEnvPath,
            path.join(ragTestEnvPath, 'Library', 'mingw-w64', 'bin'),
            path.join(ragTestEnvPath, 'Library', 'usr', 'bin'),
            path.join(ragTestEnvPath, 'Library', 'bin'),
            path.join(ragTestEnvPath, 'Scripts'),
            path.join(ragTestEnvPath, 'bin'),
            process.env.PATH
        ].join(process.platform === 'win32' ? ';' : ':')
    };
}

function startPythonProcess() {
    const pythonPath = getPythonPath();
    const pythonWorkingDir = getPythonWorkingDir();

    console.log('Starting Python (FastAPI) process...');

    const ragTestEnvPath = getNpuCondaEnvPath();
    const anacondaPython = path.join(ragTestEnvPath, 'python.exe');
    const ragTestEnv = buildRagTestEnv(ragTestEnvPath);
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
            PYTHONUTF8: '1',
            HISTORY_DATA_ROOT: getHistoryDataRoot(),
        };
        global.pythonProcess = spawn(pythonPath, [], {
            stdio: 'ignore',
            cwd: pythonWorkingDir,
            env: packagedEnv,
            detached: false,
            windowsHide: true
        });
    } else {
        global.pythonProcess = spawn(anacondaPython, [pythonPath], {
            stdio: ['ignore', 'pipe', 'pipe'],
            cwd: pythonWorkingDir,
            env: ragTestEnv,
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
