#!/usr/bin/env python3
"""Apply Qwen3-ASR llama.cpp dual-runtime patches into engine site-packages."""

from __future__ import annotations

import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASR_PKG = ROOT / "runtime" / "Lib" / "site-packages" / "transub_engine" / "asr"
ENGINE_PKG = ROOT / "runtime" / "Lib" / "site-packages" / "transub_engine"
PATCH_ASR = Path(__file__).resolve().parent / "transub_engine" / "asr"


def copy_modules() -> None:
    for name in (
        "qwen3_runtime_select.py",
        "qwen3_llamacpp_generate.py",
        "qwen3_infer.py",
    ):
        src = PATCH_ASR / name
        dst = ASR_PKG / name
        shutil.copy2(src, dst)
        print("copied", name, "->", dst)


def patch_island() -> None:
    path = ASR_PKG / "qwen3_island.py"
    text = path.read_text(encoding="utf-8")
    pattern = re.compile(
        r"_set_island_batch_ctx\(\s*"
        r"asr_model=asr_model,\s*"
        r"device=device,\s*"
        r"batch_mode=effective_mode,\s*"
        r"context_prompt=str\(context_prompt or \"\"\)\.strip\(\) or None,\s*"
        r"\)",
        re.M,
    )
    repl = (
        "_set_island_batch_ctx(\n"
        "        asr_model=asr_model,\n"
        "        device=device,\n"
        "        batch_mode=effective_mode,\n"
        "        context_prompt=str(context_prompt or \"\").strip() or None,\n"
        "        qwen_asr_runtime=__import__(\n"
        "            'transub_engine.asr.qwen3_runtime_select', fromlist=['get_qwen_asr_runtime']\n"
        "        ).get_qwen_asr_runtime(),\n"
        "        qwen_llama=__import__(\n"
        "            'transub_engine.asr.qwen3_runtime_select', fromlist=['get_qwen_llama_cfg']\n"
        "        ).get_qwen_llama_cfg(),\n"
        "    )"
    )
    new_text, n = pattern.subn(repl, text, count=1)
    if n != 1:
        if "qwen_asr_runtime=" in text:
            print("island already patched")
            return
        raise SystemExit("failed to patch qwen3_island _set_island_batch_ctx")
    path.write_text(new_text, encoding="utf-8")
    print("patched qwen3_island.py")


