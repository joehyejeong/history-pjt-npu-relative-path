//설정 관리
// electron/ipc/config.js
const path = require('path');
const fs = require('fs').promises;
const { app } = require('electron');
const { setupUTF8, checkUTF8Setting } = require('../utils/utf8-setup.cjs');

function isPackaged() {
    return app.isPackaged;
}

// 설정 파일 읽기
async function getConfig() {
    console.log('=== Getting config ===');
    try {
        let configPath;
        if (isPackaged()) {
            configPath = path.join(process.resourcesPath, 'python', 'config.json');
        } else {
            configPath = path.join(__dirname, '../../python/config.json');
        }

        console.log('Config path:', configPath);
        const configData = await fs.readFile(configPath, 'utf8');
        const config = JSON.parse(configData);

        console.log('✓ Config loaded successfully');
        return {
            success: true,
            config: config
        };
    } catch (error) {
        console.error('✗ Config load failed:', error);
        return {
            success: false,
            error: error.message,
            config: {}
        };
    }
}

// 설정 파일 저장
async function saveConfig(event, config) {
    console.log('=== Saving config ===');
    try {
        let configPath;
        if (isPackaged()) {
            configPath = path.join(process.resourcesPath, 'python', 'config.json');
        } else {
            configPath = path.join(__dirname, '../../python/config.json');
        }

        console.log('Saving config to:', configPath);
        await fs.writeFile(configPath, JSON.stringify(config, null, 2));

        console.log('✓ Config saved successfully');
        return {
            success: true,
            message: 'Config saved successfully'
        };
    } catch (error) {
        console.error('✗ Config save failed:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

// UTF-8 설정 확인
async function checkUTF8Setting_Handler() {
    console.log('=== Checking UTF-8 setting ===');
    try {
        const isUTF8 = await checkUTF8Setting();
        return {
            success: true,
            isUTF8: isUTF8
        };
    } catch (error) {
        console.error('✗ UTF-8 check failed:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

// UTF-8 설정
async function setupUTF8_Handler() {
    console.log('=== Setting up UTF-8 ===');
    try {
        const success = await setupUTF8();
        return {
            success: success
        };
    } catch (error) {
        console.error('✗ UTF-8 setup failed:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

module.exports = {
    getConfig,
    saveConfig,
    checkUTF8Setting: checkUTF8Setting_Handler,
    setupUTF8: setupUTF8_Handler
};