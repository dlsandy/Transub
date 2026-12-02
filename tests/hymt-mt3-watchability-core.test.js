'use strict';

const assert = require('assert');
const watch = require('../src/js/hymt-mt3-watchability-core');
const hymt = require('../src/js/hymt-translate-core');

describe('hymt-mt3-watchability-core', () => {
    it('collects only in-chunk insurance/condolence anchors', () => {
        const empty = watch.collectHyMt3DomainTerms('こんにちは');
        assert.strictEqual(empty.length, 0);
        const hits = watch.collectHyMt3DomainTerms(
            '構えなくどうぞ。ご主人様が弊社にかけられた生命保険のお支払いまで',
        );
        const terms = hits.map((t) => t.term);
        assert.ok(terms.includes('構えなく'));
        assert.ok(terms.includes('ご主人様'));
        assert.ok(terms.includes('にかけられた'));
        assert.ok(terms.includes('生命保険'));
        assert.ok(terms.includes('お支払い'));
        assert.ok(hits.every((t) => t.translation));
    });

    it('maps ASR scrap ご清きょう via ご愁傷 anchor', () => {
        const hits = watch.collectHyMt3DomainTerms('この度はご主人様のご清きょう。');
        assert.ok(hits.some((t) => t.term === 'ご愁傷' && t.translation === '节哀'));
        assert.ok(hits.some((t) => t.term === 'ご主人様'));
    });

    it('flags fragile truncated / name-salad JA', () => {
        assert.ok(watch.looksLikeHyMt3FragileJa('それではご主人様が弊社にかけられた、いた'));
        assert.ok(watch.looksLikeHyMt3FragileJa('この度はご主人様のご清きょう。'));
        assert.ok(watch.looksLikeHyMt3FragileJa('玲奈美経美優詩織楓琴音琴葉'));
        assert.ok(!watch.looksLikeHyMt3FragileJa('お待ちしておりました'));
    });

    it('formats ultra-short film setting without long synopsis bleed', () => {
        const hint = watch.formatHyMt3FilmSettingHint({
            genre: '剧情',
            synopsis: '保险外勤拜访丧偶女主。随后两人纠缠并牵扯理赔调查。更多长文不应出现。',
            tone: '口语亲密',
            characters: [
                { name: '铃木', role: '保险员' },
                { name: '纱雪', role: '未亡人' },
                { name: '多余A' },
                { name: '多余B' },
                { name: '多余C' },
            ],
            timeline: ['不应出现在短设定里'],
        });
        assert.match(hint, /片源短设定（仅消歧/);
        assert.match(hint, /类型：剧情/);
        assert.match(hint, /设定：保险外勤拜访丧偶女主/);
        assert.doesNotMatch(hint, /理赔调查|更多长文|不应出现在短设定/);
        assert.match(hint, /铃木/);
        assert.match(hint, /纱雪/);
        assert.doesNotMatch(hint, /多余C/);
        assert.match(hint, /语气：口语亲密/);
    });
});

describe('Hy-MT3 watchability wiring', () => {
    it('appends anti-bleed + formal-ban and injects domain terms + film setting', () => {
        const style = hymt.resolveHyMtStyleHint(
            { modelId: 'hy-mt3-30b-a3b-abliterated', contentProfile: 'av_soft' },
            [{ text: '構えなく' }],
        );
        assert.match(style, /谨致以|公文套话/);
        assert.match(style, /仅供消歧/);
        assert.doesNotMatch(style, /补全省略主语/);
        assert.match(style, /听感|短句/);
        const msgs = hymt.buildOfficialHyMtChatMessages(
            [{ index: 0, text: '構えなく' }],
            {
                modelId: 'hy-mt3-30b-a3b-abliterated',
                contentProfile: 'av_soft',
                previousSourceText: 'どうぞ',
                previousTranslationText: '请',
                filmBrief: {
                    genre: '剧情',
                    synopsis: '保险外勤拜访丧偶女主。',
                    tone: '口语',
                    characters: [{ name: '铃木' }],
                },
            },
        );
        assert.match(msgs[0].content, /構えなく\s*翻译成\s*别拘束/);
        assert.match(msgs[0].content, /风格要严格符合/);
        assert.match(msgs[0].content, /【背景信息】/);
        assert.match(msgs[0].content, /片源短设定（仅消歧/);
        assert.match(msgs[0].content, /保险外勤拜访丧偶女主/);
        assert.match(msgs[0].content, /请结合背景信息将以下文本/);
        assert.match(msgs[0].content, /背景仅供消歧/);
    });

    it('soft-AV MT3-30B uses 1-line windows and cooled sampling', () => {
        assert.strictEqual(hymt.HYMT3_WINDOW_LINES_SOFT_AV, 1);
        const soft = hymt.resolveHyMtInferenceOptions({
            modelId: 'hy-mt3-30b-a3b-abliterated',
            contentProfile: 'av_soft',
        });
        assert.strictEqual(soft.windowLines, 1);
        assert.strictEqual(soft.temperature, 0.5);
        assert.strictEqual(soft.repetition_penalty, 1.05);
        const plain = hymt.resolveHyMtInferenceOptions({
            modelId: 'hy-mt3-30b-a3b-abliterated',
            contentProfile: 'general',
        });
        assert.strictEqual(plain.windowLines, 2);
        assert.strictEqual(plain.repetition_penalty, 1.05);
        assert.strictEqual(hymt.resolveHyMtWindowLines({
            modelId: 'hy-mt3-30b-a3b-abliterated',
            contentProfile: 'av_soft',
            _chunkSourceText: 'この度はご主人様のご清きょう。',
        }), 1);
    });
});
