# -*- coding: utf-8 -*-
"""Resilient Hugging Face Hub access (mirror 503/5xx → backoff → official fallback).

Used by vocal separators and other engine paths that pull Transformers / Hub
weights while ``HF_ENDPOINT`` may point at a domestic mirror.
"""
from __future__ import annotations

import logging
import os
import random
import time
from contextlib import contextmanager
from typing import Any, Callable, Iterator, TypeVar

_log = logging.getLogger("transub_engine.audio.hf_hub")

OFFICIAL_HF_ENDPOINT = "https://huggingface.co"
DEFAULT_MAX_ATTEMPTS_PER_ENDPOINT = 4
DEFAULT_BASE_DELAY_S = 2.0
DEFAULT_MAX_DELAY_S = 30.0

T = TypeVar("T")


def _normalize_endpoint(raw: str | None) -> str:
    return str(raw or "").strip().rstrip("/")


def configured_mirror_endpoint() -> str:
    return _normalize_endpoint(
        os.environ.get("HF_ENDPOINT") or os.environ.get("HUGGINGFACE_HUB_ENDPOINT") or ""
    )


def iter_hub_endpoints() -> Iterator[str]:
    """Mirror first (when set and not official), then ``huggingface.co``."""
    mirror = configured_mirror_endpoint()
    if mirror and mirror.lower() != OFFICIAL_HF_ENDPOINT.lower():
        yield mirror
    yield OFFICIAL_HF_ENDPOINT


def _sync_hf_constants(endpoint: str) -> None:
    try:
        import huggingface_hub.constants as hf_c

        ep = _normalize_endpoint(endpoint) or OFFICIAL_HF_ENDPOINT
        hf_c.ENDPOINT = ep
        hf_c.HUGGINGFACE_CO_URL_TEMPLATE = ep.rstrip("/") + "/{repo_id}/resolve/{revision}/{filename}"
    except Exception:
        pass


@contextmanager
def hub_endpoint_context(endpoint: str):
    key = "HF_ENDPOINT"
    old = os.environ.get(key)
    ep = _normalize_endpoint(endpoint)
    if ep:
        os.environ[key] = ep
    else:
        os.environ.pop(key, None)
    try:
        _sync_hf_constants(ep or OFFICIAL_HF_ENDPOINT)
        yield
    finally:
        if old is None:
            os.environ.pop(key, None)
        else:
            os.environ[key] = old
        _sync_hf_constants(_normalize_endpoint(os.environ.get(key) or OFFICIAL_HF_ENDPOINT))


def is_transient_hub_error(exc: BaseException) -> bool:
    msg = str(exc).lower()
    if any(tok in msg for tok in ("503", "502", "504", "500", "429")):
        return True
    if "service unavailable" in msg or "too many requests" in msg:
        return True
    if "connection" in msg and any(tok in msg for tok in ("reset", "timeout", "error", "refused")):
        return True
    if "timed out" in msg or "timeout" in exc.__class__.__name__.lower():
        return True
    try:
        import httpx

        if isinstance(exc, (httpx.TimeoutException, httpx.NetworkError)):
            return True
    except Exception:
        pass
    try:
        from huggingface_hub.errors import HfHubHTTPError

        if isinstance(exc, HfHubHTTPError):
            resp = getattr(exc, "response", None)
            sc = getattr(resp, "status_code", None)
            if sc is not None and (sc >= 500 or sc == 429):
                return True
    except Exception:
        pass
    return False


def _backoff_delay(attempt: int, base: float, cap: float) -> float:
    delay = min(cap, base * (2**attempt))
    return delay * (0.85 + random.random() * 0.3)


def call_with_hub_resilience(
    fn: Callable[[], T],
    *,
    action: str = "hub",
    max_attempts_per_endpoint: int = DEFAULT_MAX_ATTEMPTS_PER_ENDPOINT,
) -> T:
    last_exc: BaseException | None = None
    endpoints = list(iter_hub_endpoints())
    for ep_idx, endpoint in enumerate(endpoints):
        for attempt in range(max_attempts_per_endpoint):
            with hub_endpoint_context(endpoint):
                try:
                    return fn()
                except Exception as exc:
                    last_exc = exc
                    if not is_transient_hub_error(exc):
                        raise
                    if attempt + 1 >= max_attempts_per_endpoint:
                        break
                    delay = _backoff_delay(attempt, DEFAULT_BASE_DELAY_S, DEFAULT_MAX_DELAY_S)
                    _log.warning(
                        "%s failed on %s (attempt %s/%s): %s; retry in %.1fs",
                        action,
                        endpoint,
                        attempt + 1,
                        max_attempts_per_endpoint,
                        exc,
                        delay,
                    )
                    time.sleep(delay)
        if ep_idx < len(endpoints) - 1:
            nxt = endpoints[ep_idx + 1]
            _log.warning("%s exhausted retries on %s; trying %s", action, endpoint, nxt)
    if last_exc is None:
        raise RuntimeError(f"{action}: no hub endpoints configured")
    raise last_exc


def resilient_snapshot_download(repo_id: str, **kwargs: Any) -> str:
    from huggingface_hub import snapshot_download

    def _go() -> str:
        ep = _normalize_endpoint(os.environ.get("HF_ENDPOINT") or OFFICIAL_HF_ENDPOINT)
        kw = dict(kwargs)
        kw.setdefault("endpoint", ep)
        return snapshot_download(repo_id, **kw)

    return call_with_hub_resilience(_go, action=f"snapshot_download({repo_id})")


def resilient_from_pretrained(loader: Callable[..., T], *args: Any, **kwargs: Any) -> T:
    repo = args[0] if args else kwargs.get("pretrained_model_name_or_path", "model")

    def _go() -> T:
        return loader(*args, **kwargs)

    return call_with_hub_resilience(_go, action=f"from_pretrained({repo})")