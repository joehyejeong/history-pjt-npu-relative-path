import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// 노션처럼 제목·본문 크기·볼드 차이
const mdComponents = {
  h1: ({ children }) => (
    <h1 className="text-[1.25rem] font-bold mt-4 mb-2 first:mt-0" style={{ fontFamily: 'Noto Sans KR' }}>
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-[1.1rem] font-bold mt-3 mb-2" style={{ fontFamily: 'Noto Sans KR' }}>
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-[1rem] font-bold mt-2 mb-1" style={{ fontFamily: 'Noto Sans KR' }}>
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="my-2 leading-relaxed text-[14px]" style={{ fontFamily: 'Noto Sans KR' }}>
      {children}
    </p>
  ),
  ul: ({ children }) => <ul className="list-disc pl-5 my-2 space-y-1">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-5 my-2 space-y-1">{children}</ol>,
  li: ({ children }) => (
    <li className="my-0.5 text-[14px]" style={{ fontFamily: 'Noto Sans KR' }}>
      {children}
    </li>
  ),
  strong: ({ children }) => <strong className="font-bold">{children}</strong>,
  blockquote: ({ children }) => (
    <blockquote className="border-l-4 border-black/20 pl-4 my-2 italic text-[14px]">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="bg-black/10 px-1 rounded text-[13px]">{children}</code>
  ),
  pre: ({ children }) => (
    <pre className="bg-black/10 p-3 rounded-lg overflow-x-auto my-2 text-[13px]">
      {children}
    </pre>
  ),
  // 마크다운 표 → 실제 표 형식
  table: ({ children }) => (
    <div className="overflow-x-auto my-3">
      <table className="w-full border-collapse text-[14px]" style={{ fontFamily: 'Noto Sans KR' }}>
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-black/10">{children}</thead>,
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => <tr className="border-b border-black/20">{children}</tr>,
  th: ({ children }) => (
    <th className="border border-black/20 px-3 py-2 text-left font-bold">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-black/20 px-3 py-2 align-top">
      {children}
    </td>
  ),
};

// 문장 단위 렌더 시 블록(줄바꿈) 없이 이어지도록 p → span, 제거 마진
const mdComponentsInline = {
  ...mdComponents,
  p: ({ children }) => (
    <span className="leading-relaxed text-[14px]" style={{ fontFamily: 'Noto Sans KR' }}>
      {children}
    </span>
  ),
  h1: ({ children }) => (
    <span className="text-[1.25rem] font-bold" style={{ fontFamily: 'Noto Sans KR' }}>{children}</span>
  ),
  h2: ({ children }) => (
    <span className="text-[1.1rem] font-bold" style={{ fontFamily: 'Noto Sans KR' }}>{children}</span>
  ),
  h3: ({ children }) => (
    <span className="text-[1rem] font-bold" style={{ fontFamily: 'Noto Sans KR' }}>{children}</span>
  ),
  ul: ({ children }) => <span className="list-disc pl-5">{children}</span>,
  ol: ({ children }) => <span className="list-decimal pl-5">{children}</span>,
  blockquote: ({ children }) => <span className="border-l-4 border-black/20 pl-4 italic text-[14px]">{children}</span>,
  pre: ({ children }) => <span className="bg-black/10 px-1 rounded text-[13px]">{children}</span>,
};

// 텍스트 행: <br> → 마크다운 줄바꿈(공백2개+줄바꿈)으로 치환
function brToMarkdownLineBreak(str) {
  return (str || '').replace(/<br\s*\/?>/gi, '  \n');
}

// 참고자료 등 일반 텍스트에서 <br> → 실제 줄바꿈
function brToNewline(str) {
  return (str || '').replace(/<br\s*\/?>/gi, '\n');
}

// 표/본문 등 어디서든 '숫자. 띄어쓰기'가 GFM 목록으로 파싱되지 않도록 점 뒤에 제로너비 공백 삽입
function escapeListMarkerInText(str) {
  return (str || '').replace(/(\d+)\.\s+/g, '$1.\u200B ');
}

// 표 블록 셀 내부: <br> 및 \n → 띄어쓰기 (줄바꿈 없이 한 줄로)
function tableCellContent(str) {
  return (str || '').replace(/<br\s*\/?>/gi, ' ').replace(/\n/g, ' ');
}

// 마크다운 표 행 여부: | 로 시작하고 | 가 포함된 줄
function isTableRowLine(line) {
  const t = line.trim();
  return t.length > 0 && t.startsWith('|') && t.includes('|', 1);
}

// #, ##, ### 공통: '숫자.' 이스케이프 + 제목 다음 줄을 한 제목으로 묶어 줄바꿈 처리
// ★ 핵심 수정: <br> 처리를 줄 단위로 분리 — 표 행은 공백, 텍스트 행은 \n
function normalizeChunkContentForHeadings(chunk) {
  let c = (chunk && chunk.trim()) ? chunk.trim() : '';
  if (!c) return c;

  // 1단계: 줄 단위로 <br> 처리 (표 행 vs 텍스트 행 구분)
  const preLines = c.split('\n');
  const brProcessed = preLines.map((line) => {
    return isTableRowLine(line)
      ? line.replace(/<br\s*\/?>/gi, ' ')    // 표 행: <br> → 공백 (줄 유지)
      : line.replace(/<br\s*\/?>/gi, '\n');  // 텍스트 행: <br> → \n
  });
  c = brProcessed.join('\n');

  // 2단계: heading 정규화
  const lines = c.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    let line = lines[i];
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const [, hashes, content] = headingMatch;
      // GFM이 '숫자. 띄어쓰기'를 목록으로 파싱하지 않도록: 점 뒤에 제로너비 공백 삽입
      const escapedContent = content.replace(/^(\d+)\.\s+/, '$1.\u200B ');
      line = `${hashes} ${escapedContent}`;
      const nextLine = lines[i + 1];
      if (nextLine != null && nextLine.trim() !== '' && !/^\s*#/.test(nextLine) && !/^\s*\|/.test(nextLine)) {
        line = line + '  \n' + nextLine.trim();
        i += 1;
      }
    }
    out.push(line);
    i += 1;
  }
  return out.join('\n');
}

