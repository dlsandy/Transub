const assert = require('assert');
const perf = require('../src/js/jev-laya-perf-core');
const pipe = require('../src/js/jev-laya-pipeline-core');

describe('jev-laya-perf-core', () => {
    it('defaults confidence to 0.55 for custom preset', () => {
        assert.strictEqual(perf.resolveMinConfidence({}), 0.55);
        assert.strictEqual(perf.resolveMinConfidence({ jevDecisionMinConfidence: 0.7 }), 0.7);
        assert.strictEqual(perf.confidenceForPreset('balanced'), 0.55);
        assert.strictEqual(perf.confidenceForPreset('strict'), 0.65);
        assert.strictEqual(perf.confidenceForPreset('lenient'), 0.5);
    });

    it('balanced wedge profile skips peripheral wedges only', () => {
        const opts = { jevDecisionMode: 'auto', jevDecisionWedgeProfile: 'balanced' };
        assert.strictEqual(perf.shouldRunLayaWedge(opts, 'hymt_keep_swap'), true);
        assert.strictEqual(perf.shouldRunLayaWedge(opts, 'qc_smart_target_rank'), true);
        assert.strictEqual(perf.shouldRunLayaWedge(opts, 'qc_action'), true);
        assert.strictEqual(perf.shouldRunLayaWedge(opts, 'kimochi_underfill'), false);
        assert.strictEqual(perf.shouldRunLayaWedge(opts, 'recycle_soft_clear'), false);
        assert.strictEqual(perf.shouldRunLayaWedge(opts, 'waveform_timing_rank'), false);
        assert.strictEqual(perf.shouldRunLayaWedge({ ...opts, perfProfile: 'speed' }, 'hymt_keep_swap'), false);
    });

    it('adaptive score batch grows after consecutive ok', () => {
        assert.strictEqual(perf.resolveScoreBatchSize({ consecutiveOk: 0 }), perf.SCORE_BATCH_START);
        assert.ok(perf.resolveScoreBatchSize({ consecutiveOk: 2 }) >= perf.SCORE_BATCH_START);
        assert.strictEqual(perf.resolveScoreBatchSize({ lastFailed: true }), perf.SCORE_BATCH_FLOOR);
        assert.strictEqual(perf.resolveSplitDepth({}), 2);
        assert.strictEqual(perf.resolveSplitDepth({ jevSplitDepth: 9 }), 3);
    });

    it('score concurrency clamps to 1 or 2', () => {
        assert.strictEqual(perf.resolveScoreConcurrency({}), 1);
        assert.strictEqual(perf.resolveScoreConcurrency({ jevScoreConcurrency: 2 }), 2);
        assert.strictEqual(perf.resolveScoreConcurrency({ jevScoreConcurrency: 'on' }), 2);
    });

    it('mapChunksLimited runs with concurrency 2', async () => {
        const seen = [];
        const out = await perf.mapChunksLimited([1, 2, 3, 4], async (n) => {
            seen.push(n);
            return n * 10;
        }, 2);
        assert.deepStrictEqual(out, [10, 20, 30, 40]);
        assert.strictEqual(seen.length, 4);
    });

    it('extension builders emit slim questions + state cues', () => {
        const qc = pipe.buildQcActionRequest([
            { index: 1, text: '你好', reasons: 'blank' },
            { index: 2, text: '世界', reasons: 'weird' },
        ]);
        assert.ok(qc.items.length >= 2);
        assert.ok(qc.state.rule);
        assert.ok(Object.keys(qc.questions).length >= 2);
        const firstQ = qc.questions[qc.items[0].id];
        assert.ok(String(firstQ.instructions).length < 80);

        const ed = pipe.buildEditorConflictRequest([
            { index: 0, current: '旧译', alternate: '新译', neighbor: '邻句' },
        ]);
        assert.strictEqual(ed.items.length, 1);

        const asr = pipe.buildAsrPathTriageRequest([
            { index: 0, primary: 'こんにちは', opinion: 'こんにちわ' },
        ]);
        assert.strictEqual(asr.items.length, 1);

        const timing = pipe.buildTimingSplitMergeRequest([
            { index: 3, text: '很长的一句台词需要判断是否拆分', durMs: 5000 },
        ]);
        assert.strictEqual(timing.items.length, 1);
    });

    it('telemetry sink records when enabled', () => {
        const sink = perf.createTelemetrySink({ jevTelemetry: true });
        sink.record({ wedge: 'qc_action', decided: 2, undecided: 1, ms: 12 });
        assert.strictEqual(sink.flush().length, 1);
        assert.ok(sink.summaryLine().includes('qc') || sink.summaryLine().includes('decided'));
    });
});
