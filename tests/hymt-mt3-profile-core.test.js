'use strict';

const assert = require('assert');
const profile = require('../src/js/hymt-mt3-profile-core');
const watch = require('../src/js/hymt-mt3-watchability-core');
const hymt = require('../src/js/hymt-translate-core');
const qg = require('../src/js/hymt-quality-guard-core');

describe('hymt-mt3-profile-core', () => {
    it('detects Hy-MT3 / 30B ids', () => {
        assert.ok(profile.isHyMt3Model('hy-mt3-30b-a3b-abliterated'));
        assert.ok(profile.isHyMt330bModel('Hy-MT3-30B-A3B-abliterated-Mix-16G'));
        assert.ok(!profile.isHyMt330bModel('hy-mt3-7b'));
        assert.ok(!profile.isHyMt3Model('hy-mt2-30b-a3b-heretic'));
    });

    it('owns stop / sampling / window / style knobs', () => {
        assert.ok(profile.HYMT3_30B_STOP_TOKENS.includes('<｜hy_User｜>'));
        assert.strictEqual(profile.HYMT3_WINDOW_LINES_DEFAULT, 2);
        assert.strictEqual(profile.HYMT3_WINDOW_LINES_SOFT_AV, 1);
        assert.strictEqual(profile.HYMT3_WINDOW_LINES_CAP, 3);
        assert.strictEqual(profile.HYMT3_30B_INFERENCE.temperature, 0.5);
        assert.strictEqual(profile.HYMT3_30B_INFERENCE.top_k, 20);
        assert.match(profile.HYMT3_STYLE_SPOKEN, /短句易读优先于字面堆砌/);
        const style = profile.resolveHyMt3StyleHint({ softAv: false });
        assert.match(style, /仅供消歧/);
        assert.match(style, /谨致以|公文套话/);
        assert.strictEqual(profile.clampHyMt3WindowLines(4), 3);
        assert.strictEqual(profile.resolveHyMt3AutoWindowLines({ softAv: true }), 1);
        assert.strictEqual(profile.resolveHyMt3AutoWindowLines({ softAv: false }), 2);
        assert.strictEqual(
            profile.resolveHyMt3AutoWindowLines({
                softAv: false,
                chunkSourceText: 'この度はご主人様のご清きょう。',
            }),
            1,
        );
    });

    it('quality retry hints are typed (miss / invent / formal)', () => {
        assert.match(profile.resolveHyMt3QualityRetryHint(['blank']), /口语短句/);
        assert.match(profile.resolveHyMt3QualityRetryHint(['plot_invent']), /只译本行|禁止写入邻句/);
        assert.doesNotMatch(profile.resolveHyMt3QualityRetryHint(['plot_invent']), /字面完整/);
        assert.match(profile.resolveHyMt3QualityRetryHint(['formal_register']), /口语短句|公文/);
    });

    it('blank-window action is stricter than Hy-MT2 thresholds', () => {
        assert.strictEqual(profile.resolveHyMt3BlankWindowAction({ blankCount: 0, cueCount: 2 }), 'none');
        assert.strictEqual(profile.resolveHyMt3BlankWindowAction({ blankCount: 1, cueCount: 2 }), 'blank_retry');
        assert.strictEqual(profile.resolveHyMt3BlankWindowAction({ blankCount: 2, cueCount: 4 }), 'blank_retry');
        assert.strictEqual(profile.resolveHyMt3BlankWindowAction({ blankCount: 2, cueCount: 2 }), 'downgrade');
        assert.strictEqual(profile.resolveHyMt3BlankWindowAction({ blankCount: 3, cueCount: 4 }), 'downgrade');
    });

    it('context policy: soft → strip long prev ZH; fragile/invent → omit film+prev ZH', () => {
        const soft = profile.resolveHyMt3ContextPolicy({ contentProfile: 'av_soft' }, [{ text: 'こんにちは' }]);
        assert.strictEqual(soft.stripLongPrevZh, true);
        assert.strictEqual(soft.omitPrevTranslation, false);

        const fragile = profile.resolveHyMt3ContextPolicy({}, [{ text: 'ご清きょう' }]);
        assert.strictEqual(fragile.omitFilmBrief, true);
        assert.strictEqual(fragile.omitPrevTranslation, true);

        const invent = profile.resolveHyMt3ContextPolicy({
            _qualityRetry: true,
            qualityReasons: ['plot_invent'],
        }, [{ text: 'うん' }]);
        assert.strictEqual(invent.omitFilmBrief, true);
        assert.strictEqual(invent.omitPrevTranslation, true);

        const applied = profile.applyHyMt3ContextPolicyToOptions({
            contentProfile: 'av_soft',
            previousTranslationText: '一周里大概有一半时间会实际烹饪',
            previousSourceText: '自炊',
            filmBrief: { synopsis: '长梗概不应保留在 fragile 路径' },
        }, [{ text: 'ご清きょう' }]);
        assert.strictEqual(applied.previousTranslationText, '');
        assert.ok(!applied.filmBrief);
    });

    it('multi-line lead uses Delimiters-style equal numbering', () => {
        const lead = profile.buildHyMt3MultiLineLead({
            lead: '请结合背景信息将以下文本翻译为简体中文（背景仅供消歧，勿写入译文）。',
            style: '口语',
            lineCount: 2,
        });
        assert.match(lead, /等量的编号行分隔/);
        assert.match(lead, /1\. 译文/);
        assert.match(lead, /不要额外解释/);
    });
});

