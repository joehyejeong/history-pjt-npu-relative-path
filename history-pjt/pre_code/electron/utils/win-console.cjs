// Windows 설치 빌드(.exe)에서 CMD 콘솔 창을 띄워 main 프로세스 로그를 볼 수 있게 함.
// koffi 네이티브 모듈은 app.asar 밖으로 풀려야 함 → package.json asarUnpack 참고.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

function _logFail(err) {
    try {
        const p = path.join(os.tmpdir(), 'historyAI_GUI_console_attach_fail.txt');
        fs.appendFileSync(
            p,
            `[${new Date().toISOString()}] ${err && err.stack ? err.stack : String(err)}\n`,
            'utf8',
        );
    } catch (_) {
        /* ignore */
    }
}

/**
 * @param {{ isPackaged: boolean }} app Electron app
 */
function attachWindowsConsoleIfNeeded(app) {
    if (process.platform !== 'win32' || !app.isPackaged) {
        return;
    }
    try {
        const koffi = require('koffi');
        const kernel32 = koffi.load('kernel32.dll');
        const AllocConsole = kernel32.func('bool __stdcall AllocConsole(void)');
        if (!AllocConsole()) {
            _logFail(new Error('AllocConsole returned false'));
            return;
        }
        const fdOut = fs.openSync('CONOUT$', 'w');
        const outStream = fs.createWriteStream(null, { fd: fdOut, autoClose: false });
        Object.defineProperty(process, 'stdout', { value: outStream, configurable: true, enumerable: true });
        Object.defineProperty(process, 'stderr', { value: outStream, configurable: true, enumerable: true });
        // eslint-disable-next-line no-console
        console.log('[historyAI_GUI] Windows 콘솔 연결됨 (패키지 빌드)');
    } catch (err) {
        _logFail(err);
    }
}

module.exports = { attachWindowsConsoleIfNeeded };
