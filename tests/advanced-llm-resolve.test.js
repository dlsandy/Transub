const assert = require('assert');
const Module = require('module');
const path = require('path');

const RESOLVE_PATH = path.resolve(__dirname, '../electron/advanced-llm-resolve.js');
const MANAGED_PATH = path.resolve(__dirname, '../electron/advanced-managed-llm.js');

function loadResolveWithManagedStub(stub) {
    delete require.cache[RESOLVE_PATH];
    delete require.cache[MANAGED_PATH];
    const original = Module._load;
    Module._load = function patched(request, parent, isMain) {
        if (request === './advanced-managed-llm' || request === MANAGED_PATH) {
            return stub;
        }
        return original(request, parent, isMain);
    };
    try {
        return require(RESOLVE_PATH);
    } finally {
        Module._load = original;
    }
}

describe('advanced-llm-resolve', () => {
    afterEach(() => {
        delete require.cache[RESOLVE_PATH];
        delete require.cache[MANAGED_PATH];
    });

    it('remaps translate-only reconstruct picks to smartTranslateModelId before ensure', async () => {
        let ensureId = '';
        const { resolveAdvancedLlmConfig } = loadResolveWithManagedStub({
            resolveManagedEndpoint: async (_doc, opts) => {
                ensureId = String(opts?.activeModelId || '');
                return {
                    ok: true,
                    source: 'managed',
                    modelId: ensureId,
                    model: ensureId,
                    baseUrl: 'http://127.0.0.1:39281',
                    apiKey: 'local',
                };
            },
        });
        const res = await resolveAdvancedLlmConfig({
            llmSource: 'managed',
            managedLlm: {
                activeModelId: 'hy-mt2-30b-a3b-heretic-mini',
                smartTranslateModelId: 'qwen38-27b-iq4xs',
            },
        }, { requireReconstructCapable: true });
        assert.strictEqual(res.ok, true);
        assert.strictEqual(ensureId, 'qwen38-27b-iq4xs');
        assert.strictEqual(res.modelId, 'qwen38-27b-iq4xs');
        assert.strictEqual(res.remappedFrom, 'hy-mt2-30b-a3b-heretic-mini');
    });

    it('still blocks when no chat-capable model is configured', async () => {
        let ensureCalls = 0;
        const { resolveAdvancedLlmConfig } = loadResolveWithManagedStub({
            resolveManagedEndpoint: async () => {
                ensureCalls += 1;
                return { ok: true, source: 'managed', modelId: 'hy-mt2-30b-a3b-heretic-mini' };
            },
        });
        const res = await resolveAdvancedLlmConfig({
            llmSource: 'managed',
            managedLlm: {
                activeModelId: 'hy-mt2-30b-a3b-heretic-mini',
                smartTranslateModelId: 'hy-mt2-30b-a3b-heretic-mini',
            },
        }, { requireReconstructCapable: true });
        assert.strictEqual(res.ok, false);
        assert.strictEqual(res.code, 'model_translate_only');
        assert.strictEqual(ensureCalls, 0);
    });
});
