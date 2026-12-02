'use strict';

const assert = require('assert');
const series = require('../src/js/engine-models-series-core.js');

describe('engine-models-series-core', () => {
    it('splits Qwen family into finer series lines', () => {
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'qwen3-4b-abliterated', group: 'llm', family: 'qwen',
        }).key, 'qwen25');
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'qwen3-8b', group: 'llm', family: 'qwen',
        }).key, 'qwen3');
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'qwen3-8b-abliterated', group: 'llm', family: 'qwen', name: 'Abliterated',
        }).key, 'qwen3-abliterated');
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'qwen35-9b-abliterated-q5', group: 'llm', family: 'qwen', name: 'Abliterated Q5',
        }).key, 'qwen35-abliterated');
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'sakura-galtransl-14b', group: 'llm', family: 'sakura',
        }).key, 'galtransl');
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'sakura-14b', group: 'mt', family: 'sakura',
        }).key, 'sakura');
    });


    it('groups ASR whisper / qwen3-asr / parakeet', () => {
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'whisper-large-v3', group: 'asr',
        }).key, 'whisper');
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'anime-whisper', group: 'asr',
        }).key, 'whisper');
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'qwen3-asr-1.7b', group: 'asr',
        }).key, 'qwen3-asr');
        assert.strictEqual(series.resolveEngineModelSeries({
            id: 'parakeet-tdt-0.6b-v3', group: 'asr',
        }).key, 'parakeet');
    });

    it('merges quant siblings into one variant line', () => {
        const variants = series.groupQuantVariants([
            { id: 'sakura-14b', name: 'Sakura 14B IQ4', paramBillion: 14 },
            { id: 'sakura-14b-q4km', name: 'Sakura 14B Q4_K_M', paramBillion: 14 },
            { id: 'sakura-14b-q6k', name: 'Sakura 14B Q6_K', paramBillion: 14 },
            { id: 'sakura-14b-qwen3', name: 'Sakura 14B Qwen3', paramBillion: 14 },
            { id: 'sakura-7b', name: 'Sakura 7B', paramBillion: 7, installed: true },
        ]);
        assert.strictEqual(variants.length, 3);
        const fourteen = variants.find((v) => v.key === 'sakura-14b');
        assert.ok(fourteen);
        assert.strictEqual(fourteen.items.length, 3);
        assert.ok(variants.some((v) => v.key === 'sakura-14b-qwen3'));
        assert.strictEqual(series.quantLabelForItem({ id: 'sakura-14b-q4km', name: 'Q4_K_M' }), 'Q4_K_M');
        assert.strictEqual(series.quantLabelForItem({ id: 'murasaki-4b-v03-q6k' }), 'Q6_K');
    });

    it('builds series cards and compact-filters secondary lines', () => {
        const items = [
            { id: 'whisper-tiny', name: 'Whisper tiny', group: 'asr', installed: true, recommended: true },
            { id: 'whisper-large-v3', name: 'Whisper large-v3', group: 'asr', installed: false },
            { id: 'sensevoice-small', name: 'SenseVoice', group: 'asr', installed: false },
            { id: 'qwen3-4b-abliterated', name: 'Huihui Qwen3 4B Abliterated', group: 'llm', family: 'qwen', paramBillion: 7, recommended: true },
            { id: 'qwen3-14b-abliterated', name: 'Qwen2.5 32B', group: 'llm', family: 'qwen', paramBillion: 32 },
            { id: 'phi4-mini', name: 'Phi 4', group: 'llm', family: 'phi', paramBillion: 4 },
        ];
        const grouped = series.groupPickItemsIntoSeries(items);
        assert.ok(grouped.some((s) => s.key === 'whisper' && s.totalCount === 2));
        assert.ok(grouped.some((s) => s.key === 'qwen25' && s.totalCount === 2));
        const compact = series.filterSeriesForCompactView(grouped, {
            compact: true,
            classifyHardwareFit: () => ({ level: 'over' }),
        });
        assert.ok(compact.visible.some((s) => s.key === 'whisper'));
        assert.ok(compact.visible.some((s) => s.key === 'qwen25'));
        assert.ok(compact.hiddenCount >= 1);
        assert.ok(!compact.visible.some((s) => s.key === 'phi' || s.key === 'fam:phi' || s.key.startsWith('phi')));
    });

    it('pickDefaultModelId prefers installed then recommended', () => {
        const id = series.pickDefaultModelId([
            { id: 'a', recommended: true },
            { id: 'b', installed: true },
            { id: 'c' },
        ]);
        assert.strictEqual(id, 'b');
        assert.strictEqual(series.pickDefaultModelId([
            { id: 'a', recommended: true },
            { id: 'c' },
        ], 'c'), 'c');
    });
});
