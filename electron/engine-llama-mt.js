/**
 * Free 推理翻译 (Sakura / GalTransl GGUF) via engine mtBackend=llama (no desktop MT adapter).
 * Smart translate stays on engine-mt-adapter (external).
 */
const path = require('path');
const os = require('os');
const { asPlainObject, asString } = require('./ipc-validate');
const llmFs = require('./advanced-llm-fs');
const llamaTuning = require('../src/js/llama-server-tuning-core');
const sakuraCatalog = require('../src/js/sakura-mt-catalog-core');
const managedCatalog = require('../src/js/advanced-managed-llm-catalog-core');
const { buildEngineGlossaryPairs } = require('./engine-job-options');

/**
 * Hy-MT / complex prompt families still need the desktop adapter for now.
 * @param {string} modelId
 */
function canUseEngineLlamaMt(modelId) {
    const id = asString(modelId, 128).trim();
    if (!id) return false;
    if (sakuraCatalog.isSakuraMtModel?.(id)) {
        const family = sakuraCatalog.resolvePromptFamily?.(id) || 'sakura';
        // Hy-MT / Index / TranslateGemma need desktop adapter for specialized prompts
        // (and GPU-aware ngl / n-cpu-moe — engine ensure omits VRAM hints).
        return family !== 'hymt' && family !== 'translategemma' && family !== 'index';
    }
    if (managedCatalog.findCatalogEntry?.(id) && !managedCatalog.isProScaleModel?.(managedCatalog.findCatalogEntry(id))) {
        return true;
    }
    // Free-tier GalTransl / Sakura-catalog ids (not Hy-MT / TranslateGemma)
    if (/sakura|galtransl/i.test(id) && !/hymt|hy-mt|ornith|translategemma/i.test(id)) return true;
    return false;
}

/**
 * Prefer caller GPU hints; else last system-resources sample (sync peek).
 * @param {object} opts
 * @returns {{ gpuFreeMiB?: number, gpuTotalMiB?: number, systemRamGiB?: number, runtimeTag?: string, llamaBackend?: string }}
 */
function resolveEnsureGpuHints(opts = {}) {
    const free = Number(opts.gpuFreeMiB);
    const total = Number(opts.gpuTotalMiB);
    /** @type {{ gpuFreeMiB?: number, gpuTotalMiB?: number, systemRamGiB?: number, runtimeTag?: string, llamaBackend?: string }} */
    const out = {};
    if (Number.isFinite(free) && free > 0) {
        out.gpuFreeMiB = Math.round(free);
        out.gpuTotalMiB = Number.isFinite(total) && total > 0 ? Math.round(total) : undefined;
    } else {
        try {
            const peek = require('./system-resources').peekCachedGpuSample?.();
            const peekTotal = Number(peek?.memTotalMiB);
            if (Number.isFinite(peekTotal) && peekTotal > 0) {
                const used = Number(peek?.memUsedMiB);
                out.gpuTotalMiB = Math.round(peekTotal);
                out.gpuFreeMiB = Math.max(
                    0,
                    Math.round(peekTotal - (Number.isFinite(used) ? used : 0)),
                );
            }
        } catch { /* optional */ }
    }
    const ramGiB = Number(opts.systemRamGiB);
    if (Number.isFinite(ramGiB) && ramGiB > 0) {
        out.systemRamGiB = ramGiB;
    } else {
        try {
            out.systemRamGiB = Math.max(1, Math.round((Number(os.totalmem()) || 0) / (1024 ** 3)));
        } catch { /* ignore */ }
    }
    try {
        const meta = llmFs.readRuntimeMeta?.() || {};
        out.runtimeTag = String(
            opts.runtimeTag
            || meta.probedTag
            || meta.tag
            || managedCatalog.LLAMA_CPP_TAG
            || '',
        ).trim();
        out.llamaBackend = llamaTuning.normalizeLlamaBackend(
            opts.llamaBackend
            || meta.backend
            || managedCatalog.runtimeAccelFamily?.(meta.packageId)
            || '',
        );
    } catch {
        out.runtimeTag = String(opts.runtimeTag || managedCatalog.LLAMA_CPP_TAG || '').trim();
        out.llamaBackend = llamaTuning.normalizeLlamaBackend(opts.llamaBackend || '');
    }
    return out;
}

