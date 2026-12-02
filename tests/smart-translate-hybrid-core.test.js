const assert = require('assert');
const core = require('../src/js/smart-translate-hybrid-core');

describe('smart-translate-hybrid-core', () => {
    it('defaults hybrid option on unless explicitly false', () => {
        assert.strictEqual(core.normalizeHybridMtOption(undefined), true);
        assert.strictEqual(core.normalizeHybridMtOption(null), true);
        assert.strictEqual(core.normalizeHybridMtOption(''), true);
        assert.strictEqual(core.normalizeHybridMtOption(true), true);
        assert.strictEqual(core.normalizeHybridMtOption(false), false);
        assert.strictEqual(core.normalizeHybridMtOption('false'), false);
        assert.strictEqual(core.normalizeHybridMtOption('off'), false);
    });

    it('detects Japanese from language or kana cues', () => {
        assert.strictEqual(core.isJapaneseSource('ja', []), true);
        assert.strictEqual(core.isJapaneseSource('ja-JP', []), true);
        assert.strictEqual(core.isJapaneseSource('en', [{ text: 'こんにちは' }]), false);
        assert.strictEqual(core.isJapaneseSource('auto', [{ text: 'Hello there' }]), false);
        assert.strictEqual(core.isJapaneseSource('auto', [{ text: '今日はいい天気ですね。' }]), true);
        assert.strictEqual(core.isJapaneseSource('', [{ text: 'おはよう' }]), true);
    });

    it('skips Hy-MT2 in auto pick; prefers GalTransl/Sakura', () => {
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: '',
            installedIds: ['hy-mt2-1.8b', 'sakura-galtransl-7b', 'sakura-7b'],
        }), 'sakura-galtransl-7b');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: '',
            installedIds: ['hy-mt2-7b', 'sakura-galtransl-7b', 'sakura-7b'],
        }), 'sakura-galtransl-7b');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: '',
            installedIds: ['hy-mt2-7b', 'hy-mt2-1.8b'],
        }), '');
    });

    it('uses Hy-MT2 only when preferredId is set (manual pick)', () => {
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'hy-mt2-7b',
            installedIds: ['hy-mt2-7b', 'sakura-galtransl-7b', 'sakura-7b'],
        }), 'hy-mt2-7b');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'hy-mt2-1.8b',
            installedIds: ['hy-mt2-1.8b', 'sakura-galtransl-7b'],
        }), 'hy-mt2-1.8b');
        assert.strictEqual(core.shouldUseHybridChunkMt({
            enabled: true, language: 'ja', cues: [{ text: 'ありがとう' }], modelId: 'hy-mt2-7b',
        }).ok, true);
        // Yue source: Hy-MT2 / TG / Hunyuan may run hybrid (not Sakura JA packs).
        assert.strictEqual(core.shouldUseHybridChunkMt({
            enabled: true,
            language: 'yue',
            cues: [{ text: '拥有呢个世界一切嘅' }],
            modelId: 'hy-mt2-7b',
            subtitleTargetLang: 'zh-Hans',
        }).ok, true);
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: '',
            language: 'yue',
            installedIds: ['hy-mt2-7b', 'sakura-1.5b', 'translategemma-4b'],
            subtitleTargetLang: 'zh-Hans',
        }), 'hy-mt2-7b');
        // 30B flagship is opt-in only — never auto-prefer over 7B even when installed.
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: '',
            language: 'yue',
            installedIds: [
                'hy-mt2-30b-a3b-heretic',
                'hy-mt2-30b-a3b-heretic-mini',
                'hy-mt2-7b',
            ],
            subtitleTargetLang: 'zh-Hans',
            vramGb: 24,
        }), 'hy-mt2-7b');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'hy-mt2-30b-a3b-heretic-mini',
            language: 'yue',
            installedIds: ['hy-mt2-30b-a3b-heretic-mini', 'hy-mt2-7b'],
            subtitleTargetLang: 'zh-Hans',
        }), 'hy-mt2-30b-a3b-heretic-mini');
    });

    it('honors an explicit installed Murasaki quant instead of VRAM-downgrading', () => {
        const installed = [
            'murasaki-4b-v03-q8',
            'murasaki-4b-v03-q6k',
            'murasaki-4b-v03',
        ];
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'murasaki-4b-v03-q8',
            installedIds: installed,
            vramGb: 6,
        }), 'murasaki-4b-v03-q8');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'murasaki-4b-v03-q8',
            installedIds: installed,
        }), 'murasaki-4b-v03-q8');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'murasaki-4b-v03-q8',
            installedIds: ['murasaki-4b-v03-q6k', 'murasaki-4b-v03'],
            vramGb: 6,
        }), 'murasaki-4b-v03-q6k');
        // Retired F16 preference remaps to Q8 when installed.
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'murasaki-4b-v03-f16',
            installedIds: ['murasaki-4b-v03-q8', 'murasaki-4b-v03-q6k'],
            vramGb: 10,
        }), 'murasaki-4b-v03-q8');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'murasaki-4b-v03-f16',
            installedIds: ['murasaki-4b-v03-f16', 'murasaki-4b-v03-q8'],
            vramGb: 12,
        }), 'murasaki-4b-v03-q8');
    });

    it('picks preferred installed translate-only model, else GalTransl/Sakura order', () => {
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'sakura-1.5b',
            installedIds: ['sakura-galtransl-7b', 'sakura-1.5b'],
        }), 'sakura-1.5b');
        // Explicit general LLM must NOT be silently remapped to GalTransl.
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'qwen3-4b-abliterated',
            installedIds: ['sakura-1.5b', 'sakura-galtransl-7b'],
        }), '');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'spark-x25-4b',
            installedIds: ['sakura-galtransl-7b-q6k', 'sakura-1.5b'],
        }), '');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: '',
            installedIds: ['sakura-1.5b', 'sakura-7b'],
        }), 'sakura-7b');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: 'sakura-7b',
            installedIds: ['qwen3-4b-abliterated'],
        }), '');
        assert.strictEqual(core.pickHybridMtModelId({
            preferredId: '',
            installedIds: ['sakura-1.5b', 'translategemma-4b'],
            subtitleTargetLang: 'en',
        }), 'translategemma-4b');
    });

    it('gates hybrid on option, JA source, and translate-only model', () => {
        const ja = [{ text: 'ありがとう' }];
        assert.strictEqual(core.shouldUseHybridChunkMt({
            enabled: true, language: 'ja', cues: ja, modelId: 'sakura-7b',
        }).ok, true);
        assert.strictEqual(core.shouldUseHybridChunkMt({
            enabled: false, language: 'ja', cues: ja, modelId: 'sakura-7b',
        }).reason, 'disabled');
        assert.strictEqual(core.shouldUseHybridChunkMt({
            enabled: true, language: 'ja', cues: ja, modelId: '',
        }).reason, 'no_model');
        assert.strictEqual(core.shouldUseHybridChunkMt({
            enabled: true, language: 'en', cues: [{ text: 'Hello' }], modelId: 'sakura-7b',
        }).reason, 'model_target');
        assert.strictEqual(core.shouldUseHybridChunkMt({
            enabled: true,
            language: 'auto',
            cues: [{ text: 'Hello' }],
            modelId: 'sakura-7b',
            subtitleTargetLang: 'zh-Hans',
        }).reason, 'not_ja');
        assert.strictEqual(core.shouldUseHybridChunkMt({
            enabled: true, language: 'ja', cues: ja, modelId: 'qwen3-4b-abliterated',
        }).reason, 'not_translate_only');
    });

    it('builds glossary object from brief-style terms', () => {
        const g = core.glossaryObjectFromTerms([
            { term: '香水さん', translation: '香水纯' },
            { src: '真琴', dst: '真琴', note: '人名' },
            { term: '香水さん', translation: 'dup' },
        ]);
        assert.strictEqual(g.entries.length, 2);
        assert.strictEqual(g.entries[0].term, '香水さん');
        assert.strictEqual(g.entries[0].translation, '香水纯');
        assert.strictEqual(g.entries[1].term, '真琴');
    });

    it('extracts cast names including identity pairs skipped by term table', () => {
        const names = core.extractCastNames([
            { term: '香水さん', translation: '香水纯' },
            { term: '真琴', translation: '真琴' },
            { term: '内村', translation: '内村' },
        ]);
        assert.ok(names.includes('香水纯'));
        assert.ok(names.includes('真琴'));
        assert.ok(names.includes('内村'));
        assert.ok(!names.includes('香水さん'));
    });

    it('releases local chat LLM only when hybrid chunk MT will run', () => {
        const ja = [{ text: 'ありがとう' }];
        assert.strictEqual(core.looksLikeLocalLlamaBaseUrl('http://127.0.0.1:8766/v1'), true);
        assert.strictEqual(core.looksLikeLocalLlamaBaseUrl('https://api.openai.com/v1'), false);
        assert.strictEqual(core.shouldReleaseChatLlmForHybridChunk({
            enabled: true,
            language: 'ja',
            cues: ja,
            modelId: 'sakura-7b',
            baseUrl: 'http://127.0.0.1:8080',
        }), true);
        assert.strictEqual(core.shouldReleaseChatLlmForHybridChunk({
            enabled: true,
            language: 'ja',
            cues: ja,
            modelId: 'sakura-7b',
            baseUrl: 'https://api.openai.com/v1',
        }), false);
        assert.strictEqual(core.shouldReleaseChatLlmForHybridChunk({
            enabled: true,
            language: 'ja',
            cues: ja,
            modelId: 'sakura-7b',
            baseUrl: '',
        }), false);
        assert.strictEqual(core.shouldReleaseChatLlmForHybridChunk({
            enabled: true,
            language: 'en',
            cues: [{ text: 'Hello' }],
            modelId: 'sakura-7b',
            baseUrl: 'http://127.0.0.1:8080',
        }), false);
    });

    it('skips local LLM film brief for hybrid, keeps cloud BYOK brief', () => {
        const ja = [{ text: 'ありがとう' }];
        const base = {
            enabled: true,
            language: 'ja',
            cues: ja,
            modelId: 'sakura-7b',
        };
        assert.strictEqual(core.shouldSkipLlmFilmBrief(base), true);
        assert.strictEqual(core.shouldSkipLlmFilmBrief({
            ...base,
            llmSource: 'managed',
        }), true);
        assert.strictEqual(core.shouldSkipLlmFilmBrief({
            ...base,
            llmSource: 'byok',
            hasByokKey: true,
        }), false);
        assert.strictEqual(core.shouldSkipLlmFilmBrief({
            ...base,
            llmSource: 'byok',
            hasByokKey: false,
        }), true);
        assert.strictEqual(core.shouldSkipLlmFilmBrief({
            ...base,
            filmBrief: { characters: [{ name: '真琴' }] },
        }), false);
        assert.strictEqual(core.shouldSkipLlmFilmBrief({
            enabled: true,
            language: 'en',
            cues: [{ text: 'Hello' }],
            modelId: 'sakura-7b',
        }), false);
    });

    it('applies smart-translate lite flags for translate-only smart picks', () => {
        const out = core.applySmartTranslateLiteOptions({
            smartTranslateModelId: 'translategemma-4-sub-e4b',
            smartTranslateHybridMt: false,
            smartTranslatePlotPolish: true,
            plotPolish: true,
        });
        assert.strictEqual(out._smartTranslateLite, true);
        assert.strictEqual(out.skipFilmBrief, true);
        assert.strictEqual(out.smartTranslatePlotPolish, false);
        assert.strictEqual(out.plotPolish, false);
        assert.strictEqual(out.smartTranslateHybridMt, true);
        assert.strictEqual(out._hybridChunkOnly, true);
        assert.strictEqual(out.hybridMtModelId, 'translategemma-4-sub-e4b');
        assert.strictEqual(out.engineLlmMtModel, 'translategemma-4-sub-e4b');

        const chat = core.applySmartTranslateLiteOptions({
            smartTranslateModelId: 'qwen3-4b-abliterated',
            smartTranslatePlotPolish: true,
        });
        assert.strictEqual(chat._smartTranslateLite, undefined);
        assert.strictEqual(chat.smartTranslatePlotPolish, true);

        assert.ok(core.isTranslateOnlyLike('hy-mt2-7b-abliterated'));
        assert.ok(core.isTranslateOnlyLike('translategemma-4-sub-e4b'));
        assert.strictEqual(core.shouldUseHybridChunkMt({
            enabled: true,
            language: 'en',
            cues: [{ text: 'Hello' }],
            modelId: 'translategemma-4-sub-e4b',
            subtitleTargetLang: 'zh-Hans',
        }).ok, true);
    });

    it('resolveHybridWindowLines uses Murasaki profile (not serial 1)', () => {
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'murasaki-4b-v03-q6k',
        }), 3);
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'murasaki-4b-v03-q6k',
            windowLines: 1,
        }), 1, 'explicit override kept');
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'murasaki-4b-v03-q6k',
            _blankRetry: true,
        }), 1);
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'sakura-galtransl-7b-q6k',
        }), 8);
    });

    it('resolveHybridWindowLines uses Hy-MT auto window (not serial 1)', () => {
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'hy-mt2-7b',
        }), 3);
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'hy-mt2-30b-a3b-heretic',
            contentProfile: 'general',
        }), 3);
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'hy-mt2-30b-a3b-heretic-mini',
            perfProfile: 'speed',
        }), 1);
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'hy-mt2-30b-a3b-heretic',
            hyMtWindowLines: '2',
        }), 2);
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'hy-mt2-7b',
            windowLines: 4,
        }), 4, 'explicit override kept');
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'hy-mt2-7b',
            _blankRetry: true,
        }), 1);
        assert.strictEqual(core.resolveHybridWindowLines({
            modelId: 'translategemma-4-sub-e4b',
        }), 1, 'TranslateGemma stays serial');
    });
});
