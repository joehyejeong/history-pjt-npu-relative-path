# ============================================================
# utils_transform_speech.py (변경버전 - regex only)
# LLM 생성 텍스트의 주어/어미를 1인칭 역사 인물 말투로 변환
#
# 방식: regex 단어 단위 일대일 매칭
#   chat_4_stream_response.py에서 공백 단위로 토큰을 넘기므로
#    없이 regex 패턴만으로 처리합니다.
#
#   [1단계] 주어 치환 (인물명 → 내가/나는/나의)
#   [2단계] 공백 기준 토큰 분리 → 각 토큰에 regex 어미 패턴 적용
#           우선순위: 복합 패턴 → 입니다 계열 → 었/았/했/됐습니다 계열
#                    → 현재형 습니다 계열 → 자모 분리 → ~다 단독 (맨 마지막)
#   [3단계] 재조합 후 공백 걸친 복합 패턴 추가 pass
# ============================================================

import re


# ── 주어 패턴 ────────────────────────────────────────────────
# - 어드민에서는 띄어쓰기 없는 이름만 입력 (세종대왕, 세종 등).
# - 긴 이름 먼저 적용해 '세종대왕' → '세종'보다 먼저 치환 (세종대왕이 → 내가).
# - (1) 이름+정해진 조사 → 내가/나는/나의 등 (2) 조사 없으면 이름만 '나'로 (단, 세종 (년) 제외).

# 항상 '나'로 치환할 이름. 긴 것 먼저 적용되므로 세종대왕 → 세종 순으로 매칭됨.
_DEFAULT_SUBJECT_NAMES = ("세종대왕", "세종", "그")

# 정해진 조사: 이 목록에 붙었을 때만 이름+조사 → 나+조사 형태로 치환
_JOSA_PAIRS = [
    (r'(이가|이|가)',   '내가'),
    (r'(은|는)',        '나는'),
    (r'(의)',           '나의'),
    (r'(을|를)',        '나를'),
    (r'(께서)',         '나는'),
    (r'(으로|로)',      '나로'),
    (r'(와|과)',        '나와'),
    (r'(도)',           '나도'),
    (r'(에게)',         '나에게'),
]
# 예외: 이름 뒤에 조사가 없을 때 이름만 '나'로 바꿀 수 있는 경계
# 구두점(. , ! ? ; :)일 때만 치환. 이름 뒤에 공백·괄호 ( )·문자열 끝($) 이면 치환하지 않음
_WORD_BOUNDARY_AFTER = r'(?=[.,!?;:])'


def _normalize_name_for_pattern(name: str) -> str:
    """패턴용 이름: 공백 제거, 앞뒤만 사용 (어드민 띄어쓰기 제외 정책)."""
    if not name or not isinstance(name, str):
        return ""
    s = name.strip()
    if " " in s:
        s = s.split()[0]
    return s


def _patterns_for_one_name(name: str) -> list:
    """한 이름에 대한 주어 치환 패턴. (1) 이름+조사 → 나 계열 (2) 조사 없으면 단어 경계에서만 이름→나."""
    name = _normalize_name_for_pattern(name)
    if not name:
        return []
    n = re.escape(name)
    patterns = []

    # (1) 이름 + 정해진 조사 → 내가/나는/나의 등 (띄어쓰기 없이 붙은 경우만)
    for josa_rx, repl in _JOSA_PAIRS:
        patterns.append((rf'{n}{josa_rx}', repl))

    # (2) 예외: 정해진 조사가 아닌 경우 — 이름만 '나'로. 이름 뒤가 끝/구두점일 때만 (공백·괄호 오면 미치환)
    boundary_after = _WORD_BOUNDARY_AFTER
    patterns.append((rf'(^|\s)({n}){boundary_after}', r'\1나'))

    return patterns


