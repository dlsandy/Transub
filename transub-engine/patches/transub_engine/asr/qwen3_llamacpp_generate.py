"""Qwen3-ASR generate via llama-server (mtmd), aligned with official ASR protocol.

HF Transformers appends assistant tokens ``language <Name><asr_text>`` and does
**not** use an English "Transcribe the audio…" instruction. llama.cpp expects
the same:

1. Prefer ``POST /v1/audio/transcriptions`` (server builds the ASR chat template).
2. Chat fallback: audio (+ optional glossary) as user, assistant prefill
   ``language Japanese<asr_text>`` (optionally ``continue_final_message``).
3. Strip ``language …<asr_text>`` from the response body.

Quality knobs matched to HF ``qwen3_hf_generate``: greedy (temperature 0),
same ``max_new_tokens`` budget, language prefill + glossary/context prompt.
Long islands (>~8s) are chunked — Qwen3 audio encoder uses full attention and
degrades on long clips under mtmd.
"""

from __future__ import annotations

import base64
import logging
import os
import re
import tempfile
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Any

_log = logging.getLogger("transub_engine.asr.qwen3_llamacpp_generate")

_QWEN_SR = 16000
_DEFAULT_TIMEOUT_SEC = 180.0
# mtmd / Qwen3 audio encoder: full attention; long clips often miss speech.
_MAX_CHUNK_SEC = 7.5
_CHUNK_OVERLAP_SEC = 0.4

_ASR_TEXT_RE = re.compile(
    r"^\s*(?:language\s+[^\n<]*?)?\s*<asr_text>\s*",
    re.IGNORECASE | re.DOTALL,
)
_LANG_PREFIX_RE = re.compile(
    r"^\s*language\s+[^\n<]+(?:\n|$)",
    re.IGNORECASE,
)

# Reverse of qwen3_runtime._LANG_MAP for Whisper-compatible transcriptions API.
_NAME_TO_ISO = {
    "japanese": "ja",
    "chinese": "zh",
    "english": "en",
    "cantonese": "yue",
    "korean": "ko",
}
_ISO_TO_NAME = {
    "ja": "Japanese",
    "jp": "Japanese",
    "zh": "Chinese",
    "cn": "Chinese",
    "en": "English",
    "yue": "Cantonese",
    "cantonese": "Cantonese",
    "zh-yue": "Cantonese",
    "ko": "Korean",
}


@dataclass
class _LlamaAsrResult:
    text: str = ""
    transcription: str = ""
    language: str | None = None

    def __post_init__(self) -> None:
        if not self.transcription and self.text:
            self.transcription = self.text
        if not self.text and self.transcription:
            self.text = self.transcription


def _normalize_language_name(language: str | None) -> str | None:
    """Return Qwen display name (Japanese/…) or None for auto-detect."""
    raw = str(language or "").strip()
    if not raw or raw.lower() in ("auto", "unknown", "und"):
        return None
    key = raw.lower().replace("_", "-")
    if key in _ISO_TO_NAME:
        return _ISO_TO_NAME[key]
    if key in _NAME_TO_ISO:
        # Already a display name with odd casing
        return raw[:1].upper() + raw[1:] if raw[0].islower() else raw
    # Already a Qwen language name from _map_language
    if raw[:1].isupper() or " " in raw:
        return raw
    return raw


def _language_iso(language: str | None) -> str | None:
    name = _normalize_language_name(language)
    if not name:
        return None
    return _NAME_TO_ISO.get(name.lower())


def build_qwen_asr_assistant_prefill(language: str | None) -> str:
    """HF / official Qwen3-ASR assistant prefix (not an English instruction)."""
    name = _normalize_language_name(language)
    if name:
        return f"language {name}<asr_text>"
    return "<asr_text>"


def build_qwen_asr_user_prompt(
    language: str | None,
    *,
    context_prompt: str | None = None,
) -> str:
    """Glossary / context text for the user turn (no English 'Transcribe…').

    Kept for callers/tests; language conditioning lives in the assistant prefill
    (see ``build_qwen_asr_assistant_prefill``), matching HF.
    """
    parts: list[str] = []
    # Expose language in the returned string so smoke tests can assert alignment
    # with HF's ``language <Name><asr_text>`` protocol without implying we put
    # English instructions in the user message.
    prefill = build_qwen_asr_assistant_prefill(language)
    parts.append(prefill)
    ctx = str(context_prompt or "").strip()
    if ctx:
        parts.append(ctx)
    return "\n\n".join(parts)


