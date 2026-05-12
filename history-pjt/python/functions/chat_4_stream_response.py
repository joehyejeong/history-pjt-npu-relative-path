# ============================================================
# chat_4_stream_response.py
# 조립된 프롬프트를 LLM에 전달하여 스트리밍 응답 생성
#
# - <redacted_thinking> 구간은 스트리밍/최종문서에서 제외
# - 그 외는 LLM 토큰을 변환 없이 그대로 on_token(또는 print)
#
# [수정] 반복 루프 조기 종료 추가
# [수정] presence_penalty 파라미터 추가
# ============================================================
import time
from utils_remove_think_tags import utils_remove_think_tags

# ── 반복 감지 설정 ─────────────────────────────────────────
REPEAT_TOKEN_THRESHOLD = 8    # 동일 토큰 N회 연속 → 종료
REPEAT_WINDOW_SIZE = 16       # 반복 패턴 감지 윈도우 크기 (토큰 수)
REPEAT_PATTERN_COUNT = 3      # 윈도우가 N회 반복되면 종료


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
        prompt: utils_build_prompt로 조립된 프롬프트 문자열
        pipe: LLMPipeline 객체 (start_load_llm 반환값)
        max_new_tokens: 최대 생성 토큰 수 (기본값: 1000)
        character_name: 호환용 (미사용)
        on_token: 토큰 콜백. None이면 print로 출력
        presence_penalty: 반복 억제 패널티 (기본값: 1.5)

    Returns:
        (full_response, elapsed_time) — full_response는 think 태그 제거 후 문자열
    """
    _ = character_name  # 시그니처 호환용 (말투 후처리 제거됨)

    response_tokens: list[str] = []
    stop_flag = [False]

    consecutive_same = [0]
    last_token = [""]

    def _is_looping() -> bool:
        tokens = response_tokens

        if consecutive_same[0] >= REPEAT_TOKEN_THRESHOLD:
            print(f"\n⚠️  반복 토큰 감지 ({consecutive_same[0]}회 연속) → 강제 종료")
            return True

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

    def _streamer(token: str) -> bool:
        if stop_flag[0]:
            return True

        response_tokens.append(token)

        if token == last_token[0]:
            consecutive_same[0] += 1
        else:
            consecutive_same[0] = 1
            last_token[0] = token

        if _is_looping():
            stop_flag[0] = True
            return True

        full = "".join(response_tokens)

        emit = False
        if "</redacted_thinking>" in full:
            after_think = full.split("</think>")[-1]
            if token in after_think:
                emit = True
        elif "<think>" not in full:
            emit = True
        else:
            return False

        if emit:
            if on_token:
                on_token(token)
            else:
                print(token, end="", flush=True)

        return False

    start = time.time()
    pipe.generate(
        prompt,
        max_new_tokens=max_new_tokens,
        presence_penalty=presence_penalty,
        streamer=_streamer,
    )
    elapsed = time.time() - start

    full_response = utils_remove_think_tags("".join(response_tokens))
    return full_response, elapsed
