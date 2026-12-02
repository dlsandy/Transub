/**
 * Ensure llama-server for Qwen3-ASR (mtmd) and build engine job fields.
 */
const path = require('path');
const runtimeCore = require('../src/js/qwen-asr-runtime-core');
const llamaTuning = require('../src/js/llama-server-tuning-core');

function asPlainObject(v) {
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

function resolveEngineModelsRoot(options = {}) {
    const opts = asPlainObject(options);
    const explicit = String(opts.modelsRoot || opts.engineModelsRoot || '').trim();
    if (explicit) return explicit;
    const fs = require('fs');
    const install = String(opts.engineInstallPath || '').trim();
    if (install) {
        const underInstall = path.join(install, 'models');
        if (fs.existsSync(underInstall)) return underInstall;
    }
    const bundled = path.join(__dirname, '..', 'transub-engine', 'models');
    if (fs.existsSync(bundled)) return bundled;
    return bundled;
}

/**
 * @param {object} options
 * @returns {{ ok: true, qwenAsrRuntime: 'llamacpp', qwenLlama: object, ensure?: object }
 *   | { ok: false, error: string, code?: string }}
 */
function buildQwenLlamaJobFields(options = {}) {
    const opts = asPlainObject(options);
    const runtime = runtimeCore.normalizeQwenAsrRuntime(opts.qwenAsrRuntime);
    if (runtime !== 'llamacpp') {
        return { ok: true, qwenAsrRuntime: 'hf' };
    }
    const asrModel = String(opts.engineAsrModel || opts.asrModel || '').trim();
    if (!runtimeCore.isQwenAsrModel(asrModel)) {
        return {
            ok: false,
            error: 'llama.cpp 运行时仅适用于 Qwen3-ASR 模型',
            code: 'not_qwen',
        };
    }
    const modelsRoot = resolveEngineModelsRoot(opts);
    const installed = runtimeCore.resolveInstalledGgufPaths(modelsRoot, asrModel);
    if (!installed.ok) {
        return {
            ok: false,
            error: `Qwen3-ASR GGUF 未就绪（缺 ${ (installed.missing || []).join(', ') || '权重' }）。请先下载 llama.cpp 权重。`,
            code: 'gguf_missing',
            missing: installed.missing,
            entry: installed.entry,
        };
    }

    let exe = '';
    try {
        const llmFs = require('./advanced-llm-fs');
        exe = llmFs.resolveServerExe?.() || '';
    } catch { /* ignore */ }
    if (!exe) {
        return {
            ok: false,
            error: '未找到 llama-server。请在「设置 → 模型 → 推理运行时」安装。',
            code: 'exe_missing',
        };
    }

    const spawnInput = runtimeCore.buildQwenAsrLlamaSpawnInput({
        asrModelId: installed.entry.id,
        entry: installed.entry,
        textPath: installed.textPath,
        mmprojPath: installed.mmprojPath,
        port: opts.qwenAsrLlamaPort || runtimeCore.DEFAULT_ASR_LLAMA_PORT,
        nGpuLayers: opts.nGpuLayers,
    });
    const args = llamaTuning.buildLlamaServerSpawnArgs(spawnInput);
    const ensure = {
        modelId: `qwen-asr:${installed.entry.id}`,
        exePath: exe,
        args,
        port: spawnInput.port,
        // Free engine Torch VRAM before loading GGUF+mmproj (same flag MT uses post-ASR).
        // Without this, 10GB cards often stick on llama-server "Loading model" / 503.
        afterAsr: true,
        cwd: path.dirname(exe),
        nGpuLayers: spawnInput.nGpuLayers,
        parallelSlots: 1,
        healthTimeoutMs: 300000,
    };

    return {
        ok: true,
        qwenAsrRuntime: 'llamacpp',
        qwenAsrFallbackHf: opts.qwenAsrFallbackHf !== false,
        qwenLlama: {
            model: installed.entry.id,
            modelId: installed.entry.id,
            ensure,
            timeoutSec: 180,
            textPath: installed.textPath,
            mmprojPath: installed.mmprojPath,
        },
        ensure,
        entry: installed.entry,
        textPath: installed.textPath,
        mmprojPath: installed.mmprojPath,
    };
}

/**
 * Stop MT llama then ensure ASR llama when runtime=llamacpp.
 * @param {object} options
 */
async function prepareQwenLlamaAsr(options = {}) {
    const built = buildQwenLlamaJobFields(options);
    if (!built.ok) return built;
    if (built.qwenAsrRuntime !== 'llamacpp') {
        return { ok: true, qwenAsrRuntime: 'hf' };
    }

    const appendLog = typeof options.appendLog === 'function' ? options.appendLog : null;
    const baseUrl = String(options.baseUrl || '').trim();

    // Free MT weights; ASR will load a different GGUF+mmproj.
    try {
        await require('./local-llm-reclaim').prepareForAsr({
            appendLog,
            baseUrl,
            releaseEngineGpu: !!baseUrl,
            reason: 'prepare_qwen_llamacpp_asr',
        });
    } catch { /* ignore */ }

    if (appendLog) {
        try {
            appendLog('[engine] Qwen3-ASR 使用 llama.cpp（mtmd）…');
        } catch { /* ignore */ }
    }

    // Prefer engine-owned ensure via job qwenLlama.ensure; optionally warm desktop copy.
    try {
        const { ensureLlm } = require('./engine-llm-client');
        if (baseUrl && built.ensure) {
            const res = await ensureLlm(baseUrl, built.ensure, { timeoutMs: 300000 });
            if (res?.ok) {
                const data = res.data || {};
                if (data.baseUrl) {
                    built.qwenLlama.baseUrl = String(data.baseUrl).replace(/\/$/, '');
                }
            }
        }
    } catch { /* job-time ensure still works */ }

    return built;
}

/**
 * Download Q8 + mmproj GGUF pair for a Qwen3-ASR catalog id.
 * @param {string} asrModelId
 * @param {{ modelsRoot?: string, onProgress?: Function, signal?: AbortSignal }} [opts]
 */
async function downloadQwenAsrGguf(asrModelId, opts = {}) {
    const entry = runtimeCore.resolveGgufEntry(asrModelId);
    if (!entry) {
        return { ok: false, error: '未知 Qwen3-ASR 模型', code: 'unknown_model' };
    }
    const modelsRoot = resolveEngineModelsRoot(opts);
    const fs = require('fs');
    const dir = path.join(modelsRoot, 'asr-gguf', entry.id);
    fs.mkdirSync(dir, { recursive: true });
    const downloader = require('./advanced-llm-download');
    const files = [
        { url: entry.textUrl, dest: path.join(dir, entry.textFile), label: 'text' },
        { url: entry.mmprojUrl, dest: path.join(dir, entry.mmprojFile), label: 'mmproj' },
    ];
    for (const file of files) {
        if (fs.existsSync(file.dest) && fs.statSync(file.dest).size > 1024 * 1024) {
            continue;
        }
        await downloader.downloadFile(file.url, file.dest, {
            onProgress: opts.onProgress
                ? (p) => opts.onProgress({ ...p, label: file.label, modelId: entry.id })
                : undefined,
            signal: opts.signal,
        });
    }
    const check = runtimeCore.resolveInstalledGgufPaths(modelsRoot, entry.id);
    return check.ok
        ? { ok: true, entry, dir, textPath: check.textPath, mmprojPath: check.mmprojPath }
        : { ok: false, error: '下载后仍缺文件', code: 'incomplete', missing: check.missing };
}

module.exports = {
    resolveEngineModelsRoot,
    buildQwenLlamaJobFields,
    prepareQwenLlamaAsr,
    downloadQwenAsrGguf,
};
