/**
 * ASR ↔ llama-server VRAM lifecycle (desktop + engine-owned LLM).
 *
 * State handoff (product semantics):
 *   idle → prepareForAsr → asr → prepareForMt(afterAsr) → llm → idle
 *
 * Soft idle keep-alive (≈5 min) alone left models hot after editor close,
 * so homepage Whisper/Qwen often OOM'd until restart.
 */

const EDITOR_OWNED_KINDS = new Set([
    'advanced_reconstruct',
    'advanced_film_reconstruct',
    'advanced_smart_translate',
    'advanced_semantic_review',
    'advanced_batch_reconstruct',
    'sakura_translate',
    'managed_llm_perf',
]);

function stopLocalLlmQuiet() {
    try {
        const res = require('./advanced-llama-server').stopLlamaServer();
        return { ok: true, stopped: !!res?.stopped };
    } catch (_) {
        return { ok: true, stopped: false };
    }
}

async function stopLocalLlmQuietAsync() {
    try {
        const llama = require('./advanced-llama-server');
        const stop = typeof llama.stopLlamaServerAsync === 'function'
            ? llama.stopLlamaServerAsync
            : llama.stopLlamaServer;
        const res = await stop();
        return { ok: true, stopped: !!res?.stopped };
    } catch (_) {
        return { ok: true, stopped: false };
    }
}

/**
 * Last subtitle editor closed: free idle llama, or cancel editor-owned LLM jobs.
 * Do not kill llama while homepage engine/TWAI (or nested external MT) holds the lock.
 * Uses local lock snapshot only — never spawnSync-probes the engine (editor-close path).
 * @returns {{ ok: true, action: 'idle'|'cancelled'|'skipped', kind?: string }}
 */
function reclaimLocalLlmWhenEditorsGone() {
    let kind = '';
    try {
        const lock = require('./compute-task-lock');
        const status = typeof lock.getLocalStatus === 'function'
            ? lock.getLocalStatus()
            : lock.getStatus();
        if (status?.busy) {
            kind = String(status.kind || '').trim();
            if (EDITOR_OWNED_KINDS.has(kind)) {
                try {
                    require('./advanced-bridge').cancelContextReconstruct();
                } catch (_) { /* ignore */ }
                try {
                    require('./sakura-translate').cancelSakuraTranslate();
                } catch (_) { /* ignore */ }
                stopLocalLlmQuiet();
                return { ok: true, action: 'cancelled', kind };
            }
            // engine_batch / engine_range / twai_* may still need llama for external MT
            return { ok: true, action: 'skipped', kind };
        }
    } catch (_) { /* ignore */ }

    stopLocalLlmQuiet();
    return { ok: true, action: 'idle', kind: kind || undefined };
}

/**
 * Async reclaim for editor-close — never blocks the main process event loop.
 */
async function reclaimLocalLlmWhenEditorsGoneAsync() {
    let kind = '';
    try {
        const lock = require('./compute-task-lock');
        const status = typeof lock.getLocalStatus === 'function'
            ? lock.getLocalStatus()
            : lock.getStatus();
        if (status?.busy) {
            kind = String(status.kind || '').trim();
            if (EDITOR_OWNED_KINDS.has(kind)) {
                try {
                    require('./advanced-bridge').cancelContextReconstruct();
                } catch (_) { /* ignore */ }
                try {
                    require('./sakura-translate').cancelSakuraTranslate();
                } catch (_) { /* ignore */ }
                await stopLocalLlmQuietAsync();
                return { ok: true, action: 'cancelled', kind };
            }
            return { ok: true, action: 'skipped', kind };
        }
    } catch (_) { /* ignore */ }

    await stopLocalLlmQuietAsync();
    return { ok: true, action: 'idle', kind: kind || undefined };
}

/**
 * Enter ASR phase: stop desktop llama (and optionally engine-owned llama / GPU caches).
 *
 * @param {{
 *   appendLog?: ((line: string) => void)|null,
 *   baseUrl?: string,
 *   releaseEngineGpu?: boolean,
 *   reason?: string,
 *   timeoutMs?: number,
 * }} [opts]
 */
async function prepareForAsr(opts = {}) {
    const appendLog = typeof opts.appendLog === 'function' ? opts.appendLog : null;
    const baseUrl = String(opts.baseUrl || '').trim();
    // Default: release engine GPU caches whenever baseUrl is provided (batch item prep).
    // Pass releaseEngineGpu: false to only stop LLMs (range / desktop-only handoff).
    const wantGpuRelease = !!baseUrl && opts.releaseEngineGpu !== false;
    const timeoutMs = Math.max(3000, Number(opts.timeoutMs) || 15000);
    const reason = String(opts.reason || 'prepare_for_asr').trim() || 'prepare_for_asr';

    const desktop = await stopLocalLlmQuietAsync();
    if (desktop.stopped && appendLog) {
        try {
            appendLog('[engine] 已停止本地 LLM（腾出显存给识别）');
        } catch (_) { /* ignore */ }
    }

    let engineLlmStopped = false;
    if (baseUrl) {
        try {
            const { stopLlm } = require('./engine-llm-client');
            const stopped = await stopLlm(baseUrl, { reason, timeoutMs });
            engineLlmStopped = !!(stopped?.ok && stopped.data?.stopped);
            if (engineLlmStopped && appendLog) {
                try {
                    appendLog('[engine] 已停止引擎内 LLM（腾出显存给识别/人声分离）');
                } catch (_) { /* ignore */ }
            }
        } catch (_) { /* optional — older engines lack /v1/llm */ }
    }

    let gpuReleased = false;
    if (wantGpuRelease) {
        try {
            const { releaseGpuMemory } = require('./engine-client');
            const released = await releaseGpuMemory(baseUrl, { timeoutMs });
            gpuReleased = !!(released?.ok);
        } catch (_) { /* optional */ }
    }

    return {
        ok: true,
        phase: 'asr',
        stopped: !!desktop?.stopped,
        desktopStopped: !!desktop?.stopped,
        engineLlmStopped,
        gpuReleased,
    };
}