def patch_qwen3_asr() -> None:
    path = ASR_PKG / "qwen3_asr.py"
    text = path.read_text(encoding="utf-8")
    if "qwen_asr_runtime" in text and "configure_qwen_asr_runtime" in text:
        print("qwen3_asr already patched")
        return

    # Imports
    needle = "from .qwen3_hf_generate import resolve_qwen3_context_prompt\n"
    if needle not in text:
        raise SystemExit("qwen3_asr import needle missing")
    text = text.replace(
        needle,
        needle
        + "    from .qwen3_runtime_select import (\n"
        + "        clear_qwen_asr_runtime,\n"
        + "        configure_qwen_asr_runtime,\n"
        + "        normalize_qwen_asr_runtime,\n"
        + "    )\n",
        1,
    )

    # Signature: add kwargs before on_progress
    sig_old = "    hotwords: str | None = None,\n    on_progress: ProgressCb | None = None,"
    sig_new = (
        "    hotwords: str | None = None,\n"
        "    qwen_asr_runtime: str | None = None,\n"
        "    qwen_llama: dict[str, Any] | None = None,\n"
        "    qwen_asr_fallback_hf: bool | None = None,\n"
        "    on_progress: ProgressCb | None = None,"
    )
    if sig_old not in text:
        raise SystemExit("qwen3_asr signature needle missing")
    text = text.replace(sig_old, sig_new, 1)

    # After context_prompt = ...
    ctx_old = "    context_prompt = resolve_qwen3_context_prompt(initial_prompt, hotwords)\n"
    ctx_new = (
        "    context_prompt = resolve_qwen3_context_prompt(initial_prompt, hotwords)\n"
        "    runtime = configure_qwen_asr_runtime(\n"
        "        qwen_asr_runtime,\n"
        "        llama=qwen_llama if isinstance(qwen_llama, dict) else None,\n"
        "        fallback_hf=True if qwen_asr_fallback_hf is None else bool(qwen_asr_fallback_hf),\n"
        "    )\n"
        "    use_llamacpp = runtime == \"llamacpp\"\n"
    )
    if ctx_old not in text:
        raise SystemExit("qwen3_asr context_prompt needle missing")
    text = text.replace(ctx_old, ctx_new, 1)

    # Skip Torch import poison checks are still needed for aligner; for pure llama skip heavy load.
    load_old = (
        "    if on_progress:\n"
        "        on_progress(\n"
        "            {\n"
        "                \"stage\": \"model\",\n"
        "                \"percent\": 10,\n"
        "                \"detail\": \"加载 Qwen3-ASR 权重…\",\n"
        "            }\n"
        "        )\n"
        "    model = _get_asr_model(asr_dir, aligner_dir if use_aligner else None, device)\n"
    )
    load_new = (
        "    if on_progress:\n"
        "        on_progress(\n"
        "            {\n"
        "                \"stage\": \"model\",\n"
        "                \"percent\": 10,\n"
        "                \"detail\": (\n"
        "                    \"准备 llama.cpp Qwen3-ASR…\"\n"
        "                    if use_llamacpp\n"
        "                    else \"加载 Qwen3-ASR 权重…\"\n"
        "                ),\n"
        "            }\n"
        "        )\n"
        "    model = None\n"
        "    if use_llamacpp:\n"
        "        # Keep island/timing orchestration; skip Torch ASR weights.\n"
        "        # ForcedAligner still needs HF — fall back to VAD timing in llama mode.\n"
        "        if use_aligner:\n"
        "            _log.warning(\n"
        "                \"qwenAsrRuntime=llamacpp: ForcedAligner skipped (use HF runtime for word timing)\"\n"
        "            )\n"
        "            use_aligner = False\n"
        "            aligner_dir = None\n"
        "        from types import SimpleNamespace\n"
        "\n"
        "        model = SimpleNamespace(\n"
        "            model=None,\n"
        "            processor=None,\n"
        "            has_aligner=False,\n"
        "            is_lora=False,\n"
        "            prefer_beam_search=False,\n"
        "            runtime=\"llamacpp\",\n"
        "        )\n"
        "        # llama.cpp path prefers smaller island packs (serial generate).\n"
        "        island_batch_n = max(1, min(int(island_batch_n or 1), 4))\n"
        "    else:\n"
        "        model = _get_asr_model(asr_dir, aligner_dir if use_aligner else None, device)\n"
    )
    if load_old not in text:
        raise SystemExit("qwen3_asr model load needle missing")
    text = text.replace(load_old, load_new, 1)

    # Wrap return path with clear_qwen_asr_runtime in finally — inject try around cleaned building.
    # Safer: append clear before every return of cleaned. Find final return cleaned.
    if "clear_qwen_asr_runtime()" not in text:
        text = text.replace(
            "\n    return cleaned\n",
            "\n    clear_qwen_asr_runtime()\n    return cleaned\n",
        )
        # Also clear on early raises? best-effort via try/finally around body is heavy;
        # configure is overwritten by next job anyway.

    # Skip torch-heavy ensure for llama-only when possible: leave extras as-is (numpy still needed for PCM).

    path.write_text(text, encoding="utf-8")
    # Save patched copy for reference
    (PATCH_ASR / "qwen3_asr.py").write_text(text, encoding="utf-8")
    print("patched qwen3_asr.py")