def _build_subject_patterns(character_name: str | list = "") -> list:
    """나로 치환할 이름 목록으로 주어 치환 패턴 리스트 반환.
    - 이름은 긴 것부터 적용 (세종대왕 → 세종 순).
    - 인물명은 띄어쓰기 제외하고 사용 (공백 있으면 첫 단어만 사용).
    """
    if isinstance(character_name, str):
        character_name = [character_name] if character_name else []
    raw = [*_DEFAULT_SUBJECT_NAMES, *character_name]
    names = list(dict.fromkeys(_normalize_name_for_pattern(n) for n in raw))
    names = [n for n in names if n]
    names.sort(key=lambda x: -len(x))

    patterns = []
    for name in names:
        patterns += _patterns_for_one_name(name)
    return patterns


# ── 어미 패턴 (토큰 단위 적용) ───────────────────────────────
# 우선순위:
#   1. 복합 패턴 (것입니다, 필요합니다 등)
#   2. 입니다 계열
#   3. 과거형 었/았/했/됐/왔/갔/받았/이루어졌/하였/되었 + 습니다
#   4. 현재형 습니다 계열 (됩니다, 합니다 등)
#   5. 자모 분리 어미
#   6. ~다 단독 패턴 ← 반드시 맨 마지막 (이중 치환 방지)

_TOKEN_PATTERNS = [
    # ── 1. 복합 패턴 ──────────────────────────────────────────
    (r'것입니다([.!?]?)',           lambda m: '것이란다' + m.group(1)),
    (r'필요합니다([.!?]?)',         lambda m: '필요하단다' + m.group(1)),

    # ── 2. 입니다 계열 ────────────────────────────────────────
    (r'([가-힣])입니다([.!?]?)',    lambda m: m.group(1) + ('이란다' if _has_batchim(m.group(1)) else '란다') + m.group(2)),
    (r'^입니다([.!?]?)$',           lambda m: '이란다' + m.group(1)),
    (r'^이다([.!?]?)$',             lambda m: '이란다' + m.group(1)),

    # ── 3. 과거형 었/았/했/됐 + 습니다 계열 ──────────────────
    (r'했습니다([.!?]?)',           lambda m: '했단다' + m.group(1)),
    (r'였습니다([.!?]?)',           lambda m: '였단다' + m.group(1)),
    (r'었습니다([.!?]?)',           lambda m: '었단다' + m.group(1)),
    (r'됐습니다([.!?]?)',           lambda m: '됐단다' + m.group(1)),
    (r'왔습니다([.!?]?)',           lambda m: '왔단다' + m.group(1)),
    (r'갔습니다([.!?]?)',           lambda m: '갔단다' + m.group(1)),
    (r'받았습니다([.!?]?)',         lambda m: '받았단다' + m.group(1)),
    (r'이루어졌습니다([.!?]?)',     lambda m: '이루어졌단다' + m.group(1)),
    (r'하였습니다([.!?]?)',         lambda m: '하였단다' + m.group(1)),
    (r'되었습니다([.!?]?)',         lambda m: '되었단다' + m.group(1)),

    # ── 4. 현재형 습니다 계열 ─────────────────────────────────
    (r'됩니다([.!?]?)',             lambda m: '된단다' + m.group(1)),
    (r'합니다([.!?]?)',             lambda m: '한단다' + m.group(1)),
    (r'줍니다([.!?]?)',             lambda m: '준단다' + m.group(1)),
    (r'봅니다([.!?]?)',             lambda m: '본단다' + m.group(1)),
    (r'옵니다([.!?]?)',             lambda m: '온단다' + m.group(1)),
    (r'습니다([.!?]?)',             lambda m: '단다' + m.group(1)),

    # ── 5. 자모 분리 어미 ─────────────────────────────────────
    (r'([가-힣])ㅂ니다([.!?]?)',    lambda m: m.group(1) + 'ㄴ단다' + m.group(2)),
    (r'([가-힣])ㄴ다([.!?]?)',      lambda m: m.group(1) + '단다' + m.group(2)),
    (r'([가-힣])는다([.!?]?)',      lambda m: m.group(1) + '단다' + m.group(2)),

    # ── 6. ~다 단독 패턴 (맨 마지막 - 이중 치환 방지) ────────
    # 이미 위에서 변환된 '단다', '란다', '이란다' 등은 여기 걸리지 않음
    (r'([가-힣])았다([.!?]?)$',     lambda m: m.group(1) + '았단다' + m.group(2)),
    (r'([가-힣])었다([.!?]?)$',     lambda m: m.group(1) + '었단다' + m.group(2)),
    (r'([가-힣])였다([.!?]?)$',     lambda m: m.group(1) + '였단다' + m.group(2)),
    (r'([가-힣])했다([.!?]?)$',     lambda m: m.group(1) + '했단다' + m.group(2)),
    (r'([가-힣])됐다([.!?]?)$',     lambda m: m.group(1) + '됐단다' + m.group(2)),
    (r'([가-힣])다([.!?]?)$',       lambda m: m.group(1) + '단다' + m.group(2)),
]

