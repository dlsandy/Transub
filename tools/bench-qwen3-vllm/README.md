# Qwen3-ASR HF vs vLLM throughput bench

Compares **Transformers `-hf` (product path)** vs **`qwen-asr` vLLM** on the same TEN islands.

## Fixed for this run

- Model: `qwen3-asr-1.7b-ja-anime-galgame`
- Media: `E:\迅雷下载\DLDSS-581.mp4` → first **3600s** @ 16 kHz mono
- VAD: TEN soft-AV knobs (`threshold=0.32`, `merge_gap=0.18`, `min_speech=0.20`, `pad=0.12`)
- Batch: homogeneous duration packs, `batch_size=10` (3080 10GB aggressive-ish)
- Aligner: **off**

## Commands

```powershell
# 1) Islands (engine runtime — has ten_vad)
& F:\Transub3\transub-engine\runtime\python.exe tools\bench-qwen3-vllm\export_islands.py

# 2) HF baseline (engine runtime)
& F:\Transub3\transub-engine\runtime\python.exe tools\bench-qwen3-vllm\run_hf.py --tag hf-A0

# 3) Isolated vLLM env (never into engine runtime)
# Native Windows: usually NO vLLM wheel — script exits 2 after installing qwen-asr only.
# Use Linux/WSL GPU host for the vLLM arm.
powershell -File tools\bench-qwen3-vllm\setup_vllm_env.ps1
& F:\Transub3\tmp\qwen3-vllm-bench\venv-vllm\Scripts\python.exe tools\bench-qwen3-vllm\run_vllm.py --tag vllm-B0

# 4) Report
& F:\Transub3\transub-engine\runtime\python.exe tools\bench-qwen3-vllm\report.py
```

Artifacts land in `tmp/qwen3-vllm-bench/dldss581/` (gitignored via `tmp/`).
