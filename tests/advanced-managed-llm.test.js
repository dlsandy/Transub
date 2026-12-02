const assert = require('assert');
const catalog = require('../src/js/advanced-managed-llm-catalog-core');
const entitlement = require('../src/js/advanced-entitlement-core');

describe('advanced-managed-llm-catalog-core', () => {
    it('lists curated GGUF models', () => {
        const list = catalog.listCatalog();
        assert.ok(list.length >= 8);
        assert.ok(list.every((m) => m.id && m.fileName && m.name && m.family && (m.ggufUrl || m.localOnly)));
        assert.ok(list.some((m) => m.recommended));
        assert.ok(catalog.findCatalogEntry('qwen3-4b-abliterated'));
        assert.ok(catalog.findCatalogEntry('qwen35-2b-abliterated'));
        assert.ok(catalog.findCatalogEntry('qwen3-8b-abliterated'));
        assert.ok(catalog.findCatalogEntry('qwen3-8b-abliterated-q5'));
        assert.ok(catalog.findCatalogEntry('qwen3-14b-abliterated'));
        // Retired plain ids still resolve (combo-plan / settings aliases)
        assert.strictEqual(catalog.remapRetiredChatModelId('qwen3-4b'), 'qwen3-4b-abliterated');
        assert.strictEqual(catalog.remapRetiredChatModelId('qwen3-8b'), 'qwen3-8b-abliterated');
        assert.strictEqual(catalog.remapRetiredChatModelId('qwen3-14b'), 'qwen3-14b-abliterated');
        assert.strictEqual(catalog.findCatalogEntry('qwen3-4b')?.id, 'qwen3-4b-abliterated');
        assert.strictEqual(catalog.findCatalogEntry('qwen3-8b')?.id, 'qwen3-8b-abliterated');
        assert.strictEqual(catalog.findCatalogEntry('qwen3-14b')?.id, 'qwen3-14b-abliterated');
        const remapped = catalog.normalizeManagedLlm({
            smartTranslateModelId: 'qwen3-4b',
            activeModelId: 'qwen3-8b',
        });
        assert.strictEqual(remapped.smartTranslateModelId, 'qwen3-4b-abliterated');
        assert.strictEqual(remapped.activeModelId, 'qwen3-8b-abliterated');
        assert.ok(catalog.findCatalogEntry('qwen35-9b-abliterated'));
        assert.ok(catalog.findCatalogEntry('qwen35-9b-abliterated-q5'));
        assert.ok(catalog.findCatalogEntry('qwen3-30b-a3b-abliterated'));
        assert.ok(catalog.findCatalogEntry('qwen35-35b-a3b-abliterated'));
        assert.ok(catalog.findCatalogEntry('qwen38-27b'));
        assert.ok(catalog.findCatalogEntry('qwen38-27b-iq4xs'));
        assert.ok(catalog.findCatalogEntry('qwen38-27b-abliterated'));
        assert.ok(catalog.findCatalogEntry('qwen38-27b-abliterated-iq4xs'));
        assert.ok(catalog.findCatalogEntry('qwen38-27b-abliterated-iq3xxs'));
        assert.ok(catalog.findCatalogEntry('Huihui-Qwen3.8-27B-abliterated.Q4_K_M.gguf'));
        assert.ok(catalog.findCatalogEntry('Huihui-Qwen3.8-27B-abliterated.IQ4_XS.gguf'));
        assert.ok(catalog.findCatalogEntry('Huihui-Qwen3.8-27B-abliterated-UD-IQ3_XXS.gguf'));
        assert.strictEqual(catalog.findCatalogEntry('qwen38-27b').llamaServer?.nCpuFfn, 12);
        assert.strictEqual(catalog.findCatalogEntry('qwen38-27b').moe, undefined);
        assert.strictEqual(catalog.findCatalogEntry('qwen38-27b-abliterated')?.paramBillion, 27);
        assert.strictEqual(catalog.findCatalogEntry('qwen38-27b-abliterated')?.llamaServer?.nCpuFfn, 12);
        assert.ok(catalog.isProScaleModel('qwen38-27b-abliterated'));
        assert.ok(catalog.isProScaleModel('qwen38-27b-abliterated-iq3xxs'));
        const huihui38 = catalog.resolveChatDefaults(catalog.findCatalogEntry('qwen38-27b-abliterated'));
        assert.strictEqual(huihui38?.disableThinking, true);
        assert.strictEqual(huihui38?.temperature, 0.16);
        assert.strictEqual(huihui38?.polishTemperature, 0.24);
        assert.ok(catalog.findCatalogEntry('qwen35-9b-uncensored-aggressive'));
        assert.ok(catalog.findCatalogEntry('gemma4-e2b-abliterated'));
        assert.ok(catalog.findCatalogEntry('gemma4-e4b-abliterated'));
        assert.ok(catalog.findCatalogEntry('gemma4-12b-abliterated'));
        assert.ok(catalog.findCatalogEntry('gemma4-26b-a4b-abliterated'));
        assert.ok(catalog.findCatalogEntry('Huihui-gemma-4-E4B-it-abliterated.Q4_K_M.gguf'));
        assert.ok(catalog.findCatalogEntry('Huihui-gemma-4-12B-it-abliterated.Q4_K_M.gguf'));
        assert.ok(catalog.findCatalogEntry('glm47-flash-heretic'));
        assert.ok(catalog.findCatalogEntry('Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf'));
        assert.ok(catalog.findCatalogEntry('glm-4.7-flash-heretic.Q4_K_M.gguf'));
        assert.ok(catalog.findCatalogEntry('Huihui-Qwen3-8B-abliterated-v2.Q4_K_M.gguf'));
        assert.ok(catalog.findCatalogEntry('Huihui-Qwen3-8B-abliterated-v2.Q5_K_M.gguf'));
        assert.ok(catalog.findCatalogEntry('Huihui-Qwen3.5-9B-abliterated.Q5_K_M.gguf'));
        assert.ok(catalog.findCatalogEntry('Huihui-Qwen3-30B-A3B-Instruct-2507-abliterated.Q4_K_M.gguf'));
        const qwen35u9 = catalog.findCatalogEntry('qwen35-9b-uncensored-aggressive');
        assert.strictEqual(qwen35u9?.paramBillion, 9);
        assert.ok(catalog.isProScaleModel('qwen35-9b-uncensored-aggressive'));
        const glmHeretic = catalog.findCatalogEntry('glm47-flash-heretic');
        assert.strictEqual(glmHeretic?.family, 'glm');
        assert.strictEqual(glmHeretic?.moe, true);
        assert.strictEqual(glmHeretic?.activeParamBillion, 3);
        assert.ok(catalog.isProScaleModel('glm47-flash-heretic'));
        const huihui8 = catalog.resolveChatDefaults(catalog.findCatalogEntry('qwen3-8b-abliterated'));
        assert.strictEqual(huihui8?.disableThinking, true);
        assert.strictEqual(huihui8?.temperature, 0.15);
        assert.strictEqual(huihui8?.polishTemperature, 0.23);
        assert.strictEqual(huihui8?.topP, 0.8);
        assert.strictEqual(huihui8?.repeatPenalty, 1.08);
        assert.strictEqual(huihui8?.frequencyPenalty, 0.12);
        const huihui4 = catalog.resolveChatDefaults(catalog.findCatalogEntry('qwen3-4b-abliterated'));
        assert.strictEqual(huihui4?.temperature, 0.14);
        assert.strictEqual(huihui4?.frequencyPenalty, 0.12);
        const huihui14 = catalog.resolveChatDefaults(catalog.findCatalogEntry('qwen3-14b-abliterated'));
        assert.strictEqual(huihui14?.temperature, 0.16);
        assert.strictEqual(huihui14?.polishTemperature, 0.24);
        assert.strictEqual(catalog.findCatalogEntry('qwen3-8b-abliterated-q5')?.recommended, true);
        assert.strictEqual(catalog.findCatalogEntry('qwen35-9b-abliterated-q5')?.recommended, true);
        assert.ok(!catalog.isProScaleModel('qwen35-2b-abliterated'));
        assert.ok(!catalog.isProScaleModel('qwen3-4b-abliterated'));
        assert.ok(catalog.isProScaleModel('qwen35-9b-abliterated'));
        assert.ok(catalog.isProScaleModel('qwen3-30b-a3b-abliterated'));
        assert.strictEqual(catalog.findCatalogEntry('qwen3-30b-a3b-abliterated')?.moe, true);
        assert.strictEqual(catalog.findCatalogEntry('qwen35-35b-a3b-abliterated')?.activeParamBillion, 3);
        assert.ok(!catalog.isProScaleModel('gemma4-e2b-abliterated'));
        assert.ok(!catalog.isProScaleModel('gemma4-e4b-abliterated'));
        assert.ok(catalog.isProScaleModel('gemma4-12b-abliterated'));
        assert.ok(catalog.isProScaleModel('gemma4-26b-a4b-abliterated'));
        assert.strictEqual(catalog.findCatalogEntry('gemma4-26b-a4b-abliterated')?.moe, true);
        assert.strictEqual(catalog.findCatalogEntry('gemma4-26b-a4b-abliterated')?.activeParamBillion, 4);
        assert.strictEqual(catalog.resolveChatDefaults(catalog.findCatalogEntry('gemma4-e4b-abliterated'))?.disableThinking, true);
        assert.ok(catalog.findCatalogEntry('mistral-small-24b'));
        assert.ok(catalog.findCatalogEntry('llama33-70b'));
        assert.ok(catalog.findCatalogEntry('phi4-mini'));
        assert.ok(catalog.findCatalogEntry('deepseek-r1-7b'));
        assert.ok(catalog.findCatalogEntry('deepseek-r1-32b'));
        assert.ok(catalog.findCatalogEntry('sakura-1.5b'));
        assert.ok(catalog.findCatalogEntry('sakura-7b'));
        assert.ok(catalog.findCatalogEntry('murasaki-4b-v03'));
        assert.ok(catalog.findCatalogEntry('murasaki-4b-v03-q6k'));
        assert.ok(catalog.findCatalogEntry('murasaki-4b-v03-q8'));
        assert.strictEqual(catalog.findCatalogEntry('murasaki-4b-v03-f16'), null);
        assert.strictEqual(catalog.findCatalogEntry('murasaki-8b-v02'), null);
        assert.strictEqual(catalog.findCatalogEntry('murasaki-14b-v02'), null);
        assert.ok(catalog.findCatalogEntry('orion-4b-v2608'));
        assert.ok(catalog.findCatalogEntry('translategemma-4b'));
        assert.ok(catalog.findCatalogEntry('translategemma-4-sub-e2b'));
        assert.ok(catalog.findCatalogEntry('translategemma-4-sub-e4b'));
        assert.ok(catalog.findCatalogEntry('translategemma-12b'));
        assert.ok(catalog.findCatalogEntry('translategemma-27b'));
        assert.strictEqual(catalog.findCatalogEntry('hunyuan-mt-chimera-7b-abliterated'), null);
        assert.strictEqual(catalog.findCatalogEntry('hy-mt15-7b-abliterated'), null);
        assert.ok(catalog.findCatalogEntry('hy-mt2-7b-abliterated'));
        const hyMt2Abl = catalog.findCatalogEntry('hy-mt2-7b-abliterated');
        assert.strictEqual(hyMt2Abl.family, 'hunyuan');
        assert.strictEqual(hyMt2Abl.translateOnly, true);
        assert.strictEqual(hyMt2Abl.freePipelineTranslate, true);
        assert.strictEqual(hyMt2Abl.fileName, 'HY-MT2-7B-Abliterated-Q4_K_M.gguf');
        const hyMt3Abl = catalog.findCatalogEntry('hy-mt3-30b-a3b-abliterated');
        assert.ok(hyMt3Abl);
        assert.strictEqual(hyMt3Abl.family, 'hunyuan');
        assert.strictEqual(hyMt3Abl.translateOnly, true);
        assert.strictEqual(hyMt3Abl.moe, true);
        assert.strictEqual(hyMt3Abl.activeParamBillion, 3);
        assert.strictEqual(hyMt3Abl.freePipelineTranslate, true);
        assert.strictEqual(hyMt3Abl.fileName, 'Hy-MT3-30B-A3B-abliterated-Mix-16G.gguf');
        assert.ok(catalog.findCatalogEntry('hy-mt3-30b-a3b-abliterated-mini'));
        assert.strictEqual(
            catalog.findCatalogEntry('hy-mt3-30b-a3b-abliterated-mini').fileName,
            'Hy-MT3-30B-A3B-abliterated-Mix-12G.gguf',
        );
        const tg4 = catalog.findCatalogEntry('translategemma-4b');
        assert.strictEqual(tg4.family, 'translategemma');
        assert.strictEqual(tg4.translateOnly, true);
        assert.strictEqual(tg4.llamaJinja, true);
        assert.strictEqual(tg4.freePipelineTranslate, true);
        const tgSubE2 = catalog.findCatalogEntry('translategemma-4-sub-e2b');
        assert.strictEqual(tgSubE2.family, 'translategemma');
        assert.strictEqual(tgSubE2.translateOnly, true);
        assert.strictEqual(tgSubE2.freePipelineTranslate, true);
        assert.strictEqual(tgSubE2.paramBillion, 2);
        assert.strictEqual(tgSubE2.fileName, 'translate_gemma4_sub-E2B-Q4_K_XL.gguf');
        const tgSub = catalog.findCatalogEntry('translategemma-4-sub-e4b');
        assert.strictEqual(tgSub.family, 'translategemma');
        assert.strictEqual(tgSub.translateOnly, true);
        assert.strictEqual(tgSub.freePipelineTranslate, true);
        assert.strictEqual(tgSub.fileName, 'translate_gemma4_sub-E4B-Q4_K_XL.gguf');
        assert.strictEqual(catalog.findCatalogEntry('translategemma-12b').freePipelineTranslate, false);
        assert.ok(catalog.isTranslateOnlyModel('translategemma-4b'));
        assert.ok(catalog.isTranslateOnlyModel('translategemma-4-sub-e2b'));
        assert.ok(catalog.isTranslateOnlyModel('translategemma-4-sub-e4b'));
        assert.ok(catalog.isTranslateOnlyModel('hy-mt2-7b-abliterated'));
        assert.strictEqual(catalog.isProScaleModel('translategemma-12b'), false);
        assert.ok(catalog.findCatalogEntry('ornith-15-35b-ymq-m'));
        assert.ok(catalog.findCatalogEntry('ornith-15-35b-ablit-apex-compact'));
        assert.ok(catalog.findCatalogEntry('Ornith-1.5-35B-Uncensored-YMQ-M.gguf'));
        assert.ok(catalog.findCatalogEntry('Ornith-1.5-35B-A3B-Abliterated-MTPv2-APEX-I-Compact-v2D-lite.gguf'));
        assert.ok(!catalog.findCatalogEntry('ornith-35b-heretic-apex-compact'));
        assert.ok(catalog.findCatalogEntry('spark-x25-1.7b'));
        assert.ok(catalog.findCatalogEntry('spark-x25-4b'));
        assert.ok(catalog.findCatalogEntry('Spark-X2.5-4B-Q4_K_M.gguf'));
        const spark17 = catalog.findCatalogEntry('spark-x25-1.7b');
        assert.strictEqual(spark17.family, 'spark');
        assert.strictEqual(spark17.paramBillion, 1.7);
        assert.strictEqual(spark17.freePipelineTranslate, true);
        assert.strictEqual(catalog.resolveChatDefaults(spark17)?.disableThinking, true);
        const spark4 = catalog.findCatalogEntry('spark-x25-4b');
        assert.strictEqual(spark4.draftModelId, 'spark-x25-1.7b');
        assert.strictEqual(catalog.resolveChatDefaults(spark4)?.disableThinking, true);
        const ornith = catalog.findCatalogEntry('ornith-15-35b-ymq-m');
        assert.strictEqual(ornith.family, 'ornith');
        assert.strictEqual(ornith.moe, true);
        assert.strictEqual(ornith.llamaServer?.specType, 'draft-mtp');
        assert.strictEqual(ornith.llamaServer?.cacheTypeV, 'q4_0');
        assert.strictEqual(catalog.resolveChatDefaults(ornith)?.temperature, 0.1);
        const ablit = catalog.findCatalogEntry('ornith-15-35b-ablit-apex-compact');
        assert.strictEqual(ablit.moe, true);
        assert.strictEqual(ablit.llamaServer?.nCpuMoe, 14);
        assert.ok(list.length >= 30);
        const families = catalog.listFamilies();
        assert.ok(families.length >= 4);
        assert.ok(families.every((f) => f.id && f.label));
        assert.ok(families.some((f) => f.id === 'sakura'));
        assert.ok(families.some((f) => f.id === 'ornith'));
        assert.ok(families.some((f) => f.id === 'spark'));
        const sakura = catalog.findCatalogEntry('sakura-1.5b');
        assert.strictEqual(sakura.family, 'sakura');
        assert.ok(String(sakura.note || '').includes('日'));
        // Shared with sakura-mt-catalog-core — file/url must not drift.
        const freeSakura = require('../src/js/sakura-mt-catalog-core').findCatalogEntry('sakura-1.5b');
        assert.strictEqual(sakura.fileName, freeSakura.fileName);
        assert.strictEqual(sakura.ggufUrl, freeSakura.ggufUrl);
        assert.strictEqual(sakura.sizeBytes, freeSakura.sizeBytes);
    });

    it('hides Pro-scale models until entitled', () => {
        assert.ok(catalog.isProScaleModel('qwen3-14b-abliterated'));
        assert.ok(catalog.isProScaleModel('qwen3-8b-abliterated'));
        assert.ok(catalog.isProScaleModel('qwen3-8b-abliterated-q5'));
        assert.ok(!catalog.isProScaleModel('qwen3-4b-abliterated'));
        assert.ok(catalog.isProScaleModel('deepseek-r1-7b'));
        assert.ok(catalog.isProScaleModel('llama33-70b'));
        assert.ok(catalog.isProScaleModel('ornith-15-35b-ymq-m'));
        assert.ok(catalog.isProScaleModel('ornith-15-35b-ablit-apex-compact'));
        assert.ok(!catalog.isProScaleModel('sakura-1.5b'));
        assert.ok(!catalog.isProScaleModel('spark-x25-1.7b'));
        assert.ok(!catalog.isProScaleModel('spark-x25-4b'));
        const freeList = catalog.listCatalogVisible({ entitled: false });
        assert.ok(freeList.every((m) => !catalog.isProScaleModel(m)));
        assert.ok(freeList.some((m) => m.id === 'qwen3-4b-abliterated'));
        assert.ok(freeList.some((m) => m.id === 'spark-x25-4b'));
        assert.ok(!freeList.some((m) => m.id === 'qwen3-14b-abliterated'));
        assert.ok(!freeList.some((m) => m.id === 'llama33-70b'));
        const proList = catalog.listCatalogVisible({ entitled: true });
        assert.strictEqual(proList.length, catalog.listCatalog().length);
        assert.ok(proList.some((m) => m.id === 'llama33-70b'));
        assert.ok(proList.some((m) => m.scaleTier === 'large' || m.scaleTier === 'mid'));
        const keep = catalog.listCatalogVisible({
            entitled: false,
            alwaysIncludeIds: ['qwen3-14b-abliterated'],
        });
        assert.ok(keep.some((m) => m.id === 'qwen3-14b-abliterated'));
        assert.strictEqual(catalog.getModelScaleTier('qwen3-4b-abliterated'), 'light');
        assert.strictEqual(catalog.getModelScaleTier('qwen3-8b-abliterated'), 'mid');
        assert.strictEqual(catalog.getModelScaleTier('llama33-70b'), 'large');
    });

    it('exposes pinned llama.cpp runtime package for win32-x64', () => {
        assert.strictEqual(catalog.LLAMA_CPP_TAG, 'b12359');
        assert.strictEqual(catalog.LLAMA_CPP_STABLE_SEMVER, 'v1.0.0');
        const pkg = catalog.getRuntimePackage('win32', 'x64');
        assert.ok(pkg);
        assert.strictEqual(pkg.id, 'win-vulkan-x64');
        assert.ok(pkg.url.includes(catalog.LLAMA_CPP_TAG));
        assert.ok(pkg.url.includes('vulkan'));
        assert.ok(pkg.exeName.includes('llama-server'));
        assert.strictEqual(pkg.archive, 'zip');
    });

    it('rewrites runtime package URLs to another llama.cpp tag', () => {
        assert.strictEqual(catalog.normalizeLlamaCppTag('b10999'), 'b10999');
        assert.strictEqual(catalog.normalizeLlamaCppTag('v1.2.3-b10999'), 'b10999');
        assert.strictEqual(catalog.normalizeLlamaCppTag('v0.4.0'), '');
        const base = catalog.getRuntimePackage('win32', 'x64', 'win-cuda12-x64');
        assert.ok(base);
        const next = catalog.rewriteRuntimePackageTag(base, 'b10999');
        assert.ok(next);
        assert.strictEqual(next.tag, 'b10999');
        assert.ok(next.url.includes('/download/b10999/'));
        assert.ok(next.url.includes('llama-b10999-'));
        assert.ok(!next.url.includes(catalog.LLAMA_CPP_TAG));
        assert.ok(String(next.companionUrl || '').includes('/download/b10999/'));
        assert.ok(String(next.companionUrl || '').includes('cudart'));
        const same = catalog.rewriteRuntimePackageTag(base, catalog.LLAMA_CPP_TAG);
        assert.strictEqual(same.url, base.url);
        assert.strictEqual(same.companionUrl, base.companionUrl);
        // Semver stub must not rewrite into llama-v0.4.0-bin-… (404)
        const stub = catalog.rewriteRuntimePackageTag(base, 'v0.4.0');
        assert.strictEqual(stub.url, base.url);
        assert.strictEqual(stub.tag, base.tag || catalog.LLAMA_CPP_TAG);
    });

    it('allows selecting CUDA 12/13 runtime on win32-x64', () => {
        const choices = catalog.listRuntimePackages('win32', 'x64');
        assert.ok(choices.some((p) => p.id === 'win-vulkan-x64'));
        assert.ok(choices.some((p) => p.id === 'win-cuda12-x64'));
        assert.ok(choices.some((p) => p.id === 'win-cuda13-x64'));
        assert.ok(choices.some((p) => p.id === 'win-rocm-x64'));
        assert.ok(choices.some((p) => p.id === 'win-sycl-x64'));
        const cuda12 = catalog.getRuntimePackage('win32', 'x64', 'win-cuda12-x64');
        assert.ok(cuda12);
        assert.strictEqual(cuda12.backend, 'cuda');
        assert.ok(cuda12.url.includes('cuda-12.4'));
        assert.ok(String(cuda12.companionUrl || '').includes('cudart-llama-bin-win-cuda-12.4'));
        const cuda13 = catalog.getRuntimePackage('win32', 'x64', 'win-cuda13-x64');
        assert.ok(cuda13);
        assert.strictEqual(cuda13.backend, 'cuda');
        assert.ok(cuda13.url.includes('cuda-13.5'));
        assert.ok(String(cuda13.companionUrl || '').includes('cudart-llama-bin-win-cuda-13.5'));
        const rocm = catalog.getRuntimePackage('win32', 'x64', 'win-rocm-x64');
        assert.ok(rocm);
        assert.strictEqual(rocm.backend, 'rocm');
        assert.ok(rocm.url.includes('rocm-10.0'));
        const sycl = catalog.getRuntimePackage('win32', 'x64', 'win-sycl-x64');
        assert.ok(sycl);
        assert.strictEqual(sycl.backend, 'sycl');
        assert.ok(sycl.url.includes('sycl'));
        assert.strictEqual(catalog.normalizeRuntimeId('win-cuda12-x64', 'win32', 'x64'), 'win-cuda12-x64');
        assert.strictEqual(catalog.normalizeRuntimeId('win-cuda13-x64', 'win32', 'x64'), 'win-cuda13-x64');
        assert.strictEqual(catalog.normalizeRuntimeId('win-rocm-x64', 'win32', 'x64'), 'win-rocm-x64');
        assert.strictEqual(catalog.normalizeRuntimeId('win-sycl-x64', 'win32', 'x64'), 'win-sycl-x64');
        assert.strictEqual(catalog.normalizeRuntimeId('', 'win32', 'x64'), 'win-vulkan-x64');
        assert.strictEqual(catalog.normalizeRuntimeId('nope', 'win32', 'x64'), 'win-vulkan-x64');
        // NVIDIA 机器：空偏好默认 CUDA 12；驱动 CUDA 13+ 时默认 CUDA 13
        assert.strictEqual(
            catalog.normalizeRuntimeId('', 'win32', 'x64', { preferCuda: true }),
            'win-cuda12-x64',
        );
        assert.strictEqual(
            catalog.getDefaultRuntimeId('win32', 'x64', { preferCuda: true }),
            'win-cuda12-x64',
        );
        assert.strictEqual(
            catalog.normalizeManagedLlm({}, { preferCuda: true }).runtimeId,
            'win-cuda12-x64',
        );
        assert.strictEqual(
            catalog.normalizeRuntimeId('', 'win32', 'x64', { preferCuda: true, cudaVersion: '13.3' }),
            'win-cuda13-x64',
        );
        assert.strictEqual(
            catalog.getDefaultRuntimeId('win32', 'x64', { preferCuda: true, cudaVersion: '12.8' }),
            'win-cuda12-x64',
        );
        assert.strictEqual(
            catalog.normalizeManagedLlm({}, { preferCuda: true, cudaVersion: '13.0' }).runtimeId,
            'win-cuda13-x64',
        );
        // AMD：默认 ROCm
        assert.strictEqual(
            catalog.normalizeRuntimeId('', 'win32', 'x64', { preferRocm: true }),
            'win-rocm-x64',
        );
        assert.strictEqual(
            catalog.getDefaultRuntimeId('win32', 'x64', { preferRocm: true }),
            'win-rocm-x64',
        );
        assert.strictEqual(
            catalog.normalizeManagedLlm({}, { preferRocm: true }).runtimeId,
            'win-rocm-x64',
        );
        const rocmFirst = catalog.listRuntimePackages('win32', 'x64', { preferRocm: true });
        assert.strictEqual(rocmFirst[0]?.id, 'win-rocm-x64');
        // Intel Arc：默认 SYCL
        assert.strictEqual(
            catalog.normalizeRuntimeId('', 'win32', 'x64', { preferSycl: true }),
            'win-sycl-x64',
        );
        assert.strictEqual(
            catalog.getDefaultRuntimeId('win32', 'x64', { preferSycl: true }),
            'win-sycl-x64',
        );
        assert.strictEqual(
            catalog.normalizeManagedLlm({}, { preferSycl: true }).runtimeId,
            'win-sycl-x64',
        );
        const syclFirst = catalog.listRuntimePackages('win32', 'x64', { preferSycl: true });
        assert.strictEqual(syclFirst[0]?.id, 'win-sycl-x64');
        // 已显式选 Vulkan 时不因 preferCuda 覆盖
        assert.strictEqual(
            catalog.normalizeManagedLlm({ runtimeId: 'win-vulkan-x64' }, { preferCuda: true, cudaVersion: '13.3' }).runtimeId,
            'win-vulkan-x64',
        );
        assert.strictEqual(
            catalog.pickInstallRuntimeId('win-vulkan-x64', 'win32', 'x64', { preferCuda: true, cudaVersion: '13.3' }),
            'win-cuda13-x64',
        );
        assert.strictEqual(
            catalog.pickInstallRuntimeId('win-vulkan-x64', 'win32', 'x64', { preferCuda: true, cudaVersion: '12.4' }),
            'win-cuda12-x64',
        );
        assert.strictEqual(
            catalog.pickInstallRuntimeId('win-vulkan-x64', 'win32', 'x64', { preferRocm: true }),
            'win-rocm-x64',
        );
        assert.strictEqual(
            catalog.pickInstallRuntimeId('win-vulkan-x64', 'win32', 'x64', { preferSycl: true }),
            'win-sycl-x64',
        );
        assert.strictEqual(
            catalog.pickInstallRuntimeId('win-cuda13-x64', 'win32', 'x64', {}),
            'win-cuda13-x64',
        );
        assert.strictEqual(
            catalog.pickInstallRuntimeId('', 'win32', 'x64', {}),
            'win-vulkan-x64',
        );
        assert.strictEqual(
            catalog.isInstalledRuntimeAcceptable('win-cuda13-x64', 'win-cuda12-x64'),
            true,
        );
        assert.strictEqual(
            catalog.isInstalledRuntimeAcceptable('win-cuda13-x64', 'win-vulkan-x64'),
            true,
        );
        assert.strictEqual(
            catalog.isInstalledRuntimeAcceptable('win-cuda12-x64', 'win-cuda13-x64'),
            false,
        );
        assert.strictEqual(
            catalog.isInstalledRuntimeAcceptable('win-vulkan-x64', 'win-cuda13-x64'),
            false,
        );
        assert.strictEqual(
            catalog.isInstalledRuntimeAcceptable('win-rocm-x64', 'win-vulkan-x64'),
            true,
        );
        assert.strictEqual(
            catalog.isInstalledRuntimeAcceptable('win-sycl-x64', 'win-vulkan-x64'),
            true,
        );
        const cuda12First = catalog.listRuntimePackages('win32', 'x64', { preferCuda: true });
        assert.strictEqual(cuda12First[0]?.id, 'win-cuda12-x64');
        const cuda13First = catalog.listRuntimePackages('win32', 'x64', {
            preferCuda: true,
            cudaVersion: '13.3',
        });
        assert.strictEqual(cuda13First[0]?.id, 'win-cuda13-x64');
        // CUDA id is not valid on macOS — fall back to platform default
        assert.strictEqual(catalog.normalizeRuntimeId('win-cuda12-x64', 'darwin', 'arm64'), 'macos-arm64');
        assert.strictEqual(catalog.normalizeRuntimeId('win-cuda13-x64', 'darwin', 'arm64'), 'macos-arm64');
        assert.strictEqual(catalog.normalizeRuntimeId('win-rocm-x64', 'darwin', 'arm64'), 'macos-arm64');
        assert.strictEqual(catalog.normalizeRuntimeId('win-sycl-x64', 'darwin', 'arm64'), 'macos-arm64');
        // Linux：Vulkan / ROCm / SYCL 可选
        const linuxChoices = catalog.listRuntimePackages('linux', 'x64');
        assert.ok(linuxChoices.some((p) => p.id === 'ubuntu-vulkan-x64'));
        assert.ok(linuxChoices.some((p) => p.id === 'ubuntu-rocm-x64'));
        assert.ok(linuxChoices.some((p) => p.id === 'ubuntu-sycl-x64'));
        assert.strictEqual(
            catalog.normalizeRuntimeId('', 'linux', 'x64', { preferRocm: true }),
            'ubuntu-rocm-x64',
        );
        assert.strictEqual(
            catalog.normalizeRuntimeId('', 'linux', 'x64', { preferSycl: true }),
            'ubuntu-sycl-x64',
        );
    });

    it('normalizes managed llm and source', () => {
        assert.strictEqual(catalog.normalizeLlmSource('managed'), 'managed');
        assert.strictEqual(catalog.normalizeLlmSource('byok'), 'byok');
        assert.strictEqual(catalog.normalizeLlmSource(''), 'byok');
        const m = catalog.normalizeManagedLlm({
            activeModelId: 'qwen3-4b-abliterated',
            smartTranslateModelId: 'sakura-1.5b',
            pulledIds: ['qwen3-4b-abliterated', '', 'qwen3-4b-abliterated'],
            serverPort: 39281,
            nGpuLayers: 99,
            runtimeId: 'win-cuda12-x64',
        });
        assert.strictEqual(m.activeModelId, 'qwen3-4b-abliterated');
        // Translate-only cannot occupy the smart/dialog polish slot.
        assert.strictEqual(m.smartTranslateModelId, '');
        assert.strictEqual(
            catalog.resolveDraftModelEntry('qwen3-8b-abliterated')?.id,
            'qwen35-2b-abliterated',
        );
        if (process.platform === 'win32' && process.arch === 'x64') {
            assert.strictEqual(m.runtimeId, 'win-cuda12-x64');
        }
        // Cleared translate-only smart → empty (no fallback to reconstruct activeModelId).
        assert.strictEqual(
            catalog.resolveSmartTranslateModelId(m),
            '',
        );
        assert.strictEqual(
            catalog.resolveSmartTranslateModelId({ activeModelId: 'qwen3-4b-abliterated', smartTranslateModelId: '' }),
            '',
        );
        assert.strictEqual(
            catalog.resolveSmartTranslateModelId({
                activeModelId: 'sakura-7b',
                smartTranslateModelId: 'sakura-1.5b',
            }),
            '',
        );
        assert.strictEqual(
            catalog.resolveSmartTranslateModelId({
                activeModelId: 'qwen3-4b-abliterated',
                smartTranslateModelId: 'qwen3-14b-abliterated',
            }),
            'qwen3-14b-abliterated',
        );
        const choice = catalog.resolveSmartTranslateModelChoice({
            activeModelId: 'qwen3-4b-abliterated',
            smartTranslateModelId: 'sakura-7b',
        });
        assert.strictEqual(choice.modelId, '');
        assert.strictEqual(choice.requestedId, '');
        assert.ok(catalog.getSmartTranslateModelBlock('sakura-7b')?.ok === false);
        assert.ok(catalog.getSmartTranslateModelBlock('hy-mt2-7b-abliterated')?.ok === false);
        assert.ok(catalog.getSmartTranslateModelBlock('translategemma-4-sub-e4b')?.ok === false);
        assert.ok(catalog.getSmartTranslateModelBlock('sakura-galtransl-7b-q6k')?.ok === false);
        assert.ok(catalog.getSmartTranslateModelBlock('hy-mt2-7b')?.ok === false);
        assert.strictEqual(catalog.getSmartTranslateModelBlock('qwen3-4b-abliterated'), null);
        assert.ok(catalog.isSmartTranslateLiteModel('sakura-7b'));
        assert.ok(catalog.getReconstructModelBlock('sakura-7b'));
        assert.strictEqual(catalog.getReconstructModelBlock('qwen3-4b-abliterated'), null);
        assert.strictEqual(catalog.pickHybridBriefModelId({
            requestedId: 'qwen3-8b-abliterated',
            installedIds: ['qwen3-8b-abliterated', 'qwen35-2b-abliterated', 'sakura-7b'],
        }), 'qwen35-2b-abliterated');
        assert.strictEqual(catalog.pickHybridBriefModelId({
            requestedId: 'qwen3-4b-abliterated',
            installedIds: ['qwen3-4b-abliterated', 'qwen35-2b-abliterated'],
        }), 'qwen3-4b-abliterated');
        assert.strictEqual(catalog.pickHybridBriefModelId({
            requestedId: 'qwen3-4b-abliterated',
            installedIds: ['qwen3-4b-abliterated', 'sakura-1.5b'],
        }), 'qwen3-4b-abliterated');
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'qwen3-4b-abliterated',
            installedIds: ['qwen3-4b-abliterated', 'qwen35-2b-abliterated'],
        }), 'qwen3-4b-abliterated');
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'qwen3-14b-abliterated',
            installedIds: ['qwen35-2b-abliterated', 'qwen3-4b-abliterated', 'sakura-7b'],
        }), 'qwen3-4b-abliterated');
        // Same Instruct line, different quant: prefer sibling over unrelated ~7B.
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'qwen35-9b-abliterated',
            installedIds: ['qwen35-9b-abliterated-q5', 'qwen3-4b-abliterated'],
            forChat: true,
        }), 'qwen35-9b-abliterated-q5');
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'qwen35-9b-abliterated-q5',
            installedIds: ['qwen35-9b-abliterated', 'qwen3-4b-abliterated'],
            forChat: true,
        }), 'qwen35-9b-abliterated');
        assert.ok(catalog.isSmartTranslateQuantSibling(
            'qwen35-9b-abliterated',
            'qwen35-9b-abliterated-q5',
        ));
        assert.ok(!catalog.isSmartTranslateQuantSibling('qwen35-9b-abliterated-q5', 'qwen3-4b-abliterated'));
        assert.strictEqual(
            catalog.modelQuantFamilyKey('qwen35-9b-abliterated-q5'),
            catalog.modelQuantFamilyKey('qwen35-9b-abliterated'),
        );
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'qwen3-4b-abliterated',
            installedIds: ['sakura-7b'],
        }), 'qwen3-4b-abliterated');
        // Sentence-MT picker may keep explicit lite ids when they are installed.
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'sakura-7b',
            installedIds: ['sakura-7b', 'qwen3-4b-abliterated'],
        }), 'sakura-7b');
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'hy-mt2-7b-abliterated',
            installedIds: ['hy-mt2-7b-abliterated', 'qwen3-4b-abliterated'],
        }), 'hy-mt2-7b-abliterated');
        // Chat path: remap all translate-only families to Instruct.
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'sakura-galtransl-7b-q6k',
            installedIds: ['qwen3-4b-abliterated', 'qwen35-2b-abliterated'],
            forChat: true,
        }), 'qwen3-4b-abliterated');
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'hy-mt2-7b',
            installedIds: ['qwen3-4b-abliterated', 'hy-mt2-7b'],
            forChat: true,
        }), 'qwen3-4b-abliterated');
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'translategemma-4-sub-e4b',
            installedIds: ['qwen3-4b-abliterated', 'translategemma-4-sub-e4b'],
            forChat: true,
        }), 'qwen3-4b-abliterated');
        // Chat-only installed list + lite request → remap (not echo lite).
        assert.strictEqual(catalog.pickInstalledSmartTranslateModelId({
            requestedId: 'sakura-7b',
            installedIds: ['qwen3-4b-abliterated'],
        }), 'qwen3-4b-abliterated');
        assert.deepStrictEqual(m.pulledIds, ['qwen3-4b-abliterated']);
        assert.strictEqual(m.serverPort, 39281);
        assert.strictEqual(m.nGpuLayers, 99);
        assert.deepStrictEqual(m.labModels, []);
    });

    it('normalizes laboratory GGUF models into managed llm', () => {
        const entry = catalog.normalizeLabModelEntry({
            name: 'Custom Qwen',
            ggufUrl: 'https://example.com/models/Foo-Q4_K_M.gguf',
            paramBillion: 7,
        });
        assert.ok(entry);
        assert.strictEqual(entry.fileName, 'Foo-Q4_K_M.gguf');
        assert.ok(entry.id.startsWith('lab-'));
        assert.strictEqual(entry.experimental, true);
        assert.strictEqual(entry.familyLabel, '实验');
        const managed = catalog.normalizeManagedLlm({
            labModels: [entry, { fileName: 'bad.txt' }, entry],
        });
        assert.strictEqual(managed.labModels.length, 1);
        assert.strictEqual(managed.labModels[0].id, entry.id);
        const found = catalog.findCatalogEntry(entry.id, { labModels: managed.labModels });
        assert.ok(found);
        assert.strictEqual(found.fileName, 'Foo-Q4_K_M.gguf');
        const locked = catalog.listCatalogVisible({
            entitled: false,
            labModels: managed.labModels,
        });
        assert.ok(!locked.some((m) => m.id === entry.id));
        const visible = catalog.listCatalogVisible({
            entitled: true,
            labModels: managed.labModels,
        });
        assert.ok(visible.some((m) => m.id === entry.id && m.experimental));
        const fromBlob = catalog.normalizeLabModelEntry({
            ggufUrl: 'https://huggingface.co/org/repo/blob/main/Model-Q4_K_M.gguf',
        });
        assert.ok(fromBlob);
        assert.ok(fromBlob.ggufUrl.includes('/resolve/main/'));
        assert.ok(!fromBlob.ggufUrl.includes('/blob/'));
    });

    it('marks free pipeline translate whitelist (≤7B, plus Sakura/GalTransl any size)', () => {
        assert.strictEqual(catalog.FREE_PIPELINE_TRANSLATE_MAX_B, 7);
        assert.ok(catalog.isFreePipelineTranslateModel('qwen3-4b-abliterated'));
        assert.ok(catalog.isFreePipelineTranslateModel('qwen35-2b-abliterated'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-1.5b'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-galtransl-7b'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-galtransl-7b-q6k'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-galtransl-v4-4b'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-14b'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-14b-q4km'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-14b-q6k'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-14b-qwen3'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-8b-qwen3'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-galtransl-14b'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-galtransl-14b-q4km'));
        assert.ok(catalog.isFreePipelineTranslateModel('sakura-galtransl-14b-q6k'));
        assert.ok(catalog.isFreePipelineTranslateModel('murasaki-4b-v03'));
        assert.ok(catalog.isFreePipelineTranslateModel('murasaki-4b-v03-q6k'));
        assert.ok(catalog.isFreePipelineTranslateModel('murasaki-4b-v03-q8'));
        assert.ok(catalog.isFreePipelineTranslateModel('orion-4b-v2608'));
        assert.strictEqual(catalog.findCatalogEntry('sakura-galtransl-v4-4b').paramBillion, 4);
        assert.strictEqual(catalog.findCatalogEntry('sakura-galtransl-14b').paramBillion, 14);
        assert.ok(catalog.isFreePipelineTranslateModel('phi35-mini'));
        assert.ok(catalog.isFreePipelineTranslateModel('phi4-mini'));
        assert.ok(!catalog.isFreePipelineTranslateModel('qwen3-14b-abliterated'));
        assert.ok(!catalog.isFreePipelineTranslateModel('qwen3-8b-abliterated'));
        assert.ok(!catalog.isFreePipelineTranslateModel('deepseek-r1-7b'));
        assert.ok(!catalog.isFreePipelineTranslateModel('llama31-8b'));
        assert.ok(!catalog.isFreePipelineTranslateModel('translategemma-12b'));
        const free = catalog.listFreePipelineTranslateModels();
        assert.ok(free.length >= 8);
        assert.ok(free.every((m) => m.freePipelineTranslate === true));
        assert.ok(free.every((m) => (
            m.paramBillion <= 7
            || /galtransl|murasaki/i.test(m.id)
            || /^sakura-/i.test(m.id)
        )));
        assert.ok(!free.some((m) => /^transub-ja/i.test(m.id)));
        assert.ok(!catalog.isProScaleModel('sakura-14b'));
        assert.ok(!catalog.isProScaleModel('sakura-galtransl-14b-q6k'));
        assert.ok(!catalog.isProScaleModel('murasaki-4b-v03'));
        assert.ok(!catalog.isProScaleModel('murasaki-4b-v03-q6k'));
        assert.ok(!catalog.isProScaleModel('murasaki-4b-v03-q8'));
        assert.ok(catalog.isTranslateOnlyModel('murasaki-4b-v03'));
        assert.ok(catalog.isTranslateOnlyModel('murasaki-4b-v03-q8'));
        assert.ok(!catalog.isTranslateOnlyModel('murasaki-4b-v03-f16'));
        assert.ok(catalog.isTranslateOnlyModel('orion-4b-v2608'));
    });

    it('remaps retired transub-ja ids in normalizeManagedLlm', () => {
        const n = catalog.normalizeManagedLlm({
            activeModelId: 'transub-ja-1.5b-q4km',
            smartTranslateModelId: 'transub-ja-1.5b-f16',
            pulledIds: ['transub-ja-1.5b-q4km', 'sakura-1.5b'],
        });
        assert.strictEqual(n.activeModelId, 'sakura-1.5b');
        assert.strictEqual(n.smartTranslateModelId, '');
        assert.deepStrictEqual(n.pulledIds, ['sakura-1.5b']);
    });

    it('marks Sakura as translate-only and blocks reconstruct', () => {
        assert.ok(catalog.isTranslateOnlyModel('sakura-1.5b'));
        assert.ok(catalog.isTranslateOnlyModel('sakura-7b'));
        assert.ok(catalog.isTranslateOnlyModel('Sakura-7B-Qwen2.5'));
        assert.ok(catalog.isTranslateOnlyModel('sakura-galtransl-7b-q6k'));
        assert.ok(catalog.isTranslateOnlyModel('murasaki-4b-v03'));
        assert.ok(catalog.isTranslateOnlyModel('hy-mt2-7b'));
        // Id-pattern fallback: translate-only even without proprietary catalog row.
        assert.ok(catalog.isTranslateOnlyModel('hy-mt2-30b-a3b-heretic'));
        assert.ok(catalog.isTranslateOnlyModel('hy-mt2-30b-a3b-heretic-mini'));
        assert.ok(catalog.isTranslateOnlyModel('hy-mt2-30b-a3b-heretic-quality'));
        const hy30 = catalog.findCatalogEntry('hy-mt2-30b-a3b-heretic');
        if (hy30) {
            assert.strictEqual(hy30.moe, true);
            assert.strictEqual(hy30.activeParamBillion, 3);
            assert.strictEqual(hy30.llamaServer?.nCpuMoe, 18);
            assert.strictEqual(hy30.llamaServer?.nGpuLayers, 40);
            assert.strictEqual(hy30.contextSize, 4096);
            assert.strictEqual(hy30.freePipelineTranslate, true);
            assert.ok(catalog.getSmartTranslateModelBlock('hy-mt2-30b-a3b-heretic')?.ok === false);
            const hyMini = catalog.findCatalogEntry('hy-mt2-30b-a3b-heretic-mini');
            assert.strictEqual(hyMini?.llamaServer?.nCpuMoe, 12);
            assert.strictEqual(hyMini?.llamaServer?.nGpuLayers, 60);
            assert.strictEqual(hyMini?.weightGiB, 10.5);
        }
        assert.ok(!catalog.isTranslateOnlyModel('qwen3-4b-abliterated'));
        assert.ok(!catalog.supportsAdvancedReconstruct('sakura-1.5b'));
        assert.ok(catalog.supportsAdvancedReconstruct('qwen3-4b-abliterated'));
        const block = catalog.getReconstructModelBlock('sakura-1.5b');
        assert.ok(block);
        assert.strictEqual(block.code, 'model_translate_only');
        assert.ok(String(block.error).includes('翻译专用'));
        assert.strictEqual(catalog.getReconstructModelBlock('qwen3-14b-abliterated'), null);
        const sakura = catalog.findCatalogEntry('sakura-1.5b');
        assert.strictEqual(sakura.translateOnly, true);
    });
});