def _audio_to_wav_bytes(item: Any) -> bytes:
    """Normalize path / PCM tuple → 16 kHz mono PCM16 WAV bytes."""
    if isinstance(item, (str, Path)):
        path = Path(str(item))
        return path.read_bytes()

    if isinstance(item, tuple) and len(item) >= 1:
        import numpy as np

        arr = np.asarray(item[0], dtype=np.float32).reshape(-1)
        sr = int(item[1]) if len(item) > 1 else _QWEN_SR
        if sr != _QWEN_SR and sr > 0:
            duration = arr.size / float(sr)
            new_n = max(1, int(round(duration * _QWEN_SR)))
            x_old = np.linspace(0.0, 1.0, num=arr.size, endpoint=False)
            x_new = np.linspace(0.0, 1.0, num=new_n, endpoint=False)
            arr = np.interp(x_new, x_old, arr).astype(np.float32)
            sr = _QWEN_SR
        clipped = np.clip(arr, -1.0, 1.0)
        pcm = (clipped * 32767.0).astype("<i2")
        buf = tempfile.SpooledTemporaryFile(max_size=8 * 1024 * 1024)
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(pcm.tobytes())
        buf.seek(0)
        return buf.read()

    raise TypeError(f"unsupported audio item type: {type(item)!r}")


def _wav_duration_sec(wav_bytes: bytes) -> float:
    try:
        import io

        with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
            frames = int(wf.getnframes())
            rate = int(wf.getframerate()) or _QWEN_SR
            return frames / float(rate)
    except Exception:
        return 0.0


def _pcm16_from_wav(wav_bytes: bytes) -> tuple[Any, int]:
    import io
    import numpy as np

    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        sr = int(wf.getframerate()) or _QWEN_SR
        nch = int(wf.getnchannels())
        sw = int(wf.getsampwidth())
        raw = wf.readframes(wf.getnframes())
    if sw != 2:
        raise RuntimeError(f"expected PCM16 WAV, got sampwidth={sw}")
    pcm = np.frombuffer(raw, dtype="<i2")
    if nch > 1:
        pcm = pcm.reshape(-1, nch)[:, 0].copy()
    return pcm, sr


def _wav_from_pcm16(pcm: Any, sr: int) -> bytes:
    import numpy as np

    arr = np.asarray(pcm, dtype="<i2").reshape(-1)
    buf = tempfile.SpooledTemporaryFile(max_size=8 * 1024 * 1024)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(sr) or _QWEN_SR)
        wf.writeframes(arr.tobytes())
    buf.seek(0)
    return buf.read()


def _split_wav_chunks(wav_bytes: bytes) -> list[bytes]:
    """Split long WAV into ≤_MAX_CHUNK_SEC pieces with slight overlap."""
    dur = _wav_duration_sec(wav_bytes)
    if dur <= _MAX_CHUNK_SEC + 0.25:
        return [wav_bytes]
    try:
        pcm, sr = _pcm16_from_wav(wav_bytes)
    except Exception as err:
        _log.warning("llama.cpp ASR: cannot chunk WAV (%s); sending whole clip", err)
        return [wav_bytes]

    chunk_n = max(1, int(round(_MAX_CHUNK_SEC * sr)))
    overlap_n = max(0, int(round(_CHUNK_OVERLAP_SEC * sr)))
    step = max(1, chunk_n - overlap_n)
    out: list[bytes] = []
    start = 0
    total = int(pcm.shape[0])
    while start < total:
        end = min(total, start + chunk_n)
        out.append(_wav_from_pcm16(pcm[start:end], sr))
        if end >= total:
            break
        start += step
    return out or [wav_bytes]


