const assert = require('assert');
const {
    isStackableShortDialogue,
    shouldKeepExactDuplicateLines,
    stackShortAdjacentCues,
    stackAlignedShortAdjacentPairs,
    tryFoldDuplicateIntoPrev,
    repairDroppedShortStackTailZh,
    dedupeJoinCueTexts,
} = (() => {
    const stack = require('../src/js/subtitle-short-stack-core');
    const merge = require('../src/js/subtitle-merge-core');
    return { ...stack, dedupeJoinCueTexts: merge.dedupeJoinCueTexts };
})();
const sanitize = require('../src/js/mt-sanitize-core');

describe('subtitle-short-stack-core', () => {
    it('keeps identical morning greetings as newline chorus on merge', () => {
        assert.ok(shouldKeepExactDuplicateLines('早上好', '早上好'));
        assert.strictEqual(
            dedupeJoinCueTexts(['早上好', '早上好']),
            '- 早上好\n- 早上好',
        );
        assert.strictEqual(
            dedupeJoinCueTexts(['早上好', '早上好', '早上好']),
            '- 早上好\n- 早上好',
            'chorus hard-caps at two lines',
        );
        assert.strictEqual(
            dedupeJoinCueTexts(['会融化的', '会融化的']),
            '会融化的',
            'longer identical dialogue still collapses',
        );
    });

    it('stacks consecutive identical greetings into one longer cue', () => {
        const out = stackShortAdjacentCues([
            { startMs: 1000, endMs: 1800, text: '早上好' },
            { startMs: 2000, endMs: 2700, text: '早上好' },
            { startMs: 4000, endMs: 5200, text: '还早呢' },
        ]);
        assert.strictEqual(out.stackedPairs, 1);
        assert.strictEqual(out.cues.length, 2);
        assert.strictEqual(out.cues[0].text, '- 早上好\n- 早上好');
        assert.strictEqual(out.cues[0].startMs, 1000);
        assert.strictEqual(out.cues[0].endMs, 2700);
        assert.strictEqual(out.cues[1].text, '还早呢');
    });

    it('stacks consecutive different short turns to avoid flash', () => {
        assert.ok(isStackableShortDialogue('早啊'));
        assert.ok(isStackableShortDialogue('早上好'));
        const out = stackShortAdjacentCues([
            { startMs: 0, endMs: 700, text: '早啊' },
            { startMs: 900, endMs: 1500, text: '早上好' },
            { startMs: 3000, endMs: 4500, text: '今天天气不错啊我们一起出去走走吧' },
        ]);
        assert.ok(out.stackedPairs >= 1, JSON.stringify(out));
        assert.strictEqual(out.cues[0].text, '- 早啊\n- 早上好');
        assert.strictEqual(out.cues[0].endMs, 1500);
    });

    it('fold duplicate greeting into previous instead of deleting', () => {
        const fold = tryFoldDuplicateIntoPrev(
            { startMs: 0, endMs: 1000, text: '早上好' },
            { startMs: 1200, endMs: 2000, text: '早上好' },
        );
        assert.ok(fold.folded);
        assert.strictEqual(fold.cue.text, '- 早上好\n- 早上好');
        assert.strictEqual(fold.cue.endMs, 2000);
    });

    it('lockstep JA/ZH stacks morning greetings', () => {
        const zh = [
            { startMs: 0, endMs: 900, text: '早上好' },
            { startMs: 1100, endMs: 1900, text: '早上好' },
        ];
        const ja = [
            { startMs: 0, endMs: 900, text: 'おはよう' },
            { startMs: 1100, endMs: 1900, text: 'おはよう' },
        ];
        const out = stackAlignedShortAdjacentPairs(zh, ja);
        assert.strictEqual(out.stackedPairs, 1);
        assert.strictEqual(out.zhCues[0].text, '- 早上好\n- 早上好');
        assert.strictEqual(out.jaCues[0].text, '- おはよう\n- おはよう');
        assert.strictEqual(out.zhCues[0].endMs, 1900);
    });

    it('does not stack soft-AV reactive echoes', () => {
        assert.ok(!shouldKeepExactDuplicateLines('気持ちいい', '気持ちいい'));
        const out = stackShortAdjacentCues([
            { startMs: 0, endMs: 600, text: '気持ちいい' },
            { startMs: 800, endMs: 1400, text: '気持ちいい' },
        ]);
        assert.strictEqual(out.stackedPairs, 0);
        assert.strictEqual(out.cues.length, 2);
    });

    it('reinjects dropped trailing short turns (よろしく + はい)', () => {
        const gloss = (ja) => {
            if (ja === 'よろしく') return '请多指教';
            if (ja === 'はい') return '好的';
            return null;
        };
        // お疲れ様ー prolonged vowel — never drop the second turn
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '请多关照',
                '- よろしく。\n- お疲れ様ー。',
                { avSoft: true },
            ).text,
            '- 请多关照\n- 辛苦了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('…', 'お疲れ様ー。', { avSoft: true }).text,
            '辛苦了',
        );
        assert.strictEqual(
            repairDroppedShortStackTailZh(
                '- 拜托了',
                '- よろしく\n- はい',
                { glossLine: gloss },
            ).text,
            '- 拜托了\n- 好的',
        );
        assert.strictEqual(
            repairDroppedShortStackTailZh(
                '拜托了',
                'よろしく\nはい',
                { glossLine: gloss },
            ).text,
            '- 拜托了\n- 好的',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '- 拜托了',
                '- よろしく\n- はい',
                { avSoft: true },
            ).text,
            '- 拜托了\n- 好的',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('拜托了', 'よろしく', { avSoft: true }).text,
            '拜托了',
        );
        assert.ok(
            /请多指教|拜托了/.test(
                sanitize.sanitizeMtCueText('…', 'よろしく', { avSoft: true }).text,
            ),
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('…', 'はい', { avSoft: true }).text.replace(/[。．.]$/u, ''),
            '好的',
        );
    });

    it('caps chorus at two lines and absorbs further identical greetings', () => {
        const out = stackShortAdjacentCues([
            { startMs: 0, endMs: 700, text: '早上好' },
            { startMs: 900, endMs: 1500, text: '早上好' },
            { startMs: 1700, endMs: 2400, text: '早上好' },
            { startMs: 2600, endMs: 3200, text: '早上好' },
        ]);
        assert.strictEqual(out.cues.length, 1);
        assert.strictEqual(out.cues[0].text, '- 早上好\n- 早上好');
        assert.strictEqual(out.cues[0].endMs, 3200);
        assert.ok(out.cappedAbsorbed >= 2, JSON.stringify(out));

        const fold2 = tryFoldDuplicateIntoPrev(
            { startMs: 0, endMs: 1500, text: '- 早上好\n- 早上好' },
            { startMs: 1700, endMs: 2400, text: '早上好' },
        );
        assert.ok(fold2.folded);
        assert.ok(fold2.capped);
        assert.strictEqual(fold2.cue.text, '- 早上好\n- 早上好');
        assert.strictEqual(fold2.cue.endMs, 2400);
    });
});
