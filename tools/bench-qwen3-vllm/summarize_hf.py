#!/usr/bin/env python3
import json
from pathlib import Path

p = Path(r"F:\Transub3\tmp\qwen3-vllm-bench\dldss581\result_hf-A0.json")
d = json.loads(p.read_text(encoding="utf-8"))
bs = d["batches"]
slow = sorted(bs, key=lambda x: x["wall_s"], reverse=True)[:8]
print(
    "spoken", d["spoken_s"],
    "wall", d["generate_wall_s"],
    "rtfx", d["rtfx"],
    "cold", d["cold_load_s"],
    "vram", d["peak_vram_mib"],
)
print("packs", d["batch_count"], "oom", d["oom_splits"])
print("slowest packs:")
for b in slow:
    rtfx = b["spoken_s"] / max(b["wall_s"], 1e-6)
    print(
        f"  i={b['batch_index']} n={b['n']} spoken={b['spoken_s']:.1f} "
        f"wall={b['wall_s']:.2f} rtfx={rtfx:.2f}"
    )
walls = sorted(b["wall_s"] for b in bs)
print("median wall", walls[len(walls) // 2])
print("p95 wall", walls[int(len(walls) * 0.95)])
