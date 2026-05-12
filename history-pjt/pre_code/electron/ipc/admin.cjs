// electron/ipc/admin.cjs
const { ipcMain, app } = require('electron');
const fs = require('fs');
const path = require('path');

function getDataRoot() {
    // 1) 강제 지정 (개발/배포 모두 지원)
    if (process.env.HISTORY_DATA_ROOT) return process.env.HISTORY_DATA_ROOT;

    // 2) 배포 앱: resourcesPath는 쓰기 불가 → userData 사용
    if (app.isPackaged) return path.join(app.getPath('userData'), 'data');

    // 3) 개발 모드: 레포 내 history-pjt/data 사용 (요청사항)
    // admin.cjs 위치: history-pjt/electron/ipc → ../../data = history-pjt/data
    return path.join(__dirname, '../../data');
}

const DATA_ROOT = getDataRoot();
const METADATA_PATH = path.join(DATA_ROOT, 'metadata.json');
const IMAGES_DIR = path.join(DATA_ROOT, 'images');
const CHROMA_DIR = path.join(DATA_ROOT, 'chromadb');
const PDFS_DIR = path.join(DATA_ROOT, 'pdfs');

const ERA_CODE_MAP = {
    'gojoseon': 1,
    'samtong-nambuk': 2,
    'goryeo': 3,
    'joseon-early': 4,
    'joseon-late-republic': 5,
    'colonial-modern': 6,
};

async function runEmbedViaFastAPI(characterId, pdfPaths, chromaPath) {
    const timeoutMs = 10 * 60 * 1000; // 10분
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch('http://127.0.0.1:8000/api/admin/embed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                character_id: characterId,
                pdf_paths: pdfPaths,
                chroma_dir: chromaPath,
            }),
            signal: controller.signal,
        });
        const data = await res.json();
        return data.success ? { success: true } : { success: false, error: data.error || '임베딩 실패' };
    } catch (err) {
        if (err.name === 'AbortError') {
            return { success: false, error: '임베딩 타임아웃(10분) - PDF 크기/수량을 확인해 주세요.' };
        }
        const msg = err.message || String(err);
        const isConn =
            /fetch failed|Failed to fetch|ECONNREFUSED|ENOTFOUND|socket/i.test(msg) ||
            err.cause?.code === 'ECONNREFUSED';
        if (isConn) {
            return {
                success: false,
                error:
                    'FastAPI( http://127.0.0.1:8000 )에 연결할 수 없습니다. ' +
                    '터미널에서 `history-pjt/python` 기준으로 uvicorn으로 API를 먼저 띄운 뒤 재시도해 주세요. ' +
                    `(원인: ${msg})`,
            };
        }
        return { success: false, error: msg || 'FastAPI 연결 실패' };
    } finally {
        clearTimeout(timer);
    }
}
// ─── 헬퍼 ───────────────────────────────────────

function ensureDirs() {
    [DATA_ROOT, IMAGES_DIR, CHROMA_DIR, PDFS_DIR].forEach(d => {
        if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
    });
}

function copyPdfFiles(characterId, sourcePaths) {
    const dir = path.join(PDFS_DIR, String(characterId));
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const results = [];
    for (const src of sourcePaths) {
        if (!src || !fs.existsSync(src)) continue;
        const base = path.basename(src);
        const ext = path.extname(base) || '.pdf';
        const nameOnly = path.basename(base, ext);

        let dest = path.join(dir, base);
        let i = 1;
        while (fs.existsSync(dest)) {
            dest = path.join(dir, `${nameOnly}_${i}${ext}`);
            i += 1;
        }
        fs.copyFileSync(src, dest);
        results.push(dest);
    }
    return results;
}

function readMetadata() {
    if (!fs.existsSync(METADATA_PATH)) {
        const init = {
            characters: [],
            era_counters: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0 }
        };
        fs.writeFileSync(METADATA_PATH, JSON.stringify(init, null, 2), 'utf-8');
        return init;
    }
    return JSON.parse(fs.readFileSync(METADATA_PATH, 'utf-8'));
}