// 마크다운 표 행: | 로 시작하고 | 가 포함된 줄
function isTableRow(line) {
  const t = line.trim();
  return t.length > 0 && t.startsWith('|') && t.includes('|', 1);
}

// 청크를 표 블록과 텍스트 블록으로 분리 (표는 문장으로 쪼개지 않음)
function splitChunkIntoBlocks(chunk) {
  const c = (chunk && chunk.trim()) ? chunk.trim() : '';
  if (!c) return [];
  const lines = c.split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    if (isTableRow(lines[i])) {
      const tableLines = [];
      while (i < lines.length && isTableRow(lines[i])) {
        tableLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'table', content: tableLines.join('\n') });
      continue;
    }
    const textLines = [];
    while (i < lines.length && !isTableRow(lines[i])) {
      textLines.push(lines[i]);
      i++;
    }
    const text = textLines.join('\n').trim();
    if (text) blocks.push({ type: 'text', content: text });
  }
  return blocks;
}

// 문장 단위로 쪼갬 (마침표·물음표·느낌표·온점 기준). 반환: { text, highlight }[]
function getSentencesWithHighlight(textContent, answer) {
  const text = (textContent && textContent.trim()) ? textContent.trim() : '';
  const ans = (answer && answer.trim()) ? answer.trim() : '';
  if (!text) return [];
  const sentences = text.split(/(?<=[.!?。])\s+/).map((s) => s.trim()).filter(Boolean);
  if (sentences.length === 0) return [{ text, highlight: false }];

  const minWords = 3;
  // 답변과 비교할 때 <br>·줄바꿈을 공백으로 치환해 단어가 올바르게 쪼개지도록 함
  const ansNorm = ans.replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ');
  return sentences.map((content) => {
    const normalized = content
      .replace(/[.!?。]\s*$/, '')
      .trim()
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/\s+/g, ' ');
    const words = normalized.split(/\s+/).filter((w) => w.length > 0);
    const count = words.filter((w) => ansNorm.includes(w)).length;
    return { text: content, highlight: count >= minWords };
  });
}

// 마크다운 표 파싱: { header: string[], body: string[][] } (구분선 행 제외)
function parseTable(tableContent) {
  const lines = (tableContent && tableContent.trim()) ? tableContent.trim().split('\n') : [];
  if (lines.length === 0) return { header: [], body: [] };
  const rows = lines.map((line) =>
    line.split('|').slice(1, -1).map((s) => s.trim())
  );
  const isSeparatorRow = (cells) =>
    cells.length > 0 && cells.every((c) => /^[\s\-:]+$/.test(c));
  const header = rows[0] || [];
  const rest = rows.slice(1);
  const body = rest[0] && isSeparatorRow(rest[0]) ? rest.slice(1) : rest;
  return { header, body };
}

// 표 셀 내용을 문장 단위 하이라이트와 함께 렌더
function CellWithHighlight({ cellContent, answer }) {
  const segments = getSentencesWithHighlight(cellContent || '', answer);
  return (
    <>
      {segments.map((seg, i) => (
        <React.Fragment key={i}>
          {i > 0 && ' '}
          {seg.highlight ? (
            <span
              className="rounded px-0.5"
              style={{ backgroundColor: 'rgba(251,191,36,0.45)' }}
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponentsInline}>
                {escapeListMarkerInText(tableCellContent(seg.text))}
              </ReactMarkdown>
            </span>
          ) : (
            <span>
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponentsInline}>
                {escapeListMarkerInText(tableCellContent(seg.text))}
              </ReactMarkdown>
            </span>
          )}
        </React.Fragment>
      ))}
    </>
  );
}

