# -*- coding: utf-8 -*-
"""Alternative vocal separators for film audio enhance (Mel-Band RoFormer).

Demucs remains the default in ``preprocess.separate_vocals``. These backends share
the same contract: stereo/mono mix in → mono/stereo 44.1 kHz vocals WAV path out.
Outer long-media chunking stays in ``preprocess``.
"""
from __future__ import annotations

import logging
import os
import threading
from pathlib import Path
from typing import Any, Callable

_log = logging.getLogger("transub_engine.audio.vocal_separator")

BACKEND_DEMUCS = "demucs"
BACKEND_MEL_BAND = "mel-band-roformer"
BACKEND_MINI_BS = "mini-bs-roformer"
KNOWN_BACKENDS = (BACKEND_DEMUCS, BACKEND_MEL_BAND)

# audio-separator Mel-Band vocals model (Kimberley Jensen)
MEL_BAND_MODEL_FILENAME = "vocals_mel_band_roformer.ckpt"
# UVR public repo no longer hosts ``vocals_mel_band_roformer.ckpt`` (404). We cache the
# Mel-Roformer-Viperx-1143 weights under that stable local filename for audio-separator.
MEL_BAND_CKPT_URL = (
    "https://github.com/TRvlvr/model_repo/releases/download/all_public_uvr_models/"
    "model_mel_band_roformer_ep_3005_sdr_11.4360.ckpt"
)
# ep_3005 config lives under application_data raw (UVR release path 404s for this yaml).
MEL_BAND_YAML_URL = (
    "https://raw.githubusercontent.com/TRvlvr/application_data/main/"
    "mdx_model_data/mdx_c_configs/model_mel_band_roformer_ep_3005_sdr_11.4360.yaml"
)
MEL_BAND_MODEL_YAML = "vocals_mel_band_roformer.yaml"
# HiDolen Mini-BS (CrispASR lineage)
MINI_BS_HF_ID = "HiDolen/Mini-BS-RoFormer-V2.5-46.2M"

MINI_BS_HUB_BY_VARIANT = {
    "mini-bs-roformer": MINI_BS_HF_ID,
    "mini-bs-roformer-v2.5": MINI_BS_HF_ID,
    "mini-bs-roformer-v2": "HiDolen/Mini-BS-RoFormer-V2-46.8M",
    "mini-bs-roformer-18m": "HiDolen/Mini-BS-RoFormer-18M",
    "mini-bs-roformer-8m": "HiDolen/Mini-BS-RoFormer",
    "mini-bs": MINI_BS_HF_ID,
    "minibs": MINI_BS_HF_ID,
}

ProgressCb = Callable[[dict[str, Any]], None]

_ALIAS = {
    "demucs": BACKEND_DEMUCS,
    "htdemucs": BACKEND_DEMUCS,
    "ht-demucs": BACKEND_DEMUCS,
    "mel-band-roformer": BACKEND_MEL_BAND,
    "melband-roformer": BACKEND_MEL_BAND,
    "mel-band": BACKEND_MEL_BAND,
    "melband": BACKEND_MEL_BAND,
}

# Process-local Mini-BS session (reuse across outer chunks of one separate_vocals call).
_mini_bs_lock = threading.Lock()
_mini_bs_session: dict[str, Any] = {
    "hub_id": "",
    "device": "",
    "model": None,
}


def normalize_separator_backend(raw: str | None) -> str:
    s = str(raw or "").strip().lower().replace("_", "-")
    if not s:
        return BACKEND_DEMUCS
    if s == "minibs" or s.startswith("mini-bs"):
        _log.warning(
            "Mini-BS-RoFormer is no longer supported; using Demucs (requested %r)",
            raw,
        )
        return BACKEND_DEMUCS
    if s in _ALIAS:
        return _ALIAS[s]
    if s.startswith("mel-band") or s.startswith("melband"):
        return BACKEND_MEL_BAND
    if s in KNOWN_BACKENDS:
        return s
    return BACKEND_DEMUCS


def resolve_mini_bs_hub_id(model_id: str | None = None, *, backend: str | None = None) -> str:
    """Resolve Hub id from explicit model_id or a Mini-BS variant backend string."""
    mid = str(model_id or "").strip()
    if mid:
        # Accept catalog ids as well as full Hub paths.
        key = mid.lower().replace("_", "-")
        if key in MINI_BS_HUB_BY_VARIANT:
            return MINI_BS_HUB_BY_VARIANT[key]
        if "/" in mid:
            return mid
        if key.startswith("mini-bs"):
            return MINI_BS_HUB_BY_VARIANT.get(key, MINI_BS_HF_ID)
        return mid
    b = str(backend or "").strip().lower().replace("_", "-")
    if b in MINI_BS_HUB_BY_VARIANT:
        return MINI_BS_HUB_BY_VARIANT[b]
    if b.startswith("mini-bs"):
        return MINI_BS_HF_ID
    return MINI_BS_HF_ID


def _mini_bs_env_prefer_small() -> str | None:
    raw = str(os.environ.get("TRANSUB_MINI_BS_PREFER_SMALL") or "").strip().lower()
    if raw in ("0", "false", "no"):
        return None
    if raw in ("1", "true", "yes"):
        return "18m"
    if raw in ("8m", "8", "8.8"):
        return "8m"
    if raw in ("18m", "18"):
        return "18m"
    return None


def _mini_bs_is_large_hub(hub_id: str) -> bool:
    try:
        idx = _MINI_BS_HUB_SIZE_ORDER.index(hub_id)
        return idx <= 1
    except ValueError:
        return hub_id == MINI_BS_HF_ID or "V2" in hub_id


def _mini_bs_low_vram_start_hub(requested_hub: str) -> tuple[str, bool]:
    """Pick 18M/8M on ≤11 GiB when the job would otherwise open V2.x."""
    if not _mini_bs_is_low_vram_gpu():
        return requested_hub, False
    prefer = _mini_bs_env_prefer_small()
    start_env = str(os.environ.get("TRANSUB_MINI_BS_START_VARIANT") or "").strip().lower()
    if start_env in ("8m", "8", "8.8"):
        prefer = "8m"
    elif start_env in ("18m", "18"):
        prefer = "18m"
    want_small = bool(prefer) or _mini_bs_is_large_hub(requested_hub)
    if not want_small:
        return requested_hub, False
    if prefer == "8m":
        target = _MINI_BS_SMALL_HUB_FALLBACK
    else:
        target = _MINI_BS_MID_HUB_FALLBACK
    if target == requested_hub:
        return requested_hub, False
    return target, True


def resolve_mini_bs_hub_id_for_job(
    model_id: str | None = None, *, backend: str | None = None
) -> tuple[str, bool]:
    """Resolve Hub id and whether we auto-downgraded for low VRAM."""
    requested = resolve_mini_bs_hub_id(model_id, backend=backend)
    return _mini_bs_low_vram_start_hub(requested)


