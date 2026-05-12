# ============================================================
# chat_4_stream_response.py
# 조립된 프롬프트를 LLM에 전달하여 스트리밍 응답 생성
#
# [수정] 반복 루프 조기 종료 추가
#   - 동일 토큰이 REPEAT_THRESHOLD회 이상 연속되면 강제 종료
#   - 동일 구간(16토큰)이 반복되면 강제 종료
# [수정] presence_penalty 파라미터 추가
#   - pipe.generate()에 직접 전달 (기본값 1.5)
# ============================================================
import time
from utils_remove_think_tags import utils_remove_think_tags
from utils_transform_speech  import utils_transform_speech

# ── 반복 감지 설정 ─────────────────────────────────────────
REPEAT_TOKEN_THRESHOLD  = 8    # 동일 토큰 N회 연속 → 종료
REPEAT_WINDOW_SIZE      = 16   # 반복 패턴 감지 윈도우 크기 (토큰 수)
REPEAT_PATTERN_COUNT    = 3    # 윈도우가 N회 반복되면 종료


def chat_4_stream_response(
    prompt: str,
    pipe,
    max_new_tokens: int = 1000,
    character_name: str | list = "",
    on_token=None,
    presence_penalty: float = 1.5,
) -> tuple:
    """
    조립된 프롬프트를 LLM에 전달하여 스트리밍 방식으로 응답을 생성합니다.

    Args:
        prompt (str): utils_build_prompt로 조립된 프롬프트 문자열
        pipe: LLMPipeline 객체 (start_load_llm 반환값)
        max_new_tokens (int): 최대 생성 토큰 수 (기본값: 1000)
        character_name (str | list): 1인칭으로 변환할 인물명 하나 또는 [이름, ...] 리스트
                                     (기본값: "" → 변환 생략)
        on_token (callable | None): 토큰 스트리밍 콜백 함수
                                    - None이면 print로 출력
        presence_penalty (float): 반복 억제 패널티 (기본값: 1.5)
                                   Qwen3 INT4 quantized 모델 권장값

    Returns:
        tuple: (full_response, elapsed_time)
            - full_response (str): <think> 태그 제거 + 어미 변환된 최종 응답 문자열
            - elapsed_time (float): 생성 소요 시간 (초)
    """
    response_tokens: list[str] = []
    word_buffer: list[str] = []
    stop_flag = [False]  # streamer 내부에서 종료 신호 전달용

    # ── 반복 감지 상태 ────────────────────────────────────
    consecutive_same = [0]   # 동일 토큰 연속 카운트
    last_token       = [""]  # 직전 토큰

    def _is_looping() -> bool:
        """반복 루프 여부를 감지합니다."""
        tokens = response_tokens

        # 1) 동일 토큰 연속 감지
        if consecutive_same[0] >= REPEAT_TOKEN_THRESHOLD:
            print(f"\n⚠️  반복 토큰 감지 ({consecutive_same[0]}회 연속) → 강제 종료")
            return True

        # 2) 윈도우 패턴 반복 감지
        n = len(tokens)
        w = REPEAT_WINDOW_SIZE
        if n >= w * REPEAT_PATTERN_COUNT:
            window = tokens[-w:]
            match_count = 0
            for i in range(1, REPEAT_PATTERN_COUNT):
                prev_window = tokens[-(w * (i + 1)):-(w * i)]
                if prev_window == window:
                    match_count += 1
            if match_count >= REPEAT_PATTERN_COUNT - 1:
                print(f"\n⚠️  반복 패턴 감지 (윈도우 {w}토큰 × {REPEAT_PATTERN_COUNT}회) → 강제 종료")
                return True

        return False

    def _send_word(word: str):
        """단어를 변환 후 전송합니다."""
        if not word.strip():
            out = word
            if on_token:
                on_token(out)
            else:
                print(out, end='', flush=True)
            return

        transformed = utils_transform_speech(word, character_name) if character_name else word
        out = transformed + ' '
        if on_token:
            on_token(out)
        else:
            print(out, end='', flush=True)

    def _streamer(token: str) -> bool:
        # 이미 종료 신호가 켜져 있으면 즉시 중단
        if stop_flag[0]:
            return True

        response_tokens.append(token)

        # ── 반복 감지 업데이트 ────────────────────────────
        if token == last_token[0]:
            consecutive_same[0] += 1
        else:
            consecutive_same[0] = 1
            last_token[0] = token

        if _is_looping():
            stop_flag[0] = True
            return True  # True 반환 시 openvino_genai가 생성 중단

        full = "".join(response_tokens)

        # <think> 필터링: 조건 통과한 토큰만 word_buffer에 누적
        if "</think>" in full:
            after_think = full.split("</think>")[-1]
            if token in after_think:
                word_buffer.append(token)
        elif "<think>" not in full:
            word_buffer.append(token)
        else:
            return False

        # ' ' 감지 시 단어 완성 → 변환 → 전송
        if ' ' in token:
            word = "".join(word_buffer)
            word_buffer.clear()
            parts = word.split(' ')
            for i, part in enumerate(parts):
                if i < len(parts) - 1:
                    _send_word(part)
                else:
                    if part:
                        word_buffer.append(part)

        return False

    start = time.time()
    pipe.generate(
        prompt,
        max_new_tokens=max_new_tokens,
        presence_penalty=presence_penalty,
        streamer=_streamer,
    )
    elapsed = time.time() - start

    # 버퍼에 남은 마지막 단어 처리
    if word_buffer:
        word = "".join(word_buffer)
        word_buffer.clear()
        _send_word(word)

    full_response = utils_remove_think_tags("".join(response_tokens))
    if character_name:
        full_response = utils_transform_speech(full_response, character_name)

    return full_response, elapsed