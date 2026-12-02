/**
 * @vitest-environment node
 */
const assert = require('assert');
const Module = require('module');

describe('local-llm-reclaim', () => {
    const originalLoad = Module._load;
    let llamaStops;
    let cancelAdvanced;
    let cancelSakura;
    let lockStatus;

    function clearCaches() {
        for (const key of Object.keys(require.cache)) {
            if (/[\\/]electron[\\/](local-llm-reclaim|advanced-llama-server|advanced-bridge|sakura-translate|compute-task-lock)\.js$/.test(key)) {
                delete require.cache[key];
            }
        }
    }

    beforeEach(() => {
        llamaStops = 0;
        cancelAdvanced = 0;
        cancelSakura = 0;
        lockStatus = { busy: false };
        clearCaches();
        Module._load = function patched(request, parent, isMain) {
            if (request === './compute-task-lock' || request.endsWith('/compute-task-lock')) {
                return {
                    getStatus: () => ({ ...lockStatus }),
                    getLocalStatus: () => ({ ...lockStatus }),
                };
            }
            if (request === './advanced-llama-server' || request.endsWith('/advanced-llama-server')) {
                return {
                    stopLlamaServer: () => {
                        llamaStops += 1;
                        return { ok: true, stopped: true };
                    },
                    stopLlamaServerAsync: async () => {
                        llamaStops += 1;
                        return { ok: true, stopped: true };
                    },
                };
            }
            if (request === './advanced-bridge' || request.endsWith('/advanced-bridge')) {
                return {
                    cancelContextReconstruct: () => {
                        cancelAdvanced += 1;
                        return { ok: true, cancelled: true };
                    },
                };
            }
            if (request === './sakura-translate' || request.endsWith('/sakura-translate')) {
                return {
                    cancelSakuraTranslate: () => {
                        cancelSakura += 1;
                        return { ok: true, cancelled: true };
                    },
                };
            }
            return originalLoad(request, parent, isMain);
        };
    });

    afterEach(() => {
        Module._load = originalLoad;
        clearCaches();
    });

    it('reclaimLocalLlmWhenEditorsGone stops idle llama', () => {
        const { reclaimLocalLlmWhenEditorsGone } = require('../electron/local-llm-reclaim');
        const res = reclaimLocalLlmWhenEditorsGone();
        assert.strictEqual(res.action, 'idle');
        assert.ok(llamaStops >= 1);
        assert.strictEqual(cancelAdvanced, 0);
    });

    it('reclaimLocalLlmWhenEditorsGone cancels editor-owned jobs', () => {
        lockStatus = { busy: true, kind: 'advanced_smart_translate' };
        const { reclaimLocalLlmWhenEditorsGone } = require('../electron/local-llm-reclaim');
        const res = reclaimLocalLlmWhenEditorsGone();
        assert.strictEqual(res.action, 'cancelled');
        assert.ok(cancelAdvanced >= 1);
        assert.ok(cancelSakura >= 1);
        assert.ok(llamaStops >= 1);
    });

    it('reclaimLocalLlmWhenEditorsGone skips when engine holds lock', () => {
        lockStatus = { busy: true, kind: 'engine_batch' };
        const { reclaimLocalLlmWhenEditorsGone } = require('../electron/local-llm-reclaim');
        const res = reclaimLocalLlmWhenEditorsGone();
        assert.strictEqual(res.action, 'skipped');
        assert.strictEqual(llamaStops, 0);
        assert.strictEqual(cancelAdvanced, 0);
    });

    it('reclaimLocalLlmBeforeEngineJob stops llama and logs', async () => {
        const logs = [];
        const { reclaimLocalLlmBeforeEngineJob } = require('../electron/local-llm-reclaim');
        await reclaimLocalLlmBeforeEngineJob((line) => logs.push(line));
        assert.ok(llamaStops >= 1);
        assert.ok(logs.some((l) => /腾出显存/.test(l)));
    });

    it('prepareForAsr stops desktop → engine LLM → optional GPU', async () => {
        let stopLlmCalls = 0;
        let releaseGpuCalls = 0;
        const order = [];
        const logs = [];
        const prevLoad = Module._load;
        Module._load = function patched(request, parent, isMain) {
            if (request === './advanced-llama-server' || request.endsWith('/advanced-llama-server')) {
                return {
                    stopLlamaServer: () => {
                        llamaStops += 1;
                        order.push('desktop');
                        return { ok: true, stopped: true };
                    },
                    stopLlamaServerAsync: async () => {
                        llamaStops += 1;
                        order.push('desktop');
                        return { ok: true, stopped: true };
                    },
                };
            }
            if (request === './engine-llm-client' || request.endsWith('/engine-llm-client')) {
                return {
                    stopLlm: async () => {
                        stopLlmCalls += 1;
                        order.push('engineLlm');
                        return { ok: true, data: { ok: true, stopped: true } };
                    },
                };
            }
            if (request === './engine-client' || request.endsWith('/engine-client')) {
                return {
                    releaseGpuMemory: async () => {
                        releaseGpuCalls += 1;
                        order.push('gpu');
                        return { ok: true };
                    },
                };
            }
            return prevLoad(request, parent, isMain);
        };
        try {
            const { prepareForAsr, reclaimComputeBeforeBatchItem, prepareForMt } = require('../electron/local-llm-reclaim');
            const res = await prepareForAsr({
                appendLog: (line) => logs.push(line),
                baseUrl: 'http://127.0.0.1:8765',
                releaseEngineGpu: true,
                reason: 'pre_demucs_batch_item',
            });
            assert.strictEqual(res.ok, true);
            assert.strictEqual(res.phase, 'asr');
            assert.ok(llamaStops >= 1);
            assert.strictEqual(stopLlmCalls, 1);
            assert.strictEqual(releaseGpuCalls, 1);
            assert.strictEqual(res.engineLlmStopped, true);
            assert.strictEqual(res.gpuReleased, true);
            assert.deepStrictEqual(order, ['desktop', 'engineLlm', 'gpu']);
            assert.ok(logs.some((l) => /腾出显存/.test(l)));

            // Legacy alias still works
            order.length = 0;
            stopLlmCalls = 0;
            releaseGpuCalls = 0;
            await reclaimComputeBeforeBatchItem(null, {
                baseUrl: 'http://127.0.0.1:8765',
                releaseEngineGpu: true,
            });
            assert.deepStrictEqual(order, ['desktop', 'engineLlm', 'gpu']);

            const mt = prepareForMt({ afterAsr: true });
            assert.strictEqual(mt.phase, 'llm');
            assert.strictEqual(mt.afterAsr, true);
        } finally {
            Module._load = prevLoad;
        }
    });

    it('prepareForMtAsync releases engine ASR GPU for LLM handoff', async () => {
        let releaseGpuCalls = 0;
        const logs = [];
        const prevLoad = Module._load;
        Module._load = function patched(request, parent, isMain) {
            if (request === './engine-client' || request.endsWith('/engine-client')) {
                return {
                    releaseGpuMemory: async () => {
                        releaseGpuCalls += 1;
                        return { ok: true };
                    },
                };
            }
            if (request === './engine-options' || request.endsWith('/engine-options')) {
                return { DEFAULT_ENGINE_URL: 'http://127.0.0.1:8765' };
            }
            return prevLoad(request, parent, isMain);
        };
        try {
            clearCaches();
            const { prepareForMtAsync } = require('../electron/local-llm-reclaim');
            const res = await prepareForMtAsync({
                appendLog: (line) => logs.push(line),
                reason: 'blank_mt_pre_llm',
            });
            assert.strictEqual(res.ok, true);
            assert.strictEqual(res.phase, 'llm');
            assert.strictEqual(res.afterAsr, true);
            assert.strictEqual(res.gpuReleased, true);
            assert.strictEqual(releaseGpuCalls, 1);
            assert.ok(logs.some((l) => /释放引擎 ASR 显存/.test(l)));
        } finally {
            Module._load = prevLoad;
            clearCaches();
        }
    });

    it('reclaimComputeBeforeBatchItem can skip engine GPU release', async () => {
        let releaseGpuCalls = 0;
        const prevLoad = Module._load;
        Module._load = function patched(request, parent, isMain) {
            if (request === './engine-llm-client' || request.endsWith('/engine-llm-client')) {
                return {
                    stopLlm: async () => ({ ok: true, data: { ok: true, stopped: false } }),
                };
            }
            if (request === './engine-client' || request.endsWith('/engine-client')) {
                return {
                    releaseGpuMemory: async () => {
                        releaseGpuCalls += 1;
                        return { ok: true };
                    },
                };
            }
            return prevLoad(request, parent, isMain);
        };
        try {
            const { reclaimComputeBeforeBatchItem } = require('../electron/local-llm-reclaim');
            await reclaimComputeBeforeBatchItem(null, {
                baseUrl: 'http://127.0.0.1:8765',
                releaseEngineGpu: false,
            });
            assert.strictEqual(releaseGpuCalls, 0);
        } finally {
            Module._load = prevLoad;
        }
    });

    it('reclaimLocalLlmWhenEditorsGoneAsync stops idle llama without sync path', async () => {
        const { reclaimLocalLlmWhenEditorsGoneAsync } = require('../electron/local-llm-reclaim');
        const res = await reclaimLocalLlmWhenEditorsGoneAsync();
        assert.strictEqual(res.action, 'idle');
        assert.ok(llamaStops >= 1);
    });
});