def _ensure_llama_server(cfg: dict[str, Any]) -> dict[str, Any]:
    """Start / reuse engine-owned llama-server when ``ensure`` payload present."""
    ensure = cfg.get("ensure")
    if not isinstance(ensure, dict):
        base = str(cfg.get("baseUrl") or cfg.get("base_url") or "").strip().rstrip("/")
        if not base:
            raise RuntimeError("qwenLlama.baseUrl or qwenLlama.ensure is required for llama.cpp ASR")
        return {
            "baseUrl": base,
            "model": str(cfg.get("model") or cfg.get("modelId") or "local").strip() or "local",
            "apiKey": str(cfg.get("apiKey") or cfg.get("api_key") or "local").strip() or "local",
        }

    from ..llama_server import MANAGER

    mgr = MANAGER
    body = dict(ensure)
    # Release engine Torch allocations before loading ASR GGUF+mmproj.
    # (Flag name is historical — it runs release_gpu_memory *before* spawn.)
    body.setdefault("afterAsr", True)
    res = mgr.ensure(body)
    if not res.get("ok"):
        raise RuntimeError(str(res.get("error") or "failed to start llama-server for Qwen3-ASR"))
    base = str(res.get("baseUrl") or "").strip().rstrip("/")
    if not base:
        port = int(res.get("port") or body.get("port") or 0)
        if port <= 0:
            raise RuntimeError("llama-server ensure returned no baseUrl/port")
        base = f"http://127.0.0.1:{port}"
    return {
        "baseUrl": base,
        "model": str(
            cfg.get("model")
            or cfg.get("modelId")
            or res.get("modelId")
            or body.get("modelId")
            or "local"
        ).strip()
        or "local",
        "apiKey": str(cfg.get("apiKey") or cfg.get("api_key") or "local").strip() or "local",
    }


def _strip_transcript(raw: str) -> str:
    """Remove ``language X<asr_text>`` / chat wrappers from model output."""
    text = str(raw or "").strip()
    if not text:
        return ""
    # Official leak: ``language English<asr_text>And so, my fellow…``
    m = _ASR_TEXT_RE.match(text)
    if m:
        text = text[m.end() :].strip()
    else:
        # Fallback: drop a leading ``language …`` line only.
        text = _LANG_PREFIX_RE.sub("", text, count=1).strip()
        if "<asr_text>" in text:
            text = text.split("<asr_text>", 1)[1].strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'“”":
        text = text[1:-1].strip()
    return text


def _looks_degenerate(text: str) -> bool:
    t = str(text or "").strip()
    if not t:
        return True
    if len(t) >= 24:
        compact = "".join(t.split())
        if len(set(compact)) <= 2 and len(compact) >= 16:
            return True
        words = t.split()
        if len(words) >= 8 and len(set(words)) == 1:
            return True
    return False


def _stitch_chunk_texts(parts: list[str]) -> str:
    """Concatenate chunk transcripts; drop exact overlap echoes at boundaries."""
    cleaned = [str(p or "").strip() for p in parts if str(p or "").strip()]
    if not cleaned:
        return ""
    out = cleaned[0]
    for nxt in cleaned[1:]:
        if not nxt:
            continue
        if nxt in out:
            continue
        # Trim shared prefix (overlap echo).
        max_k = min(len(out), len(nxt), 48)
        trim = 0
        for k in range(max_k, 3, -1):
            if out.endswith(nxt[:k]):
                trim = k
                break
        out = out + nxt[trim:]
    return out.strip()


