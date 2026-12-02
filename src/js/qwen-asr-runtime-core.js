/**
 * Qwen3-ASR inference runtime: HuggingFace Transformers vs llama.cpp (mtmd).
 * Pure helpers — no Electron / DOM.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubQwenAsrRuntime = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function qwenAsrRuntimeFactory() {
    const RUNTIMES = Object.freeze(['hf', 'llamacpp']);

    /**
     * Recommended GGUF pairs for product ASR ids (Q8 + mmproj-Q8 for quality parity).
     * Paths resolve under engine `models/asr-gguf/<id>/`.
     */
    const GGUF_CATALOG = Object.freeze({
        'qwen3-asr-0.6b': Object.freeze({
            textFile: 'Qwen3-ASR-0.6B-Q8_0.gguf',
            mmprojFile: 'mmproj-Qwen3-ASR-0.6B-Q8_0.gguf',
            textUrl: 'https://huggingface.co/ggml-org/Qwen3-ASR-0.6B-GGUF/resolve/main/Qwen3-ASR-0.6B-Q8_0.gguf',
            mmprojUrl: 'https://huggingface.co/ggml-org/Qwen3-ASR-0.6B-GGUF/resolve/main/mmproj-Qwen3-ASR-0.6B-Q8_0.gguf',
            contextSize: 4096,
            paramBillion: 0.6,
        }),
        'qwen3-asr-1.7b': Object.freeze({
            textFile: 'Qwen3-ASR-1.7B-Q8_0.gguf',
            mmprojFile: 'mmproj-Qwen3-ASR-1.7B-Q8_0.gguf',
            textUrl: 'https://huggingface.co/ggml-org/Qwen3-ASR-1.7B-GGUF/resolve/main/Qwen3-ASR-1.7B-Q8_0.gguf',
            mmprojUrl: 'https://huggingface.co/ggml-org/Qwen3-ASR-1.7B-GGUF/resolve/main/mmproj-Qwen3-ASR-1.7B-Q8_0.gguf',
            contextSize: 4096,
            paramBillion: 1.7,
        }),
        'qwen3-asr-1.7b-ja-anime-galgame': Object.freeze({
            textFile: 'Qwen3-ASR-1.7B-JA-Anime-Galgame.Q8_0.gguf',
            mmprojFile: 'Qwen3-ASR-1.7B-JA-Anime-Galgame.mmproj-Q8_0.gguf',
            textUrl: 'https://huggingface.co/mradermacher/Qwen3-ASR-1.7B-JA-Anime-Galgame-GGUF/resolve/main/Qwen3-ASR-1.7B-JA-Anime-Galgame.Q8_0.gguf',
            mmprojUrl: 'https://huggingface.co/mradermacher/Qwen3-ASR-1.7B-JA-Anime-Galgame-GGUF/resolve/main/Qwen3-ASR-1.7B-JA-Anime-Galgame.mmproj-Q8_0.gguf',
            contextSize: 4096,
            paramBillion: 1.7,
        }),
    });

    /**
     * @param {unknown} value
     * @returns {'hf'|'llamacpp'}
     */
    function normalizeQwenAsrRuntime(value) {
        const v = String(value ?? '').trim().toLowerCase();
        if (v === 'llamacpp' || v === 'llama' || v === 'llama.cpp' || v === 'gguf' || v === 'mtmd') {
            return 'llamacpp';
        }
        if (v === 'hf' || v === 'transformers' || v === 'torch' || v === 'pytorch') {
            return 'hf';
        }
        return 'hf';
    }

    function isQwenAsrModel(asrModelId) {
        return /qwen3-asr/i.test(String(asrModelId || ''));
    }

    /**
     * @param {string} asrModelId
     * @returns {object|null}
     */
    function resolveGgufEntry(asrModelId) {
        const id = String(asrModelId || '').trim();
        if (!id) return null;
        if (GGUF_CATALOG[id]) return { id, ...GGUF_CATALOG[id] };
        // Retired aliases → galgame / official
        if (/lora-v3|ja-anime-lora/i.test(id)) {
            return { id: 'qwen3-asr-1.7b-ja-anime-galgame', ...GGUF_CATALOG['qwen3-asr-1.7b-ja-anime-galgame'] };
        }
        if (/qwen3-asr-1\.7b-ja$/i.test(id)) {
            return { id: 'qwen3-asr-1.7b', ...GGUF_CATALOG['qwen3-asr-1.7b'] };
        }
        return null;
    }

    /**
     * Relative dir under engine models root.
     * @param {string} asrModelId
     */
    function ggufRelativeDir(asrModelId) {
        const entry = resolveGgufEntry(asrModelId);
        const id = entry?.id || String(asrModelId || 'qwen3-asr').trim();
        return `asr-gguf/${id}`;
    }

    /**
     * @param {string} modelsRoot
     * @param {string} asrModelId
     * @returns {{ ok: boolean, textPath?: string, mmprojPath?: string, missing?: string[], entry?: object }}
     */
    function resolveInstalledGgufPaths(modelsRoot, asrModelId) {
        const path = typeof require === 'function' ? require('path') : null;
        const fs = typeof require === 'function' ? require('fs') : null;
        const entry = resolveGgufEntry(asrModelId);
        if (!entry || !path || !fs) {
            return { ok: false, missing: ['catalog'], entry: entry || undefined };
        }
        const root = String(modelsRoot || '').trim();
        if (!root) return { ok: false, missing: ['modelsRoot'], entry };
        const dir = path.join(root, 'asr-gguf', entry.id);
        const textPath = path.join(dir, entry.textFile);
        const mmprojPath = path.join(dir, entry.mmprojFile);
        const missing = [];
        if (!fs.existsSync(textPath)) missing.push(entry.textFile);
        if (!fs.existsSync(mmprojPath)) missing.push(entry.mmprojFile);
        if (missing.length) return { ok: false, missing, entry, textPath, mmprojPath, dir };
        return { ok: true, entry, textPath, mmprojPath, dir };
    }

    /**
     * Default ASR llama-server port (offset from MT default to avoid clash).
     */
    const DEFAULT_ASR_LLAMA_PORT = 39291;

    /**
     * Build spawn-arg fields for Qwen3-ASR llama-server (greedy defaults).
     * @param {object} input
     */
    function buildQwenAsrLlamaSpawnInput(input = {}) {
        const entry = input.entry || resolveGgufEntry(input.asrModelId);
        const textPath = String(input.textPath || '').trim();
        const mmprojPath = String(input.mmprojPath || '').trim();
        const port = Number(input.port);
        return {
            modelPath: textPath,
            mmprojPath,
            host: String(input.host || '127.0.0.1').trim() || '127.0.0.1',
            port: Number.isFinite(port) && port > 0 ? port : DEFAULT_ASR_LLAMA_PORT,
            contextSize: Number(input.contextSize) || entry?.contextSize || 4096,
            nGpuLayers: Number.isFinite(Number(input.nGpuLayers)) ? Number(input.nGpuLayers) : 99,
            alias: String(input.alias || entry?.id || input.asrModelId || 'qwen3-asr').trim(),
            parallelSlots: 1,
            forceSingleSlot: true,
            // Match HF greedy decode as closely as llama-server allows.
            temperature: 0,
            topP: 1,
            topK: 1,
            flashAttn: input.flashAttn !== false,
        };
    }

    return {
        RUNTIMES,
        GGUF_CATALOG,
        DEFAULT_ASR_LLAMA_PORT,
        normalizeQwenAsrRuntime,
        isQwenAsrModel,
        resolveGgufEntry,
        ggufRelativeDir,
        resolveInstalledGgufPaths,
        buildQwenAsrLlamaSpawnInput,
    };
}));
