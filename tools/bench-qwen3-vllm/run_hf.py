#!/usr/bin/env python3
"""HF Transformers baseline: same island packs as vLLM arm."""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common import (  # noqa: E402
    DEFAULT_BATCH,
    DEFAULT_MODEL,
    DEFAULT_WORK,
    BatchStat,
    Island,
    cuda_peak_mib,
    load_islands_manifest,
    pack_islands,
    reset_cuda_peak,
    slice_pcm,
    summarize_batches,
    write_json,
)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--work-dir", type=Path, default=DEFAULT_WORK)
    ap.add_argument("--model-dir", type=Path, default=DEFAULT_MODEL)
    ap.add_argument("--batch-size", type=int, default=DEFAULT_BATCH)
    ap.add_argument("--language", default="ja")
    ap.add_argument("--max-islands", type=int, default=0, help="0 = all")
    ap.add_argument("--warmup-batches", type=int, default=1)
    ap.add_argument("--tag", default="hf-A0")
    args = ap.parse_args()

    work = args.work_dir.resolve()
    manifest_path = work / "islands.json"
    meta, islands = load_islands_manifest(manifest_path)
    if args.max_islands and args.max_islands > 0:
        islands = islands[: int(args.max_islands)]
    audio_path = Path(meta["audio"])
    if not audio_path.is_file():
        raise SystemExit(f"audio missing: {audio_path}")
    model_dir = args.model_dir.resolve()
    if not (model_dir / "config.json").is_file():
        raise SystemExit(f"model missing: {model_dir}")

    import numpy as np
    import soundfile as sf

    from transub_engine.asr.qwen3_hf_generate import generate_transcriptions
    from transub_engine.asr.qwen3_hf_model import clear_hf_model_cache, load_qwen3_hf_bundle

    print(f"loading wav {audio_path} …", flush=True)
    audio_f32, sr = sf.read(str(audio_path), dtype="float32", always_2d=False)
    if getattr(audio_f32, "ndim", 1) > 1:
        audio_f32 = np.mean(audio_f32, axis=-1).astype(np.float32)
    if int(sr) != 16000:
        raise SystemExit(f"expected 16k wav, got {sr}")

    packs = pack_islands(islands, batch_size=int(args.batch_size))
    print(
        f"islands={len(islands)} packs={len(packs)} batch={args.batch_size} "
        f"spoken={sum(i.dur for i in islands):.1f}s",
        flush=True,
    )

    clear_hf_model_cache()
    reset_cuda_peak()
    t_load = time.perf_counter()
    bundle = load_qwen3_hf_bundle(model_dir, device="cuda", aligner_dir=None)
    cold_s = time.perf_counter() - t_load
    print(f"HF load {cold_s:.1f}s peak_vram≈{cuda_peak_mib()} MiB", flush=True)

    def run_packs(label: str, pack_list: list[list[Island]], record: bool) -> list[BatchStat]:
        stats: list[BatchStat] = []
        texts: list[dict] = []
        for bi, pack in enumerate(pack_list):
            audios = []
            for isl in pack:
                clip = slice_pcm(audio_f32, isl.start, isl.end)
                if clip.size < int(0.05 * 16000):
                    audios.append((np.zeros((int(0.05 * 16000),), dtype=np.float32), 16000))
                else:
                    audios.append((clip, 16000))
            spoken = sum(x.dur for x in pack)
            oom = 0

            def on_oom(_n: int) -> None:
                nonlocal oom
                oom += 1

            t0 = time.perf_counter()
            results = generate_transcriptions(
                bundle,
                audios,
                args.language,
                max_new_tokens=256,
                on_oom_cap=on_oom,
            )
            wall = time.perf_counter() - t0
            st = BatchStat(
                batch_index=bi,
                n=len(pack),
                spoken_s=spoken,
                wall_s=wall,
                oom_splits=oom,
            )
            if record:
                stats.append(st)
                for isl, res in zip(pack, results):
                    text = getattr(res, "text", None)
                    if text is None and isinstance(res, dict):
                        text = res.get("text")
                    texts.append(
                        {
                            "index": isl.index,
                            "start": isl.start,
                            "end": isl.end,
                            "text": str(text or ""),
                        }
                    )
            print(
                f"[{label}] batch {bi + 1}/{len(pack_list)} n={len(pack)} "
                f"spoken={spoken:.1f}s wall={wall:.2f}s RTFx={st.rtfx:.2f} oom_splits={oom}",
                flush=True,
            )
        if record:
            write_json(work / f"texts_{args.tag}.json", {"items": texts})
        return stats

    warm_n = max(0, int(args.warmup_batches))
    if warm_n and packs:
        run_packs("warmup", packs[:warm_n], record=False)
        reset_cuda_peak()

    stats = run_packs("hot", packs, record=True)
    summary = summarize_batches(
        backend="transformers-hf",
        model=str(model_dir),
        islands=islands,
        batches=stats,
        cold_s=cold_s,
        peak_vram_mib=cuda_peak_mib(),
        texts_path=str(work / f"texts_{args.tag}.json"),
        extra={
            "batch_size": int(args.batch_size),
            "language": args.language,
            "warmup_batches": warm_n,
            "tag": args.tag,
        },
    )
    out = work / f"result_{args.tag}.json"
    write_json(out, summary)
    print(
        f"DONE {args.tag} RTFx={summary['rtfx']} wall={summary['generate_wall_s']}s "
        f"peak_vram={summary['peak_vram_mib']} MiB -> {out}",
        flush=True,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