def mel_band_available() -> bool:
    try:
        import audio_separator  # noqa: F401
        return True
    except Exception:
        return False


def mini_bs_available() -> bool:
    """Retired product path — always unavailable for probe/ensure."""
    return False


def _resolve_torch_device(device: str = "auto") -> tuple[str, str]:
    import torch

    d = str(device or "auto").strip().lower()
    if d in ("", "auto"):
        if torch.cuda.is_available():
            return "cuda", "CUDA"
        return "cpu", "CPU"
    if d.startswith("cuda"):
        if torch.cuda.is_available():
            return d if d != "cuda" else "cuda", "CUDA"
        return "cpu", "CPU(fallback)"
    return "cpu", "CPU"


_MINI_BS_SR = 44100
_MINI_BS_LOW_VRAM_BYTES = 11 * 1024**3
# GPU time-tile retries after conservative first pass (seconds of audio per tile).
_MINI_BS_GPU_TILE_SEC_LADDER_HIGH = (8 * 60, 4 * 60, 2 * 60, 60)
# ≤11 GiB: never lead with 2–4 minute CUDA tiles (OOM + long silent hangs on retry).
_MINI_BS_GPU_TILE_SEC_LADDER_LOW = (90, 75, 60, 45, 30, 15, 10)
_MINI_BS_GPU_TILE_SEC_LADDER_LOW_COMPACT = (30, 20, 15, 12, 10)
_MINI_BS_SMALL_HUB_FALLBACK = MINI_BS_HUB_BY_VARIANT["mini-bs-roformer-8m"]
_MINI_BS_MID_HUB_FALLBACK = MINI_BS_HUB_BY_VARIANT["mini-bs-roformer-18m"]

# Ordered large → small Hub ids for CUDA retries before any CPU infer.
_MINI_BS_HUB_SIZE_ORDER: tuple[str, ...] = (
    MINI_BS_HUB_BY_VARIANT["mini-bs-roformer-v2.5"],
    MINI_BS_HUB_BY_VARIANT["mini-bs-roformer-v2"],
    MINI_BS_HUB_BY_VARIANT["mini-bs-roformer-18m"],
    MINI_BS_HUB_BY_VARIANT["mini-bs-roformer-8m"],
)


def _mini_bs_smaller_hub_chain(hub_id: str) -> list[str]:
    """Hub weights to try on CUDA after the current id OOMs (never whole-file CPU first)."""
    chain: list[str] = []
    seen = {hub_id}
    try:
        idx = _MINI_BS_HUB_SIZE_ORDER.index(hub_id)
        candidates = _MINI_BS_HUB_SIZE_ORDER[idx + 1 :]
    except ValueError:
        candidates = (_MINI_BS_MID_HUB_FALLBACK, _MINI_BS_SMALL_HUB_FALLBACK)
    for hid in candidates:
        if hid and hid not in seen:
            seen.add(hid)
            chain.append(hid)
    return chain


def _mini_bs_is_compact_hub(hub_id: str | None) -> bool:
    if not hub_id:
        return False
    return hub_id in (_MINI_BS_SMALL_HUB_FALLBACK, _MINI_BS_MID_HUB_FALLBACK)


def _mini_bs_aggressive_cuda_tile_sec(time_len: int, hub_id: str | None = None) -> float:
    """Smallest practical CUDA tiles for last-chance GPU passes on ≤11 GiB."""
    override = _mini_bs_env_gpu_tile_sec()
    if override is not None:
        cap = 15.0 if _mini_bs_is_compact_hub(hub_id) and _mini_bs_is_low_vram_gpu() else 45.0
        floor = 10.0 if cap <= 15.0 else 30.0
        return min(cap, max(floor, float(override)))
    if _mini_bs_is_low_vram_gpu() and _mini_bs_is_compact_hub(hub_id):
        return 12.0
    return 30.0 if _mini_bs_is_low_vram_gpu() else 45.0


def _mini_bs_cpu_fallback_tile_sec(time_len: int) -> float:
    """Never run an entire long mix on CPU at once — tile like CUDA low-VRAM."""
    override = _mini_bs_env_gpu_tile_sec()
    if override is not None:
        return max(30.0, min(90.0, float(override)))
    dur_sec = float(time_len) / float(_MINI_BS_SR)
    if dur_sec <= 120.0:
        return dur_sec
    if _mini_bs_is_low_vram_gpu():
        return 45.0
    return min(90.0, max(60.0, dur_sec / 24.0))


def _mini_bs_allow_cpu_oom_fallback() -> bool:
    env = str(os.environ.get("TRANSUB_MINI_BS_ALLOW_CPU_FALLBACK") or "").strip().lower()
    if env in ("0", "false", "no"):
        return False
    if env in ("1", "true", "yes"):
        return True
    # Default: allow tiled CPU on high-VRAM; on ≤11 GiB prefer failing loud over 2h whole-file CPU.
    return not _mini_bs_is_low_vram_gpu()


def _mini_bs_gpu_total_bytes() -> int | None:
    try:
        import torch

        if torch.cuda.is_available():
            return int(torch.cuda.get_device_properties(0).total_memory)
    except Exception:
        pass
    return None


def _mini_bs_is_low_vram_gpu() -> bool:
    total = _mini_bs_gpu_total_bytes()
    return total is not None and total <= _MINI_BS_LOW_VRAM_BYTES


def _mini_bs_vram_snapshot(device_index: int = 0) -> str:
    try:
        import torch

        if not torch.cuda.is_available():
            return "cuda=unavailable"
        free_b, total_b = torch.cuda.mem_get_info(device_index)
        alloc_b = torch.cuda.memory_allocated(device_index)
        reserved_b = torch.cuda.memory_reserved(device_index)
        gib = 1024**3
        return (
            f"free={free_b / gib:.2f}GiB total={total_b / gib:.2f}GiB "
            f"alloc={alloc_b / gib:.2f}GiB rsrv={reserved_b / gib:.2f}GiB"
        )
    except Exception as err:
        return f"vram-unknown({err})"


def _mini_bs_log_vram(phase: str) -> None:
    if _mini_bs_is_low_vram_gpu() or _mini_bs_gpu_total_bytes() is not None:
        _log.info("mini-bs VRAM %s: %s", phase, _mini_bs_vram_snapshot())


def _is_cuda_oom(err: BaseException) -> bool:
    return "out of memory" in str(err).lower()


def _torch_cuda_gc() -> None:
    import gc

    try:
        gc.collect()
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
            if hasattr(torch.cuda, "ipc_collect"):
                torch.cuda.ipc_collect()
    except Exception:
        pass


