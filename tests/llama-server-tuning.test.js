const assert = require('assert');
const tuning = require('../src/js/llama-server-tuning-core');

describe('llama-server-tuning-core', () => {
    it('normalizes parallel mode', () => {
        assert.strictEqual(tuning.normalizeLlamaParallelMode('auto'), 'auto');
        assert.strictEqual(tuning.normalizeLlamaParallelMode('off'), 'off');
        assert.strictEqual(tuning.normalizeLlamaParallelMode('2'), '2');
        assert.strictEqual(tuning.normalizeLlamaParallelMode(''), 'auto');
    });

    it('builds spawn args with -np when slots > 1', () => {
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\a.gguf',
            port: 39281,
            contextSize: 4096,
            nGpuLayers: 99,
            alias: 'sakura-1.5b',
            parallelSlots: 2,
            runtimeTag: 'b12359',
            sleepIdleSeconds: 0,
        });
        assert.ok(args.includes('-np'));
        assert.ok(args.includes('2'));
        assert.ok(args.includes('-kvu'));
        assert.ok(args.includes('-m'));
    });

    it('builds spawn args with speculative draft when enabled', () => {
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\main.gguf',
            port: 39281,
            contextSize: 4096,
            nGpuLayers: 99,
            alias: 'qwen3-4b-abliterated',
            parallelSlots: 1,
            draftModelPath: 'C:\\models\\draft.gguf',
            speculativeEnabled: true,
        });
        assert.ok(args.includes('-md'));
        assert.ok(args.includes('C:\\models\\draft.gguf'));
        assert.ok(args.includes('--spec-type'));
        assert.ok(args.includes('draft-simple'));
        assert.ok(args.includes('--spec-draft-n-max'));
        assert.ok(args.includes('--spec-draft-n-ubatch'));
        assert.strictEqual(args[args.indexOf('--spec-draft-n-ubatch') + 1], '256');
    });

    it('builds spawn args with Ornith MTP / MoE / FA presets', () => {
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\ornith.gguf',
            port: 39281,
            contextSize: 8192,
            nGpuLayers: 999,
            alias: 'ornith-15-35b-ymq-m',
            parallelSlots: 1,
            forceSingleSlot: true,
            flashAttn: true,
            batchSize: 512,
            reasoning: 'off',
            cacheTypeK: 'q8_0',
            cacheTypeV: 'q8_0',
            moe: true,
            nCpuMoe: 14,
            gpuTotalMiB: 10240,
            specType: 'draft-mtp',
            specDraftNMax: 2,
            temp: 0.1,
            topP: 0.7,
            topK: 0,
            repeatLastN: 256,
            repeatPenalty: 1.2,
        });
        assert.ok(args.includes('--spec-type'));
        assert.ok(args.includes('draft-mtp'));
        assert.ok(args.includes('--n-cpu-moe'));
        assert.ok(args.includes('14'));
        assert.strictEqual(args[args.indexOf('--moe-cache-mib') + 1], '512');
        assert.ok(args.includes('-fa'));
        assert.ok(args.includes('--reasoning'));
        assert.ok(args.includes('off'));
        assert.ok(args.includes('--cache-type-k'));
        assert.ok(args.includes('--repeat-penalty'));
        assert.ok(!args.includes('-md'));
    });

    it('omits v0.7 flags on an older llama-server build', () => {
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\ornith.gguf',
            port: 39281,
            contextSize: 8192,
            nGpuLayers: 99,
            moe: true,
            nCpuMoe: 14,
            gpuTotalMiB: 10240,
            specType: 'draft-mtp',
            runtimeTag: 'b11029',
        });
        assert.ok(args.includes('--n-cpu-moe'));
        assert.ok(!args.includes('--moe-cache-mib'));
        assert.ok(!args.includes('--spec-draft-n-ubatch'));
    });

    it('builds spawn args with --n-cpu-ffn for dense hybrid', () => {
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\qwen38.gguf',
            port: 39281,
            contextSize: 8192,
            nGpuLayers: 99,
            paramBillion: 27,
            weightGiB: 15.3,
            nCpuFfn: 12,
            gpuTotalMiB: 10240,
            runtimeTag: 'b12032',
        });
        assert.ok(args.includes('--n-cpu-ffn'));
        assert.strictEqual(args[args.indexOf('--n-cpu-ffn') + 1], '12');
        assert.ok(!args.includes('--n-cpu-moe'));
    });

    it('does not pass --n-cpu-ffn alongside MoE --n-cpu-moe', () => {
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\moe.gguf',
            port: 39281,
            contextSize: 4096,
            nGpuLayers: 40,
            moe: true,
            nCpuMoe: 18,
            nCpuFfn: 12,
            gpuTotalMiB: 10240,
            runtimeTag: 'b12032',
        });
        assert.ok(args.includes('--n-cpu-moe'));
        assert.ok(!args.includes('--n-cpu-ffn'));
    });

    it('omits --n-cpu-ffn on builds older than b10645', () => {
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\qwen38.gguf',
            port: 39281,
            contextSize: 8192,
            nGpuLayers: 99,
            nCpuFfn: 12,
            weightGiB: 15.3,
            paramBillion: 27,
            gpuTotalMiB: 10240,
            runtimeTag: 'b9993',
        });
        assert.ok(!args.includes('--n-cpu-ffn'));
    });

    it('resolveNCpuFfn auto-offloads heavy dense on tight VRAM', () => {
        assert.strictEqual(tuning.resolveNCpuFfn({
            paramBillion: 27,
            weightGiB: 15.3,
            nGpuLayers: 99,
            gpuTotalMiB: 10240,
            runtimeTag: 'b12032',
        }), 16);
        assert.strictEqual(tuning.resolveNCpuFfn({
            paramBillion: 27,
            weightGiB: 15.3,
            nGpuLayers: 99,
            gpuTotalMiB: 24576,
            runtimeTag: 'b12032',
        }), 0);
        assert.strictEqual(tuning.resolveNCpuFfn({
            paramBillion: 27,
            weightGiB: 15.3,
            nCpuFfn: 0,
            nGpuLayers: 99,
            gpuTotalMiB: 10240,
            runtimeTag: 'b12032',
        }), 0);
    });

    it('resolveNCpuMoe lowers offload on high VRAM', () => {
        assert.strictEqual(tuning.resolveNCpuMoe({
            moe: true,
            nCpuMoe: 14,
            gpuTotalMiB: 24576,
        }), 0);
        assert.strictEqual(tuning.resolveNCpuMoe({
            moe: true,
            nCpuMoe: 14,
            gpuTotalMiB: 10240,
        }), 14);
        // Heavy Compact (~13GB) on 10GB card → raise expert offload.
        assert.strictEqual(tuning.resolveNCpuMoe({
            moe: true,
            nCpuMoe: 18,
            weightGiB: 13.1,
            gpuTotalMiB: 10240,
        }), 20);
    });

    it('resolvePreferNgl / resolveLlamaContextSize clamp for heavy MoE', () => {
        assert.strictEqual(tuning.resolvePreferNgl({
            nGpuLayers: 99,
            weightGiB: 13.1,
            gpuTotalMiB: 10240,
        }), 20);
        assert.strictEqual(tuning.resolvePreferNgl({
            nGpuLayers: 40,
            weightGiB: 13.1,
            gpuTotalMiB: 10240,
        }), 20);
        // Mini ~10.5 on 10GB: allow higher -ngl than Compact.
        assert.strictEqual(tuning.resolvePreferNgl({
            nGpuLayers: 60,
            weightGiB: 10.5,
            gpuTotalMiB: 10240,
        }), 60);
        assert.strictEqual(tuning.resolvePreferNgl({
            nGpuLayers: 99,
            weightGiB: 10.5,
            gpuTotalMiB: 8192,
        }), 20);
        assert.strictEqual(tuning.resolvePreferNgl({
            nGpuLayers: 40,
            weightGiB: 6,
            gpuTotalMiB: 24576,
        }), 40);
        // Sparse MoE (~3B active) + expert CPU offload: Mix-16 on 10GB may start above ngl=20.
        assert.strictEqual(tuning.resolvePreferNgl({
            nGpuLayers: 99,
            moe: true,
            nCpuMoe: 8,
            activeParamBillion: 3,
            weightGiB: 16,
            gpuTotalMiB: 10240,
        }), 55);
        // ensureLlamaServer historically omitted activeParamBillion → collapsed to 20.
        assert.strictEqual(tuning.resolvePreferNgl({
            nGpuLayers: 99,
            moe: true,
            weightGiB: 16,
            gpuTotalMiB: 10240,
        }), 20);
        assert.strictEqual(tuning.resolveLlamaContextSize({
            contextSize: 8192,
            weightGiB: 13.1,
            gpuTotalMiB: 10240,
        }), 4096);
        assert.strictEqual(tuning.resolveLlamaContextSize({
            contextSize: 8192,
            weightGiB: 17.8,
            gpuTotalMiB: 8192,
        }), 2048);
        assert.strictEqual(tuning.resolveLlamaContextSize({
            contextSize: 8192,
            moe: true,
            activeParamBillion: 3,
            weightGiB: 16,
            gpuTotalMiB: 10240,
        }), 4096);
        assert.ok(tuning.resolveNCpuMoe({
            moe: true,
            nCpuMoe: 8,
            weightGiB: 16,
            gpuTotalMiB: 10240,
        }) >= 24);
    });

    it('resolveLlamaServerOptsFromEntry maps Hy-MT2 30B Heretic MoE', () => {
        const catalog = require('../src/js/advanced-managed-llm-catalog-core');
        const entry = catalog.findCatalogEntry('hy-mt2-30b-a3b-heretic');
        if (!entry) {
            // Public checkout without proprietary Hy-MT2 30B Heretic catalog
            return;
        }
        const opts = tuning.resolveLlamaServerOptsFromEntry(entry, { gpuTotalMiB: 10240 });
        assert.strictEqual(opts.moe, true);
        assert.strictEqual(opts.nCpuMoe, 18);
        // Sparse MoE + --n-cpu-moe: catalog 40 is kept on 10GB (OOM path can still step down).
        assert.strictEqual(opts.nGpuLayers, 40);
        assert.strictEqual(opts.contextSize, 4096);
        assert.strictEqual(opts.flashAttn, true);
        // MoE alone no longer forces single slot (MTP / catalog / Murasaki still do).
        assert.strictEqual(opts.forceSingleSlot, false);
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\hy-mt2-30b.gguf',
            port: 39281,
            contextSize: opts.contextSize,
            nGpuLayers: opts.nGpuLayers,
            ...opts,
            gpuTotalMiB: 10240,
            llamaBackend: 'cuda',
            runtimeTag: 'b12359',
            sleepIdleSeconds: 0,
        });
        assert.ok(args.includes('--n-cpu-moe'));
        // Spawn path further raises nCpuMoe from weight deficit.
        assert.strictEqual(args[args.indexOf('--n-cpu-moe') + 1], '20');
        assert.strictEqual(args[args.indexOf('-ngl') + 1], '40');
        assert.ok(args.includes('--load-mode'));
        assert.strictEqual(args[args.indexOf('--load-mode') + 1], 'none');
        // Official ggml llama-server has no --decode-overlap; auto-on broke #100.
        assert.ok(!args.includes('--decode-overlap'));
        const withOverlap = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\hy-mt2-30b.gguf',
            port: 39281,
            contextSize: opts.contextSize,
            nGpuLayers: opts.nGpuLayers,
            ...opts,
            gpuTotalMiB: 10240,
            llamaBackend: 'cuda',
            runtimeTag: 'b12359',
            sleepIdleSeconds: 0,
            decodeOverlap: true,
        });
        assert.ok(withOverlap.includes('--decode-overlap'));
    });

    it('resolveLlamaServerOptsFromEntry maps Hy-MT2 30B Mini for 10GB vs 8GB', () => {
        const catalog = require('../src/js/advanced-managed-llm-catalog-core');
        const entry = catalog.findCatalogEntry('hy-mt2-30b-a3b-heretic-mini');
        if (!entry) {
            // Public checkout without proprietary Hy-MT2 30B Heretic catalog
            return;
        }
        const on10 = tuning.resolveLlamaServerOptsFromEntry(entry, { gpuTotalMiB: 10240 });
        assert.strictEqual(on10.nGpuLayers, 60);
        assert.strictEqual(on10.nCpuMoe, 12);
        const args10 = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\hy-mt2-30b-mini.gguf',
            port: 39281,
            ...on10,
            nGpuLayers: on10.nGpuLayers,
            contextSize: on10.contextSize,
            gpuTotalMiB: 10240,
        });
        assert.strictEqual(args10[args10.indexOf('-ngl') + 1], '60');
        assert.strictEqual(args10[args10.indexOf('--n-cpu-moe') + 1], '12');

        const on8 = tuning.resolveLlamaServerOptsFromEntry(entry, { gpuTotalMiB: 8192 });
        assert.strictEqual(on8.nGpuLayers, 20);
        assert.ok(on8.contextSize <= 4096);
        const args8 = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\hy-mt2-30b-mini.gguf',
            port: 39281,
            ...on8,
            nGpuLayers: on8.nGpuLayers,
            contextSize: on8.contextSize,
            gpuTotalMiB: 8192,
        });
        assert.ok(Number(args8[args8.indexOf('--n-cpu-moe') + 1]) >= 18);
    });

    it('Hy-MT3 Mix-12 pins moe-cache for 10GB host-expert path', () => {
        const catalog = require('../src/js/sakura-mt-catalog-core');
        const entry = catalog.findCatalogEntry('hy-mt3-30b-a3b-abliterated-mini');
        assert.ok(entry, 'Hy-MT3 Mix-12 catalog entry');
        const opts = tuning.resolveLlamaServerOptsFromEntry(entry, { gpuTotalMiB: 10240 });
        assert.strictEqual(opts.moe, true);
        assert.strictEqual(opts.nCpuMoe, 12);
        assert.strictEqual(opts.moeCacheMiB, 768);
        assert.strictEqual(opts.moeCacheCpuShare, 0.5);
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\hy-mt3-mix12.gguf',
            port: 39281,
            ...opts,
            nGpuLayers: opts.nGpuLayers,
            contextSize: opts.contextSize,
            gpuTotalMiB: 10240,
            llamaBackend: 'cuda',
            runtimeTag: 'b12359',
            sleepIdleSeconds: 0,
        });
        assert.strictEqual(args[args.indexOf('--moe-cache-mib') + 1], '768');
        assert.strictEqual(args[args.indexOf('--moe-cache-cpu-share') + 1], '0.5');
        // Spawn may raise nCpuMoe from weight vs VRAM deficit.
        assert.ok(Number(args[args.indexOf('--n-cpu-moe') + 1]) >= 12);
    });

    it('resolveLlamaServerOptsFromEntry maps catalog llamaServer', () => {
        const opts = tuning.resolveLlamaServerOptsFromEntry({
            moe: true,
            paramBillion: 35,
            activeParamBillion: 3,
            weightGiB: 16.1,
            llamaServer: {
                flashAttn: true,
                nCpuMoe: 14,
                specType: 'draft-mtp',
                reasoning: 'off',
            },
            chatDefaults: { temperature: 0.1, topP: 0.7 },
        });
        assert.strictEqual(opts.specType, 'draft-mtp');
        assert.strictEqual(opts.flashAttn, true);
        assert.strictEqual(opts.temp, 0.1);
        assert.strictEqual(opts.moe, true);
    });

    it('forces single slot after ASR or when mode is off', () => {
        assert.strictEqual(tuning.resolveParallelSlots({
            mode: '4',
            paramBillion: 1.5,
            nGpuLayers: 99,
            gpuFreeMiB: 16384,
            afterAsr: true,
        }), 1);
        assert.strictEqual(tuning.resolveParallelSlots({
            mode: 'off',
            paramBillion: 1.5,
            nGpuLayers: 99,
            gpuFreeMiB: 16384,
        }), 1);
    });

    it('auto mode caps 7B to 2 slots on moderate VRAM', () => {
        const slots = tuning.resolveParallelSlots({
            mode: 'auto',
            paramBillion: 7,
            contextSize: 8192,
            nGpuLayers: 99,
            gpuFreeMiB: 14000,
        });
        assert.ok(slots >= 1 && slots <= 2);
    });

    it('estimateLlamaLoadMinFreeMiB scales with context for 7B', () => {
        const ctx4k = tuning.estimateLlamaLoadMinFreeMiB({ paramBillion: 7, contextSize: 4096 });
        const ctx8k = tuning.estimateLlamaLoadMinFreeMiB({ paramBillion: 7, contextSize: 8192 });
        assert.ok(ctx8k > ctx4k);
        assert.ok(ctx8k >= 7000);
    });

    it('resolveMtPostAsrSlotCap stays 1 until VRAM handoff, then scales by model', () => {
        assert.strictEqual(tuning.resolveMtPostAsrSlotCap({
            afterAsr: true,
            vramHandoffReady: false,
            paramBillion: 1.5,
        }), 1);
        assert.strictEqual(tuning.resolveMtPostAsrSlotCap({
            afterAsr: true,
            vramHandoffReady: true,
            paramBillion: 1.5,
        }), 3);
        assert.strictEqual(tuning.resolveMtPostAsrSlotCap({
            afterAsr: true,
            vramHandoffReady: true,
            paramBillion: 4,
        }), 2);
        assert.strictEqual(tuning.resolveMtPostAsrSlotCap({
            afterAsr: true,
            vramHandoffReady: true,
            paramBillion: 7,
        }), 2);
        assert.strictEqual(tuning.resolveLlamaHandoffSettleMs({ headroomOk: true }), 0);
        assert.strictEqual(tuning.resolveLlamaHandoffSettleMs({
            headroomOk: false,
            releasedOk: true,
            runtimeTag: 'b12032',
        }), 400);
        assert.strictEqual(tuning.resolveLlamaHandoffSettleMs({
            headroomOk: false,
            releasedOk: false,
            runtimeTag: 'b12032',
        }), 800);
        assert.strictEqual(tuning.resolveLlamaHandoffSettleMs({
            headroomOk: false,
            releasedOk: true,
            runtimeTag: 'b12359',
        }), 200);
        assert.strictEqual(tuning.resolveLlamaHandoffSettleMs({
            headroomOk: false,
            releasedOk: false,
            runtimeTag: 'b12359',
        }), 450);
    });

    it('buildLlamaNglAttempts omits CPU unless allowCpuFallback', () => {
        assert.deepStrictEqual(tuning.buildLlamaNglAttempts(99), [99, 40, 20]);
        assert.deepStrictEqual(tuning.buildLlamaNglAttempts(99, { allowCpuFallback: true }), [99, 40, 20, 0]);
        assert.deepStrictEqual(tuning.buildLlamaNglAttempts(0), [0]);
        assert.deepStrictEqual(tuning.buildLlamaNglAttempts(15), [15]);
    });

    it('resolveLlamaNglFallbackAction retries stall when VRAM ample, never jumps to CPU', () => {
        const ample = {
            failCode: 'gpu_load_stalled',
            nGpuLayers: 99,
            gpuFreeMiB: 14000,
            minFreeMiB: 7000,
            sameNglRetries: 0,
        };
        assert.strictEqual(tuning.resolveLlamaNglFallbackAction(ample).action, 'retry_same');
        assert.strictEqual(tuning.resolveLlamaNglFallbackAction({
            ...ample,
            sameNglRetries: 1,
        }).action, 'lower_ngl');
        assert.strictEqual(tuning.resolveLlamaNglFallbackAction({
            failCode: 'gpu_load_stalled',
            nGpuLayers: 20,
            gpuFreeMiB: 14000,
            minFreeMiB: 7000,
            sameNglRetries: 1,
            allowCpuFallback: false,
        }).action, 'lower_ngl');
    });

    it('resolveLlamaNglFallbackAction allows CPU path only on OOM when permitted', () => {
        assert.strictEqual(tuning.resolveLlamaNglFallbackAction({
            failCode: 'gpu_load_failed',
            nGpuLayers: 20,
            allowCpuFallback: true,
            oomHint: true,
        }).action, 'allow_cpu');
        assert.strictEqual(tuning.resolveLlamaNglFallbackAction({
            failCode: 'gpu_load_failed',
            nGpuLayers: 20,
            allowCpuFallback: false,
        }).action, 'lower_ngl');
    });

    it('resolveLlamaGpuStallAfterMs is longer after ASR / for 7B+', () => {
        assert.ok(tuning.resolveLlamaGpuStallAfterMs({ nGpuLayers: 99, afterAsr: true, paramBillion: 7 })
            >= 210000);
        assert.ok(tuning.resolveLlamaGpuStallAfterMs({ nGpuLayers: 99, afterAsr: false, paramBillion: 1.5 })
            >= 150000);
        assert.strictEqual(tuning.resolveLlamaGpuStallAfterMs({ nGpuLayers: 0 }), 0);
    });

    it('isLlamaGpuHeadroomAmple requires enough free MiB', () => {
        assert.strictEqual(tuning.isLlamaGpuHeadroomAmple({
            gpuFreeMiB: 12000,
            minFreeMiB: 7000,
        }), true);
        assert.strictEqual(tuning.isLlamaGpuHeadroomAmple({
            gpuFreeMiB: 2000,
            minFreeMiB: 7000,
        }), false);
    });

    it('auto FP8 KV on CUDA tight VRAM; keeps catalog types on Vulkan', () => {
        const cuda = tuning.resolveCacheTypes({
            cacheTypeK: 'q8_0',
            cacheTypeV: 'q4_0',
            llamaBackend: 'cuda',
            gpuTotalMiB: 10240,
            nGpuLayers: 99,
            parallelSlots: 1,
            runtimeTag: 'b12359',
        });
        assert.strictEqual(cuda.cacheTypeK, 'f8_e4m3');
        assert.strictEqual(cuda.cacheTypeV, 'f8_e4m3');
        assert.strictEqual(cuda.usedFp8, true);

        const vulkan = tuning.resolveCacheTypes({
            cacheTypeK: 'q8_0',
            cacheTypeV: 'q4_0',
            llamaBackend: 'vulkan',
            gpuTotalMiB: 10240,
            nGpuLayers: 99,
            runtimeTag: 'b12359',
        });
        assert.strictEqual(vulkan.cacheTypeK, 'q8_0');
        assert.strictEqual(vulkan.cacheTypeV, 'q4_0');
        assert.strictEqual(vulkan.usedFp8, false);

        const old = tuning.resolveCacheTypes({
            cacheTypeK: 'q8_0',
            cacheTypeV: 'q8_0',
            llamaBackend: 'cuda',
            gpuTotalMiB: 10240,
            nGpuLayers: 99,
            runtimeTag: 'b12032',
        });
        assert.strictEqual(old.usedFp8, false);
        assert.strictEqual(old.cacheTypeK, 'q8_0');
    });

    it('builds spawn args with moe-cache-cpu-share / sleep-idle / FP8 on v1.0', () => {
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\moe.gguf',
            port: 39281,
            contextSize: 4096,
            nGpuLayers: 40,
            moe: true,
            nCpuMoe: 18,
            gpuTotalMiB: 10240,
            llamaBackend: 'cuda',
            cacheTypeK: 'q8_0',
            cacheTypeV: 'q4_0',
            flashAttn: true,
            parallelSlots: 1,
            forceSingleSlot: true,
            runtimeTag: 'b12359',
        });
        assert.ok(args.includes('--moe-cache-mib'));
        assert.ok(args.includes('--moe-cache-cpu-share'));
        assert.strictEqual(args[args.indexOf('--moe-cache-cpu-share') + 1], '0.5');
        assert.ok(args.includes('--sleep-idle-seconds'));
        assert.strictEqual(args[args.indexOf('--sleep-idle-seconds') + 1], '300');
        assert.ok(args.includes('--cache-type-k'));
        assert.strictEqual(args[args.indexOf('--cache-type-k') + 1], 'f8_e4m3');
        assert.ok(!args.includes('-kvu'));
    });

    it('omits v1.0-only flags on older builds', () => {
        const args = tuning.buildLlamaServerSpawnArgs({
            modelPath: 'C:\\models\\moe.gguf',
            port: 39281,
            contextSize: 4096,
            nGpuLayers: 40,
            moe: true,
            nCpuMoe: 18,
            gpuTotalMiB: 10240,
            llamaBackend: 'cuda',
            cacheTypeK: 'q8_0',
            cacheTypeV: 'q4_0',
            parallelSlots: 2,
            runtimeTag: 'b12032',
            sleepIdleSeconds: 0,
        });
        assert.ok(args.includes('-kvu'));
        assert.ok(!args.includes('--moe-cache-cpu-share'));
        assert.ok(!args.includes('--sleep-idle-seconds'));
        assert.ok(!args.includes('--decode-overlap'));
        assert.strictEqual(args[args.indexOf('--cache-type-k') + 1], 'q8_0');
        // load-mode exists since b10441
        assert.ok(args.includes('--load-mode'));
    });

    it('shouldForceSingleSlot only for MTP / catalog / Murasaki', () => {
        assert.strictEqual(tuning.shouldForceSingleSlot({ moe: true }, {}, ''), false);
        assert.strictEqual(tuning.shouldForceSingleSlot({ moe: true }, {}, 'draft-mtp'), true);
        assert.strictEqual(tuning.shouldForceSingleSlot(
            { id: 'ornith-15-35b-ymq-m', moe: true },
            { forceSingleSlot: true },
            '',
        ), true);
        assert.strictEqual(tuning.shouldForceSingleSlot({ id: 'murasaki-7b' }, {}, ''), true);
    });

    it('FP8-aware slot overhead is smaller than f16 baseline', () => {
        const f16 = tuning.slotOverheadGiB(7, 8192, { kvScale: 1 });
        const fp8 = tuning.slotOverheadGiB(7, 8192, { kvScale: 0.52 });
        assert.ok(fp8 < f16);
        const slotsCuda = tuning.resolveParallelSlots({
            mode: 'auto',
            paramBillion: 1.5,
            contextSize: 4096,
            nGpuLayers: 99,
            gpuFreeMiB: 10000,
            llamaBackend: 'cuda',
            runtimeTag: 'b12359',
        });
        assert.ok(slotsCuda >= 2);
    });
});
