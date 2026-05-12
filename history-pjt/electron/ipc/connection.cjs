//연결 관련
// electron/ipc/connection.js
const { sendPythonCommand, startPythonProcess } = require('../core/python-process.cjs');

// 포트 감지 Promise를 저장할 전역 변수
let portDetectionPromise = null;

// 포트 감지
async function getPorts() {
    return new Promise(async (resolve, reject) => {
        console.log('🔍 Requesting port detection...');

        // Python 프로세스 상태 확인 및 자동 재시작
        if (!global.pythonProcess || global.pythonProcess.killed) {
            console.log('⚠️ Python process not running, attempting to restart...');
            try {
                await startPythonProcess();
                // 재시작 후 ready 대기 (최대 5초)
                const maxWait = 50; // 5초 (50 * 100ms)
                for (let i = 0; i < maxWait; i++) {
                    if (global.pythonReady) break;
                    await new Promise(r => setTimeout(r, 100));
                }
                if (!global.pythonReady) {
                    reject(new Error('Python bridge restart failed'));
                    return;
                }
                console.log('✓ Python process restarted successfully');
            } catch (error) {
                console.error('✗ Failed to restart Python process:', error);
                reject(new Error('Python process not running'));
                return;
            }
        }

        if (!global.pythonReady) {
            reject(new Error('Python bridge not ready'));
            return;
        }

        // 타임아웃 설정 (10초)
        const timeout = setTimeout(() => {
            if (portDetectionPromise) {
                console.error('⏰ Port detection timeout');
                portDetectionPromise = null;
                // 이벤트 리스너 제거
                if (global.pythonEventEmitter) {
                    global.pythonEventEmitter.removeListener('ports-detected', handlePortsDetected);
                }
                reject(new Error('Port detection timeout'));
            }
        }, 10000);

        // 포트 감지 이벤트 핸들러
        const handlePortsDetected = (portsData) => {
            if (portDetectionPromise) {
                console.log('✓ Resolving port detection with data:', portsData);
                clearTimeout(timeout);
                portDetectionPromise = null;
                // 이벤트 리스너 제거
                if (global.pythonEventEmitter) {
                    global.pythonEventEmitter.removeListener('ports-detected', handlePortsDetected);
                }
                resolve({
                    success: true,
                    ports: portsData.usb_ports || [],
                    portDetails: portsData.port_details || []
                });
            }
        };

        // Promise resolver 저장
        portDetectionPromise = {
            resolve: handlePortsDetected,
            reject: (error) => {
                clearTimeout(timeout);
                portDetectionPromise = null;
                // 이벤트 리스너 제거
                if (global.pythonEventEmitter) {
                    global.pythonEventEmitter.removeListener('ports-detected', handlePortsDetected);
                }
                reject(error);
            }
        };

        // 전역 이벤트 리스너 등록
        if (global.pythonEventEmitter) {
            global.pythonEventEmitter.on('ports-detected', handlePortsDetected);
        }

        // Python에 포트 감지 요청
        try {
            sendPythonCommand({ type: "get_ports" });
            console.log('→ Port detection command sent to Python');
        } catch (error) {
            clearTimeout(timeout);
            portDetectionPromise = null;
            // 이벤트 리스너 제거
            if (global.pythonEventEmitter) {
                global.pythonEventEmitter.removeListener('ports-detected', handlePortsDetected);
            }
            reject(error);
        }
    });
}

