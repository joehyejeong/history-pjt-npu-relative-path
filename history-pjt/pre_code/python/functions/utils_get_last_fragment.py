# ============================================================
# utils_get_last_fragment.py
# 텍스트에서 마지막 완성된 문장 이후 잘린 부분 추출
# ============================================================


def utils_get_last_fragment(text: str) -> str:
    """
    텍스트에서 마지막 완성된 문장(마침표/느낌표/물음표) 이후
    잘린 미완성 문장을 추출합니다.

    예) "건축사는 전문가입니다. 업무는" → "업무는"
    예) "설계를 담당합니다.\n- 업무 범위는" → "- 업무 범위는"

    Args:
        text (str): 분석할 텍스트 (이전 답변 끝부분)

    Returns:
        str: 마지막 완성 문장 이후 잘린 문장.
             잘린 문장이 없으면(텍스트 전체가 미완성) 원본 텍스트 반환.
    """
    # 문장 종결 기호 우선순위 순으로 탐색
    for punct in [".\n", ". ", "。", "！", "？", "!", "?"]:
        idx = text.rfind(punct)
        if idx != -1:
            fragment = text[idx + len(punct):].strip()
            if fragment:
                return fragment

    # 마침표가 없으면 전체 반환
    return text.strip()