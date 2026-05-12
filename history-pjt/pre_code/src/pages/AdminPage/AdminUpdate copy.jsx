import React, { useState, useCallback, useEffect, useRef } from 'react';

const defaultObjective = () => ({ keyword: '', objective: '', question: '' });

const MATERIALS_ACCEPT = '.docx,.pdf,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,text/plain';
const DATA_ACCEPT = '.pdf,application/pdf';

function AdminUpdate({ character, onClose, onSave, eraOptions }) {
    const [imageChatPreview, setImageChatPreview] = useState(character?.imageChatUrl || null);
    const [imageChatFile, setImageChatFile] = useState(null);         // ← 추가
    const [imageLendingPreview, setImageLendingPreview] = useState(character?.imageLendingUrl || character?.imageUrl || null);
    const [imageLendingFile, setImageLendingFile] = useState(null);   // ← 추가
    const [name, setName] = useState(character?.name || '');
    const [era, setEra] = useState(character?.era || '');
    const [characterNames, setCharacterNames] = useState(
        Array.isArray(character?.characterNames) ? character.characterNames : (Array.isArray(character?._raw?.character_names) ? character._raw.character_names : [])
    );
    const [characterNameInput, setCharacterNameInput] = useState('');
    const [materialsFiles, setMaterialsFiles] = useState([]);
    const [dataFiles, setDataFiles] = useState([]);
    const [objectives, setObjectives] = useState(
        character?.objectives?.length > 0
            ? character.objectives
            : [defaultObjective(), defaultObjective()]
    );
    const existingDataPdfs = Array.isArray(character?.dataPdfs)
        ? character.dataPdfs
        : (Array.isArray(character?._raw?.data_pdfs) ? character._raw.data_pdfs : []);
    const materialsInputRef = useRef(null);
    const dataInputRef = useRef(null);

    useEffect(() => {
        if (character) {
            setName(character.name || '');
            setEra(character.era || '');
            setCharacterNames(
                Array.isArray(character.characterNames) ? character.characterNames : (Array.isArray(character._raw?.character_names) ? character._raw.character_names : [])
            );
            setImageChatPreview(character.imageChatUrl || null);
            setImageLendingPreview(character.imageLendingUrl || character.imageUrl || null);
            setImageChatFile(null);
            setImageLendingFile(null);
            setObjectives(
                character.objectives?.length > 0
                    ? character.objectives
                    : [defaultObjective(), defaultObjective()]
            );
        }
    }, [character]);

    const handleImageChatChange = useCallback((e) => {
        const file = e.target.files?.[0];
        if (file) {
            setImageChatFile(file);                          // ← 추가
            setImageChatPreview(URL.createObjectURL(file));
        }
    }, []);

    const handleImageLendingChange = useCallback((e) => {
        const file = e.target.files?.[0];
        if (file) {
            setImageLendingFile(file);                       // ← 추가
            setImageLendingPreview(URL.createObjectURL(file));
        }
    }, []);

    const handleMaterialsChange = useCallback((e) => {
        const files = Array.from(e.target.files ?? []);
        setMaterialsFiles((prev) => [...prev, ...files]);
        e.target.value = '';
    }, []);

    const handleDataChange = useCallback((e) => {
        const files = Array.from(e.target.files ?? []);
        setDataFiles((prev) => [...prev, ...files]);
        e.target.value = '';
    }, []);

    const removeMaterialsFile = useCallback((index) => {
        setMaterialsFiles((prev) => prev.filter((_, i) => i !== index));
    }, []);

    const removeDataFile = useCallback((index) => {
        setDataFiles((prev) => prev.filter((_, i) => i !== index));
    }, []);

    const addObjective = useCallback(() => {
        setObjectives((prev) => [...prev, defaultObjective()]);
    }, []);

    const removeObjective = useCallback((index) => {
        setObjectives((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
    }, []);

    const addCharacterName = useCallback(() => {
        const trimmed = characterNameInput.trim().slice(0, 20);
        if (!trimmed) return;
        const nameOnly = trimmed.includes(' ') ? trimmed.split(/\s+/)[0] : trimmed;
        if (!nameOnly) return;
        setCharacterNames((prev) => (prev.includes(nameOnly) ? prev : [...prev, nameOnly]));
        setCharacterNameInput('');
    }, [characterNameInput]);

    const removeCharacterName = useCallback((index) => {
        setCharacterNames((prev) => prev.filter((_, i) => i !== index));
    }, []);

    const updateObjective = useCallback((index, field, value) => {
        setObjectives((prev) =>
            prev.map((obj, i) => (i === index ? { ...obj, [field]: value } : obj))
        );
    }, []);

    const handleSubmit = useCallback(
        (e) => {
            e.preventDefault();
            onSave({
                name: name.trim().slice(0, 10),
                era,
                imageChatFile,
                imageLendingFile,
                materialsFiles,
                dataFiles,
                objectives: objectives.filter((o) => o.keyword || o.objective || o.question),
                characterNames: characterNames.filter(Boolean),
            });
        },
        [name, era, imageChatFile, imageLendingFile, materialsFiles, dataFiles, objectives, characterNames, onSave]
    );

    if (!character) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div
                className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl p-6 shadow-xl custom-scrollbar"
                style={{ backgroundColor: 'var(--question-beige)' }}
            >
                <button
                    type="button"
                    onClick={onClose}
                    className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center text-black text-xl hover:opacity-70"
                    aria-label="닫기"
                >
                    ✕
                </button>
                <h2 className="text-xl font-bold text-black mb-6 text-center" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                    인물 수정
                </h2>

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="flex gap-6 flex-wrap">
                        <div>
                            <label className="block text-sm font-medium text-black mb-2" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                인물 이미지 - 채팅용 (.png, 128 x 128)
                            </label>
                            <label className="flex w-32 h-32 rounded-xl border-2 border-dashed border-gray-400 cursor-pointer overflow-hidden bg-white/50 items-center justify-center hover:bg-white/70">
                                <input type="file" accept=".png,image/png" className="hidden" onChange={handleImageChatChange} />
                                {imageChatPreview ? (
                                    <img src={imageChatPreview} alt={`${character.name} 채팅용`} className="w-full h-full object-cover" />
                                ) : (
                                    <span className="text-4xl text-gray-400">🖼</span>
                                )}
                            </label>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-black mb-2" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                인물 이미지 - 목록용 (.png, 80 x 80)
                            </label>
                            <label className="flex w-20 h-20 rounded-xl border-2 border-dashed border-gray-400 cursor-pointer overflow-hidden bg-white/50 items-center justify-center hover:bg-white/70">
                                <input type="file" accept=".png,image/png" className="hidden" onChange={handleImageLendingChange} />
                                {imageLendingPreview ? (
                                    <img src={imageLendingPreview} alt={`${character.name} 목록용`} className="w-full h-full object-cover" />
                                ) : (
                                    <span className="text-2xl text-gray-400">🖼</span>
                                )}
                            </label>
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-black mb-2" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                            이름
                        </label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value.slice(0, 10))}
                            placeholder="입력된 내용"
                            maxLength={10}
                            className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-orange-300"
                            style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-black mb-2" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                            1인칭으로 바꿀 이름 (채팅 시 해당 이름 → 나/내가/나는 등)
                        </label>
                        <div className="flex gap-2 mb-2">
                            <input
                                type="text"
                                value={characterNameInput}
                                onChange={(e) => setCharacterNameInput(e.target.value.slice(0, 20))}
                                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCharacterName())}
                                placeholder="공백 없이 입력 (예: 세종대왕, 세종)"
                                maxLength={20}
                                className="flex-1 px-4 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-orange-300"
                                style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                            />
                            <button
                                type="button"
                                onClick={addCharacterName}
                                className="px-4 py-2 rounded-lg border-2 border-orange-300 hover:bg-orange-50 font-medium"
                                style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                            >
                                추가
                            </button>
                        </div>
                        {characterNames.length > 0 && (
                            <ul className="space-y-1 text-sm text-gray-700" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                {characterNames.map((n, i) => (
                                    <li key={`${n}-${i}`} className="flex items-center justify-between rounded-lg bg-white/60 px-3 py-2">
                                        <span>{n}</span>
                                        <button type="button" onClick={() => removeCharacterName(i)} className="text-red-500 hover:underline">삭제</button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-black mb-2" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                            시대
                        </label>
                        <select
                            value={era}
                            onChange={(e) => setEra(e.target.value)}
                            className="w-full px-4 py-2 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-orange-300"
                            style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                        >
                            {eraOptions.map((o) => (
                                <option key={o.value || 'empty'} value={o.value}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-black mb-2" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                            자료 (.docx, .pdf, .txt)
                        </label>
                        <input
                            ref={materialsInputRef}
                            type="file"
                            accept={MATERIALS_ACCEPT}
                            multiple
                            className="hidden"
                            onChange={handleMaterialsChange}
                        />
                        <button
                            type="button"
                            onClick={() => materialsInputRef.current?.click()}
                            className="w-full px-4 py-3 rounded-lg border-2 border-dashed border-gray-400 flex items-center gap-2 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-orange-300"
                            style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                        >
                            <span className="text-gray-500">📎</span>
                            <span className="text-gray-600">
                                {materialsFiles.length > 0 ? `파일 ${materialsFiles.length}개 선택됨` : '클릭하여 파일 추가 (docx, pdf, txt)'}
                            </span>
                        </button>
                        {materialsFiles.length > 0 && (
                            <ul className="mt-2 space-y-1 text-sm text-gray-700" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                {materialsFiles.map((f, i) => (
                                    <li key={`${f.name}-${i}`} className="flex items-center justify-between">
                                        <span className="truncate flex-1">{f.name}</span>
                                        <button type="button" onClick={() => removeMaterialsFile(i)} className="text-red-500 hover:underline ml-2">삭제</button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-black mb-2" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                            데이터 (.pdf)
                        </label>
                        {existingDataPdfs.length > 0 && dataFiles.length === 0 && (
                            <div className="mb-2 rounded-lg border border-gray-200 bg-white/60 p-3">
                                <p className="text-xs font-bold text-gray-700 mb-2" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                    현재 저장된 PDF
                                </p>
                                <ul className="space-y-1 text-xs text-gray-700" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                    {existingDataPdfs.map((p, i) => (
                                        <li key={`${p}-${i}`} className="truncate">
                                            {String(p).split(/[/\\]/).pop()}
                                        </li>
                                    ))}
                                </ul>
                                <p className="mt-2 text-[11px] text-gray-500" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                    새 PDF를 추가하면 기존 PDF는 교체됩니다.
                                </p>
                            </div>
                        )}
                        <input
                            ref={dataInputRef}
                            type="file"
                            accept={DATA_ACCEPT}
                            multiple
                            className="hidden"
                            onChange={handleDataChange}
                        />
                        <button
                            type="button"
                            onClick={() => dataInputRef.current?.click()}
                            className="w-full px-4 py-3 rounded-lg border-2 border-dashed border-gray-400 flex items-center gap-2 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-orange-300"
                            style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                        >
                            <span className="text-gray-500">📎</span>
                            <span className="text-gray-600">
                                {dataFiles.length > 0 ? `PDF ${dataFiles.length}개 선택됨` : '클릭하여 PDF 추가'}
                            </span>
                        </button>
                        {dataFiles.length > 0 && (
                            <ul className="mt-2 space-y-1 text-sm text-gray-700" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                {dataFiles.map((f, i) => (
                                    <li key={`${f.name}-${i}`} className="flex items-center justify-between">
                                        <span className="truncate flex-1">{f.name}</span>
                                        <button type="button" onClick={() => removeDataFile(i)} className="text-red-500 hover:underline ml-2">삭제</button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    {objectives.map((obj, index) => (
                        <div key={index} className="rounded-xl p-4 border border-orange-200 bg-white/40 space-y-3">
                            <div className="flex items-center justify-between">
                                <p className="text-sm font-medium text-black" style={{ fontFamily: 'Noto Sans KR, sans-serif' }}>
                                    학습목표 {index + 1}
                                </p>
                                {objectives.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => removeObjective(index)}
                                        className="text-sm text-red-500 hover:underline"
                                        style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                                    >
                                        삭제
                                    </button>
                                )}
                            </div>
                            <input
                                type="text"
                                value={obj.keyword}
                                onChange={(e) => updateObjective(index, 'keyword', e.target.value)}
                                placeholder="키워드"
                                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                                style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                            />
                            <input
                                type="text"
                                value={obj.objective}
                                onChange={(e) => updateObjective(index, 'objective', e.target.value)}
                                placeholder="학습목표를 입력하세요"
                                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                                style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                            />
                            <input
                                type="text"
                                value={obj.question}
                                onChange={(e) => updateObjective(index, 'question', e.target.value)}
                                placeholder="질문을 입력하세요"
                                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
                                style={{ fontFamily: 'Noto Sans KR, sans-serif' }}
                            />
                        </div>
                    ))}

                    <button
                        type="button"
                        onClick={addObjective}
                        className="w-full py-3 rounded-xl flex items-center justify-center gap-2 font-medium border-2 border-orange-300 hover:bg-orange-50"
                        style={{ backgroundColor: 'var(--point-light-yellow)', fontFamily: 'Noto Sans KR, sans-serif' }}
                    >
                        <span>+</span>
                        <span>학습목표 추가하기</span>
                    </button>

                    <button
                        type="submit"
                        className="w-full py-3 rounded-xl font-bold text-white shadow-[2px_2px_0px_rgba(0,0,0,0.15)]"
                        style={{ backgroundColor: 'var(--point-orange)', fontFamily: 'Noto Sans KR, sans-serif' }}
                    >
                        저장
                    </button>
                </form>
            </div>
        </div>
    );
}

export default AdminUpdate;