describe('advanced-entitlement-core llm source', () => {
    it('persists llmSource and managedLlm in doc normalize', () => {
        const doc = entitlement.normalizeAdvancedDoc({
            llmSource: 'managed',
            managedLlm: { activeModelId: 'qwen3-14b-abliterated', serverPort: 40000 },
            byok: { provider: 'openai', baseUrl: 'http://x', model: 'm' },
        });
        assert.strictEqual(doc.llmSource, 'managed');
        assert.strictEqual(doc.managedLlm.activeModelId, 'qwen3-14b-abliterated');
        assert.strictEqual(doc.managedLlm.smartTranslateModelId, '');
        assert.strictEqual(doc.managedLlm.serverPort, 40000);
        assert.strictEqual(doc.byok.model, 'm');
        const empty = entitlement.emptyAdvancedDoc();
        assert.strictEqual(empty.llmSource, 'byok');
        assert.ok(empty.managedLlm);
        assert.ok(empty.managedLlm.serverPort);
    });
});

describe('advanced-managed-llm buildManagedStatus', () => {
    it('keeps explicit empty smartTranslateModelId without resolving to active', () => {
        const managedApi = require('../electron/advanced-managed-llm');
        const status = managedApi.buildManagedStatus({
            llmSource: 'managed',
            managedLlm: {
                activeModelId: 'qwen3-4b-abliterated',
                smartTranslateModelId: '',
            },
        }, { entitled: true });
        assert.strictEqual(status.smartTranslateModelId, '');
        assert.strictEqual(status.smartTranslateResolvedId, '');
        assert.strictEqual(status.smartTranslateModel, null);
        assert.strictEqual(status.activeModelId, 'qwen3-4b-abliterated');
    });
});
