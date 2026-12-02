#!/usr/bin/env python3
"""vLLM arm via official qwen-asr Qwen3ASRModel.LLM (isolated venv)."""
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
    load_islands_manifest,
    pack_islands,
    slice_pcm,
    summarize_batches,
    write_json,
)


def _result_text(item: object) -> str:
    if item is None:
        return ""
    if isinstance(item, str):
        return item
    text = getattr(item, "text", None)
    if text is not None:
        return str(text)
    if isinstance(item, dict):
        return str(item.get("text") or "")
    return str(item)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--work-dir", type=Path, default=DEFAULT_WORK)
    ap.add_argument("--model-dir", type=Path, default=DEFAULT_MODEL)
    ap.add_argument("--batch-size", type=int, default=DEFAULT_BATCH)
    ap.add_argument("--language", default="Japanese")
    ap.add_argument("--max-islands", type=int, default=0)
    ap.add_argument("--warmup-batches", type=int, default=1)
    ap.add_argument("--gpu-memory-utilization", type=float, default=0.70)
    ap.add_argument("--max-inference-batch-size", type=int, default=0, help="0 = use --batch-size")
    ap.add_argument("--tag", default="vllm-B0")
    args = ap.parse_args()

    try:
        from qwen_asr import Qwen3ASRModel
    except Exception as err:
        raise SystemExit(
            "qwen_asr not importable. Use the isolated venv from setup_vllm_env.ps1. "
            f"({err})"
        ) from err

    work = args.work_dir.resolve()
    meta, islands = load_islands_manifest(work / "islands.json")
    if args.max_islands and args.max_islands > 0:
        islands = islands[: int(args.max_islands)]
    audio_path = Path(meta["audio"])
    model_dir = args.model_dir.resolve()
    if not audio_path.is_file():
        raise SystemExit(f"audio missing: {audio_path}")
    if not (model_dir / "config.json").is_file():
        raise SystemExit(f"model missing: {model_dir}")

    import numpy as np
    import soundfile as sf

    print(f"loading wav {audio_path} …", flush=True)
    audio_f32, sr = sf.read(str(audio_path), dtype="float32", always_2d=False)
    if getattr(audio_f32, "ndim", 1) > 1:
        audio_f32 = np.mean(audio_f32, axis=-1).astype(np.float32)
    if int(sr) != 16000:
        raise SystemExit(f"expected 16k wav, got {sr}")

    packs = pack_islands(islands, batch_size=int(args.batch_size))
    max_inf = int(args.max_inference_batch_size) or int(args.batch_size)
    print(
        f"islands={len(islands)} packs={len(packs)} batch={args.batch_size} "
        f"max_inference_batch_size={max_inf} spoken={sum(i.dur for i in islands):.1f}s",
        flush=True,
    )

    t_load = time.perf_counter()
    model = Qwen3ASRModel.LLM(
        model=str(model_dir),
        gpu_memory_utilization=float(args.gpu_memory_utilization),
        max_inference_batch_size=max_inf,
        max_new_tokens=256,
    )
    cold_s = time.perf_counter() - t_load
    print(f"vLLM load {cold_s:.1f}s", flush=True)

    peak_vram = None
    try:
        import torch

        if torch.cuda.is_available():
            free_b, total_b = torch.cuda.mem_get_info(0)
            peak_vram = (total_b - free_b) / (1024 * 1024)
    except Exception:
        pass

    def run_packs(label: str, pack_list: list[list[Island]], record: bool) -> list[BatchStat]:
        stats: list[BatchStat] = []
        texts: list[dict] = []
        for bi, pack in enumerate(pack_list):
            audios = []
            for isl in pack:
                clip = slice_pcm(audio_f32, isl.start, isl.end)
                if clip.size < int(0.05 * 16000):
                    clip = np.zeros((int(0.05 * 16000),), dtype=np.float32)
                audios.append((clip, 16000))
            spoken = sum(x.dur for x in pack)
            langs = [args.language] * len(audios)
            t0 = time.perf_counter()
            results = model.transcribe(
                audio=audios,
                language=langs,
                return_time_stamps=False,
            )
            wall = time.perf_counter() - t0
            st = BatchStat(batch_index=bi, n=len(pack), spoken_s=spoken, wall_s=wall, oom_splits=0)
            if record:
                stats.append(st)
                for isl, res in zip(pack, results):
                    texts.append(
                        {
                            "index": isl.index,
                            "start": isl.start,
                            "end": isl.end,
                            "text": _result_text(res),
                        }
                    )
            print(
                f"[{label}] batch {bi + 1}/{len(pack_list)} n={len(pack)} "
                f"spoken={spoken:.1f}s wall={wall:.2f}s RTFx={st.rtfx:.2f}",
                flush=True,
            )
        if record:
            write_json(work / f"texts_{args.tag}.json", {"items": texts})
        return stats

    warm_n = max(0, int(args.warmup_batches))
    if warm_n and packs:
        run_packs("warmup", packs[:warm_n], record=False)

    stats = run_packs("hot", packs, record=True)
    try:
        import torch

        if torch.cuda.is_available():
            free_b, total_b = torch.cuda.mem_get_info(0)
            used = (total_b - free_b) / (1024 * 1024)
            peak_vram = max(float(peak_vram or 0.0), float(used))
    except Exception:
        pass

    summary = summarize_batches(
        backend="qwen-asr-vllm",
        model=str(model_dir),
        islands=islands,
        batches=stats,
        cold_s=cold_s,
        peak_vram_mib=peak_vram,
        texts_path=str(work / f"texts_{args.tag}.json"),
        extra={
            "batch_size": int(args.batch_size),
            "max_inference_batch_size": max_inf,
            "gpu_memory_utilization": float(args.gpu_memory_utilization),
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
