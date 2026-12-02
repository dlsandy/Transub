"""Shared helpers for Qwen3 HF vs vLLM island throughput bench."""
from __future__ import annotations

import json
import math
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Iterable, Sequence

REPO = Path(__file__).resolve().parents[2]
DEFAULT_WORK = REPO / "tmp" / "qwen3-vllm-bench" / "dldss581"
DEFAULT_MODEL = (
    REPO
    / "transub-engine"
    / "models"
    / "asr"
    / "qwen3-asr-1.7b-ja-anime-galgame"
)
ENGINE_PYTHON = REPO / "transub-engine" / "runtime" / "python.exe"
SR = 16000

# Soft-AV Galgame TEN knobs (product preset ja-av-qwen3-galgame-ten).
TEN_THRESHOLD = 0.32
TEN_MIN_SPEECH_S = 0.20
TEN_MERGE_GAP_S = 0.18
TEN_PAD_S = 0.12
MAX_MEDIA_S = 3600.0

# 3080 10GB aggressive resolve for 1.7B ≈ 10–12; start at 10 for fair match.
DEFAULT_BATCH = 10
DURATION_RATIO = 2.5
RATIO_FLOOR_S = 0.05
MAX_SPOKEN_S = 64.0


@dataclass
class Island:
    index: int
    start: float
    end: float

    @property
    def dur(self) -> float:
        return max(0.0, float(self.end) - float(self.start))


@dataclass
class BatchStat:
    batch_index: int
    n: int
    spoken_s: float
    wall_s: float
    oom_splits: int = 0

    @property
    def rtfx(self) -> float:
        return (self.spoken_s / self.wall_s) if self.wall_s > 1e-6 else 0.0


def duration_bucket(dur_s: float) -> int:
    d = max(0.0, float(dur_s or 0.0))
    if d < 1.0:
        return 0
    if d < 2.5:
        return 1
    if d < 5.0:
        return 2
    return 3


def pack_islands(
    islands: Sequence[Island],
    *,
    batch_size: int = DEFAULT_BATCH,
    max_spoken_s: float = MAX_SPOKEN_S,
    duration_ratio: float = DURATION_RATIO,
) -> list[list[Island]]:
    """Homogeneous look-ahead packs matching engine qwen3_batch / throughput policy."""
    pending = list(islands)
    packs: list[list[Island]] = []
    while pending:
        anchor = pending[0]
        bucket = duration_bucket(anchor.dur)
        pack = [anchor]
        spoken = anchor.dur
        used = {0}
        for i in range(1, len(pending)):
            if len(pack) >= batch_size:
                break
            cand = pending[i]
            if duration_bucket(cand.dur) != bucket:
                continue
            durs = [x.dur for x in pack] + [cand.dur]
            lo, hi = min(durs), max(durs)
            if hi > max(RATIO_FLOOR_S, lo * duration_ratio) and lo > RATIO_FLOOR_S:
                continue
            if spoken + cand.dur > max_spoken_s and len(pack) >= 1:
                continue
            pack.append(cand)
            spoken += cand.dur
            used.add(i)
        packs.append(pack)
        pending = [p for i, p in enumerate(pending) if i not in used]
    return packs


def write_json(path: Path, obj: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def load_islands_manifest(path: Path) -> tuple[dict[str, Any], list[Island]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    islands = [
        Island(index=int(x["index"]), start=float(x["start"]), end=float(x["end"]))
        for x in data.get("islands") or []
    ]
    return data, islands


def summarize_batches(
    *,
    backend: str,
    model: str,
    islands: Sequence[Island],
    batches: Sequence[BatchStat],
    cold_s: float,
    peak_vram_mib: float | None,
    texts_path: str | None,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    spoken = sum(i.dur for i in islands)
    wall = sum(b.wall_s for b in batches)
    return {
        "backend": backend,
        "model": model,
        "island_count": len(islands),
        "spoken_s": round(spoken, 3),
        "generate_wall_s": round(wall, 3),
        "rtfx": round((spoken / wall) if wall > 1e-6 else 0.0, 4),
        "cold_load_s": round(float(cold_s), 3),
        "peak_vram_mib": None if peak_vram_mib is None else round(float(peak_vram_mib), 1),
        "batch_count": len(batches),
        "oom_splits": int(sum(b.oom_splits for b in batches)),
        "batches": [asdict(b) for b in batches],
        "texts_path": texts_path,
        "extra": extra or {},
        "finished_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
    }


def cuda_peak_mib() -> float | None:
    try:
        import torch

        if not torch.cuda.is_available():
            return None
        return float(torch.cuda.max_memory_allocated(0) / (1024 * 1024))
    except Exception:
        return None


def reset_cuda_peak() -> None:
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.reset_peak_memory_stats(0)
            torch.cuda.empty_cache()
    except Exception:
        pass


def slice_pcm(audio_f32: Any, start: float, end: float, sr: int = SR) -> Any:
    import numpy as np

    i0 = max(0, int(math.floor(float(start) * sr)))
    i1 = min(int(audio_f32.shape[-1]), int(math.ceil(float(end) * sr)))
    if i1 <= i0:
        return np.zeros((0,), dtype=np.float32)
    clip = np.asarray(audio_f32[i0:i1], dtype=np.float32)
    return clip