def _transcriptions_one(
    *,
    session: dict[str, Any],
    wav_bytes: bytes,
    language: str | None,
    context_prompt: str | None,
    max_new_tokens: int,
    timeout_sec: float,
) -> str | None:
    """OpenAI-compatible transcriptions endpoint (preferred for Qwen3-ASR)."""
    import httpx

    url = f"{session['baseUrl']}/v1/audio/transcriptions"
    headers = {"Authorization": f"Bearer {session['apiKey']}"}
    iso = _language_iso(language)
    name = _normalize_language_name(language)
    data: dict[str, Any] = {
        "model": session["model"],
        "response_format": "json",
        "temperature": "0",
    }
    # Pass both ISO and display name when possible — servers differ on mapping.
    if iso:
        data["language"] = iso
    elif name:
        data["language"] = name
    ctx = str(context_prompt or "").strip()
    if ctx:
        data["prompt"] = ctx[:800]
    # Some builds honor max_tokens / max_new_tokens on this route.
    data["max_tokens"] = str(int(max_new_tokens))

    with httpx.Client(timeout=timeout_sec) as client:
        files = {"file": ("audio.wav", wav_bytes, "audio/wav")}
        try:
            resp = client.post(url, headers=headers, data=data, files=files)
        except Exception as err:  # noqa: BLE001
            _log.debug("transcriptions request failed: %s", err)
            return None
        if resp.status_code == 404:
            return None
        if resp.status_code >= 400:
            _log.debug(
                "transcriptions HTTP %s: %s",
                resp.status_code,
                (resp.text or "")[:300],
            )
            # Schema / unsupported — let chat fallback try.
            if resp.status_code in (400, 415, 422, 501):
                return None
            resp.raise_for_status()
        try:
            payload = resp.json()
        except Exception:
            return _strip_transcript(resp.text or "")
        if isinstance(payload, dict):
            text = payload.get("text")
            if text is None and isinstance(payload.get("transcription"), str):
                text = payload.get("transcription")
            return _strip_transcript(str(text or ""))
        return _strip_transcript(str(payload or ""))


def _chat_transcribe_one(
    *,
    session: dict[str, Any],
    wav_bytes: bytes,
    language: str | None,
    context_prompt: str | None,
    max_new_tokens: int,
    timeout_sec: float,
) -> str:
    """Chat-completions fallback with official assistant prefill (not English instruct)."""
    import httpx

    b64 = base64.b64encode(wav_bytes).decode("ascii")
    url = f"{session['baseUrl']}/v1/chat/completions"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {session['apiKey']}",
    }
    prefill = build_qwen_asr_assistant_prefill(language)
    ctx = str(context_prompt or "").strip()

    def _user_content(audio_part: dict[str, Any]) -> list[dict[str, Any]]:
        parts: list[dict[str, Any]] = []
        if ctx:
            # Short glossary bias only — never English "Transcribe…" instructions.
            parts.append({"type": "text", "text": ctx[:800]})
        parts.append(audio_part)
        return parts

    audio_variants = [
        {"type": "input_audio", "input_audio": {"data": b64, "format": "wav"}},
        {"type": "audio_url", "audio_url": {"url": f"data:audio/wav;base64,{b64}"}},
    ]

    base_body = {
        "model": session["model"],
        "temperature": 0,
        "top_p": 1,
        "max_tokens": int(max_new_tokens),
    }

    payloads: list[dict[str, Any]] = []
    for audio_part in audio_variants:
        # Preferred: user=audio(+ctx), assistant=prefill, continue final message.
        payloads.append(
            {
                **base_body,
                "messages": [
                    {"role": "user", "content": _user_content(audio_part)},
                    {"role": "assistant", "content": prefill},
                ],
                "continue_final_message": True,
            }
        )
        # Older servers: put prefill hint as trailing text on user (worse, but better
        # than English instructions). Prefer assistant form when accepted.
        user_with_hint = list(_user_content(audio_part))
        user_with_hint.append({"type": "text", "text": prefill})
        payloads.append(
            {
                **base_body,
                "messages": [{"role": "user", "content": user_with_hint}],
            }
        )

    last_err: BaseException | None = None
    with httpx.Client(timeout=timeout_sec) as client:
        for body in payloads:
            try:
                resp = client.post(url, headers=headers, json=body)
                if resp.status_code >= 400:
                    last_err = RuntimeError(f"HTTP {resp.status_code}: {resp.text[:400]}")
                    if resp.status_code in (400, 415, 422):
                        continue
                    resp.raise_for_status()
                data = resp.json()
                choices = data.get("choices") if isinstance(data, dict) else None
                if not isinstance(choices, list) or not choices:
                    last_err = RuntimeError("llama-server returned no choices")
                    continue
                msg = choices[0].get("message") if isinstance(choices[0], dict) else None
                content = ""
                if isinstance(msg, dict):
                    content = str(msg.get("content") or "")
                # Some servers omit the prefilled prefix; others echo it.
                text = _strip_transcript(content)
                # If continue_final_message omitted the prefix and returned raw
                # continuation, content is already transcript — strip is no-op.
                return text
            except Exception as err:  # noqa: BLE001 — try alternate payload
                last_err = err
                continue
    raise RuntimeError(f"llama.cpp Qwen3-ASR chat failed: {last_err}")