def mini_bs_outer_chunk_cap_minutes() -> int:
    """VRAM-aware outer-chunk ceiling for ``preprocess.separate_vocals`` (RoFormer backends)."""
    env = str(os.environ.get("TRANSUB_MINI_BS_CHUNK_MINUTES") or "").strip()
    if env:
        try:
            return max(5, min(30, int(round(float(env)))))
        except (TypeError, ValueError):
            pass
    try:
        import torch

        if torch.cuda.is_available():
            total = int(torch.cuda.get_device_properties(0).total_memory)
            # RTX 3080 / 3060 10–12 GiB: shorter outer chunks reduce peak VRAM before inner tiles.
            if total <= 11 * 1024**3:
                return 10
            if total <= 13 * 1024**3:
                return 20
    except Exception:
        pass
    return 30


def _mini_bs_vram_prepare() -> None:
    """Drop engine ASR / LLM weights before RoFormer infer when possible."""
    try:
        from ..runtime_release import release_gpu_memory

        release_gpu_memory(reason="pre_mini_bs", unload_models=True)
    except Exception as err:
        _log.debug("pre_mini_bs release_gpu skipped: %s", err)
    _torch_cuda_gc()


def _mini_bs_model_on_cuda(model: Any) -> bool:
    try:
        import torch

        p = next(model.parameters())
        return p.is_cuda
    except Exception:
        return False


def _mini_bs_wav_for_model(wav_t: Any, model: Any) -> Any:
    try:
        import torch

        p = next(model.parameters())
        if p.dtype == torch.float16 and getattr(wav_t, "dtype", None) == torch.float32:
            return wav_t.half()
    except Exception:
        pass
    return wav_t


def _mini_bs_patch_tied_weights_compat_class(cls: type) -> bool:
    """Remote HiDolen classes need a dict getter/setter before transformers finalize."""

    def _get(self: Any) -> dict[str, Any]:
        return self.__dict__.get("_all_tied_weights_keys", {})

    def _set(self: Any, value: Any) -> None:
        self.__dict__["_all_tied_weights_keys"] = dict(value or {})

    try:
        cls.all_tied_weights_keys = property(_get, _set)  # type: ignore[attr-defined]
        return True
    except Exception as err:
        _log.debug(
            "mini-bs class compat patch skipped for %s: %s",
            getattr(cls, "__name__", cls),
            err,
        )
        return False


def _mini_bs_patch_hub_remote_classes(hub_id: str) -> None:
    """Pre-patch dynamic-module classes so ``from_pretrained`` can finalize on transformers 5.15+."""
    try:
        from transformers import AutoConfig
        from transformers.dynamic_module_utils import get_class_from_dynamic_module
    except ImportError:
        return

    try:
        cfg = AutoConfig.from_pretrained(hub_id, trust_remote_code=True)
    except Exception as err:
        _log.debug("mini-bs remote compat: config load skipped for %s: %s", hub_id, err)
        return

    auto_map = getattr(cfg, "auto_map", None) or {}
    model_ref = auto_map.get("AutoModel")
    if not model_ref:
        return

    refs = [
        model_ref,
        model_ref.replace("BSRoformerForMaskedEstimation", "BSRoformerPreTrainedModel"),
        model_ref.replace("BSRoformerForMaskedEstimation", "BSRoformerModel"),
        model_ref.replace("BSRoformerForMaskedEstimation", "BSRoformerForMaskedEstimation"),
    ]
    patched: set[str] = set()
    for ref in refs:
        try:
            cls = get_class_from_dynamic_module(ref, hub_id, trust_remote_code=True)
        except Exception:
            continue
        key = f"{cls.__module__}.{getattr(cls, '__name__', cls)}"
        if key in patched:
            continue
        patched.add(key)
        _mini_bs_patch_tied_weights_compat_class(cls)


def _mini_bs_fp16_enabled() -> bool:
    """Opt-in fp16 weights / autocast — default off (ComplexHalf STFT can hang on ≤11 GiB CUDA)."""
    env = str(os.environ.get("TRANSUB_MINI_BS_FP16") or "").strip().lower()
    return env in ("1", "true", "yes")


def _mini_bs_ensure_pretrained_compat(model: Any) -> None:
    """HiDolen remote-code RoFormer may lack transformers ``all_tied_weights_keys`` (``.half()``)."""
    _mini_bs_patch_tied_weights_compat_class(type(model))
    try:
        keys = model.all_tied_weights_keys
        if isinstance(keys, dict):
            _mini_bs_ensure_stft_window(model)
            return
    except Exception:
        pass
    try:
        object.__setattr__(model, "_all_tied_weights_keys", {})
    except Exception as err:
        _log.debug("mini-bs compat still missing all_tied_weights_keys on %s: %s", type(model).__name__, err)
    _mini_bs_ensure_stft_window(model)


_MINI_BS_GAP_DEFAULT = _MINI_BS_SR
# HiDolen ``separate()`` fade window needs ``chunk_size > 2 * gap_size``.
_MINI_BS_STFT_WIN_DEFAULT = 2048
_MINI_BS_STFT_HOP_DEFAULT = 512


def _mini_bs_stft_win_length(model: Any) -> int:
    cfg = getattr(model, "config", None)
    return int(getattr(cfg, "stft_win_length", None) or _MINI_BS_STFT_WIN_DEFAULT)


def _mini_bs_stft_hop_length(model: Any) -> int:
    cfg = getattr(model, "config", None)
    return int(getattr(cfg, "stft_hop_length", None) or _MINI_BS_STFT_HOP_DEFAULT)


def _mini_bs_default_wave_chunk(model: Any) -> int:
    cfg = getattr(model, "config", None)
    raw = getattr(cfg, "wave_chunk_size", None)
    return int(raw) if raw else _MINI_BS_SR * 8


def _mini_bs_safe_chunk_floor(model: Any) -> int:
    """Minimum ``chunk_size`` that keeps HiDolen ``separate()`` STFT / fade / OLA valid."""
    win = _mini_bs_stft_win_length(model)
    hop = _mini_bs_stft_hop_length(model)
    # Above 2× default gap (1 s) plus STFT window margin.
    return max(_MINI_BS_SR * 3, win + hop * 4, 2 * _MINI_BS_GAP_DEFAULT + hop)


