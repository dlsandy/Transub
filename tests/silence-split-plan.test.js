const assert = require('assert');
const split = require('../src/js/subtitle-split-core');
const silence = require('../src/js/subtitle-editor/silence-split-plan');

describe('silence-split-plan', () => {
    it('buildSilenceDetectPasses relaxes thresholds', () => {
        const passes = silence.buildSilenceDetectPasses(-30, 0.12, 2000);
        assert.ok(passes.length >= 3);
        assert.ok(passes[0].noise <= passes[passes.length - 1].noise
            || passes[passes.length - 1].noise === -22);
    });

    it('QC mode detect passes stay above micro-pause floor', () => {
        const passes = silence.buildSilenceDetectPasses(-35, 0.25, 5000, { qcMode: true });
        assert.ok(passes.length >= 2);
        for (const p of passes) {
            assert.ok(p.minSilence >= 0.12, `minSilence too low: ${p.minSilence}`);
            assert.ok(p.noise <= -28, `noise too aggressive: ${p.noise}`);
        }
        assert.ok(passes.every((p) => p.minSilence >= 0.12 && p.noise <= -28));
    });

    it('guards empty / short / no video', async () => {
        const noVideo = await silence.planSilenceCueSplit(
            { startMs: 0, endMs: 2000, text: 'hello world' },
            {},
            { splitApi: split, videoPath: '' },
        );
        assert.ok(noVideo.error);

        const empty = await silence.planSilenceCueSplit(
            { startMs: 0, endMs: 2000, text: '  ' },
            {},
            { splitApi: split, videoPath: 'a.mp4', detectSilence: async () => ({ ok: false }) },
        );
        assert.ok(empty.error);

        const short = await silence.planSilenceCueSplit(
            { startMs: 0, endMs: 100, text: 'hello world' },
            {},
            { splitApi: split, videoPath: 'a.mp4', detectSilence: async () => ({ ok: false }) },
        );
        assert.ok(short.error.includes('过短'));
    });

    it('multi-pass detect then build cues', async () => {
        let calls = 0;
        const result = await silence.planSilenceCueSplit(
            { startMs: 0, endMs: 4000, text: '今天天气很好，我们去公园玩。然后回家。' },
            { silenceDb: -30, silenceDur: 0.12 },
            {
                splitApi: split,
                videoPath: 'a.mp4',
                getBreakWords: () => [],
                detectSilence: async () => {
                    calls += 1;
                    if (calls === 1) return { ok: false, error: 'pass1' };
                    return {
                        ok: true,
                        intervals: [{ startMs: 1800, endMs: 2200 }],
                        splitPointsMs: [2000],
                    };
                },
            },
        );
        assert.ok(!result.error, result.error);
        assert.ok(result.cues.length >= 2);
        assert.ok(result.meta.splitCount >= 1);
        assert.ok(calls >= 2);
    });

    it('cancel mid-loop', async () => {
        let n = 0;
        const result = await silence.planSilenceCueSplit(
            { startMs: 0, endMs: 4000, text: 'hello world' },
            {},
            {
                splitApi: split,
                videoPath: 'a.mp4',
                isCancelled: () => (++n) > 1,
                detectSilence: async () => ({ ok: false, error: 'x' }),
            },
        );
        assert.strictEqual(result.cancelled, true);
    });

    it('QC over-char path prefers long pause and keeps wider pads', async () => {
        // Long continuous CJK over default threshold; only a clear mid pause should cut.
        const text = '今天天气很好我们一起去公园玩然后回家吃晚饭休息';
        const result = await silence.planSilenceCueSplit(
            { startMs: 0, endMs: 9000, text },
            { maxChars: 22, silenceDb: -35, silenceDur: 0.25, allowAudioRatioSplit: true },
            {
                splitApi: split,
                videoPath: 'a.mp4',
                getBreakWords: () => [],
                detectSilence: async () => ({
                    ok: true,
                    intervals: [
                        { startMs: 2100, endMs: 2220 }, // micro breath — ignore
                        { startMs: 4300, endMs: 4800 }, // clear pause
                    ],
                    splitPointsMs: [2160, 4550],
                }),
            },
        );
        assert.ok(!result.error, result.error);
        assert.ok(result.cues.length >= 2, `expected split, got ${result.cues?.length}`);
        assert.ok(result.cues.length <= 3, `must not shred on micro breath: ${result.cues.length}`);
        // Boundary should sit near the long pause with ~150ms pads
        const left = result.cues[0];
        const right = result.cues[1];
        assert.ok(left.endMs <= 4450, `left end early clip? ${left.endMs}`);
        assert.ok(left.endMs >= 4300, `left should reach silence start+pad ${left.endMs}`);
        assert.ok(right.startMs >= 4650, `right late start? ${right.startMs}`);
        assert.ok(right.startMs <= 4800, `right should leave silence end-pad ${right.startMs}`);
        for (const c of result.cues) {
            assert.ok(c.endMs - c.startMs >= 700, `piece too short: ${c.endMs - c.startMs}`);
        }
    });
});