def patch_run_asr() -> None:
    path = ASR_PKG / "__init__.py"
    text = path.read_text(encoding="utf-8")
    changed = False

    sig_old = "    singing_karaoke: bool | None = None,\n) -> list[dict[str, Any]]:"
    sig_new = (
        "    singing_karaoke: bool | None = None,\n"
        "    qwen_asr_runtime: str | None = None,\n"
        "    qwen_llama: dict[str, Any] | None = None,\n"
        "    qwen_asr_fallback_hf: bool | None = None,\n"
        ") -> list[dict[str, Any]]:"
    )
    if sig_old in text:
        text = text.replace(sig_old, sig_new, 1)
        changed = True

    # Repair mistaken first-match that once injected kwargs into whisper_transcribe.
    whisper_bad = (
        "            hotwords=hotwords,\n"
        "            qwen_asr_runtime=qwen_asr_runtime,\n"
        "            qwen_llama=qwen_llama,\n"
        "            qwen_asr_fallback_hf=qwen_asr_fallback_hf,\n"
        "            on_progress=on_progress,\n"
    )
    whisper_good = "            hotwords=hotwords,\n            on_progress=on_progress,\n"
    if whisper_bad in text and "return whisper_transcribe(" in text:
        # Only strip from the whisper call region.
        w_marker = "        return whisper_transcribe(\n"
        if w_marker in text:
            wh, wt = text.split(w_marker, 1)
            call, rest = wt.split("\n        )\n", 1)
            if "qwen_asr_runtime=qwen_asr_runtime" in call:
                call = call.replace(
                    "\n            qwen_asr_runtime=qwen_asr_runtime,"
                    "\n            qwen_llama=qwen_llama,"
                    "\n            qwen_asr_fallback_hf=qwen_asr_fallback_hf,",
                    "",
                    1,
                )
                text = wh + w_marker + call + "\n        )\n" + rest
                changed = True
                print("asr __init__: removed qwen kwargs from whisper_transcribe")

    # Must patch the qwen3_asr_transcribe(...) call — NOT whisper_transcribe.
    marker = "        cues = qwen3_asr_transcribe(\n"
    if marker not in text:
        raise SystemExit("qwen3_asr_transcribe call marker missing")
    head, tail = text.split(marker, 1)
    call_body, rest = tail.split("\n        )", 1)
    if "qwen_asr_runtime=qwen_asr_runtime" not in call_body:
        call_old = (
            "            singing_karaoke=singing_karaoke,\n"
            "            initial_prompt=initial_prompt,\n"
            "            hotwords=hotwords,\n"
            "            on_progress=on_progress,"
        )
        call_new = (
            "            singing_karaoke=singing_karaoke,\n"
            "            initial_prompt=initial_prompt,\n"
            "            hotwords=hotwords,\n"
            "            qwen_asr_runtime=qwen_asr_runtime,\n"
            "            qwen_llama=qwen_llama,\n"
            "            qwen_asr_fallback_hf=qwen_asr_fallback_hf,\n"
            "            on_progress=on_progress,"
        )
        if call_old not in call_body:
            raise SystemExit("qwen3_asr_transcribe call needle missing")
        call_body = call_body.replace(call_old, call_new, 1)
        text = head + marker + call_body + "\n        )" + rest
        changed = True
        print("asr __init__: added runtime kwargs to qwen3_asr_transcribe")
    else:
        print("asr __init__ qwen3 call already has runtime kwargs")

    if changed or not (PATCH_ASR / "asr__init__.py").exists():
        path.write_text(text, encoding="utf-8")
        (PATCH_ASR / "asr__init__.py").write_text(text, encoding="utf-8")
        print("patched asr/__init__.py")
    else:
        print("asr __init__ already patched")