// 하드웨어 연결
async function connect(event, deviceType, port) {
    console.log('🔌 Connecting to device:', deviceType, 'port:', port);

    try {
        // Python에 연결 요청
        sendPythonCommand({
            type: "connect",
            device_type: deviceType,
            port: port
        });

        console.log('→ Connect command sent to Python');

        return {
            success: true,
            message: `Connection request sent for device ${deviceType} on ${port}`
        };
    } catch (error) {
        console.error('Connection error:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

// 연결 해제
async function disconnect() {
    // ... 기존 코드 ...
}

// ✅ 디바이스 재연결 (디바이스 변경용)
async function reconnectDevice(event, newDevice, port) {
    console.log('=== Reconnecting Device ===');
    console.log('New Device:', newDevice);
    console.log('Port:', port);

    try {
        // Python 프로세스 준비 대기 (앱 시작 직후에도 안전하게)
        console.log('⏳ Waiting for Python process to be ready...');
        await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error('Python bridge initial wait timeout'));
            }, 30000);

            const checkInitialReady = () => {
                if (global.pythonReady && global.pythonProcess && global.pythonProcess.stdin && !global.pythonProcess.killed) {
                    clearTimeout(timeout);
                    console.log('✓ Python process is ready');
                    resolve();
                } else if (!global.pythonProcess || global.pythonProcess.killed) {
                    // 프로세스가 없거나 죽었으면 재시작 시도
                    console.log('⚠️ Python process not found, will restart');
                    clearTimeout(timeout);
                    resolve(); // 다음 단계에서 재시작
                } else {
                    setTimeout(checkInitialReady, 100);
                }
            };
            checkInitialReady();
        });

        // Python 프로세스 상태 재확인 및 필요시 재시작
        if (!global.pythonProcess || global.pythonProcess.killed || !global.pythonReady || !global.pythonProcess.stdin) {
            console.log('⚠️ Python process not ready, restarting...');

            // 프로세스 정리
            if (global.pythonProcess) {
                try {
                    global.pythonProcess.kill();
                } catch (e) {
                    console.warn('Failed to kill existing process:', e);
                }
                global.pythonProcess = null;
            }

            // 새로 시작
            global.pythonReady = false;
            global.jikkoConnected = false;
            startPythonProcess();

            // 재시작 대기
            await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => {
                    reject(new Error('Python bridge restart failed'));
                }, 30000);

                const checkReady = () => {
                    if (global.pythonReady && global.pythonProcess && global.pythonProcess.stdin) {
                        clearTimeout(timeout);
                        resolve();
                    } else {
                        setTimeout(checkReady, 100);
                    }
                };
                checkReady();
            });

            console.log('✓ Python process restarted');
        }

        // stdin 상태 확인
        if (!global.pythonProcess || !global.pythonProcess.stdin) {
            throw new Error('Python process stdin not available');
        }

        // 디바이스 타입 매핑
        const deviceMapping = {
            'jikko': '1',
            'kiwi': '2',
            'robot': '3'
        };
        const deviceType = deviceMapping[newDevice];

        console.log(`📡 Sending device change command: ${deviceType}`);

        // 1단계: AI 먼저 초기화
        sendPythonCommand({
            type: "initialize_ai",
            device_type: deviceType
        });
        console.log('✓ AI initialization initiated');

        // 2단계: 포트가 있는 경우 AI 초기화 완료 후 포트 연결
        if (port) {
            // AI 초기화 완료 이벤트를 기다린 후 포트 연결
            const aiReadyHandler = (event, data) => {
                if (data.type === 'ai_ready') {
                    console.log('✓ AI initialization completed, starting port connection...');

                    // 이벤트 리스너 제거
                    global.mainWindow.webContents.removeListener('python-message', aiReadyHandler);

                    // 포트 연결 시작
                    sendPythonCommand({
                        type: "connect",
                        device_type: deviceType,
                        port: port
                    });
                    console.log('✓ Port connection initiated after AI initialization');
                }
            };

            // AI 준비 완료 이벤트 리스너 등록
            global.mainWindow.webContents.on('python-message', aiReadyHandler);

            // 타임아웃 설정 (10초)
            setTimeout(() => {
                global.mainWindow.webContents.removeListener('python-message', aiReadyHandler);
                console.log('⚠️ AI initialization timeout, proceeding with port connection...');

                sendPythonCommand({
                    type: "connect",
                    device_type: deviceType,
                    port: port
                });
            }, 10000);
        }

        return {
            success: true,
            message: port ? 'Device reconnection initiated successfully' : 'AI reinitialization initiated successfully'
        };
    } catch (error) {
        console.error('✗ Device reconnection failed:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

module.exports = {
    getPorts,
    connect,
    disconnect,
    reconnectDevice
};