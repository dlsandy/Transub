const assert = require('assert');
const weights = require('../src/js/stage-time-weights-core');

describe('stage-time-weights-core', () => {
    it('classic dual bands stay near legacy 5–65 / 65–95 for light MT', () => {
        const w = weights.resolveStageTimeWeights({
            task: 'dual',
            asrModel: 'sensevoice-small',
            mtModelId: 'sakura-1.5b',
        });
        assert.ok(w.bands.asrHi >= 55 && w.bands.asrHi <= 72, `asrHi ${w.bands.asrHi}`);
        assert.ok(w.bands.mtHi >= 92 && w.bands.mtHi <= 97, `mtHi ${w.bands.mtHi}`);
        assert.ok(w.bands.asrHi < w.bands.mtWorkLo);
        assert.ok(w.mtScale <= 1.01);
        assert.ok(w.expectedShares.asr > w.expectedShares.mt);
    });

    it('heavy Hy-MT2 30B widens MT band vs light Sakura', () => {
        const light = weights.resolveStageTimeWeights({
            task: 'dual',
            asrModel: 'sensevoice-small',
            mtModelId: 'sakura-1.5b',
        });
        const heavy = weights.resolveStageTimeWeights({
            task: 'dual',
            asrModel: 'sensevoice-small',
            mtModelId: 'hy-mt2-30b-a3b-heretic',
            mtWeightGiB: 10.5,
            moe: true,
            mtParamBillion: 30,
            mtActiveParamBillion: 3,
        });
        assert.ok(heavy.mtScale >= 8, `scale ${heavy.mtScale}`);
        assert.ok(heavy.bands.asrHi < light.bands.asrHi, `heavy asrHi ${heavy.bands.asrHi} vs light ${light.bands.asrHi}`);
        assert.ok(heavy.expectedShares.mt > light.expectedShares.mt);
        assert.ok(heavy.bands.mtHi - heavy.bands.asrHi > light.bands.mtHi - light.bands.asrHi);
    });

    it('ASR-only uses wide asr band', () => {
        const w = weights.resolveStageTimeWeights({ task: 'transcribe', asrModel: 'sensevoice-small' });
        assert.strictEqual(w.hasMt, false);
        assert.ok(w.bands.asrHi >= 85, `asrHi ${w.bands.asrHi}`);
        assert.ok(w.expectedShares.mt === 0 || w.expectedShares.mt < 0.01);
    });

    it('remapWithBands uses payload asrHi for ASR done', () => {
        const heavy = weights.resolveStageTimeWeights({
            task: 'translate_mt',
            mtModelId: 'hy-mt2-30b-a3b-heretic',
        });
        const payload = weights.toProgressBandsPayload(heavy);
        const asr = weights.remapWithBands('translate_mt', { stage: 'transcribe', percent: 100 }, payload);
        assert.strictEqual(asr.percent, payload.asrHi);
        const mt0 = weights.remapWithBands('translate_mt', { stage: 'translate', percent: 0 }, payload);
        assert.strictEqual(mt0.percent, payload.mtLoadLo);
    });

    it('historySharesFromEntries needs fingerprint samples', () => {
        const entries = [
            {
                device: 'cuda',
                task: 'dual',
                asrModel: 'sensevoice-small',
                mtModel: 'sakura-1.5b',
                stageWallSec: { prep: 10, asr: 100, mt: 200, finish: 20 },
            },
            {
                device: 'cuda',
                task: 'dual',
                asrModel: 'sensevoice-small',
                mtModel: 'sakura-1.5b',
                stageWallSec: { prep: 12, asr: 90, mt: 220, finish: 18 },
            },
        ];
        const shares = weights.historySharesFromEntries(entries, {
            device: 'cuda',
            task: 'dual',
            asrModel: 'sensevoice-small',
            mtModel: 'sakura-1.5b',
        });
        assert.ok(shares);
        assert.ok(shares.mtShare > shares.asrShare);
        assert.strictEqual(shares.samples, 2);
    });
});
