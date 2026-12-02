const assert = require('assert');
const {
    normalizeComboPlan,
} = require('../src/js/combo-plans-core.js');
const {
    inferHardwareTierFromProbe,
    resolvePreferredTier,
    resolveTranslateMode,
    recommendComboPlan,
    buildActiveComboChipLabel,
    normalizeRecommendPrefs,
    emptyRecommendPrefs,
    QUALITY_BIAS_LABELS,
    DEPTH_LABELS,
} = require('../src/js/combo-plans-recommend-core.js');

describe('combo-plans-recommend-core', () => {
    const plans = [
        normalizeComboPlan({
            id: 'ja-llm-bal',
            language: 'ja',
            subtitleTargetLang: 'zh-Hans',
            translateMode: 'llm',
            official: true,
            hardware: { tier: 'balanced', minVramGb: 8, label: '均衡' },
            options: {
                engineAsrModel: 'anime-whisper',
                engineLlmMtModel: 'sakura-galtransl-7b-q6k',
            },
            models: ['anime-whisper', 'sakura-galtransl-7b-q6k'],
            name: '软对白 · 推理 · 均衡',
        }),
        normalizeComboPlan({
            id: 'ja-llm-perf',
            language: 'ja',
            subtitleTargetLang: 'zh-Hans',
            translateMode: 'llm',
            hardware: { tier: 'low', minVramGb: 4, label: '性能' },
            options: {
                engineAsrModel: 'whisper-ja-1.5b',
                engineLlmMtModel: 'sakura-1.5b',
            },
            name: '软对白 · 推理 · 性能',
        }),
        normalizeComboPlan({
            id: 'ja-smart-hymt-mini',
            language: 'ja',
            subtitleTargetLang: 'zh-Hans',
            translateMode: 'smart',
            requiresPro: true,
            official: true,
            featured: true,
            hardware: { tier: 'balanced', minVramGb: 8, label: '均衡 · Hy-MT2 Mini' },
            options: {
                engineAsrModel: 'qwen3-asr-1.7b-ja-anime-galgame',
                engineLlmMtModel: 'hy-mt2-30b-a3b-heretic-mini',
                smartTranslateModelId: 'qwen3-8b-abliterated',
            },
            name: '日语软对白 · 混合 · Hy-MT2 Mini',
        }),
        normalizeComboPlan({
            id: 'ja-smart-hymt-compact',
            language: 'ja',
            subtitleTargetLang: 'zh-Hans',
            translateMode: 'smart',
            requiresPro: true,
            official: true,
            featured: true,
            hardware: { tier: 'balanced', minVramGb: 10, label: '均衡 · Hy-MT2 Compact' },
            options: {
                engineAsrModel: 'qwen3-asr-1.7b-ja-anime-galgame',
                engineLlmMtModel: 'hy-mt2-30b-a3b-heretic',
                smartTranslateModelId: 'qwen3-8b-abliterated',
            },
            name: '日语软对白 · 混合 · Hy-MT2 Compact',
        }),
        normalizeComboPlan({
            id: 'ja-smart-hymt-quality',
            language: 'ja',
            subtitleTargetLang: 'zh-Hans',
            translateMode: 'smart',
            requiresPro: true,
            official: true,
            featured: true,
            hardware: { tier: 'quality', minVramGb: 16, label: '质量 · Hy-MT2 Quality' },
            options: {
                engineAsrModel: 'qwen3-asr-1.7b-ja-anime-galgame',
                engineLlmMtModel: 'hy-mt2-30b-a3b-heretic-quality',
                smartTranslateModelId: 'qwen3-14b-abliterated',
            },
            name: '日语软对白 · 混合 · Hy-MT2 Quality',
        }),
        normalizeComboPlan({
            id: 'ja-smart-10-12',
            language: 'ja',
            subtitleTargetLang: 'zh-Hans',
            translateMode: 'smart',
            requiresPro: true,
            official: true,
            featured: true,
            hardware: { tier: 'balanced', minVramGb: 10, label: '均衡 · 10–12GB' },
            options: {
                engineAsrModel: 'qwen3-asr-1.7b-ja-anime-galgame',
                engineLlmMtModel: 'sakura-galtransl-7b-q6k',
                smartTranslateModelId: 'qwen3-8b-abliterated',
            },
            name: '日语软对白 · 混合 · 10–12GB',
        }),
        normalizeComboPlan({
            id: 'ja-smart-qual',
            language: 'ja',
            subtitleTargetLang: 'zh-Hans',
            translateMode: 'smart',
            requiresPro: true,
            official: false,
            featured: false,
            hardware: { tier: 'quality', minVramGb: 12, label: '质量 · >12GB' },
            options: {
                engineAsrModel: 'qwen3-asr-1.7b-ja-anime-galgame',
                engineLlmMtModel: 'sakura-galtransl-14b-q6k',
                smartTranslateModelId: 'qwen3-14b-abliterated',
            },
            name: '软对白 · 混合 · 质量',
        }),
        normalizeComboPlan({
            id: 'yue-llm-bal',
            language: 'yue',
            subtitleTargetLang: 'zh-Hans',
            translateMode: 'llm',
            official: true,
            hardware: { tier: 'balanced', minVramGb: 8, label: '均衡' },
            options: {
                engineAsrModel: 'qwen3-asr-1.7b',
                engineLlmMtModel: 'hy-mt2-7b',
            },
            name: '粤语 · 推理 · 均衡',
        }),
        normalizeComboPlan({
            id: 'en-llm-qual',
            language: 'en',
            subtitleTargetLang: 'zh-Hans',
            translateMode: 'llm',
            hardware: { tier: 'quality', minVramGb: 12, label: '质量' },
            options: {
                engineAsrModel: 'whisper-large-v3-turbo',
                engineLlmMtModel: 'translategemma-4-sub-e4b',
            },
            name: '欧美剧 · 推理 · 质量',
        }),
    ];

    it('infers hardware tiers from VRAM bands', () => {
        assert.strictEqual(inferHardwareTierFromProbe({ vramGb: 6, preferCuda: true }).tier, 'low');
        assert.strictEqual(inferHardwareTierFromProbe({ vramGb: 10, preferCuda: true }).tier, 'balanced');
        assert.strictEqual(inferHardwareTierFromProbe({ vramGb: 16, preferCuda: true }).tier, 'quality');
        assert.strictEqual(inferHardwareTierFromProbe({ vramGb: 0, preferCuda: false }).tier, 'cpu');
        assert.strictEqual(inferHardwareTierFromProbe({ memTotalMiB: 10240 }).tier, 'balanced');
        assert.strictEqual(inferHardwareTierFromProbe({ gpu: { memTotalMiB: 24576, name: 'RTX' } }).tier, 'quality');
    });

    it('steps preferred quality down when VRAM cannot support it', () => {
        const det = inferHardwareTierFromProbe({ vramGb: 10, preferCuda: true });
        const res = resolvePreferredTier(det, 'quality');
        assert.strictEqual(res.preferredTier, 'balanced');
        assert.strictEqual(res.steppedDown, true);
        assert.ok(res.stepReason);
    });

    it('resolveTranslateMode respects entitlement', () => {
        assert.strictEqual(resolveTranslateMode('better', false).mode, 'llm');
        assert.strictEqual(resolveTranslateMode('better', true).mode, 'smart');
        assert.strictEqual(resolveTranslateMode('auto', true).mode, 'smart');
        assert.strictEqual(resolveTranslateMode('auto', false).mode, 'llm');
    });

    it('recommends free ja balanced official plan by default', () => {
        const rec = recommendComboPlan(plans, {
            language: 'ja',
            subtitleTargetLang: 'zh-Hans',
            qualityBias: 'auto',
            translateDepth: 'free',
            entitled: false,
            vramGb: 10,
            preferCuda: true,
        });
        assert.strictEqual(rec.ok, true);
        assert.strictEqual(rec.plan.id, 'ja-llm-bal');
        assert.ok(rec.chipLabel.includes('日语'));
    });

    it('recommends Hy-MT2 Quality when Pro + high VRAM', () => {
        const rec = recommendComboPlan(plans, {
            language: 'ja',
            qualityBias: 'quality',
            translateDepth: 'better',
            entitled: true,
            vramGb: 24,
            preferCuda: true,
        });
        assert.strictEqual(rec.plan.id, 'ja-smart-hymt-quality');
    });

    it('recommends Hy-MT2 Compact when Pro + mid VRAM', () => {
        const rec = recommendComboPlan(plans, {
            language: 'ja',
            qualityBias: 'auto',
            translateDepth: 'better',
            entitled: true,
            vramGb: 11,
            preferCuda: true,
        });
        assert.strictEqual(rec.plan.id, 'ja-smart-hymt-compact');
    });

    it('recommends MoE Compact for Pro quality bias at >=10GB VRAM', () => {
        const at11 = recommendComboPlan(plans, {
            language: 'ja',
            qualityBias: 'quality',
            translateDepth: 'better',
            entitled: true,
            vramGb: 11,
            preferCuda: true,
        });
        assert.strictEqual(at11.plan.id, 'ja-smart-hymt-compact');

        const at13 = recommendComboPlan(plans, {
            language: 'ja',
            qualityBias: 'quality',
            translateDepth: 'better',
            entitled: true,
            vramGb: 13,
            preferCuda: true,
        });
        assert.strictEqual(at13.plan.id, 'ja-smart-hymt-compact');
    });

    it('recommends Hy-MT2 Mini when Pro + 8–10GB VRAM', () => {
        const rec = recommendComboPlan(plans, {
            language: 'ja',
            qualityBias: 'auto',
            translateDepth: 'better',
            entitled: true,
            vramGb: 9,
            preferCuda: true,
        });
        assert.strictEqual(rec.plan.id, 'ja-smart-hymt-mini');
    });

    it('recommends yue official plan', () => {
        const rec = recommendComboPlan(plans, {
            language: 'yue',
            translateDepth: 'free',
            entitled: false,
            vramGb: 10,
            preferCuda: true,
        });
        assert.strictEqual(rec.plan.id, 'yue-llm-bal');
    });

    it('buildActiveComboChipLabel is human readable', () => {
        const label = buildActiveComboChipLabel(plans[0]);
        assert.ok(label.includes('日语'));
        assert.ok(label.includes('均衡'));
        assert.ok(label.includes('推理'));
    });

    it('normalizeRecommendPrefs maps aliases', () => {
        const p = normalizeRecommendPrefs({
            language: 'jp',
            subtitleTargetLang: 'zh-TW',
            qualityBias: 'speed',
            translateDepth: 'hybrid',
        });
        assert.strictEqual(p.language, 'ja');
        assert.strictEqual(p.subtitleTargetLang, 'zh-Hant');
        assert.strictEqual(p.qualityBias, 'fast');
        assert.strictEqual(p.translateDepth, 'better');
    });

    it('defaults quality bias to quality with updated chip labels', () => {
        const empty = emptyRecommendPrefs();
        assert.strictEqual(empty.qualityBias, 'quality');
        assert.strictEqual(normalizeRecommendPrefs({}).qualityBias, 'quality');
        assert.strictEqual(QUALITY_BIAS_LABELS.auto, '自动');
        assert.strictEqual(QUALITY_BIAS_LABELS.fast, '速度');
        assert.strictEqual(QUALITY_BIAS_LABELS.balanced, '平衡');
        assert.strictEqual(QUALITY_BIAS_LABELS.quality, '质量');
        assert.strictEqual(DEPTH_LABELS.better, '高质量（Pro）');
    });
});