// 표 블록을 파싱해 셀마다 하이라이트 적용해 렌더
function TableWithHighlight({ tableContent, answer }) {
  const { header, body } = useMemo(() => parseTable(tableContent), [tableContent]);
  return (
    <div className="overflow-x-auto my-3">
      <table className="w-full border-collapse text-[14px]" style={{ fontFamily: 'Noto Sans KR' }}>
        {header.length > 0 && (
          <thead className="bg-black/10">
            <tr className="border-b border-black/20">
              {header.map((cell, i) => (
                <th key={i} className="border border-black/20 px-3 py-2 text-left font-bold">
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponentsInline}>
                    {escapeListMarkerInText(tableCellContent(cell))}
                  </ReactMarkdown>
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {body.map((row, ri) => {
            const cols = header.length;
            const cells = row.length >= cols ? row.slice(0, cols) : [...row, ...Array(cols - row.length).fill('')];
            return (
              <tr key={ri} className="border-b border-black/20">
                {cells.map((cell, ci) => (
                  <td key={ci} className="border border-black/20 px-3 py-2 align-top">
                    <CellWithHighlight cellContent={cell} answer={answer} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ReferencePanel({ chunkContent = '', references = [], answer = '', onClose }) {
  const normalizedChunk = useMemo(
    () => normalizeChunkContentForHeadings(chunkContent),
    [chunkContent]
  );
  const blocks = useMemo(() => {
    const blks = splitChunkIntoBlocks(normalizedChunk);
    return blks.map((b) =>
      b.type === 'table' ? b : { ...b, segments: getSentencesWithHighlight(b.content, answer) }
    );
  }, [normalizedChunk, answer]);

  const fullTextToCopy = useMemo(() => {
    const chunk = (chunkContent && chunkContent.trim()) ? chunkContent.trim() : '';
    const refLines = (references || []).map((r) => {
      const content = r.content || '';
      const urls = Array.isArray(r.urls) ? r.urls : [];
      const urlLine = urls.length > 0 ? '\n' + urls.join('\n') : '';
      return `[${r.id}] ${content}${urlLine}`;
    });
    const refBlock = refLines.length > 0 ? '\n\n[참고자료]\n' + refLines.join('\n\n') : '';
    return chunk + refBlock;
  }, [chunkContent, references]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullTextToCopy);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = fullTextToCopy;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  };

  return (
    <div
      className="w-full h-full rounded-[10px] overflow-hidden flex flex-col"
      style={{
        backgroundColor: '#FAEACE',
        boxShadow: '0 8px 0 rgba(0,0,0,0.5)',
      }}
    >
      {/* 헤더: 자료 내용, 복사, 닫기 */}
      <div
        className="flex-shrink-0 px-4 py-2 font-bold text-black border-b border-black/10 flex items-center justify-between gap-2"
        style={{ fontFamily: 'Noto Sans KR', fontSize: '14px' }}
      >
        <span>자료 내용</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-1.5 rounded text-sm font-bold hover:opacity-90"
            style={{ backgroundColor: 'var(--title-beige)', fontFamily: 'Noto Sans KR' }}
          >
            복사
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="text-black hover:opacity-80 text-xl leading-none"
          >
            ×
          </button>
        </div>
      </div>

      {/* 본문: 마크다운 + 하이라이트 */}
      <div
        className="flex-1 min-h-0 overflow-y-auto px-4 py-3 custom-scrollbar"
        style={{ fontFamily: 'Noto Sans KR', fontSize: '14px' }}
      >
        <div className="reference-panel-markdown leading-relaxed">
          {blocks.map((block, blockIdx) =>
            block.type === 'table' ? (
              <TableWithHighlight
                key={blockIdx}
                tableContent={block.content}
                answer={answer}
              />
            ) : (
              <React.Fragment key={blockIdx}>
                {(block.segments || []).map((seg, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && ' '}
                    {seg.highlight ? (
                      <span
                        className="rounded px-0.5"
                        style={{ backgroundColor: 'rgba(251,191,36,0.45)' }}
                      >
                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponentsInline}>
                          {escapeListMarkerInText(brToMarkdownLineBreak(seg.text))}
                        </ReactMarkdown>
                      </span>
                    ) : (
                      <span>
                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponentsInline}>
                          {escapeListMarkerInText(brToMarkdownLineBreak(seg.text))}
                        </ReactMarkdown>
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </React.Fragment>
            )
          )}
        </div>

        {/* 참고자료 맨 하단 정리 */}
        {Array.isArray(references) && references.length > 0 && (
          <div className="mt-6 pt-4 border-t border-black/10">
            <h3
              className="text-base font-bold mb-3"
              style={{ fontFamily: 'Noto Sans KR' }}
            >
              참고자료
            </h3>
            <ul className="space-y-3 list-none pl-0">
              {references.map((r) => (
                <li key={r.id} className="text-sm">
                  <span className="font-bold">[{r.id}]</span>{' '}
                  <span className="whitespace-pre-wrap break-words">{brToNewline(r.content || '')}</span>
                  {Array.isArray(r.urls) && r.urls.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {r.urls.map((url, i) => (
                        <a
                          key={i}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 underline break-all"
                        >
                          {url}
                        </a>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export default ReferencePanel;