const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');

const runtime = require('../src/js/qwen-asr-runtime-core');
const llamaTuning = require('../src/js/llama-server-tuning-core');

describe('qwen-asr-runtime-core', () => {
    it('normalizes runtime aliases', () => {
        assert.strictEqual(runtime.normalizeQwenAsrRuntime('hf'), 'hf');
        assert.strictEqual(runtime.normalizeQwenAsrRuntime('Transformers'), 'hf');
        assert.strictEqual(runtime.normalizeQwenAsrRuntime('llamacpp'), 'llamacpp');
        assert.strictEqual(runtime.normalizeQwenAsrRuntime('llama.cpp'), 'llamacpp');
        assert.strictEqual(runtime.normalizeQwenAsrRuntime('gguf'), 'llamacpp');
        assert.strictEqual(runtime.normalizeQwenAsrRuntime(''), 'hf');
    });

    it('resolves galgame / official GGUF catalog entries', () => {
        const gal = runtime.resolveGgufEntry('qwen3-asr-1.7b-ja-anime-galgame');
        assert.ok(gal);
        assert.match(gal.textFile, /Q8_0/);
        assert.match(gal.mmprojFile, /mmproj/i);
        assert.match(gal.textUrl, /mradermacher|huggingface/i);

        const official = runtime.resolveGgufEntry('qwen3-asr-1.7b');
        assert.ok(official);
        assert.match(official.textUrl, /ggml-org|Qwen3-ASR-1\.7B/i);
    });

    it('buildLlamaServerSpawnArgs includes --mmproj for ASR', () => {
        const args = llamaTuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:/models/qwen.gguf',
            mmprojPath: 'C:/models/mmproj.gguf',
            port: 39291,
            contextSize: 4096,
            nGpuLayers: 99,
            alias: 'qwen3-asr',
            parallelSlots: 1,
            forceSingleSlot: true,
            temperature: 0,
            topP: 1,
            topK: 1,
        });
        assert.ok(args.includes('--mmproj'));
        assert.ok(args.includes('C:/models/mmproj.gguf'));
        assert.ok(args.includes('--temp'));
        assert.ok(args.includes('0'));
    });

    it('resolveInstalledGgufPaths detects missing files', () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qwen-gguf-'));
        const miss = runtime.resolveInstalledGgufPaths(tmp, 'qwen3-asr-0.6b');
        assert.strictEqual(miss.ok, false);
        assert.ok(Array.isArray(miss.missing) && miss.missing.length >= 1);
        fs.rmSync(tmp, { recursive: true, force: true });
    });
});

describe('engine-qwen-llama job fields', () => {
    it('returns hf passthrough when runtime is hf', () => {
        const { buildQwenLlamaJobFields } = require('../electron/engine-qwen-llama');
        const out = buildQwenLlamaJobFields({
            qwenAsrRuntime: 'hf',
            engineAsrModel: 'qwen3-asr-1.7b-ja-anime-galgame',
        });
        assert.strictEqual(out.ok, true);
        assert.strictEqual(out.qwenAsrRuntime, 'hf');
    });

    it('reports gguf_missing when llamacpp selected without weights', () => {
        const { buildQwenLlamaJobFields } = require('../electron/engine-qwen-llama');
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qwen-gguf-miss-'));
        const out = buildQwenLlamaJobFields({
            qwenAsrRuntime: 'llamacpp',
            engineAsrModel: 'qwen3-asr-1.7b-ja-anime-galgame',
            modelsRoot: tmp,
        });
        assert.strictEqual(out.ok, false);
        assert.strictEqual(out.code, 'gguf_missing');
        fs.rmSync(tmp, { recursive: true, force: true });
    });
});
