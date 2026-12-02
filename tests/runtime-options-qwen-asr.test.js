const assert = require('assert');
const { createRuntimeOptions } = require('../src/js/runtime-options-core');

describe('runtime-options qwenAsrRuntime', () => {
    it('keeps snapshot llamacpp when form hard-defaults to hf and select is absent', () => {
        const api = createRuntimeOptions({
            buildSavedOptionsFromForm: () => ({
                engineBackend: 'transub',
                qwenAsrRuntime: 'hf',
                timingAlignModel: 'ten',
            }),
            getSavedOptionsSnapshot: () => ({
                qwenAsrRuntime: 'llamacpp',
                timingAlignModel: 'ten',
            }),
            getPostTaskOptionsFromUi: () => ({}),
            readActiveEngineMtModelFromForm: () => '',
            readTranslateModeFromForm: () => 'smart',
        });
        const opts = api.buildRuntimeOptions();
        assert.strictEqual(opts.qwenAsrRuntime, 'llamacpp');
    });

    it('uses live select when present', () => {
        const prevDoc = global.document;
        global.document = {
            getElementById: (id) => (id === 'qwenAsrRuntimeSelect'
                ? { value: 'llamacpp' }
                : null),
        };
        try {
            const api = createRuntimeOptions({
                buildSavedOptionsFromForm: () => ({ qwenAsrRuntime: 'hf' }),
                getSavedOptionsSnapshot: () => ({ qwenAsrRuntime: 'hf' }),
                getPostTaskOptionsFromUi: () => ({}),
                readActiveEngineMtModelFromForm: () => '',
                readTranslateModeFromForm: () => 'smart',
            });
            assert.strictEqual(api.buildRuntimeOptions().qwenAsrRuntime, 'llamacpp');
        } finally {
            global.document = prevDoc;
        }
    });
});