# 공백을 포함하는 복합 패턴 (재조합 후 문장 전체에 적용)
_MULTI_WORD_PATTERNS = [
    (r'라고\s*합니다([.!?]?)',      lambda m: '란다' + m.group(1)),
    (r'다고\s*합니다([.!?]?)',      lambda m: '단다' + m.group(1)),
    (r'해야\s*합니다([.!?]?)',      lambda m: '해야 한단다' + m.group(1)),
    (r'해야\s*됩니다([.!?]?)',      lambda m: '해야 된단다' + m.group(1)),
    (r'할\s*수\s*있습니다([.!?]?)', lambda m: '할 수 있단다' + m.group(1)),
    (r'할\s*수\s*없습니다([.!?]?)', lambda m: '할 수 없단다' + m.group(1)),
    (r'수\s*있습니다([.!?]?)',      lambda m: '수 있단다' + m.group(1)),
    (r'수\s*없습니다([.!?]?)',      lambda m: '수 없단다' + m.group(1)),
]


def _has_batchim(char: str) -> bool:
    """한글 글자의 받침(종성) 여부를 반환합니다."""
    if not char or not '\uAC00' <= char <= '\uD7A3':
        return False
    return (ord(char) - 0xAC00) % 28 != 0


def _apply_token_patterns(token: str) -> str:
    """단일 토큰에 어미 regex 패턴을 순서대로 적용합니다."""
    for pattern, replacement in _TOKEN_PATTERNS:
        new_token = re.sub(pattern, replacement, token)
        if new_token != token:
            # 패턴이 한 번 적용되면 이후 패턴은 적용하지 않음 (이중 치환 방지)
            return new_token
    return token


# ── 공개 함수 ────────────────────────────────────────────────

def utils_transform_speech(text: str, character_name: str | list = "", transform_subject: bool = True) -> str:
    """
    LLM이 생성한 텍스트의 주어와 어미를 1인칭 역사 인물 말투로 변환합니다.
    - 이름은 긴 것부터 적용 (세종대왕 → 세종)하여 세종대왕→나대왕 오류 방지.
    - 이름+정해진 조사(은/는/이/가/을/를/의 등)일 때만 내가/나는/나를/나의 등으로 치환.
    - 조사가 없으면 단어 경계에서만 이름→나 (이름 뒤 공백·괄호면 미치환).
    - transform_subject=False: 주어 치환 생략(토큰 단위 스트리밍 시 사용. 전체 문장에서만 주어 치환).

    Args:
        text (str): 변환할 텍스트 (단어 단위 또는 문장 전체)
        character_name (str | list): 인물명 하나 또는 [이름, ...]. 공백 있으면 첫 단어만 사용.
        transform_subject (bool): True면 이름→나 치환 수행. False면 어미만 변환(스트리밍 토큰용).

    Returns:
        str: 변환된 텍스트
    """
    if not text.strip():
        return text

    # 1단계: 주어 치환 (전체 문장에서만 적용. 토큰 단위에서는 transform_subject=False로 호출)
    if transform_subject and character_name:
        for pattern, replacement in _build_subject_patterns(character_name):
            text = re.sub(pattern, replacement, text)

    # 2단계: 공백 기준 토큰 분리 → 각 토큰에 어미 패턴 적용 (1회만)
    tokens = text.split(' ')
    tokens = [_apply_token_patterns(t) for t in tokens]
    text = ' '.join(tokens)

    # 3단계: 공백 걸친 복합 패턴 추가 pass
    for pattern, replacement in _MULTI_WORD_PATTERNS:
        text = re.sub(pattern, replacement, text)

    return text