/**
 * Options patch for entering the MT / llama-server phase after ASR.
 * Callers still use ensureLlamaServer / engine-llama-mt; this marks the handoff.
 *
 * @param {{ afterAsr?: boolean, vramHandoffReady?: boolean }} [opts]
 * @returns {{ afterAsr: boolean, vramHandoffReady: boolean, phase: 'llm' }}
 */
function prepareForMt(opts = {}) {
    return {
        phase: 'llm',
        afterAsr: opts.afterAsr !== false,
        vramHandoffReady: opts.vramHandoffReady === true,
    };
}

/**
 * Enter LLM / blank-MT phase: unload engine ASR (Qwen/Whisper/…) so llama can claim VRAM.
 * Does not stop desktop llama (ensureLlamaServer owns that lifecycle).
 *
 * @param {{
 *   appendLog?: ((line: string) => void)|null,
 *   baseUrl?: string,
 *   engineUrl?: string,
 *   reason?: string,
 *   timeoutMs?: number,
 * }} [opts]
 */
async function prepareForMtAsync(opts = {}) {
    const appendLog = typeof opts.appendLog === 'function' ? opts.appendLog : null;
    const timeoutMs = Math.max(3000, Number(opts.timeoutMs) || 15000);
    const reason = String(opts.reason || 'prepare_for_mt').trim() || 'prepare_for_mt';
    let baseUrl = String(opts.baseUrl || opts.engineUrl || '').trim().replace(/\/+$/, '');
    if (!baseUrl) {
        try {
            baseUrl = String(require('./engine-options').DEFAULT_ENGINE_URL || '').trim().replace(/\/+$/, '');
        } catch { /* ignore */ }
    }
    if (!baseUrl) {
        try {
            const { loadSettings } = require('./settings-data');
            baseUrl = String(loadSettings()?.options?.engineUrl || '').trim().replace(/\/+$/, '');
        } catch { /* ignore */ }
    }

    let gpuReleased = false;
    if (baseUrl) {
        try {
            const { releaseGpuMemory } = require('./engine-client');
            const released = await releaseGpuMemory(baseUrl, { timeoutMs });
            gpuReleased = !!(released?.ok);
            if (gpuReleased && appendLog) {
                try {
                    appendLog(`[engine] 已释放引擎 ASR 显存（${reason}，腾给推理模型）`);
                } catch { /* ignore */ }
            }
        } catch (_) { /* optional — older engines */ }
    }

    const marker = prepareForMt({
        afterAsr: opts.afterAsr !== false,
        vramHandoffReady: gpuReleased || opts.vramHandoffReady === true,
    });
    return {
        ok: true,
        ...marker,
        gpuReleased,
        reason,
        baseUrl: baseUrl || undefined,
    };
}

/**
 * Before engine ASR/MT: drop idle llama so Whisper/Qwen can allocate VRAM.
 * @deprecated Prefer prepareForAsr({ appendLog }) — kept for callers/tests.
 */
async function reclaimLocalLlmBeforeEngineJob(appendLog) {
    return prepareForAsr({ appendLog, releaseEngineGpu: false });
}

/**
 * Before each batch item's ASR / Demucs: free desktop llama, engine-owned llama,
 * and (when requested) engine ASR VRAM.
 *
 * @param {((line: string) => void)|null|undefined} appendLog
 * @param {{
 *   baseUrl?: string,
 *   releaseEngineGpu?: boolean,
 *   reason?: string,
 *   timeoutMs?: number,
 * }} [opts]
 */
async function reclaimComputeBeforeBatchItem(appendLog, opts = {}) {
    return prepareForAsr({
        appendLog,
        baseUrl: opts.baseUrl,
        releaseEngineGpu: opts.releaseEngineGpu !== false,
        reason: opts.reason || 'pre_batch_item',
        timeoutMs: opts.timeoutMs,
    });
}

module.exports = {
    EDITOR_OWNED_KINDS,
    stopLocalLlmQuiet,
    stopLocalLlmQuietAsync,
    reclaimLocalLlmWhenEditorsGone,
    reclaimLocalLlmWhenEditorsGoneAsync,
    prepareForAsr,
    prepareForMt,
    prepareForMtAsync,
    reclaimLocalLlmBeforeEngineJob,
    reclaimComputeBeforeBatchItem,
};
