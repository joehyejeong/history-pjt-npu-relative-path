// 명령 전송 (quit만 유지 — 프로세스 종료)
// electron/ipc/command.cjs
const { cleanupPythonProcess } = require('../core/python-process.cjs');

// 프로그램 종료
async function quit() {
    console.log('=== Quitting ===');
    try {
        cleanupPythonProcess();
        console.log('✓ Quit successful');
        return { success: true, message: 'Quit successful' };
    } catch (error) {
        console.error('✗ Quit failed:', error);
        return { success: false, error: error.message };
    }
}

module.exports = { quit };
