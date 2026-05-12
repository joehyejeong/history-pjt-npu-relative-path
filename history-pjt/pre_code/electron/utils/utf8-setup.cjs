//UTF-8 설정
// electron/utils/utf8-setup.js
const { exec } = require('child_process');
const { dialog, app } = require('electron');

async function checkAdminRights() { /* ... */ }
async function checkUTF8Setting() { /* ... */ }
async function setUTF8Registry() { /* ... */ }
async function setupUTF8() { /* ... */ }

module.exports = { setupUTF8, checkUTF8Setting };