def _transcribe_wav_bytes(
    *,
    session: dict[str, Any],
    wav_bytes: bytes,
    language: str | None,
    context_prompt: str | None,
    max_new_tokens: int,
    timeout_sec: float,
) -> str:
    text = _transcriptions_one(
        session=session,
        wav_bytes=wav_bytes,
        language=language,
        context_prompt=context_prompt,
        max_new_tokens=max_new_tokens,
        timeout_sec=timeout_sec,
    )
    if text is not None:
        return text
    return _chat_transcribe_one(
        session=session,
        wav_bytes=wav_bytes,
        language=language,
        context_prompt=context_prompt,
        max_new_tokens=max_new_tokens,
        timeout_sec=timeout_sec,
    )


def generate_transcriptions_llamacpp(
    audios: list[Any],
    language: str | None,
    *,
    max_new_tokens: int = 256,
    prompt: str | None = None,
    llama_cfg: dict[str, Any] | None = None,
) -> list[Any]:
    """Serial mtmd ASR over ``audios`` (paths or PCM tuples)."""
    if not audios:
        return []
    cfg = dict(llama_cfg or {})
    timeout_sec = float(cfg.get("timeoutSec") or cfg.get("timeout_sec") or _DEFAULT_TIMEOUT_SEC)
    timeout_sec = max(30.0, min(600.0, timeout_sec))
    session = _ensure_llama_server(cfg)
    lang_name = _normalize_language_name(language)

    results: list[Any] = []
    empty_n = 0
    for item in audios:
        try:
            wav = _audio_to_wav_bytes(item)
            chunks = _split_wav_chunks(wav)
            chunk_texts: list[str] = []
            for chunk in chunks:
                text = _transcribe_wav_bytes(
                    session=session,
                    wav_bytes=chunk,
                    language=lang_name or language,
                    context_prompt=prompt,
                    max_new_tokens=int(max_new_tokens),
                    timeout_sec=timeout_sec,
                )
                if _looks_degenerate(text):
                    # One retry without glossary noise (hallucination loops).
                    text2 = _transcribe_wav_bytes(
                        session=session,
                        wav_bytes=chunk,
                        language=lang_name or language,
                        context_prompt=None,
                        max_new_tokens=max(16, min(int(max_new_tokens), 96)),
                        timeout_sec=timeout_sec,
                    )
                    text = "" if _looks_degenerate(text2) else text2
                chunk_texts.append(text)
            merged = _stitch_chunk_texts(chunk_texts)
            if not merged:
                empty_n += 1
            results.append(_LlamaAsrResult(text=merged, language=lang_name or language))
        except Exception as err:
            _log.warning("llama.cpp Qwen3-ASR item failed: %s", err)
            empty_n += 1
            results.append(_LlamaAsrResult(text="", language=lang_name or language))
    if empty_n:
        _log.warning(
            "llama.cpp Qwen3-ASR: %d/%d islands empty (漏听 risk); "
            "check /v1/audio/transcriptions + language prefill",
            empty_n,
            len(audios),
        )
    return results


def resolve_gguf_paths_from_env_or_cfg(cfg: dict[str, Any] | None) -> dict[str, str] | None:
    """Optional local path hints (desktop usually passes ensure.args instead)."""
    cfg = cfg or {}
    text = str(cfg.get("textPath") or cfg.get("modelPath") or os.environ.get("TRANSUB_QWEN_ASR_GGUF") or "").strip()
    mmproj = str(cfg.get("mmprojPath") or os.environ.get("TRANSUB_QWEN_ASR_MMPROJ") or "").strip()
    if text and mmproj and Path(text).is_file() and Path(mmproj).is_file():
        return {"textPath": text, "mmprojPath": mmproj}
    return None
