"""Qwen3-ASR runtime selection (HF Transformers vs llama.cpp mtmd)."""

from __future__ import annotations

from typing import Any

_VALID = frozenset({"hf", "llamacpp"})

# Process-local active config for island generate dispatch (set by qwen3_asr_transcribe).
_ACTIVE: dict[str, Any] = {
    "runtime": "hf",
    "llama": None,
    "fallback_hf": True,
}


def normalize_qwen_asr_runtime(value: Any) -> str:
    raw = str(value or "").strip().lower()
    if raw in ("llamacpp", "llama", "llama.cpp", "gguf", "mtmd"):
        return "llamacpp"
    if raw in ("hf", "transformers", "torch", "pytorch", ""):
        return "hf"
    return "hf"


def configure_qwen_asr_runtime(
    runtime: Any = "hf",
    *,
    llama: dict[str, Any] | None = None,
    fallback_hf: bool = True,
) -> str:
    """Activate runtime for the current ASR job (island generate reads this)."""
    resolved = normalize_qwen_asr_runtime(runtime)
    _ACTIVE["runtime"] = resolved
    _ACTIVE["llama"] = dict(llama) if isinstance(llama, dict) else None
    _ACTIVE["fallback_hf"] = bool(fallback_hf)
    return resolved


def clear_qwen_asr_runtime() -> None:
    _ACTIVE["runtime"] = "hf"
    _ACTIVE["llama"] = None
    _ACTIVE["fallback_hf"] = True


def get_qwen_asr_runtime() -> str:
    return normalize_qwen_asr_runtime(_ACTIVE.get("runtime"))


def get_qwen_llama_cfg() -> dict[str, Any] | None:
    cfg = _ACTIVE.get("llama")
    return dict(cfg) if isinstance(cfg, dict) else None


def want_hf_fallback() -> bool:
    return bool(_ACTIVE.get("fallback_hf", True))
