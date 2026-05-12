// Python 프로세스 관리 (FastAPI 서버 — stdio 미사용)
// electron/core/python-process.cjs
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { getPythonPath, getPythonWorkingDir } = require('../utils/path-resolver.cjs');

function sendToRenderer(type, message) {
    if (global.mainWindow && !global.mainWindow.isDestroyed()) {
        global.mainWindow.webContents.send('history:python-output', { type, message });
    }
}

/** Anaconda env `npu_test` (dev). Override with NPU_CONDA_ENV_PATH if needed. */
function getNpuCondaEnvPath() {
    if (process.env.NPU_CONDA_ENV_PATH) {
        return path.normalize(process.env.NPU_CONDA_ENV_PATH);
    }
    const home = process.env.USERPROFILE || process.env.HOME || '';
    // 성공 케이스 방식: 사용자 홈 아래 anaconda3/envs/npu_test
    return path.join(home, 'anaconda3', 'envs', 'npu_test');
}

/** Electron `admin.cjs` 의 DATA_ROOT 와 동일 — Python이 같은 data root를 보도록 env 주입 */
function getHistoryDataRoot() {
    const { app } = require('electron');
    if (process.env.HISTORY_DATA_ROOT) return path.normalize(process.env.HISTORY_DATA_ROOT);
    if (app.isPackaged) return path.join(app.getPath('userData'), 'data');
    return path.join(__dirname, '../../data');
}

function buildRagTestEnv(ragTestEnvPath) {
    const home = process.env.USERPROFILE || process.env.HOME || '';
    const hfCache = path.join(home, 'Desktop', 'models', 'models', 'hf_cache');
    return {
        ...process.env,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUNBUFFERED: '1',
        PYTHONUTF8: '1',
        HISTORY_DATA_ROOT: getHistoryDataRoot(),
        // 개발 모드: HuggingFace 캐시를 models/models 아래로 강제
        HUGGINGFACE_HUB_CACHE: hfCache,
        TRANSFORMERS_CACHE: hfCache,
        HF_HOME: hfCache,
        HISTORY_HF_CACHE_FOLDER: hfCache,
        HF_HUB_DISABLE_SYMLINKS_WARNING: '1',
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
            // 패키징 모드에서도 stdout/stderr를 받아야 즉시 종료/에러 원인 추적 가능
            stdio: ['ignore', 'pipe', 'pipe'],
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

    if (global.pythonProcess.stdout) {
        global.pythonProcess.stdout.setEncoding('utf8');
        global.pythonProcess.stdout.on('data', (data) => {
            const text = data.toString('utf8').trim();
            if (!text) return;
            // Python 쪽이 print(JSON) 형태로도 로그를 남기므로 renderer로 그대로 전달
            sendToRenderer('info', text);
        });
    }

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
