#!/usr/bin/env python3
"""Export TEN speech islands for the first hour of a media file."""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common import (  # noqa: E402
    DEFAULT_WORK,
    MAX_MEDIA_S,
    TEN_MERGE_GAP_S,
    TEN_MIN_SPEECH_S,
    TEN_PAD_S,
    TEN_THRESHOLD,
    write_json,
)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--audio",
        type=Path,
        default=DEFAULT_WORK / "audio_1h_16k.wav",
        help="16 kHz mono wav (preferred) or media path",
    )
    ap.add_argument("--out-dir", type=Path, default=DEFAULT_WORK)
    ap.add_argument("--max-media-s", type=float, default=MAX_MEDIA_S)
    ap.add_argument("--threshold", type=float, default=TEN_THRESHOLD)
    ap.add_argument("--min-speech-s", type=float, default=TEN_MIN_SPEECH_S)
    ap.add_argument("--merge-gap-s", type=float, default=TEN_MERGE_GAP_S)
    ap.add_argument("--pad-s", type=float, default=TEN_PAD_S)
    args = ap.parse_args()

    audio = args.audio.resolve()
    if not audio.is_file():
        raise SystemExit(f"audio not found: {audio}")

    from transub_engine.vad.ten_vad_seg import (
        collect_ten_vad_intervals_with_audio,
        ten_vad_available,
    )

    if not ten_vad_available():
        raise SystemExit("ten_vad not importable in this Python")

    t0 = time.perf_counter()
    intervals, audio_f32 = collect_ten_vad_intervals_with_audio(
        str(audio),
        threshold=float(args.threshold),
        min_speech_s=float(args.min_speech_s),
        merge_gap_s=float(args.merge_gap_s),
        pad_s=float(args.pad_s),
        max_media_s=float(args.max_media_s),
    )
    wall = time.perf_counter() - t0
    islands = [
        {"index": i, "start": round(float(s), 3), "end": round(float(e), 3), "dur": round(float(e) - float(s), 3)}
        for i, (s, e) in enumerate(intervals)
        if float(e) > float(s)
    ]
    spoken = sum(x["dur"] for x in islands)
    out_dir = args.out_dir.resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = {
        "audio": str(audio),
        "sample_rate": 16000,
        "max_media_s": float(args.max_media_s),
        "ten": {
            "threshold": float(args.threshold),
            "min_speech_s": float(args.min_speech_s),
            "merge_gap_s": float(args.merge_gap_s),
            "pad_s": float(args.pad_s),
        },
        "vad_wall_s": round(wall, 3),
        "audio_samples": int(getattr(audio_f32, "shape", [0])[-1] if audio_f32 is not None else 0),
        "island_count": len(islands),
        "spoken_s": round(spoken, 3),
        "islands": islands,
    }
    out = out_dir / "islands.json"
    write_json(out, manifest)
    print(
        f"wrote {out} | islands={len(islands)} spoken={spoken:.1f}s "
        f"coverage={100.0 * spoken / max(float(args.max_media_s), 1.0):.1f}% vad_wall={wall:.1f}s"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