def _mini_bs_gap_for_chunk(chunk_size: int) -> int:
    """Scale default 1 s gap down when wave chunks are shrunk for VRAM retries."""
    chunk_size = max(1, int(chunk_size))
    hop = _MINI_BS_STFT_HOP_DEFAULT
    return min(_MINI_BS_GAP_DEFAULT, max(hop, chunk_size // 8))


def _mini_bs_clamp_separate_triple(
    model: Any,
    *,
    chunk_size: int | None,
    overlap_size: int | None,
) -> tuple[int | None, int | None, int | None]:
    """Ensure chunk / overlap / gap satisfy HiDolen ``separate()`` invariants."""
    if chunk_size is None and overlap_size is None:
        return None, None, None
    floor = _mini_bs_safe_chunk_floor(model)
    chunk = max(floor, int(chunk_size or _mini_bs_default_wave_chunk(model)))
    hop = _mini_bs_stft_hop_length(model)
    if overlap_size is None:
        overlap = max(hop * 2, min(chunk // 2, _MINI_BS_GAP_DEFAULT * 4))
    else:
        overlap = max(hop, min(int(overlap_size), chunk - hop))
    if overlap >= chunk:
        overlap = max(hop, chunk // 2)
    gap = _mini_bs_gap_for_chunk(chunk)
    while chunk <= 2 * gap:
        gap = max(hop, gap // 2)
    return chunk, overlap, gap


def _mini_bs_stft_window_is_valid(model: Any) -> bool:
    try:
        import torch

        cur = getattr(model, "stft_window", None)
        if cur is None or int(cur.shape[-1]) <= 0:
            return False
        win = _mini_bs_stft_win_length(model)
        ref = torch.hann_window(win, device=cur.device, dtype=cur.dtype)
        if int(cur.shape[-1]) != win:
            return False
        return float((cur - ref).abs().max()) <= 1e-3 and float(cur.max()) >= 0.5
    except Exception:
        return False


def _mini_bs_ensure_stft_window(model: Any) -> None:
    """``stft_window`` is ``persistent=False`` on Hub models — TF 5.x may leave it uninitialized."""
    if _mini_bs_stft_window_is_valid(model):
        return
    try:
        import torch

        win = _mini_bs_stft_win_length(model)
        try:
            device = next(model.parameters()).device
        except StopIteration:
            cur = getattr(model, "stft_window", None)
            device = cur.device if cur is not None else torch.device("cpu")
        model.register_buffer(
            "stft_window",
            torch.hann_window(win, device=device),
            persistent=False,
        )
        _log.info("mini-bs: reinitialized HiDolen stft_window (hann %s)", win)
    except Exception as err:
        _log.debug("mini-bs stft_window reinit skipped: %s", err)


def _mini_bs_apply_cuda_half_weights(model: Any, torch_dev: str) -> bool:
    if not str(torch_dev).startswith("cuda"):
        return False
    if not _mini_bs_fp16_enabled():
        return False
    _mini_bs_ensure_pretrained_compat(model)
    try:
        import torch

        if not hasattr(model, "half"):
            return False

        def _half() -> None:
            model.half()

        try:
            _half()
        except AttributeError as err:
            if "all_tied_weights_keys" not in str(err):
                raise
            _mini_bs_ensure_pretrained_compat(model)
            _half()
        _log.info("mini-bs RoFormer weights set to fp16 on %s", torch_dev)
        return True
    except Exception as err:
        _log.debug("mini-bs fp16 weights skipped: %s", err)
    return False


def _mini_bs_call_separate(
    model: Any,
    wav_t: Any,
    *,
    batch_size: int,
    chunk_size: int | None = None,
    overlap_size: int | None = None,
) -> Any:
    kwargs: dict[str, Any] = {"batch_size": batch_size, "verbose": False}
    chunk_size, overlap_size, gap_size = _mini_bs_clamp_separate_triple(
        model, chunk_size=chunk_size, overlap_size=overlap_size
    )
    if chunk_size is not None:
        kwargs["chunk_size"] = chunk_size
    if overlap_size is not None:
        kwargs["overlap_size"] = overlap_size
    if gap_size is not None:
        kwargs["gap_size"] = gap_size
    wav_t = _mini_bs_wav_for_model(wav_t, model)

    def _run(**kw: Any) -> Any:
        use_autocast = _mini_bs_fp16_enabled() and _mini_bs_model_on_cuda(model)
        if use_autocast:
            import torch

            with torch.inference_mode(), torch.autocast(device_type="cuda", dtype=torch.float16):
                return model.separate(wav_t, **kw)
        return model.separate(wav_t, **kw)

    try:
        return _run(**kwargs)
    except TypeError:
        if chunk_size is not None or overlap_size is not None:
            return _run(batch_size=batch_size, verbose=False)
        return _run()


def _mini_bs_wave_tile_slices(total_samples: int, tile_sec: float, *, overlap_sec: float = 2.0) -> list[tuple[int, int]]:
    tile = max(_MINI_BS_SR, int(tile_sec * _MINI_BS_SR))
    overlap = max(0, min(tile // 4, int(overlap_sec * _MINI_BS_SR)))
    if total_samples <= tile:
        return [(0, total_samples)]
    spans: list[tuple[int, int]] = []
    start = 0
    while start < total_samples:
        end = min(total_samples, start + tile)
        spans.append((start, end))
        if end >= total_samples:
            break
        start = max(0, end - overlap)
        if start + _MINI_BS_SR >= total_samples:
            break
    return spans


def _mini_bs_stitch_tiled_results(parts: list[Any]) -> Any:
    import torch

    if len(parts) == 1:
        return parts[0]
    stitched = parts[0].clone()
    # Hard concat along time; overlap regions are short (≈2s) and OLA merge happens upstream.
    for extra in parts[1:]:
        if extra.shape != stitched.shape[:-1] + (extra.shape[-1],):
            raise RuntimeError("Mini-BS tile stitch shape mismatch")
        stitched = torch.cat([stitched, extra[..., extra.shape[-1] // 2 :]], dim=-1)
    return stitched


def _mini_bs_env_gpu_tile_sec() -> float | None:
    env = str(os.environ.get("TRANSUB_MINI_BS_GPU_TILE_SEC") or "").strip()
    if not env:
        return None
    try:
        return max(30.0, float(env))
    except (TypeError, ValueError):
        return None


def _mini_bs_auto_gpu_tile_sec(time_len: int, hub_id: str | None = None) -> float | None:
    """Pick a default CUDA time tile before any OOM retry (HiDolen STFT needs GPU tensors)."""
    dur_sec = float(time_len) / float(_MINI_BS_SR)
    dur_min = dur_sec / 60.0
    override = _mini_bs_env_gpu_tile_sec()
    if override is not None:
        return override if dur_sec > override else None
    if dur_min <= 2.0:
        return None
    if _mini_bs_is_low_vram_gpu():
        if _mini_bs_is_compact_hub(hub_id):
            return min(30.0, max(12.0, dur_sec / 36.0))
        # ≤11 GiB: first CUDA pass uses 60–90s tiles only (not 2+ min).
        return min(90.0, max(60.0, dur_sec / 12.0))
    if dur_min <= 10.0:
        return None
    return min(8 * 60.0, max(2 * 60.0, dur_min * 60.0 / 4.0))


def _mini_bs_infer_chunk_sizes(base_chunk: int, model: Any | None = None) -> tuple[int, int]:
    floor = _mini_bs_safe_chunk_floor(model) if model is not None else _MINI_BS_SR * 4
    half = max(floor, base_chunk // 2)
    quarter = max(floor, base_chunk // 4)
    return half, quarter


def _mini_bs_build_cuda_oom_tries(
    time_len: int, base_chunk: int, hub_id: str | None = None
) -> list[dict[str, Any]]:
    """Ordered infer attempts: conservative tiles first on 10–11 GiB cards."""
    low = _mini_bs_is_low_vram_gpu()
    compact = _mini_bs_is_compact_hub(hub_id)
    default_tile = _mini_bs_auto_gpu_tile_sec(time_len, hub_id)
    half_chunk, quarter_chunk = _mini_bs_infer_chunk_sizes(base_chunk, model=None)
    overlap_half = max(_MINI_BS_STFT_HOP_DEFAULT * 2, half_chunk // 4)
    overlap_quarter = max(_MINI_BS_STFT_HOP_DEFAULT, quarter_chunk // 4)
    tries: list[dict[str, Any]] = []

    def _add(
        *,
        batch_size: int,
        chunk_size: int | None = None,
        overlap_size: int | None = None,
        tile_sec: float | None = None,
    ) -> None:
        tries.append(
            {
                "batch_size": batch_size,
                "chunk_size": chunk_size,
                "overlap_size": overlap_size,
                "tile_sec": tile_sec,
            }
        )

    if low:
        if compact:
            first_tile = float(default_tile) if default_tile is not None else 20.0
            first_tile = min(30.0, max(10.0, first_tile))
            ladder = _MINI_BS_GPU_TILE_SEC_LADDER_LOW_COMPACT
        else:
            first_tile = float(default_tile) if default_tile is not None else 75.0
            first_tile = min(90.0, max(60.0, first_tile))
            ladder = _MINI_BS_GPU_TILE_SEC_LADDER_LOW
        # Tile-only first: large wave_chunk + wide tiles OOM on 10 GiB before inner shrink helps.
        _add(batch_size=1, tile_sec=first_tile)
        seen_tiles = {first_tile}
        for tile in ladder:
            t = float(tile)
            if t in seen_tiles:
                continue
            seen_tiles.add(t)
            _add(batch_size=1, tile_sec=t)
        _add(
            batch_size=1,
            chunk_size=quarter_chunk,
            overlap_size=overlap_quarter,
            tile_sec=min(60.0, first_tile),
        )
    else:
        _add(batch_size=2)
        _add(batch_size=1)
        _add(batch_size=1, chunk_size=half_chunk, overlap_size=overlap_half)
        if default_tile is not None:
            _add(batch_size=1, tile_sec=float(default_tile))
        for tile in _MINI_BS_GPU_TILE_SEC_LADDER_HIGH:
            _add(batch_size=1, tile_sec=float(tile))
    return tries


def _mini_bs_separate_on_device(
    model: Any,
    wav_cpu: Any,
    torch_dev: str,
    *,
    batch_size: int,
    chunk_size: int | None = None,
    overlap_size: int | None = None,
    tile_sec: float | None = None,
) -> Any:
    import torch

    wav_cpu = wav_cpu.detach().cpu() if hasattr(wav_cpu, "detach") else wav_cpu
    time_len = int(wav_cpu.shape[-1])
    use_cuda = str(torch_dev).startswith("cuda")
    effective_tile = tile_sec
    if effective_tile is None and use_cuda:
        effective_tile = _mini_bs_auto_gpu_tile_sec(time_len, getattr(model, "_transub_mini_bs_hub", None))
    if effective_tile is not None and effective_tile > 0:
        slices = _mini_bs_wave_tile_slices(time_len, float(effective_tile))
        if len(slices) >= 1:
            outputs: list[Any] = []
            min_tile = max(_mini_bs_safe_chunk_floor(model), _MINI_BS_SR)
            for start, end in slices:
                slice_cpu = wav_cpu[..., start:end].contiguous()
                slice_len = int(slice_cpu.shape[-1])
                if slice_len < min_tile:
                    pad = min_tile - slice_len
                    slice_cpu = torch.nn.functional.pad(slice_cpu, (0, pad))
                slice_t = slice_cpu.to(torch_dev) if use_cuda else slice_cpu
                try:
                    part = _mini_bs_call_separate(
                        model,
                        slice_t,
                        batch_size=batch_size,
                        chunk_size=chunk_size,
                        overlap_size=overlap_size if overlap_size is not None else (
                            (chunk_size // 2) if chunk_size else None
                        ),
                    )
                    if slice_len < min_tile and hasattr(part, "shape"):
                        part = part[..., :slice_len]
                    outputs.append(part)
                finally:
                    try:
                        del slice_t
                    except Exception:
                        pass
                    if use_cuda:
                        _torch_cuda_gc()
            if len(slices) >= 2:
                return _mini_bs_stitch_tiled_results(outputs)
            return outputs[0]

    wav_dev = wav_cpu.to(torch_dev)
    try:
        return _mini_bs_call_separate(
            model,
            wav_dev,
            batch_size=batch_size,
            chunk_size=chunk_size,
            overlap_size=overlap_size if overlap_size is not None else (
                (chunk_size // 2) if chunk_size else None
            ),
        )
    finally:
        try:
            del wav_dev
        except Exception:
            pass
        if use_cuda:
            _torch_cuda_gc()


def _mini_bs_format_tile_retry_detail(tile_sec: float) -> str:
    sec = int(round(float(tile_sec)))
    if sec >= 120:
        return f"约 {max(1, sec // 60)} 分"
    return f"约 {sec} 秒"


def _mini_bs_infer_with_oom_ladder(
    model: Any,
    wav_cpu: Any,
    *,
    hub_id: str,
    torch_dev: str,
    on_progress: ProgressCb | None,
    get_model: Callable[[str], Any],
) -> tuple[Any, str, Any]:
    """Run separate(); on CUDA OOM shrink batch / windows / tiles before CPU fallback."""
    import torch

    label = "CUDA" if str(torch_dev).startswith("cuda") else "CPU"
    time_len = int(wav_cpu.shape[-1]) if hasattr(wav_cpu, "shape") else 0
    base_chunk = _mini_bs_default_wave_chunk(model)
    tries: list[dict[str, Any]] = []
    if str(torch_dev).startswith("cuda"):
        tries = _mini_bs_build_cuda_oom_tries(time_len, base_chunk, hub_id)
    else:
        tries.append({"batch_size": 1, "chunk_size": None, "overlap_size": None, "tile_sec": None})

    last_err: BaseException | None = None
    for attempt, opts in enumerate(tries):
        if attempt and str(torch_dev).startswith("cuda"):
            _torch_cuda_gc()
        if str(torch_dev).startswith("cuda"):
            _mini_bs_log_vram(f"attempt {attempt + 1}/{len(tries)}")
        try:
            with torch.inference_mode():
                return (
                    _mini_bs_separate_on_device(
                        model,
                        wav_cpu,
                        torch_dev,
                        batch_size=int(opts["batch_size"]),
                        chunk_size=opts.get("chunk_size"),
                        overlap_size=opts.get("overlap_size"),
                        tile_sec=opts.get("tile_sec"),
                    ),
                    label,
                    model,
                )
        except RuntimeError as err:
            last_err = err
            if not str(torch_dev).startswith("cuda") or not _is_cuda_oom(err):
                raise
            _log.warning(
                "mini-bs CUDA OOM (attempt %s/%s) batch=%s chunk=%s tile=%s | %s: %s",
                attempt + 1,
                len(tries),
                opts.get("batch_size"),
                opts.get("chunk_size"),
                opts.get("tile_sec"),
                _mini_bs_vram_snapshot(),
                err,
            )
            if on_progress and opts.get("tile_sec"):
                on_progress(
                    {
                        "stage": "separate",
                        "percent": 13,
                        "detail": (
                            "Mini-BS-RoFormer 显存不足，缩短块重试（"
                            f"{_mini_bs_format_tile_retry_detail(float(opts['tile_sec']))} · CUDA）…"
                        ),
                    }
                )
        except TypeError as err:
            last_err = err
            raise

    skip_small_hub = str(os.environ.get("TRANSUB_MINI_BS_SKIP_SMALL_HUB") or "").strip().lower() in (
        "1",
        "true",
        "yes",
    )
    cuda_dev = str(torch_dev) if str(torch_dev).startswith("cuda") else ""
    if not skip_small_hub and cuda_dev:
        small_tile = _mini_bs_aggressive_cuda_tile_sec(time_len, hub_id)
        _, quarter_chunk = _mini_bs_infer_chunk_sizes(base_chunk, model)
        overlap_quarter = max(_MINI_BS_STFT_HOP_DEFAULT, quarter_chunk // 4)
        for alt_hub in _mini_bs_smaller_hub_chain(hub_id):
            _torch_cuda_gc()
            _mini_bs_log_vram(f"smaller-hub load {alt_hub}")
            _log.warning(
                "mini-bs CUDA OOM: trying smaller Hub weights on GPU (%s, tile≈%ss)",
                alt_hub,
                int(round(small_tile)),
            )
            clear_mini_bs_session()
            try:
                small_model = _get_or_load_mini_bs_model(alt_hub, cuda_dev, on_progress=on_progress)
            except Exception as err:
                last_err = err
                _log.warning("mini-bs smaller-hub load failed (%s): %s", alt_hub, err)
                continue
            alt_label = alt_hub.rsplit("/", 1)[-1]
            if on_progress:
                on_progress(
                    {
                        "stage": "separate",
                        "percent": 13,
                        "detail": (
                            f"Mini-BS-RoFormer 显存不足，改用轻量权重（{alt_label} · CUDA）…"
                        ),
                    }
                )
            alt_tile = _mini_bs_aggressive_cuda_tile_sec(time_len, alt_hub)
            try:
                with torch.inference_mode():
                    result = _mini_bs_separate_on_device(
                        small_model,
                        wav_cpu,
                        cuda_dev,
                        batch_size=1,
                        chunk_size=quarter_chunk,
                        overlap_size=overlap_quarter,
                        tile_sec=alt_tile,
                    )
                return result, f"CUDA({alt_hub.split('/')[-1]})", small_model
            except RuntimeError as err:
                last_err = err
                if not _is_cuda_oom(err):
                    raise
                _log.warning(
                    "mini-bs smaller-hub CUDA OOM (%s) | %s: %s",
                    alt_hub,
                    _mini_bs_vram_snapshot(),
                    err,
                )

        # Last CUDA pass: same weights, smallest tiles (30–45s) before any CPU.
        if model is not None:
            _torch_cuda_gc()
            micro_tile = _mini_bs_aggressive_cuda_tile_sec(time_len, hub_id)
            _log.warning(
                "mini-bs final CUDA micro-tile retry (tile≈%ss) before CPU",
                int(round(micro_tile)),
            )
            try:
                with torch.inference_mode():
                    result = _mini_bs_separate_on_device(
                        model,
                        wav_cpu,
                        cuda_dev,
                        batch_size=1,
                        chunk_size=quarter_chunk,
                        overlap_size=overlap_quarter,
                        tile_sec=micro_tile,
                    )
                return result, "CUDA(micro-tile)", model
            except RuntimeError as err:
                last_err = err
                if not _is_cuda_oom(err):
                    raise
                _log.warning("mini-bs micro-tile CUDA OOM | %s: %s", _mini_bs_vram_snapshot(), err)

    if not _mini_bs_allow_cpu_oom_fallback():
        raise RuntimeError(
            "Mini-BS-RoFormer 在 11GiB 级显卡上 GPU 分块与轻量模型重试均已用尽；"
            "已跳过整段 CPU 回退（可用 TRANSUB_MINI_BS_ALLOW_CPU_FALLBACK=1 强制开启）。"
        ) from last_err

    # Final resort: tiled CPU only — never load the full mix tensor on CPU infer.
    _log.warning("mini-bs CUDA OOM exhausted GPU retries, falling back to tiled CPU: %s", last_err)
    torch_dev = "cpu"
    label = "CPU(OOM-fallback)"
    model = get_model("cpu")
    wav_cpu = wav_cpu.detach().cpu() if hasattr(wav_cpu, "detach") else wav_cpu
    cpu_tile = _mini_bs_cpu_fallback_tile_sec(time_len)
    _, quarter_chunk = _mini_bs_infer_chunk_sizes(base_chunk, model)
    overlap_quarter = max(_MINI_BS_STFT_HOP_DEFAULT, quarter_chunk // 4)
    if on_progress:
        on_progress(
            {
                "stage": "separate",
                "percent": 13,
                "detail": (
                    f"Mini-BS-RoFormer 分离中（{label}，"
                    f"{_mini_bs_format_tile_retry_detail(cpu_tile)}）…"
                ),
            }
        )
    with torch.inference_mode():
        result = _mini_bs_separate_on_device(
            model,
            wav_cpu,
            torch_dev,
            batch_size=1,
            chunk_size=quarter_chunk,
            overlap_size=overlap_quarter,
            tile_sec=cpu_tile,
        )
    return result, label, model


def _mel_band_http_get_resilient(url: str, output_path: str, *, action: str) -> None:
    import random
    import time

    import requests

    from .hf_hub_resilience import is_transient_hub_error

    candidates = [url]
    if "raw.githubusercontent.com/" in url:
        # application_data / UVR configs: jsDelivr is often reachable when raw GitHub resets.
        rest = url.split("raw.githubusercontent.com/", 1)[1]
        parts = rest.split("/", 3)
        if len(parts) == 4:
            org, repo, branch, relpath = parts
            candidates.append(f"https://cdn.jsdelivr.net/gh/{org}/{repo}@{branch}/{relpath}")
    if "github.com" in url or "raw.githubusercontent.com" in url:
        candidates.extend(
            (
                f"https://ghproxy.net/{url}",
                f"https://mirror.ghproxy.com/{url}",
            )
        )
    last_exc: BaseException | None = None
    for fetch_url in candidates:
        for attempt in range(6):
            try:
                is_mirror = "ghproxy" in fetch_url
                timeout = (20, 300) if fetch_url == url else ((15, 90) if is_mirror else (30, 180))
                resp = requests.get(fetch_url, stream=True, timeout=timeout)
                if resp.status_code != 200:
                    raise RuntimeError(f"HTTP {resp.status_code} for {fetch_url}")
                Path(output_path).parent.mkdir(parents=True, exist_ok=True)
                with open(output_path, "wb") as handle:
                    for chunk in resp.iter_content(chunk_size=8192):
                        if chunk:
                            handle.write(chunk)
                return
            except Exception as exc:
                last_exc = exc
                if not is_transient_hub_error(exc):
                    break
                delay = min(30.0, 2.0 * (2**attempt)) * (0.85 + random.random() * 0.3)
                _log.warning(
                    "%s failed (attempt %s/6 url=%s): %s; retry in %.1fs",
                    action,
                    attempt + 1,
                    fetch_url,
                    exc,
                    delay,
                )
                time.sleep(delay)
    if last_exc is None:
        raise RuntimeError(f"{action}: download failed")
    raise last_exc


def _mel_band_patch_separator_downloads(sep: Any) -> None:
    """Retry GitHub / CDN fetches (audio-separator uses bare ``requests.get``)."""
    orig = sep.download_file_if_not_exists

    def _resilient(url: str, output_path: str) -> None:
        if os.path.isfile(output_path) and os.path.getsize(output_path) > 64:
            return
        name = Path(output_path).name or "file"
        fetch_url = url
        # audio-separator still points MDXC yaml at UVR model_repo (404); ep_3005 config is on application_data.
        if name == MEL_BAND_MODEL_YAML and "vocals_mel_band_roformer" in name:
            fetch_url = MEL_BAND_YAML_URL
        _mel_band_http_get_resilient(fetch_url, output_path, action=f"mel-band {name}")
        if not os.path.isfile(output_path):
            orig(url, output_path)

    sep.download_file_if_not_exists = _resilient  # type: ignore[method-assign]


def _mel_band_seed_cache_files(model_dir: Path) -> None:
    """Best-effort cache for audio-separator metadata (GitHub raw is flaky in CN)."""
    model_dir.mkdir(parents=True, exist_ok=True)
    seeds = {
        "download_checks.json": (
            "https://raw.githubusercontent.com/TRvlvr/application_data/main/filelists/download_checks.json"
        ),
        MEL_BAND_MODEL_YAML: MEL_BAND_YAML_URL,
        MEL_BAND_MODEL_FILENAME: MEL_BAND_CKPT_URL,
    }
    for name, url in seeds.items():
        dest = model_dir / name
        min_bytes = 1_000_000 if name.endswith(".ckpt") else 1000
        if dest.is_file() and dest.stat().st_size > min_bytes:
            continue
        try:
            _mel_band_http_get_resilient(str(url), str(dest), action=f"mel-band seed {name}")
        except Exception as err:
            _log.warning("mel-band seed %s skipped: %s", name, err)


def _mel_band_model_cache_dir() -> Path:
    """Stable cache so long-media chunks do not re-download the ckpt per chunk."""
    env = str(os.environ.get("TRANSUB_MEL_BAND_MODEL_DIR") or "").strip()
    if env:
        p = Path(env)
        p.mkdir(parents=True, exist_ok=True)
        return p
    try:
        from ..paths import get_models_root

        root = Path(get_models_root()) / "mel-band-roformer"
        root.mkdir(parents=True, exist_ok=True)
        return root
    except Exception:
        fallback = Path.home() / ".cache" / "transub" / "mel-band-roformer"
        fallback.mkdir(parents=True, exist_ok=True)
        return fallback


def clear_mini_bs_session() -> None:
    """Drop cached Mini-BS weights (call after separate_vocals / release-gpu)."""
    import gc

    with _mini_bs_lock:
        model = _mini_bs_session.get("model")
        _mini_bs_session["model"] = None
        _mini_bs_session["hub_id"] = ""
        _mini_bs_session["device"] = ""
    if model is not None:
        try:
            del model
        except Exception:
            pass
    try:
        gc.collect()
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass


def _get_or_load_mini_bs_model(hub_id: str, torch_dev: str, *, on_progress: ProgressCb | None):
    import torch
    from transformers import AutoModel

    from .hf_hub_resilience import resilient_from_pretrained

    with _mini_bs_lock:
        cached = _mini_bs_session.get("model")
        if (
            cached is not None
            and _mini_bs_session.get("hub_id") == hub_id
            and _mini_bs_session.get("device") == torch_dev
        ):
            return cached
        # Hub / device changed — drop previous.
        prev = _mini_bs_session.get("model")
        _mini_bs_session["model"] = None
        _mini_bs_session["hub_id"] = ""
        _mini_bs_session["device"] = ""
    if prev is not None:
        try:
            del prev
        except Exception:
            pass
        try:
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            pass

    if on_progress:
        on_progress({"stage": "separate", "percent": 12, "detail": f"Mini-BS-RoFormer 加载中（{hub_id}）…"})
    _mini_bs_patch_hub_remote_classes(hub_id)
    model = resilient_from_pretrained(AutoModel.from_pretrained, hub_id, trust_remote_code=True)
    _mini_bs_ensure_pretrained_compat(model)
    try:
        model._transub_mini_bs_hub = hub_id  # type: ignore[attr-defined]
    except Exception:
        pass
    model.to(torch_dev)
    _mini_bs_apply_cuda_half_weights(model, torch_dev)
    model.eval()
    with _mini_bs_lock:
        _mini_bs_session["model"] = model
        _mini_bs_session["hub_id"] = hub_id
        _mini_bs_session["device"] = torch_dev
    return model


def run_mel_band_roformer(
    input_wav: str,
    *,
    out_dir: Path,
    device: str = "auto",
    on_progress: ProgressCb | None = None,
    should_cancel: Callable[[], bool] | None = None,
) -> Path:
    """Run Mel-Band RoFormer via audio-separator; return vocals WAV path (44.1k)."""
    if not mel_band_available():
        raise RuntimeError(
            "Mel-Band-RoFormer 需要 audio-separator。请在模型库下载「Mel-Band-RoFormer」，"
            "或 pip install audio-separator"
        )
    if should_cancel and should_cancel():
        raise RuntimeError("cancelled")

    from audio_separator.separator import Separator

    try:
        from ..ffmpeg_util import ensure_ffmpeg_on_path
    except Exception:
        ensure_ffmpeg_on_path = None  # type: ignore[assignment]
    if callable(ensure_ffmpeg_on_path):
        ff = ensure_ffmpeg_on_path()
        if not ff:
            raise RuntimeError(
                "Mel-Band-RoFormer 需要 ffmpeg。请确认应用目录 _internal/bin/ffmpeg 可用，"
                "或设置环境变量 FFMPEG_BINARY。"
            )

    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    torch_dev, label = _resolve_torch_device(device)
    use_cuda = str(torch_dev).startswith("cuda")
    if on_progress:
        on_progress({"stage": "separate", "percent": 12, "detail": f"Mel-Band-RoFormer 加载中（{label}）…"})

    model_dir = _mel_band_model_cache_dir()
    _mel_band_seed_cache_files(model_dir)
    sep = Separator(
        model_file_dir=str(model_dir),
        output_dir=str(out_dir / "stems"),
        output_format="wav",
        normalization_threshold=0.9,
        output_single_stem="Vocals",
        use_autocast=use_cuda,
    )
    _mel_band_patch_separator_downloads(sep)
    if use_cuda:
        os.environ.setdefault("CUDA_VISIBLE_DEVICES", os.environ.get("CUDA_VISIBLE_DEVICES", "0"))
    last_load_err: BaseException | None = None
    for attempt in range(4):
        try:
            sep.load_model(model_filename=MEL_BAND_MODEL_FILENAME)
            break
        except Exception as exc:
            last_load_err = exc
            from .hf_hub_resilience import is_transient_hub_error

            if attempt >= 3 or not is_transient_hub_error(exc):
                raise
            _log.warning("mel-band load_model attempt %s failed: %s", attempt + 1, exc)
    else:
        if last_load_err is not None:
            raise last_load_err
    if should_cancel and should_cancel():
        raise RuntimeError("cancelled")
    if on_progress:
        on_progress({"stage": "separate", "percent": 13, "detail": f"Mel-Band-RoFormer 分离中（{label}）…"})
    outputs = sep.separate(str(input_wav))
    # separate returns list of output filenames (relative or absolute)
    paths: list[Path] = []
    for item in (outputs or []):
        p = Path(str(item))
        if not p.is_file():
            cand = out_dir / "stems" / p.name
            if cand.is_file():
                p = cand
        if p.is_file():
            paths.append(p)
    if not paths:
        raise RuntimeError("Mel-Band-RoFormer 未写出人声轨")
    # Prefer filename containing vocals
    vocals = next((p for p in paths if "vocal" in p.name.lower()), paths[0])
    out_path = out_dir / "vocals_mel_band.wav"
    if vocals.resolve() != out_path.resolve():
        try:
            import shutil

            shutil.copy2(vocals, out_path)
        except Exception:
            out_path = vocals
    if not out_path.is_file() or out_path.stat().st_size < 64:
        raise RuntimeError("Mel-Band-RoFormer 未写出人声轨")
    _log.info("mel-band-roformer vocals: %s", out_path)
    try:
        del sep
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass
    return out_path


def run_mini_bs_roformer(
    input_wav: str,
    *,
    out_dir: Path,
    device: str = "auto",
    on_progress: ProgressCb | None = None,
    should_cancel: Callable[[], bool] | None = None,
    model_id: str | None = None,
    keep_model: bool = False,
) -> Path:
    """Run HiDolen Mini-BS-RoFormer; return vocals WAV path (44.1k).

    When ``keep_model=True`` (long-media chunk loop), the Hub weights stay cached
    for the next chunk. Caller must ``clear_mini_bs_session()`` when done.
    """
    if not mini_bs_available():
        raise RuntimeError(
            "Mini-BS-RoFormer 需要 transformers / librosa / soundfile / einops。"
            "请在模型库下载「Mini-BS-RoFormer」。"
        )
    if should_cancel and should_cancel():
        raise RuntimeError("cancelled")

    import librosa
    import numpy as np
    import soundfile as sf
    import torch

    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    torch_dev, label = _resolve_torch_device(device)
    hub_id, downgraded = resolve_mini_bs_hub_id_for_job(model_id)
    if downgraded:
        short = hub_id.rsplit("/", 1)[-1]
        _log.warning(
            "mini-bs low VRAM: start with lighter Hub weights (%s) instead of V2.x",
            short,
        )
        if on_progress:
            on_progress(
                {
                    "stage": "separate",
                    "percent": 11,
                    "detail": f"Mini-BS-RoFormer 显存不足，改用 {short}（CUDA）…",
                }
            )
    if str(torch_dev).startswith("cuda"):
        _mini_bs_vram_prepare()

    def _load_for(dev: str):
        return _get_or_load_mini_bs_model(hub_id, dev, on_progress=on_progress)

    model = _load_for(torch_dev)

    if should_cancel and should_cancel():
        raise RuntimeError("cancelled")

    waveform, sr = librosa.load(str(input_wav), sr=44100, mono=False)
    if waveform.ndim == 1:
        waveform = np.stack([waveform, waveform], axis=0)
    # Host-resident mix: avoids pinning a full outer chunk on VRAM before windowed infer.
    wav_t = torch.tensor(waveform, dtype=torch.float32)

    if on_progress:
        on_progress({"stage": "separate", "percent": 13, "detail": f"Mini-BS-RoFormer 分离中（{label}）…"})

    result, label, model = _mini_bs_infer_with_oom_ladder(
        model,
        wav_t,
        hub_id=hub_id,
        torch_dev=torch_dev,
        on_progress=on_progress,
        get_model=_load_for,
    )

    if not hasattr(result, "shape"):
        raise RuntimeError("Mini-BS-RoFormer 返回异常")
    if result.shape[0] < 4:
        raise RuntimeError(f"Mini-BS-RoFormer stem 数不足: {tuple(result.shape)}")
    vocals = result[3].detach().float().cpu().numpy()
    if vocals.ndim == 2 and vocals.shape[0] in (1, 2) and vocals.shape[0] < vocals.shape[1]:
        vocals_out = vocals.T
    else:
        vocals_out = vocals if vocals.ndim == 2 else vocals.reshape(-1, 1)

    out_path = out_dir / "vocals_mini_bs.wav"
    sf.write(str(out_path), vocals_out, 44100)
    if not out_path.is_file() or out_path.stat().st_size < 64:
        raise RuntimeError("Mini-BS-RoFormer 未写出人声轨")
    _log.info("mini-bs-roformer vocals: %s hub=%s", out_path, hub_id)

    try:
        del result, wav_t
        if not keep_model:
            clear_mini_bs_session()
        elif torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass
    return out_path


def run_separator_file(
    backend: str,
    input_wav: str,
    *,
    out_dir: Path,
    device: str = "auto",
    on_progress: ProgressCb | None = None,
    should_cancel: Callable[[], bool] | None = None,
    model_id: str | None = None,
    keep_model: bool = False,
) -> Path:
    b = normalize_separator_backend(backend)
    if b == BACKEND_MEL_BAND:
        return run_mel_band_roformer(
            input_wav,
            out_dir=out_dir,
            device=device,
            on_progress=on_progress,
            should_cancel=should_cancel,
        )
    if b == BACKEND_MINI_BS:
        _log.warning(
            "Mini-BS-RoFormer separator requested but is retired; use Demucs via normalize_separator_backend"
        )
        raise RuntimeError("Mini-BS-RoFormer is no longer supported; use demucs or mel-band-roformer")
    raise RuntimeError(f"unknown separator backend for file runner: {b}")