function writeMetadata(data) {
    fs.writeFileSync(METADATA_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

function getNextNameCode(metadata, eraCode) {
    const key = String(eraCode);
    const current = metadata.era_counters[key] || 0;
    const next = current + 1;
    metadata.era_counters[key] = next;
    return next;
}

// ─── 핸들러 등록 ────────────────────────────────

function registerAdminHandlers() {
    ensureDirs();

    // 목록 조회
    ipcMain.handle('admin:get-all-characters', async () => {
        try {
            const metadata = readMetadata();
            return { success: true, characters: metadata.characters };
        } catch (err) {
            return { success: false, error: err.message };
        }
    });

    // 인물 1건 조회 (채팅/로딩 페이지에서 사용)
    ipcMain.handle('admin:get-character', async (event, characterId) => {
        try {
            const metadata = readMetadata();
            const char = metadata.characters.find(c => c.id === characterId);
            if (!char) return { success: false, error: '인물을 찾을 수 없습니다' };
            return { success: true, character: char };
        } catch (err) {
            return { success: false, error: err.message };
        }
    });

    // 인물 추가
    ipcMain.handle('admin:create-character', async (event, formData) => {
        try {
            const { name, era, imageChatPath, imageLendingPath, objectives, dataPdfPaths, characterNames } = formData;

            if (!name?.trim()) throw new Error('이름을 입력해주세요');
            if (!era) throw new Error('시대를 선택해주세요');

            const eraCode = ERA_CODE_MAP[era];
            if (!eraCode) throw new Error('유효하지 않은 시대값: ' + era);

            const metadata = readMetadata();
            const nameCode = getNextNameCode(metadata, eraCode);
            const id = `${eraCode}_${nameCode}`;

            // 이미지 저장
            const charImgDir = path.join(IMAGES_DIR, String(id));
            if (!fs.existsSync(charImgDir)) fs.mkdirSync(charImgDir, { recursive: true });

            let imageChatDest = null;
            let imageLendingDest = null;

            if (imageChatPath && fs.existsSync(imageChatPath)) {
                const ext = path.extname(imageChatPath) || '.png';
                imageChatDest = path.join(charImgDir, `chat${ext}`);
                fs.copyFileSync(imageChatPath, imageChatDest);
            }
            if (imageLendingPath && fs.existsSync(imageLendingPath)) {
                const ext = path.extname(imageLendingPath) || '.png';
                imageLendingDest = path.join(charImgDir, `lending${ext}`);
                fs.copyFileSync(imageLendingPath, imageLendingDest);
            }

            // PDF 저장 (원본 경로가 아니라 앱 데이터 폴더로 복사본을 보관)
            const savedPdfPaths = Array.isArray(dataPdfPaths) && dataPdfPaths.length > 0
                ? copyPdfFiles(id, dataPdfPaths)
                : [];

            const newChar = {
                id,
                name: name.trim(),
                era,
                era_code: eraCode,
                name_code: nameCode,
                image_chat: imageChatDest,
                image_lending: imageLendingDest,
                objectives: objectives || [],
                data_pdfs: savedPdfPaths,
                character_names: Array.isArray(characterNames) ? characterNames.filter(Boolean) : [],
                embedded: false,
                chroma_path: null,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            };

            metadata.characters.push(newChar);
            writeMetadata(metadata);

            return { success: true, character: newChar };
        } catch (err) {
            console.error('[admin:create-character]', err);
            return { success: false, error: err.message };
        }
    });

    // 임베딩 실행
    ipcMain.handle('admin:embed-character', async (event, characterId) => {
        try {
            const metadata = readMetadata();
            const char = metadata.characters.find(c => c.id === characterId);
            if (!char) throw new Error('인물을 찾을 수 없습니다: ' + characterId);
            if (!char.data_pdfs?.length) throw new Error('PDF 파일이 없습니다');

            // 저장 위치: <DATA_ROOT>/chromadb/<characterId>  (예: 1_1)
            const chromaPath = path.join(CHROMA_DIR, String(characterId));
            const result = await runEmbedViaFastAPI(characterId, char.data_pdfs, chromaPath);

            if (result.success) {
                const meta = readMetadata();
                const idx = meta.characters.findIndex(c => c.id === characterId);
                if (idx !== -1) {
                    meta.characters[idx].embedded = true;
                    meta.characters[idx].chroma_path = chromaPath;
                    meta.characters[idx].updated_at = new Date().toISOString();
                    writeMetadata(meta);
                }
            }

            return result;
        } catch (err) {
            console.error('[admin:embed-character]', err);
            return { success: false, error: err.message };
        }
    });

    // 인물 수정
    ipcMain.handle('admin:update-character', async (event, characterId, formData) => {
        try {
            const metadata = readMetadata();
            const idx = metadata.characters.findIndex(c => c.id === characterId);
            if (idx === -1) throw new Error('인물을 찾을 수 없습니다: ' + characterId);

            const char = metadata.characters[idx];
            const { name, era, imageChatPath, imageLendingPath, objectives, dataPdfPaths, characterNames } = formData;

            if (imageChatPath && fs.existsSync(imageChatPath)) {
                const charImgDir = path.join(IMAGES_DIR, String(char.id));
                if (!fs.existsSync(charImgDir)) fs.mkdirSync(charImgDir, { recursive: true });
                const ext = path.extname(imageChatPath) || '.png';
                const dest = path.join(charImgDir, `chat${ext}`);
                fs.copyFileSync(imageChatPath, dest);
                char.image_chat = dest;
            }
            if (imageLendingPath && fs.existsSync(imageLendingPath)) {
                const charImgDir = path.join(IMAGES_DIR, String(char.id));
                if (!fs.existsSync(charImgDir)) fs.mkdirSync(charImgDir, { recursive: true });
                const ext = path.extname(imageLendingPath) || '.png';
                const dest = path.join(charImgDir, `lending${ext}`);
                fs.copyFileSync(imageLendingPath, dest);
                char.image_lending = dest;
            }

            // PDF 변경 시 재임베딩 필요 표시
            if (dataPdfPaths?.length > 0) {
                // 기존 PDF 폴더 제거 후 새로 복사
                const pdfDir = path.join(PDFS_DIR, String(char.id));
                if (fs.existsSync(pdfDir)) fs.rmSync(pdfDir, { recursive: true, force: true });

                char.data_pdfs = copyPdfFiles(char.id, dataPdfPaths);
                char.embedded = false;
                char.chroma_path = null;
            }

            if (name?.trim()) char.name = name.trim();
            if (era) char.era = era;
            if (objectives) char.objectives = objectives;
            if (Array.isArray(characterNames)) char.character_names = characterNames.filter(Boolean);
            char.updated_at = new Date().toISOString();

            metadata.characters[idx] = char;
            writeMetadata(metadata);

            return { success: true, character: char };
        } catch (err) {
            console.error('[admin:update-character]', err);
            return { success: false, error: err.message };
        }
    });

    // 인물 삭제
    ipcMain.handle('admin:delete-character', async (event, characterId) => {
        try {
            const metadata = readMetadata();
            const char = metadata.characters.find(c => c.id === characterId);
            if (!char) throw new Error('인물을 찾을 수 없습니다: ' + characterId);

            // 이미지 삭제
            const charImgDir = path.join(IMAGES_DIR, String(char.id));
            if (fs.existsSync(charImgDir)) {
                fs.rmSync(charImgDir, { recursive: true, force: true });
            } else {
                [char.image_chat, char.image_lending].forEach(p => {
                    if (p && fs.existsSync(p)) fs.unlinkSync(p);
                });
            }

            // ChromaDB 폴더 삭제 (채팅/RAG 사용 중이면 EBUSY → 실패 시 삭제 중단)
            const chromaPath = path.join(CHROMA_DIR, String(characterId));
            if (fs.existsSync(chromaPath)) {
                try {
                    fs.rmSync(chromaPath, { recursive: true, force: true });
                } catch (chromaErr) {
                    const busy = chromaErr?.code === 'EBUSY' || chromaErr?.syscall === 'unlink';
                    const msg = busy
                        ? '해당 인물의 벡터 DB가 사용 중입니다. 인터뷰를 종료한 뒤 앱을 재시작하고 다시 삭제해 주세요.'
                        : (chromaErr?.message || 'ChromaDB 폴더 삭제 실패');
                    return { success: false, error: msg };
                }
            }

            // PDF 폴더 삭제
            const pdfDir = path.join(PDFS_DIR, String(characterId));
            if (fs.existsSync(pdfDir)) {
                fs.rmSync(pdfDir, { recursive: true, force: true });
            }

            metadata.characters = metadata.characters.filter(c => c.id !== characterId);
            writeMetadata(metadata);

            return { success: true };
        } catch (err) {
            console.error('[admin:delete-character]', err);
            return { success: false, error: err.message };
        }
    });

    console.log('✓ Admin IPC handlers registered');
}

module.exports = { registerAdminHandlers };