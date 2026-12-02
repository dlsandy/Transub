#!/usr/bin/env python3
"""Keep interview A/B exact greetings out of ASR echo dedupe (engine)."""
from __future__ import annotations

from pathlib import Path

PATHS = [
    Path(r"F:\Transub-Engine\transub_engine\asr\qwen3_cues.py"),
    Path(r"F:\Transub3\transub-engine\runtime\Lib\site-packages\transub_engine\asr\qwen3_cues.py"),
]

MARKER = "_is_interview_dialogue_exact_turn"

HELPERS = '''
_INTERVIEW_DIALOGUE_EXACT_TURN_RE = re.compile(
    r"(?:ござい|よろしく|お願い|おはよう|こんにちは|こんばんは|はじめまして|"
    r"お疲れ様|おつかれ|すみません|ごめん|ありがとう|どうぞよろしく|失礼|"
    r"わかりました|そうですね|よろしくお願いします|お願いしま)"
)
_SOFT_AV_REACTIVE_ECHO_RE = re.compile(
    r"^(?:気持ちいい|きもちいい|気持ち良い|キモチイイ|すごい|すご[いっ]|だめ|ダメ|"
    r"いや[あぁー]*|やめて|もっと|痛い|いたい|好き|すき|いやだ|やだ|はぁ+|あっ+|"
    r"んあっ?|イッ+|イく|いく)$"
)


def _is_interview_dialogue_exact_turn(bare: str) -> bool:
    t = str(bare or "")
    if not t or len(t) < 2 or len(t) > 24:
        return False
    if _INTERVIEW_DIALOGUE_EXACT_TURN_RE.search(t):
        return True
    if re.search(r"(?:です|ます|でした|ました|ですね|ますね)$", t) and len(t) <= 16:
        return True
    return False


def _is_soft_av_reactive_echo(bare: str) -> bool:
    t = str(bare or "")
    if not t or len(t) > 14 or re.fullmatch(r"[んン]+", t):
        return False
    return bool(_SOFT_AV_REACTIVE_ECHO_RE.match(t))


'''

OLD_DEDUPE_START = "def _dedupe_echo_cues("
NEW_DEDUPE = '''def _dedupe_echo_cues(
    all_cues: list[dict[str, Any]],
    *,
    max_gap_s: float = 4.0,
    dialogue_turn_keep_gap_s: float = 0.28,
) -> list[dict[str, Any]]:
    """Drop adjacent leftover echoes; keep the longer phrase.

    Interview A/B exact greetings with a conversational gap are kept.
    """
    ordered = sorted(
        (c for c in (all_cues or []) if str(c.get("text") or "").strip()),
        key=lambda c: (float(c.get("start") or 0.0), float(c.get("end") or 0.0)),
    )
    cleaned: list[dict[str, Any]] = []
    gap_lim = max(0.0, float(max_gap_s))
    keep_gap = max(0.12, min(1.2, float(dialogue_turn_keep_gap_s)))
    for cue in ordered:
        item = dict(cue)
        if cleaned:
            prev = cleaned[-1]
            gap = float(item.get("start") or 0.0) - float(prev.get("end") or 0.0)
            prev_bare = _bare_cue_text(str(prev.get("text") or ""))
            cur_bare = _bare_cue_text(str(item.get("text") or ""))
            if (
                prev_bare
                and prev_bare == cur_bare
                and gap >= keep_gap
                and _is_interview_dialogue_exact_turn(prev_bare)
            ):
                cleaned.append(item)
                continue
            if gap <= gap_lim and _cue_text_is_echo(
                str(item.get("text") or ""),
                str(prev.get("text") or ""),
            ):
                if len(cur_bare) > len(prev_bare):
                    cleaned[-1] = item
                continue
        cleaned.append(item)
    return cleaned
'''


def replace_function(src: str, name: str, new_body: str) -> str:
    start = src.find(name)
    if start < 0:
        raise SystemExit(f"function not found: {name}")
    next_def = src.find("\ndef ", start + 1)
    if next_def < 0:
        next_def = len(src)
    return src[:start] + new_body.rstrip() + "\n\n" + src[next_def + 1 :]


def patch(path: Path) -> None:
    src = path.read_text(encoding="utf-8")
    if MARKER in src and "dialogue_turn_keep_gap_s" in src:
        print(f"already patched: {path}")
        return
    anchor = "def _cue_text_is_echo("
    if anchor not in src:
        raise SystemExit(f"anchor missing: {path}")
    if MARKER not in src:
        src = src.replace(anchor, HELPERS + anchor, 1)
    src = replace_function(src, OLD_DEDUPE_START, NEW_DEDUPE)
    path.write_text(src, encoding="utf-8")
    print(f"patched: {path}")


def main() -> None:
    for p in PATHS:
        if not p.exists():
            print(f"missing: {p}")
            continue
        patch(p)


if __name__ == "__main__":
    main()
