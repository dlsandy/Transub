const assert = require('assert');
const plan = require('../src/js/subtitle-editor/filler-check-plan');
const {
    stripInlineFillersInText,
    isPureInterjectionJa,
} = require('../src/js/subtitle-fluency-core');

describe('filler-check-plan', () => {
    it('collects multilingual discourse and onomatopoeia cues', () => {
        const cues = [
            { startMs: 0, endMs: 500, text: 'うん' },
            { startMs: 500, endMs: 1000, text: 'はぁ…' },
            { startMs: 1000, endMs: 1500, text: '嗯' },
            { startMs: 1500, endMs: 2000, text: '哈啊' },
            { startMs: 2000, endMs: 2500, text: 'um' },
            { startMs: 2500, endMs: 3000, text: 'haha' },
            { startMs: 3000, endMs: 3500, text: '네' },
            { startMs: 3500, endMs: 4000, text: 'ㅋㅋ' },
            { startMs: 4000, endMs: 5000, text: '今天天气很好' },
            { startMs: 5000, endMs: 6000, text: 'うん、大丈夫？' },
        ];
        const matches = plan.collectFillerMatches(cues, {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            langMode: 'auto',
        });
        const indexes = matches.map((m) => m.index);
        assert.ok(indexes.includes(0));
        assert.ok(indexes.includes(1));
        assert.ok(indexes.includes(2));
        assert.ok(indexes.includes(3));
        assert.ok(indexes.includes(4));
        assert.ok(indexes.includes(5));
        assert.ok(indexes.includes(6));
        assert.ok(indexes.includes(7));
        assert.ok(!indexes.includes(8));
        assert.ok(!indexes.includes(9), 'mixed cue not matched unless includeInline');
        const preview = plan.previewFillerCheckPlan({
            matches,
            checkDiscourse: true,
            checkOnomatopoeia: true,
            totalCues: cues.length,
        });
        assert.strictEqual(preview.isErr, false);
        assert.ok(preview.matched >= 8);
        assert.match(preview.summary, /匹配/);
    });

    it('can restrict to discourse only', () => {
        const cues = [
            { startMs: 0, endMs: 500, text: 'うん' },
            { startMs: 500, endMs: 1000, text: 'はぁ…' },
            { startMs: 1000, endMs: 1500, text: '正常对白内容' },
        ];
        const matches = plan.collectFillerMatches(cues, {
            checkDiscourse: true,
            checkOnomatopoeia: false,
            langMode: 'auto',
        });
        assert.ok(matches.some((m) => m.index === 0 && m.kind === 'discourse'));
        assert.ok(!matches.some((m) => m.index === 1));
    });

    it('includeInline strips fillers and keeps dialogue', () => {
        assert.ok(!isPureInterjectionJa('うん、大丈夫？'));
        const stripped = stripInlineFillersInText('うん、大丈夫？', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'ja',
        });
        assert.strictEqual(stripped.changed, true);
        assert.strictEqual(stripped.pure, false);
        assert.match(stripped.text, /大丈夫/);
        assert.ok(!/うん/.test(stripped.text));

        const glued = stripInlineFillersInText('嗯我知道了', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(glued.changed, true);
        assert.strictEqual(glued.pure, false);
        assert.match(glued.text, /我知道了/);

        // Dialogue acks / vocatives stay inside mixed lines; breath 嗯 still peels.
        const shiDe = stripInlineFillersInText('是的，我知道了', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(shiDe.changed, false);
        assert.strictEqual(shiDe.text, '是的，我知道了');

        const haoDe = stripInlineFillersInText('好的，明白了', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(haoDe.changed, false);
        assert.strictEqual(haoDe.text, '好的，明白了');

        const vocative = stripInlineFillersInText('喂，听得到吗', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(vocative.changed, false);
        assert.strictEqual(vocative.text, '喂，听得到吗');

        const aiya = stripInlineFillersInText('哎呀，怎么了', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(aiya.changed, false);
        assert.strictEqual(aiya.text, '哎呀，怎么了');

        const breathKeepDialogue = stripInlineFillersInText('嗯，是的，我知道了', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(breathKeepDialogue.changed, true);
        assert.strictEqual(breathKeepDialogue.text, '是的，我知道了');

        // Multi-ack reply kept by inline strip (pair-drop still clears isolates).
        const multiAck = stripInlineFillersInText('对的，没错', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(multiAck.changed, false);
        assert.strictEqual(multiAck.text, '对的，没错');

        const pureAck = stripInlineFillersInText('是的', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(pureAck.changed, false);
        assert.strictEqual(pureAck.text, '是的');

        // JA: peel hesitation lead-in, never chew stem endings.
        const sumimasen = stripInlineFillersInText('あのー、すみません', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'ja',
        });
        assert.strictEqual(sumimasen.changed, true);
        assert.strictEqual(sumimasen.text, 'すみません');

        const jaa = stripInlineFillersInText('そっか、じゃあ', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'ja',
        });
        assert.strictEqual(jaa.changed, true);
        assert.strictEqual(jaa.text, 'じゃあ');

        const nee = stripInlineFillersInText('ねえ、聞いて', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'ja',
        });
        assert.strictEqual(nee.changed, false);
        assert.strictEqual(nee.text, 'ねえ、聞いて');

        // Lead/mid breath 唉啊 stacks → clear; keep sentence-final soft 啊 (LTX style).
        const stacked = stripInlineFillersInText('唉，啊…手有点…，啊，要、要射了…', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(stacked.changed, true);
        assert.match(stacked.text, /手有点/);
        assert.match(stacked.text, /要/);
        assert.ok(!/^唉/.test(stacked.text));
        assert.ok(!/，啊，/.test(stacked.text));

        const softFinal = stripInlineFillersInText('好棒啊', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(softFinal.text, '好棒啊');
        assert.strictEqual(softFinal.changed, false);

        const whichPart = stripInlineFillersInText('哪部分啊？', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(whichPart.text, '哪部分啊？');
        assert.strictEqual(whichPart.changed, false);

        const leadDash = stripInlineFillersInText('啊—好累，什么啊真烦', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.strictEqual(leadDash.changed, true);
        assert.match(leadDash.text, /^好累/);
        assert.match(leadDash.text, /什么啊真烦/);

        const stutter = stripInlineFillersInText('唉，啊…手有点…，啊，要、要射了…', {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            lang: 'zh',
        });
        assert.match(stutter.text, /手有点/);
        assert.match(stutter.text, /要射了/);
        assert.ok(!/要、要/.test(stutter.text));

        const cues = [
            { startMs: 0, endMs: 500, text: 'うん' },
            { startMs: 500, endMs: 1500, text: 'うん、大丈夫？' },
            { startMs: 1500, endMs: 2500, text: '嗯，我知道了' },
            { startMs: 2500, endMs: 3500, text: 'Um, I think so.' },
            { startMs: 3500, endMs: 4500, text: '今天天气很好' },
        ];
        const matches = plan.collectFillerMatches(cues, {
            checkDiscourse: true,
            checkOnomatopoeia: true,
            includeInline: true,
            langMode: 'auto',
        });
        assert.ok(matches.some((m) => m.index === 0 && m.action === 'delete'));
        const mixedJa = matches.find((m) => m.index === 1);
        assert.ok(mixedJa);
        assert.strictEqual(mixedJa.action, 'strip');
        assert.match(mixedJa.nextText, /大丈夫/);
        const mixedZh = matches.find((m) => m.index === 2);
        assert.ok(mixedZh);
        assert.strictEqual(mixedZh.action, 'strip');
        assert.match(mixedZh.nextText, /我知道了/);
        assert.ok(!matches.some((m) => m.index === 4));

        const applied = plan.applyFillerMatches(cues, matches);
        assert.ok(applied.removed >= 1);
        assert.ok(applied.stripped >= 2);
        assert.ok(applied.cues.some((c) => /大丈夫/.test(c.text)));
        assert.ok(applied.cues.some((c) => /我知道了/.test(c.text)));
        assert.ok(!applied.cues.some((c) => c.text === 'うん'));
    });

    it('applies delete indexes and remaps selection', () => {
        const cues = [
            { text: 'a' },
            { text: 'b' },
            { text: 'c' },
            { text: 'd' },
        ];
        const applied = plan.applyDeleteCueIndexes(cues, [1, 3]);
        assert.strictEqual(applied.removed, 2);
        assert.strictEqual(applied.kept, 2);
        assert.deepStrictEqual(applied.cues.map((c) => c.text), ['a', 'c']);
        assert.strictEqual(
            plan.nextSelectedIndexAfterDelete(1, applied.removedIndexes, applied.cues.length),
            1,
        );
    });

    it('errors when no kind selected', () => {
        const preview = plan.previewFillerCheckPlan({
            matches: [],
            checkDiscourse: false,
            checkOnomatopoeia: false,
        });
        assert.strictEqual(preview.isErr, true);
    });
});