/**
 * Resolve -np for engine-owned llama MT (same heuristics as desktop ensure).
 * @param {object} entry
 * @param {object} opts
 * @param {number} nGpuLayers
 * @param {object} gpuHints
 * @returns {{ slots: number, forceSingle: boolean }}
 */
function resolveEngineMtParallel(entry, opts, nGpuLayers, gpuHints) {
    const entryServerOpts = llamaTuning.resolveLlamaServerOptsFromEntry(entry, gpuHints);
    const forceSingle = entryServerOpts.forceSingleSlot === true
        || /murasaki/i.test(String(entry?.id || entry?.promptFamily || ''));
    if (forceSingle) {
        return { slots: 1, forceSingle: true };
    }
    const afterAsr = opts.afterAsr === true && opts.vramHandoffReady !== true;
    const plan = llamaTuning.resolveLlamaParallelPlan({
        llamaParallelMode: 'auto',
        llamaSmartTranslateParallel: false,
    }, {
        purpose: opts.parallelPurpose || 'mt',
        afterAsr,
        paramBillion: entry?.paramBillion,
        activeParamBillion: entry?.activeParamBillion,
        weightGiB: entry?.weightGiB,
        sizeBytes: entry?.sizeBytes,
        moe: entry?.moe === true,
        nCpuMoe: entry?.llamaServer?.nCpuMoe ?? entry?.nCpuMoe,
        contextSize: Number(opts.contextSize) || Number(entry?.contextSize) || 4096,
        nGpuLayers,
        gpuFreeMiB: gpuHints.gpuFreeMiB,
        gpuTotalMiB: gpuHints.gpuTotalMiB,
        runtimeTag: gpuHints.runtimeTag,
        llamaBackend: gpuHints.llamaBackend,
        forceSingleSlot: false,
    });
    let slots = Math.max(1, Math.min(4, Number(plan.slots) || 1));
    try {
        const cap = llamaTuning.resolveMtPostAsrSlotCap({
            afterAsr: opts.afterAsr === true,
            vramHandoffReady: opts.vramHandoffReady === true,
            paramBillion: entry?.paramBillion,
        });
        slots = Math.max(1, Math.min(cap, slots));
    } catch { /* ignore */ }
    return { slots, forceSingle: false };
}

/**
 * Build llama-server ensure payload (VRAM-aware ngl / n-cpu-moe; engine owns process).
 * @param {object} options
 */
