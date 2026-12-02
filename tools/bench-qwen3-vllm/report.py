#!/usr/bin/env python3
"""Merge HF / vLLM result JSON into a short decision report."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common import DEFAULT_WORK, write_json  # noqa: E402


def _load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--work-dir", type=Path, default=DEFAULT_WORK)
    ap.add_argument("--hf", default="result_hf-A0.json")
    ap.add_argument("--vllm", default="result_vllm-B0.json")
    args = ap.parse_args()
    work = args.work_dir.resolve()
    hf_path = work / args.hf
    vllm_path = work / args.vllm
    if not hf_path.is_file():
        raise SystemExit(f"missing {hf_path}")
    hf = _load(hf_path)
    vllm = _load(vllm_path) if vllm_path.is_file() else None

    speedup = None
    decision = "incomplete"
    reason = "vLLM result missing"
    if vllm:
        hw = float(hf.get("generate_wall_s") or 0)
        vw = float(vllm.get("generate_wall_s") or 0)
        speedup = (hw / vw) if vw > 1e-6 else None
        if speedup is None:
            decision = "blocked"
            reason = "invalid vLLM wall"
        elif speedup >= 1.4:
            decision = "worth-optional-backend"
            reason = f"hot generate wall speedup {speedup:.2f}x (>=1.4)"
        elif speedup >= 1.15:
            decision = "lab-only"
            reason = f"hot generate wall speedup {speedup:.2f}x (1.15–1.4)"
        else:
            decision = "skip"
            reason = f"hot generate wall speedup {speedup:.2f}x (<1.15)"

    report = {
        "title": "Qwen3-ASR 1.7B JA Anime/Galgame — HF vs vLLM (DLDSS-581 first 1h)",
        "hf": hf,
        "vllm": vllm,
        "speedup_hf_wall_over_vllm_wall": None if speedup is None else round(speedup, 3),
        "decision": decision,
        "reason": reason,
        "gates": {
            "adopt_optional": ">=1.4x wall",
            "lab_only": "1.15–1.4x",
            "skip": "<1.15x or blocked",
        },
    }
    out_json = work / "bench-report.json"
    write_json(out_json, report)

    lines = [
        f"# {report['title']}",
        "",
        f"- HF RTFx: **{hf.get('rtfx')}** | wall **{hf.get('generate_wall_s')}s** | cold **{hf.get('cold_load_s')}s** | VRAM **{hf.get('peak_vram_mib')} MiB**",
    ]
    if vllm:
        lines.append(
            f"- vLLM RTFx: **{vllm.get('rtfx')}** | wall **{vllm.get('generate_wall_s')}s** | cold **{vllm.get('cold_load_s')}s** | VRAM **{vllm.get('peak_vram_mib')} MiB**"
        )
        lines.append(f"- Speedup (HF wall / vLLM wall): **{report['speedup_hf_wall_over_vllm_wall']}x**")
    else:
        lines.append("- vLLM: *(not run / failed)*")
    lines += [
        f"- Decision: **{decision}** — {reason}",
        "",
        f"Artifacts: `{out_json}`",
    ]
    out_md = work / "bench-report.md"
    out_md.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(out_md.read_text(encoding="utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