describe('Hy-MT3 watchability expansions', () => {
    it('collects greeting / polite anchors hit-only', () => {
        assert.strictEqual(watch.collectHyMt3DomainTerms('こんにちは').length, 0);
        const hits = watch.collectHyMt3DomainTerms('お待ちしておりました。差し支えなければ。');
        const terms = hits.map((t) => t.term);
        assert.ok(terms.includes('お待ちしておりました'));
        assert.ok(terms.includes('差し支えなければ'));
        assert.ok(hits.every((t) => t.translation));
    });

    it('detects formal ZH and address-only neighbor', () => {
        assert.ok(watch.looksLikeHyMt3FormalRegisterZh('谨致以最诚挚的哀悼事宜'));
        assert.ok(!watch.looksLikeHyMt3FormalRegisterZh('节哀顺变'));
        assert.ok(watch.looksLikeHyMt3AddressOnlyZh('老师'));
        assert.ok(!watch.looksLikeHyMt3AddressOnlyZh('一周里大概有一半时间会实际烹饪'));
        assert.strictEqual(
            watch.sanitizeHyMt3PreviousTranslation('一周里大概有一半时间会实际烹饪', { addressOnlyPrev: true }),
            '',
        );
        assert.strictEqual(
            watch.sanitizeHyMt3PreviousTranslation('老师', { addressOnlyPrev: true }),
            '老师',
        );
    });
});

describe('Hy-MT3 profile wiring via hymt-translate-core', () => {
    it('re-exports profile knobs and keeps MT2 free of MT3 style clauses', () => {
        assert.strictEqual(hymt.HYMT3_WINDOW_LINES_DEFAULT, profile.HYMT3_WINDOW_LINES_DEFAULT);
        assert.ok(Array.isArray(hymt.HYMT3_AB_SMOKE_NOTES));
        const mt2 = hymt.resolveHyMtStyleHint(
            { modelId: 'hy-mt2', contentProfile: 'general' },
            [{ text: 'こんにちは' }],
        );
        assert.ok(!mt2.includes('仅供消歧'));
        assert.ok(!mt2.includes('谨致以'));
        const mt3 = hymt.resolveHyMtStyleHint(
            { modelId: 'hy-mt3-30b-a3b-abliterated', contentProfile: 'general' },
            [{ text: 'こんにちは' }],
        );
        assert.match(mt3, /仅供消歧/);
        assert.match(mt3, /短句易读优先于字面堆砌|忌书面腔/);
    });

    it('MT3 multi-line official prompt uses delimiter wording', () => {
        const msgs = hymt.buildOfficialHyMtChatMessages(
            [{ index: 0, text: 'こんにちは' }, { index: 1, text: 'おはよう' }],
            { modelId: 'hy-mt3-30b-a3b-abliterated', contentProfile: 'general' },
        );
        assert.match(msgs[0].content, /等量的编号行分隔/);
        assert.match(msgs[0].content, /1\. こんにちは/);
    });

    it('soft-AV MT3 omits long neighbor ZH but keeps short oral continuity', () => {
        const msgs = hymt.buildOfficialHyMtChatMessages(
            [{ index: 1, text: 'こんにちは' }],
            {
                modelId: 'hy-mt3-30b-a3b-abliterated',
                contentProfile: 'av_soft',
                previousSourceText: '自炊',
                previousTranslationText: '一周里大概有一半时间会实际烹饪并招待客人',
            },
        );
        assert.doesNotMatch(msgs[0].content, /一周里大概有一半时间/);
        const withShort = hymt.buildOfficialHyMtChatMessages(
            [{ index: 1, text: 'こんにちは' }],
            {
                modelId: 'hy-mt3-30b-a3b-abliterated',
                contentProfile: 'av_soft',
                previousSourceText: '先生、待って',
                previousTranslationText: '老师，等一下',
            },
        );
        assert.match(withShort[0].content, /老师，等一下/);
    });
});

describe('Hy-MT3 formal quality gate', () => {
    it('flags formal_register and collects soft-AV retry', () => {
        const hit = qg.assessHyMtCueQuality(
            '谨致以最诚挚的哀悼事宜',
            'お悔やみ申し上げます',
            { hyMt3QualityRetry: true },
        );
        assert.strictEqual(hit.ok, false);
        assert.ok(hit.reasons.includes('formal_register'), hit.reasons.join(','));
        assert.match(
            qg.qualityRetryHint({ qualityReasons: ['formal_register'], hyMt3QualityRetry: true }),
            /口语|公文/,
        );

        const src = [{ index: 3, text: 'お悔やみ申し上げます' }];
        const zh = [{ index: 3, text: '谨致以最诚挚的哀悼事宜' }];
        const mt3 = qg.collectHyMtQualityRetryIndexes(src, zh, {
            softHyMt: true,
            contentProfile: 'av_soft',
            hyMt3QualityRetry: true,
        });
        assert.deepStrictEqual(mt3.indexes, [3]);
    });
});
