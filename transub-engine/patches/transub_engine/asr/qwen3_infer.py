from __future__ import annotations

from pathlib import Path
from typing import Any

from .qwen3_hf_align import align_transcript, attach_time_stamps
from .qwen3_hf_generate import (
    generate_transcriptions,
)
from .qwen3_batch import (
    _ISLAND_BATCH_CTX,
    note_island_batch_oom_cap,
)
from .qwen3_constants import (
    _ISLAND_MAX_NEW_TOKENS,
    _QWEN_SR,
)
from .qwen3_cues import (
    _result_text,
)
from .qwen3_runtime_select import (
    get_qwen_asr_runtime,
    get_qwen_llama_cfg,
    want_hf_fallback,
)


def _transcribe_audio_list(
    bundle: Any,
    audios: list[Any],
    lang: str | None,
    *,
    want_ts: bool,
    max_new_tokens: int | None = None,
    prompt: str | None = None,
) -> list[Any]:
    """One generate pass over a list (paths or (ndarray, sr) tuples).

    Dispatches to HF Transformers or llama.cpp (mtmd) based on active runtime.
    """
    if not audios:
        return []
    tok = int(max_new_tokens) if max_new_tokens else (
        _ISLAND_MAX_NEW_TOKENS if not want_ts else 512
    )
    ctx = _ISLAND_BATCH_CTX
    prompt_text = str(prompt or "").strip() or None
    if prompt_text is None and ctx:
        prompt_text = str(ctx.get("context_prompt") or "").strip() or None

    runtime = str((ctx or {}).get("qwen_asr_runtime") or get_qwen_asr_runtime() or "hf")
    runtime = runtime.strip().lower()
    if runtime in ("llamacpp", "llama", "gguf", "mtmd"):
        from .qwen3_llamacpp_generate import generate_transcriptions_llamacpp

        llama_cfg = None
        if ctx and isinstance(ctx.get("qwen_llama"), dict):
            llama_cfg = dict(ctx.get("qwen_llama") or {})
        if llama_cfg is None:
            llama_cfg = get_qwen_llama_cfg()
        results = generate_transcriptions_llamacpp(
            audios,
            lang,
            max_new_tokens=tok,
            prompt=prompt_text,
            llama_cfg=llama_cfg,
        )
        # Optional per-item HF rescue when llama returns empty (needs HF bundle).
        if (
            want_hf_fallback()
            and bundle is not None
            and getattr(bundle, "model", None) is not None
            and any(not str(_result_text(r) or "").strip() for r in results)
        ):
            for i, (audio, result) in enumerate(zip(audios, results)):
                if str(_result_text(result) or "").strip():
                    continue
                try:
                    rescued = generate_transcriptions(
                        bundle,
                        [audio],
                        lang,
                        max_new_tokens=tok,
                        prompt=prompt_text,
                    )
                    if rescued:
                        results[i] = rescued[0]
                except Exception:
                    pass
        return _maybe_align(bundle, audios, results, lang, want_ts=want_ts)

    def _on_oom(batch_len: int) -> None:
        if ctx:
            note_island_batch_oom_cap(
                str(ctx.get("asr_model") or ""),
                str(ctx.get("device") or "auto"),
                ctx.get("batch_mode"),
                int(batch_len),
            )

    results = generate_transcriptions(
        bundle,
        audios,
        lang,
        max_new_tokens=tok,
        on_oom_cap=_on_oom,
        prompt=prompt_text,
    )
    return _maybe_align(bundle, audios, results, lang, want_ts=want_ts)


def _maybe_align(
    bundle: Any,
    audios: list[Any],
    results: list[Any],
    lang: str | None,
    *,
    want_ts: bool,
) -> list[Any]:
    if want_ts and getattr(bundle, "has_aligner", False):
        aligned: list[Any] = []
        for audio, result in zip(audios, results):
            text = _result_text(result)
            # Paths or (ndarray, sr) PCM tuples — ForcedAligner processor accepts both.
            align_audio: Any
            if isinstance(audio, tuple) and len(audio) >= 1:
                align_audio = audio
            elif isinstance(audio, (str, Path)):
                align_audio = str(audio)
            else:
                aligned.append(result)
                continue
            stamps = align_transcript(
                bundle,
                audio=align_audio,
                transcript=text,
                language=lang or getattr(result, "language", None),
            )
            aligned.append(attach_time_stamps(result, stamps) if stamps else result)
        return aligned
    return results


def _transcribe_wav(
    bundle: Any,
    wav: str,
    lang: str | None,
    *,
    want_ts: bool,
    prompt: str | None = None,
) -> Any:
    results = _transcribe_audio_list(
        bundle, [str(wav)], lang, want_ts=want_ts, prompt=prompt,
    )
    return results[0] if results else None


def _pcm_tuple_for_span(
    audio_f32: Any,
    start: float,
    end: float,
) -> tuple[Any, int] | None:
    if audio_f32 is None:
        return None
    try:
        from ..vad.ten_vad_seg import slice_pcm_f32

        clip = slice_pcm_f32(audio_f32, start, end, sample_rate=_QWEN_SR)
        if clip.size < int(0.05 * _QWEN_SR):
            return None
        return (clip, _QWEN_SR)
    except Exception:
        return None
