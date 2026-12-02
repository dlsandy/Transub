const assert = require('assert');
const hymt = require('../src/js/hymt-translate-core');
const sakuraCore = require('../src/js/sakura-translate-core');
const catalog = require('../src/js/sakura-mt-catalog-core');

describe('hymt-translate-core', () => {
    it('buildHyMtChatMessages uses official Style + Terminology (spoken)', () => {
        const msgs = hymt.buildHyMtChatMessages(
            [{ index: 0, text: 'こんにちは' }],
            {
                glossaryTerms: [{ term: '太郎', translation: '太郎君' }],
                contentProfile: 'av_soft',
                avGlossary: false,
                avActorGlossary: false,
                nsfwLexicon: false,
            },
        );
        assert.strictEqual(msgs.length, 1);
        assert.strictEqual(msgs[0].role, 'user');
        assert.match(msgs[0].content, /参考下面的翻译/);
        assert.match(msgs[0].content, /太郎 翻译成 太郎君/);
        assert.match(msgs[0].content, /请将以下文本翻译为简体中文/);
        assert.match(msgs[0].content, /风格要严格符合【/);
        assert.match(msgs[0].content, /自然口语化/);
        assert.match(msgs[0].content, /こんにちは/);
        assert.doesNotMatch(msgs[0].content, /【翻译任务】/);
        assert.doesNotMatch(msgs[0].content, /【待翻译文本】/);
        assert.doesNotMatch(msgs[0].content, /role:\s*system/i);
        assert.doesNotMatch(msgs[0].content, /拟声参考/);
    });

    it('appends SenseVoice emotion hint when enabled', () => {
        const msgs = hymt.buildHyMtChatMessages(
            [{ index: 0, text: '待って', emotion: 'ANGRY' }],
            {
                sensevoiceEmotionMtStyle: 'hint',
                sensevoiceRichTags: 'sidecar',
                contentProfile: 'general',
                avGlossary: false,
                nsfwLexicon: false,
            },
        );
        assert.match(msgs[0].content, /急促|语气/);
        const off = hymt.buildHyMtChatMessages(
            [{ index: 0, text: '待って', emotion: 'ANGRY' }],
            {
                sensevoiceEmotionMtStyle: 'off',
                sensevoiceRichTags: 'sidecar',
                contentProfile: 'general',
                avGlossary: false,
                nsfwLexicon: false,
            },
        );
        assert.doesNotMatch(off[0].content, /急促有力/);
    });

    it('uses translateStylePreset in Hy-MT Style clause', () => {
        const msgs = hymt.buildHyMtChatMessages(
            [{ index: 0, text: 'こんにちは' }],
            {
                translateStyleEnabled: true,
                translateStylePreset: 'news_narration',
                contentProfile: 'film',
                avGlossary: false,
                avActorGlossary: false,
                nsfwLexicon: false,
            },
        );
        assert.match(msgs[0].content, /新闻|旁白|纪录片/);
    });

    it('soft-AV prefs include culinary readings (からみ / レバー / こんにゃく)', () => {
        const msgs = hymt.buildHyMtChatMessages(
            [{ index: 0, text: 'からみが好きです' }],
            {
                contentProfile: 'av_soft',
                sakuraNsfwPrompt: true,
                nsfwLexicon: false,
                avGlossary: false,
                avActorGlossary: false,
            },
        );
        assert.match(msgs[0].content, /饮食语境/);
        assert.match(msgs[0].content, /からみ/);
        assert.match(msgs[0].content, /レバー/);
        assert.match(msgs[0].content, /こんにゃく/);
    });

    it('soft-AV mundane vs adult Style hints', () => {
        const mundane = hymt.buildHyMtChatMessages(
            [{ index: 0, text: 'うん' }, { index: 1, text: 'そうだね' }],
            { contentProfile: 'av_soft', sakuraNsfwPrompt: true, nsfwLexicon: false, avGlossary: false, avActorGlossary: false },
        );
        assert.match(mundane[0].content, /按相同编号逐行输出|相同编号/);
        assert.match(mundane[0].content, /禁止臆造成人向/);
        assert.match(mundane[0].content, /1\.\s*うん/);
        assert.doesNotMatch(mundane[0].content, /【翻译任务】/);
        assert.doesNotMatch(mundane[0].content, /【待翻译文本】/);

        const adult = hymt.buildHyMtChatMessages(
            [{ index: 0, text: 'どんなセックスが好きなのかな?' }],
            { contentProfile: 'av_soft', nsfwLexicon: false, avGlossary: false, avActorGlossary: false },
        );
        assert.match(adult[0].content, /不拒译|忠实传达/);
        assert.ok(hymt.cueTextHasAdultJaAnchor?.('どんなセックスが好きなのかな?'));
        assert.strictEqual(hymt.cueTextHasAdultJaAnchor?.('これ先生の好きなおまんじゅうです'), false);
        assert.strictEqual(hymt.cueTextHasAdultJaAnchor?.('今お茶入れてきます はい'), false);
        assert.strictEqual(hymt.shouldApplySoftHyMtStyle?.(
            { contentProfile: 'av_soft' },
            [{ text: 'これ先生の好きなおまんじゅうです' }],
        ), false);
        assert.ok(hymt.cueTextHasAdultJaAnchor?.('おまんこが気持ちいい'));
    });

    it('hyMtFullSoftPrompt uses official Personalization order (source then task)', () => {
        const msgs = hymt.buildHyMtChatMessages(
            [{ index: 0, text: 'うん' }, { index: 1, text: 'そうだね' }],
            {
                contentProfile: 'av_soft',
                hyMtFullSoftPrompt: true,
                nsfwLexicon: false,
                avGlossary: false,
                avActorGlossary: false,
            },
        );
        assert.match(msgs[0].content, /【待翻译文本】/);
        assert.match(msgs[0].content, /【翻译任务】/);
        const taskAt = msgs[0].content.indexOf('【翻译任务】');
        const srcAt = msgs[0].content.indexOf('【待翻译文本】');
        assert.ok(srcAt >= 0 && taskAt > srcAt);
    });

    it('inference temperature is between fidelity and official naturalness', () => {
        assert.ok(hymt.HYMT_INFERENCE.temperature >= 0.4);
        assert.ok(hymt.HYMT_INFERENCE.temperature <= 0.7);
        assert.strictEqual(hymt.HYMT_INFERENCE.top_p, 0.6);
        assert.strictEqual(hymt.HYMT_INFERENCE.repetition_penalty, 1.05);
    });

    it('caps terminology and prefers in-chunk terms', () => {
        const many = [];
        for (let i = 0; i < 40; i++) {
            many.push({ term: `名詞${i}`, translation: `译名${i}` });
        }
        many.push({ term: '太郎', translation: '太郎君', info: '很长很长的备注应当被省略以免撑爆上下文' });
        const msgs = hymt.buildHyMtChatMessages(
            [{ index: 0, text: '太郎が来た' }],
            {
                glossaryTerms: many,
                contentProfile: 'general',
                avGlossary: false,
                nsfwLexicon: false,
            },
        );
        const termLines = (msgs[0].content.match(/翻译成/g) || []).length;
        assert.ok(termLines <= hymt.HYMT_MAX_TERMINOLOGY);
        assert.match(msgs[0].content, /太郎 翻译成 太郎君/);
        assert.doesNotMatch(msgs[0].content, /很长很长的备注/);
        // In-chunk term should appear before or among capped set (not dropped).
        const idx = msgs[0].content.indexOf('太郎 翻译成 太郎君');
        assert.ok(idx > 0);
    });

    it('stripHyMtLeak removes stop tokens', () => {
        const cleaned = hymt.stripHyMtLeak('你好<|hy_end_of_assistant|>');
        assert.strictEqual(cleaned, '你好');
        const mt3 = hymt.stripHyMtLeak('你好<｜hy_User｜><think>x</think>');
        assert.strictEqual(mt3, '你好');
        assert.strictEqual(hymt.stripHyMtLeak('译文 可以一起进去吗？'), '可以一起进去吗？');
        assert.strictEqual(hymt.stripHyMtLeak('翻译：温泉旅行挺不错的呢'), '温泉旅行挺不错的呢');
    });

    it('Hy-MT3 inference uses subtitle-cooled sampling, no_think, and 2-line auto windows for 30B', () => {
        assert.ok(hymt.isHyMt3Model('hy-mt3-30b-a3b-abliterated'));
        assert.ok(hymt.isHyMt330bModel('hy-mt3-30b-a3b-abliterated'));
        assert.ok(hymt.isHyMt330bModel('Hy-MT3-30B-A3B-abliterated-Mix-16G'));
        assert.ok(!hymt.isHyMt330bModel('hy-mt3-7b'));
        assert.strictEqual(hymt.HYMT3_WINDOW_LINES_DEFAULT, 2);
        assert.strictEqual(hymt.HYMT3_WINDOW_LINES_SOFT_AV, 1);
        assert.strictEqual(hymt.HYMT3_WINDOW_LINES_CAP, 3);
        const mt330 = hymt.resolveHyMtInferenceOptions({
            modelId: 'hy-mt3-30b-a3b-abliterated',
            contentProfile: 'av_soft',
        });
        // Subtitle-cooled (not official 0.7/top_p 1.0).
        assert.strictEqual(mt330.temperature, 0.5);
        assert.strictEqual(mt330.top_p, 0.6);
        assert.strictEqual(mt330.top_k, 20);
        assert.strictEqual(mt330.repetition_penalty, 1.05);
        assert.strictEqual(mt330.disableThinking, true);
        // Soft-AV MT3-30B: 1-line windows to cut neighbor bleed.
        assert.strictEqual(mt330.windowLines, 1);
        assert.strictEqual(hymt.resolveHyMtWindowLines({
            modelId: 'hy-mt3-30b-a3b-abliterated',
            contentProfile: 'av_soft',
            _hyMtFragileChunk: true,
        }), 1);
        assert.ok(mt330.stop.includes('<｜hy_User｜>'));
        assert.ok(mt330.stop.includes('<|hy_end_of_assistant|>'));
        // Manual 4 is clamped to 3 on 30B; downgrade / blank-retry force 1.
        assert.strictEqual(hymt.resolveHyMtWindowLines({
            modelId: 'hy-mt3-30b-a3b-abliterated',
            hyMtWindowLines: '4',
        }), 3);
        assert.strictEqual(hymt.resolveHyMtWindowLines({
            modelId: 'hy-mt3-30b-a3b-abliterated',
            hyMtWindowLines: '3',
        }), 3);
        assert.strictEqual(hymt.resolveHyMtWindowLines({
            modelId: 'hy-mt3-30b-a3b-abliterated',
            _hyMtWindowDowngrade: true,
            hyMtWindowLines: '3',
        }), 1);
        const style = hymt.resolveHyMtStyleHint(
            { modelId: 'hy-mt3-30b-a3b-abliterated', contentProfile: 'general' },
            [{ text: 'こんにちは' }],
        );
        assert.ok(style.includes('听感顺口'));
        assert.ok(style.includes('短句易读优先于字面堆砌') || style.includes('忌书面腔'));
        assert.ok(style.includes('仅供消歧'));
        assert.ok(!style.includes('补全省略主语'));
        assert.ok(style.includes('谨致以') || style.includes('公文套话'));
        assert.ok(!style.includes('先忠实完整'));
        const styleMt2 = hymt.resolveHyMtStyleHint(
            { modelId: 'hy-mt2', contentProfile: 'general' },
            [{ text: 'こんにちは' }],
        );
        assert.ok(styleMt2.includes('听感顺口'));
        assert.ok(styleMt2.includes('重组') || styleMt2.includes('口语'));
        assert.ok(!styleMt2.includes('按字面忠实'));
        assert.ok(!styleMt2.includes('仅供消歧'));
        const mt37 = hymt.resolveHyMtInferenceOptions({
            modelId: 'hy-mt3-7b',
            contentProfile: 'general',
        });
        assert.strictEqual(mt37.temperature, 0.5);
        assert.strictEqual(mt37.top_k, 20);
        assert.strictEqual(mt37.disableThinking, true);
        assert.ok(mt37.windowLines >= 1);
        const mt2 = hymt.resolveHyMtInferenceOptions({
            modelId: 'hy-mt2',
            contentProfile: 'general',
        });
        assert.strictEqual(mt2.disableThinking, false);
        assert.strictEqual(mt2.temperature, 0.5);
        assert.strictEqual(hymt.resolveHyMtWindowLines({
            modelId: 'hy-mt2',
            hyMtWindowLines: '4',
        }), 4);
    });

    it('stripHyMtLeak and looksLikeHyMtPromptLeak catch instruction echoes', () => {
        const leak1 = '专有名词仅使用原文已出现的写法或术语表译名 禁止臆造角色名（如 舞 等）';
        const leak2 = '总共有8行原文 我会逐行将其翻译成中文';
        const leak3 = '忠实译全句语义；禁止摘要、半句、用省略号代替对白';
        assert.ok(hymt.looksLikeHyMtPromptLeak(leak1));
        assert.ok(hymt.looksLikeHyMtPromptLeak(leak2));
        assert.ok(hymt.looksLikeHyMtPromptLeak(leak3));
        assert.strictEqual(hymt.stripHyMtMetaInstructions(leak1), '');
        assert.strictEqual(hymt.stripHyMtMetaInstructions(leak2), '');
        assert.strictEqual(hymt.stripHyMtMetaInstructions(leak3), '');
    });

    it('parseLineAlignedOutput blanks Hy-MT prompt-leak lines', () => {
        const parsed = sakuraCore.parseLineAlignedOutput(
            '专有名词仅使用原文已出现的写法或术语表译名 禁止臆造角色名\n正常译文',
            [{ index: 0, text: 'テスト1' }, { index: 1, text: 'テスト2' }],
        );
        assert.strictEqual(parsed.ok, true);
        assert.strictEqual(parsed.cues[0].text, '');
        assert.strictEqual(parsed.cues[1].text, '正常译文');
    });

    it('resolveHyMtInferenceOptions adapts context; soft disables prompt cache', () => {
        assert.strictEqual(hymt.HYMT_SUBTITLE_CONTEXT_SIZE, 8192);
        assert.strictEqual(hymt.HYMT_SUBTITLE_CONTEXT_SIZE_FAST, 4096);
        assert.strictEqual(hymt.HYMT_WINDOW_LINES_SOFT, 3);
        assert.strictEqual(hymt.HYMT_WINDOW_LINES_DEFAULT, 3);
        assert.strictEqual(hymt.HYMT_WINDOW_LINES_TIGHT, 2);
        assert.strictEqual(hymt.HYMT_WINDOW_LINES_SPEED, 1);
        assert.strictEqual(hymt.HYMT_MAX_TERMINOLOGY, 16);
        const soft = hymt.resolveHyMtInferenceOptions({ contentProfile: 'av_soft' });
        assert.strictEqual(soft.contextSize, 8192);
        assert.strictEqual(soft.cachePrompt, false);
        assert.strictEqual(soft.windowLines, 3);
        const plain = hymt.resolveHyMtInferenceOptions({ contentProfile: 'general' });
        assert.strictEqual(plain.contextSize, 4096);
        assert.strictEqual(plain.windowLines, 3);
        assert.strictEqual(plain.cachePrompt, true);
        const speed = hymt.resolveHyMtInferenceOptions({
            contentProfile: 'general',
            perfProfile: 'speed',
        });
        assert.strictEqual(speed.windowLines, 1);
        const forced = hymt.resolveHyMtInferenceOptions({
            contentProfile: 'general',
            hyMtWindowLines: '2',
        });
        assert.strictEqual(forced.windowLines, 2);
        const tight = hymt.resolveHyMtInferenceOptions({
            contentProfile: 'av_soft',
            glossaryTerms: Array.from({ length: 20 }, (_, i) => ({ term: `a${i}`, translation: `b${i}` })),
        });
        assert.strictEqual(tight.windowLines, hymt.HYMT_WINDOW_LINES_TIGHT);
    });

    it('pack/parse numbered Hy-MT multi-cue I/O', () => {
        const cues = [
            { index: 10, text: 'こんにちは' },
            { index: 11, text: 'お願いします' },
            { index: 12, text: 'はい' },
        ];
        const packed = hymt.packHyMtNumberedSource(cues);
        assert.strictEqual(packed, '1. こんにちは\n2. お願いします\n3. はい');
        const parsed = hymt.parseHyMtNumberedOutput(
            '1. 你好\n2. 拜托了\n3. 是的',
            cues,
        );
        assert.strictEqual(parsed.ok, true);
        assert.strictEqual(parsed.numbered, true);
        assert.strictEqual(parsed.lineCountMismatch, false);
        assert.deepStrictEqual(parsed.cues.map((c) => c.text), ['你好', '拜托了', '是的']);
        const sparse = hymt.parseHyMtNumberedOutput('你好\n拜托了\n是的', cues);
        assert.strictEqual(sparse.ok, false);
        assert.strictEqual(sparse.numbered, false);
        const missing = hymt.parseHyMtNumberedOutput('1. 你好\n2. 拜托了', cues);
        assert.strictEqual(missing.ok, true);
        assert.strictEqual(missing.lineCountMismatch, true);
        assert.strictEqual(missing.cues[2].text, '');
    });

    it('buildHyMtChatMessages uses minimal template for blank retry', () => {
        const msgs = hymt.buildHyMtChatMessages(
            [{ index: 0, text: '見ないで' }],
            { contentProfile: 'av_soft', _blankRetry: true, avGlossary: false, nsfwLexicon: false },
        );
        assert.match(msgs[0].content, /将以下文本翻译为简体中文/);
        assert.match(msgs[0].content, /只需要输出翻译后的结果|不要额外解释/);
        assert.match(msgs[0].content, /风格符合【/);
        assert.match(msgs[0].content, /見ないで/);
        assert.doesNotMatch(msgs[0].content, /【翻译任务】/);
        assert.doesNotMatch(msgs[0].content, /【待翻译文本】/);
        const multi = hymt.buildMinimalHyMtChatMessages(
            [{ index: 0, text: 'あ' }, { index: 1, text: 'い' }],
            { contentProfile: 'general' },
        );
        assert.match(multi[0].content, /相同编号|1\.\s*2/);
        assert.match(multi[0].content, /1\.\s*あ/);
        assert.match(multi[0].content, /自然口语化/);
        const official = hymt.buildOfficialHyMtChatMessages(
            [{ index: 0, text: 'あ' }, { index: 1, text: 'い' }, { index: 2, text: 'う' }],
            { contentProfile: 'general' },
        );
        assert.match(official[0].content, /按相同编号逐行输出/);
        assert.match(official[0].content, /1\.\s*あ\n2\.\s*い\n3\.\s*う/);
    });

    it('mundane hospital chunk skips soft NSFW style; adult chunk keeps it', () => {
        const hospital = hymt.buildHyMtChatMessages(
            [
                { index: 0, text: 'こんにちは' },
                { index: 1, text: '廊下になるので' },
            ],
            { contentProfile: 'av_soft', sakuraNsfwPrompt: true, nsfwLexicon: false, avGlossary: false, avActorGlossary: false },
        );
        assert.match(hospital[0].content, /风格要严格符合【/);
        assert.match(hospital[0].content, /禁止臆造成人向/);
        assert.doesNotMatch(hospital[0].content, /拟声参考/);
        assert.doesNotMatch(hospital[0].content, /不净化不拒译/);

        const adult = hymt.buildHyMtChatMessages(
            [{ index: 0, text: 'ちんぽ咥えて' }],
            { contentProfile: 'av_soft', sakuraNsfwPrompt: true, nsfwLexicon: false, avGlossary: false, avActorGlossary: false },
        );
        assert.match(adult[0].content, /不拒译|忠实传达/);
        assert.ok(hymt.chunkHasAdultJaAnchor([{ text: 'ちんぽ咥えて' }]));
        assert.ok(!hymt.chunkHasAdultJaAnchor([{ text: 'こんにちは' }]));
    });
    it('partitionBlankRetryCues / chunkBlankRetryCues batch blank recovery', () => {
        const cues = [
            { index: 0, text: 'うん' },
            { index: 1, text: 'これは長い対白ですよ本当に長いです' },
            { index: 2, text: 'はい' },
            { index: 3, text: 'もう一つ長い台詞がありますね' },
            { index: 4, text: 'さらに長い対白を用意しています' },
        ];
        const part = hymt.partitionBlankRetryCues(cues, { contentProfile: 'av_soft', skipFakeGreeting: true });
        assert.ok(part.retryCues.length + part.prefilled.length === cues.length);
        const batches = hymt.chunkBlankRetryCues(part.retryCues.length ? part.retryCues : cues, 4);
        assert.ok(batches.length >= 1);
        assert.ok(batches.every((b) => b.length <= 4));
        assert.strictEqual(hymt.HYMT_BLANK_RETRY_BATCH, 4);
        assert.strictEqual(hymt.resolveHyMtBlankRetryBatchSize({ perfProfile: 'quality' }), 4);
        assert.strictEqual(hymt.resolveHyMtBlankRetryBatchSize({ perfProfile: 'speed' }), 1);
        assert.strictEqual(hymt.resolveHyMtBlankRetryBatchSize({ hyMtBlankRetryBatch: 2 }), 2);
    });

    it('sakura core routes hy-mt2 ids to hymt family and messages', () => {
        assert.strictEqual(catalog.resolvePromptFamily('hy-mt2-7b'), 'hymt');
        assert.strictEqual(catalog.resolvePromptFamily('hy-mt2-7b-abliterated'), 'hymt');
        assert.strictEqual(catalog.resolvePromptFamily('hy-mt2-1.8b'), 'hymt');
        for (const modelId of [
            'hy-mt2-7b',
            'hy-mt2-7b-abliterated',
            'hy-mt2-1.8b',
            'hy-mt2-30b-a3b-heretic',
            'hy-mt2-30b-a3b-heretic-mini',
            'hy-mt2-30b-a3b-heretic-quality',
        ]) {
            const msgs = sakuraCore.buildChatMessages(
                [{ index: 0, text: 'テスト' }],
                {
                    modelId,
                    promptFamily: 'hymt',
                    glossaryTerms: [{ term: '太郎', translation: '太郎君' }],
                    avGlossary: false,
                    nsfwLexicon: false,
                },
            );
            assert.strictEqual(msgs.length, 1);
            assert.match(msgs[0].content, /太郎 翻译成 太郎君/);
        }
    });

    it('yue source asks for Mandarin rewrite (not Cantonese passthrough)', () => {
        const msgs = hymt.buildHyMtChatMessages(
            [{ index: 0, text: '拥有呢个世界一切嘅' }],
            {
                language: 'yue',
                contentProfile: 'general',
                avGlossary: false,
                nsfwLexicon: false,
            },
        );
        assert.match(msgs[0].content, /粤语书面语/);
        assert.match(msgs[0].content, /普通话/);
        assert.match(msgs[0].content, /拥有呢个世界一切嘅/);
        assert.match(msgs[0].content, /勿保留粤语用字|勿照抄粤语/);
        assert.strictEqual(hymt.resolveHyMtStyleHint({ language: 'yue' }), hymt.HYMT_STYLE_YUE_TO_MANDARIN);

        const hunyuan = hymt.buildHunyuanMtChatMessages(
            [{ index: 0, text: '佢喺行刑前对大家' }],
            { language: 'yue', subtitleTargetLang: 'zh-Hans' },
        );
        assert.match(hunyuan[0].content, /粤语书面语/);
        assert.match(hunyuan[0].content, /普通话/);
    });

    it('infers Yue→Mandarin prompt from Cantonese particles when language collapsed to zh', () => {
        const cues = [
            { index: 0, text: '拥有呢个世界一切嘅' },
            { index: 1, text: '佢喺行刑前对大家' },
        ];
        assert.ok(hymt.cuesLookLikeWrittenCantonese(cues));
        assert.ok(hymt.shouldUseYueToMandarinPrompt({ language: 'zh' }, cues));
        const msgs = hymt.buildHyMtChatMessages(cues, {
            language: 'zh',
            contentProfile: 'general',
            avGlossary: false,
            nsfwLexicon: false,
        });
        assert.match(msgs[0].content, /粤语书面语/);
        assert.match(msgs[0].content, /普通话/);
    });

    it('keeps orphan Hunyuan-MT / Chimera id patterns on hunyuan prompts (catalog removed)', () => {
        for (const id of [
            'hunyuan-mt-chimera-7b-abliterated',
            'hunyuan-mt-7b-abliterated',
            'hy-mt15-7b-abliterated',
            'hy-mt15-1.8b-abliterated',
        ]) {
            assert.strictEqual(hymt.isHyMtModel(id), false, id);
            assert.ok(hymt.isHunyuanMtModel(id), id);
            assert.strictEqual(catalog.resolvePromptFamily(id), 'hunyuan', id);
        }
        const msgs = sakuraCore.buildChatMessages(
            [{ index: 0, text: 'こんにちは' }],
            {
                modelId: 'hunyuan-mt-chimera-7b-abliterated',
                subtitleTargetLang: 'zh-Hans',
            },
        );
        assert.strictEqual(msgs.length, 1);
        assert.match(msgs[0].content, /把下面的文本翻译成中文/);
        assert.ok(msgs[0].content.includes('こんにちは'));
    });

    it('routes Hy-MT2 7B Abliterated to hymt family', () => {
        assert.ok(hymt.isHyMtModel('hy-mt2-7b-abliterated'));
        assert.strictEqual(hymt.isHunyuanMtModel('hy-mt2-7b-abliterated'), false);
        assert.strictEqual(catalog.resolvePromptFamily('hy-mt2-7b-abliterated'), 'hymt');
    });

    it('routes Hy-MT3 30B Abliterated to hymt family', () => {
        assert.ok(hymt.isHyMtModel('hy-mt3-30b-a3b-abliterated'));
        assert.ok(hymt.isHyMtModel('hy-mt3-30b-a3b-abliterated-mini'));
        assert.strictEqual(hymt.isHunyuanMtModel('hy-mt3-30b-a3b-abliterated'), false);
        assert.strictEqual(catalog.resolvePromptFamily('hy-mt3-30b-a3b-abliterated'), 'hymt');
        assert.strictEqual(catalog.resolvePromptFamily('hy-mt3-30b-a3b-abliterated-mini'), 'hymt');
        assert.strictEqual(catalog.mtChunkProgressLabel('hy-mt3-30b-a3b-abliterated'), 'Hy-MT3 翻译');
    });
});