function buildLlamaEnsureBody(options = {}) {
    const opts = asPlainObject(options);
    const modelId = asString(opts.modelId, 128).trim();
    const entry = llmFs.resolveModelEntry(modelId);
    if (!entry) {
        return { ok: false, error: '未知推理翻译模型', code: 'unknown_model' };
    }
    if (!llmFs.isModelInstalled(entry)) {
        return {
            ok: false,
            error: `模型「${entry.name}」尚未下载`,
            code: 'model_not_installed',
            modelId: entry.id,
        };
    }
    const exe = llmFs.resolveServerExe();
    if (!exe) {
        return { ok: false, error: '未找到 llama-server 可执行文件', code: 'exe_missing' };
    }
    const portBase = managedCatalog.DEFAULT_SERVER_PORT || 8080;
    const port = Number(opts.port) || (
        sakuraCatalog.isSakuraMtModel?.(entry.id) ? portBase + 1 : portBase
    );
    const modelPath = llmFs.getModelPath(entry);
    const gpuHints = resolveEnsureGpuHints(opts);
    const entryServerOpts = llamaTuning.resolveLlamaServerOptsFromEntry(entry, gpuHints);
    const contextSize = Number.isFinite(Number(opts.contextSize))
        ? Number(opts.contextSize)
        : (Number.isFinite(Number(entryServerOpts.contextSize))
            ? Number(entryServerOpts.contextSize)
            : (Number.isFinite(Number(entry.contextSize)) ? Number(entry.contextSize) : 4096));
    const nGpuLayers = Number.isFinite(Number(opts.nGpuLayers))
        ? Math.max(0, Math.round(Number(opts.nGpuLayers)))
        : (Number.isFinite(Number(entryServerOpts.nGpuLayers))
            ? Math.max(0, Math.round(Number(entryServerOpts.nGpuLayers)))
            : 99);
    const parallel = resolveEngineMtParallel(entry, opts, nGpuLayers, gpuHints);
    const args = llamaTuning.buildLlamaServerSpawnArgs({
        modelPath,
        host: '127.0.0.1',
        port,
        contextSize,
        nGpuLayers,
        alias: entry.id,
        parallelSlots: parallel.slots,
        llamaJinja: entry.llamaJinja === true,
        ...entryServerOpts,
        ...gpuHints,
        contextSize,
        nGpuLayers,
        parallelSlots: parallel.slots,
        forceSingleSlot: parallel.forceSingle || entryServerOpts.forceSingleSlot === true,
    });
    // ASR completed → prepareForMt marks afterAsr handoff for ensureLlamaServer / engine /v1/llm.
    const mtHandoff = require('./local-llm-reclaim').prepareForMt({
        afterAsr: opts.afterAsr !== false,
        vramHandoffReady: opts.vramHandoffReady === true,
    });
    return {
        ok: true,
        modelId: entry.id,
        name: entry.name,
        ensure: {
            modelId: entry.id,
            exePath: exe,
            args,
            port,
            afterAsr: mtHandoff.afterAsr,
            vramHandoffReady: mtHandoff.vramHandoffReady,
            cwd: path.dirname(exe),
            nGpuLayers,
            parallelSlots: parallel.slots,
            healthTimeoutMs: 300000,
        },
        port,
    };
}

/**
 * @param {object} options
 * @returns {{ mtBackend: 'llama', mtLlama: object } | { ok: false, error: string, code?: string }}
 */
function buildLlamaMtJobFields(options = {}) {
    const opts = asPlainObject(options);
    const modelId = asString(opts.modelId, 128).trim();
    if (!canUseEngineLlamaMt(modelId)) {
        return { ok: false, error: '该模型暂不走引擎内 llama MT', code: 'unsupported_model' };
    }
    const ensured = buildLlamaEnsureBody(opts);
    if (!ensured.ok) return ensured;

    let systemPrompt = '';
    try {
        const sakuraCore = require('../src/js/sakura-translate-core');
        if (typeof sakuraCore.resolveSystemPrompt === 'function') {
            systemPrompt = String(sakuraCore.resolveSystemPrompt({
                modelId,
                engineMtModel: modelId,
                sakuraNsfwPrompt: opts.sakuraNsfwPrompt,
                promptFamily: sakuraCatalog.resolvePromptFamily?.(modelId),
            }) || '');
        }
    } catch (_) { /* optional */ }

    let glossary = [];
    if (opts.glossaryMtEnabled !== false) {
        try {
            const glossaryObj = opts.glossary && typeof opts.glossary === 'object'
                ? opts.glossary
                : require('./glossary-data').readGlossary()?.glossary;
            glossary = buildEngineGlossaryPairs(glossaryObj) || [];
        } catch (_) {
            glossary = [];
        }
    }

    const batchSize = Math.max(1, Math.min(40, Number(opts.batchSize) || 8));
    return {
        ok: true,
        mtBackend: 'llama',
        mtLlama: {
            model: ensured.modelId,
            modelId: ensured.modelId,
            apiKey: 'local',
            batchSize,
            timeoutSec: Number(opts.timeoutSec) || 600,
            systemPrompt: systemPrompt || undefined,
            glossary,
            ensure: ensured.ensure,
            temperature: 0.1,
            topP: 0.9,
        },
    };
}

module.exports = {
    canUseEngineLlamaMt,
    buildLlamaEnsureBody,
    buildLlamaMtJobFields,
    resolveEnsureGpuHints,
    resolveEngineMtParallel,
};