def patch_job_pipeline() -> None:
    path = ENGINE_PKG / "job_pipeline.py"
    text = path.read_text(encoding="utf-8")

    batch_needle = "    qwen_batch_mode_raw = request.get(\"qwenAsrBatchMode\", request.get(\"qwen_asr_batch_mode\"))\n"
    if "qwenAsrRuntime" not in text:
        if batch_needle not in text:
            raise SystemExit("job_pipeline batch needle missing")
        insert = (
            batch_needle
            + "    qwen_asr_runtime_raw = request.get(\"qwenAsrRuntime\", request.get(\"qwen_asr_runtime\"))\n"
            + "    try:\n"
            + "        from .asr.qwen3_runtime_select import normalize_qwen_asr_runtime\n"
            + "\n"
            + "        qwen_asr_runtime = normalize_qwen_asr_runtime(qwen_asr_runtime_raw)\n"
            + "    except Exception:\n"
            + "        qwen_asr_runtime = \"hf\"\n"
            + "    qwen_llama = request.get(\"qwenLlama\", request.get(\"qwen_llama\"))\n"
            + "    if qwen_llama is not None and not isinstance(qwen_llama, dict):\n"
            + "        qwen_llama = None\n"
            + "    qwen_asr_fallback_hf = request.get(\n"
            + "        \"qwenAsrFallbackHf\", request.get(\"qwen_asr_fallback_hf\")\n"
            + "    )\n"
        )
        text = text.replace(batch_needle, insert, 1)

    ns_needle = (
        "        qwen_batch_mode_raw=qwen_batch_mode_raw,\n"
        "        qwen_batch_mode=qwen_batch_mode,\n"
        "        job_gpu_free_mib=job_gpu_free_mib,\n"
    )
    ns_repl = (
        "        qwen_batch_mode_raw=qwen_batch_mode_raw,\n"
        "        qwen_batch_mode=qwen_batch_mode,\n"
        "        qwen_asr_runtime=qwen_asr_runtime,\n"
        "        qwen_llama=qwen_llama,\n"
        "        qwen_asr_fallback_hf=qwen_asr_fallback_hf,\n"
        "        job_gpu_free_mib=job_gpu_free_mib,\n"
    )
    if "qwen_asr_runtime=qwen_asr_runtime," not in text.split("return SimpleNamespace", 1)[-1][:1200]:
        if ns_needle not in text:
            raise SystemExit("job_pipeline SimpleNamespace needle missing")
        text = text.replace(ns_needle, ns_repl, 1)

    unpack_needle = (
        "    qwen_batch_mode = cfg.qwen_batch_mode\n"
        "    job_gpu_free_mib = cfg.job_gpu_free_mib\n"
    )
    unpack_repl = (
        "    qwen_batch_mode = cfg.qwen_batch_mode\n"
        "    qwen_asr_runtime = getattr(cfg, \"qwen_asr_runtime\", \"hf\") or \"hf\"\n"
        "    qwen_llama = getattr(cfg, \"qwen_llama\", None)\n"
        "    qwen_asr_fallback_hf = getattr(cfg, \"qwen_asr_fallback_hf\", None)\n"
        "    job_gpu_free_mib = cfg.job_gpu_free_mib\n"
    )
    if "qwen_asr_runtime = getattr(cfg" not in text and "qwen_asr_runtime = cfg.qwen_asr_runtime" not in text:
        if unpack_needle not in text:
            raise SystemExit("job_pipeline unpack needle missing")
        text = text.replace(unpack_needle, unpack_repl, 1)

    # run_asr kwargs (correct indent under source_cues = run_asr(...))
    # Inspect the full call body — a short [:800] window once missed existing kwargs
    # and re-injected them (keyword argument repeated: qwen_asr_runtime).
    run_marker = "source_cues = run_asr("
    if run_marker not in text:
        raise SystemExit("job_pipeline run_asr call missing")
    run_tail = text.split(run_marker, 1)[-1]
    run_body = run_tail.split("\n                )", 1)[0]
    run_needle = "                    qwen_batch_mode=qwen_batch_mode,\n"
    run_repl = (
        "                    qwen_batch_mode=qwen_batch_mode,\n"
        "                    qwen_asr_runtime=qwen_asr_runtime,\n"
        "                    qwen_llama=qwen_llama,\n"
        "                    qwen_asr_fallback_hf=(\n"
        "                        None if qwen_asr_fallback_hf is None else bool(qwen_asr_fallback_hf)\n"
        "                    ),\n"
    )
    if "qwen_asr_runtime=qwen_asr_runtime" not in run_body:
        if run_needle not in text:
            raise SystemExit("job_pipeline run_asr qwen_batch_mode needle missing")
        text = text.replace(run_needle, run_repl, 1)

    # Deduplicate accidental double injection next to itself.
    dup_run = (
        "                    qwen_asr_fallback_hf=(\n"
        "                        None if qwen_asr_fallback_hf is None else bool(qwen_asr_fallback_hf)\n"
        "                    ),\n"
        "                    qwen_asr_runtime=qwen_asr_runtime,\n"
        "                    qwen_llama=qwen_llama,\n"
        "                    qwen_asr_fallback_hf=(\n"
        "                        None if qwen_asr_fallback_hf is None else bool(qwen_asr_fallback_hf)\n"
        "                    ),\n"
    )
    fixed_run = (
        "                    qwen_asr_fallback_hf=(\n"
        "                        None if qwen_asr_fallback_hf is None else bool(qwen_asr_fallback_hf)\n"
        "                    ),\n"
    )
    if dup_run in text:
        text = text.replace(dup_run, fixed_run)
        print("job_pipeline: removed duplicate run_asr qwen kwargs")

    # Repair previously broken indent if present
    bad = (
        "                    qwen_batch_mode=qwen_batch_mode,\n"
        "            qwen_asr_runtime=qwen_asr_runtime,\n"
        "            qwen_llama=qwen_llama,\n"
        "            qwen_asr_fallback_hf=(\n"
        "                None if qwen_asr_fallback_hf is None else bool(qwen_asr_fallback_hf)\n"
        "            ),\n"
        "                    perf_profile=perf_profile,\n"
    )
    good = (
        "                    qwen_batch_mode=qwen_batch_mode,\n"
        "                    qwen_asr_runtime=qwen_asr_runtime,\n"
        "                    qwen_llama=qwen_llama,\n"
        "                    qwen_asr_fallback_hf=(\n"
        "                        None if qwen_asr_fallback_hf is None else bool(qwen_asr_fallback_hf)\n"
        "                    ),\n"
        "                    perf_profile=perf_profile,\n"
    )
    if bad in text:
        text = text.replace(bad, good, 1)

    path.write_text(text, encoding="utf-8")
    print("patched job_pipeline.py")


def main() -> None:
    copy_modules()
    patch_island()
    patch_qwen3_asr()
    patch_run_asr()
    patch_job_pipeline()
    print("OK")


if __name__ == "__main__":
    main()
