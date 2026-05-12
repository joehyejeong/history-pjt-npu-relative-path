//경로 관리
// electron/utils/path-resolver.js
const path = require('path');
const { app } = require('electron');

function isPackaged() {
    return app.isPackaged;
}

function getPythonPath() {
    if (isPackaged()) {
        const executableName = process.platform === 'win32' ? 'historyAI_GUI.exe' : 'historyAI_GUI';
        return path.join(process.resourcesPath, 'python', 'dist', 'historyAI_GUI', executableName);
    } else {
        return path.join(__dirname, '../../python/main.py');
    }
}

function getPythonWorkingDir() {
    if (isPackaged()) {
        // PyInstaller exe는 자신이 있는 폴더(_internal과 같은 위치)를 cwd로 써야 함
        return path.join(process.resourcesPath, 'python', 'dist', 'historyAI_GUI');
    } else {
        return path.join(__dirname, '../../python');
    }
}

module.exports = {
    getPythonPath,
    getPythonWorkingDir
};