const assert = require('assert');
const band = require('../src/js/acoustic-band-core');

describe('acoustic-band-core', () => {
    it('plans sliding windows past 1h for long media', () => {
        const wins = band.planProbeWindows({ durationSec: 7200, hopSec: 40, maxWindows: 18 });
        assert.ok(wins.length >= 8);
        assert.ok(wins[0].startSec >= 60);
        assert.ok(wins.some((w) => w.startSec > 3600));
    });

    it('merges same-hint windows with hysteresis', () => {
        const windows = [
            { startSec: 60, durationSec: 12, hint: 'soft' },
            { startSec: 100, durationSec: 12, hint: 'soft' },
            { startSec: 140, durationSec: 12, hint: 'noisy' },
            { startSec: 180, durationSec: 12, hint: 'soft' },
            { startSec: 220, durationSec: 12, hint: 'soft' },
        ];
        // noisy single flip between soft runs stays soft via hysteresis
        const bands = band.mergeWindowsToBands(windows, { minBandSec: 20 });
        assert.ok(bands.length >= 1);
        assert.strictEqual(bands[0].hint, 'soft');
        assert.ok(bands[0].endSec > 200);
    });

    it('does not merge same-hint windows across large gaps into a mega-band', () => {
        const windows = [
            { startSec: 60, durationSec: 12, hint: 'soft' },
            { startSec: 100, durationSec: 12, hint: 'soft' },
            { startSec: 3000, durationSec: 12, hint: 'soft' },
            { startSec: 3040, durationSec: 12, hint: 'soft' },
            { startSec: 5400, durationSec: 12, hint: 'soft' },
        ];
        const bands = band.mergeWindowsToBands(windows, {
            minBandSec: 20,
            maxMergeGapSec: 150,
            maxBandSec: 300,
        });
        assert.ok(bands.length >= 2, `expected ≥2 islands, got ${bands.length}`);
        for (const b of bands) {
            assert.ok(
                b.durationSec <= 320,
                `band too long: ${b.startSec}-${b.endSec} (${b.durationSec}s)`,
            );
        }
        assert.ok(!bands.some((b) => b.startSec < 120 && b.endSec > 2900));
    });

    it('caps relisten selection so one soft island cannot re-ASR a whole film', () => {
        const selected = band.selectRelistenBands([
            { hint: 'soft', startSec: 60, endSec: 5541, durationSec: 5481 },
            { hint: 'noisy', startSec: 200, endSec: 260, durationSec: 60 },
        ], { primaryHint: 'music', maxBands: 3, maxRelistenSec: 180 });
        assert.ok(selected.length >= 1);
        for (const b of selected) {
            assert.ok(
                b.durationSec <= 185,
                `relisten span too long: ${b.durationSec}s`,
            );
        }
        assert.strictEqual(selected[0].hint, 'soft');
        assert.ok(selected[0].endSec - selected[0].startSec <= 185);
    });

    it('maps soft TEN/FireRed patches to ≤0.35/≤0.30 without raising base', () => {
        const ten = band.resolveBandPatch('soft', { engineVadModel: 'ten-vad', vadThreshold: 0.4 });
        assert.strictEqual(ten.overrides.vadThreshold, 0.35);
        const fire = band.resolveBandPatch('soft', { engineVadModel: 'firered-vad' });
        assert.strictEqual(fire.overrides.vadThreshold, 0.30);
        const keep = band.resolveBandPatch('soft', {
            engineVadModel: 'ten-vad',
            vadThreshold: 0.20,
        });
        assert.strictEqual(keep.overrides.vadThreshold, 0.20);
        const music = band.resolveBandPatch('music', { vadThreshold: 0.3 });
        assert.ok(music.overrides.vadThreshold >= 0.55);
        assert.strictEqual(music.overrides.audioLightDenoise, true);
    });

    it('selects divergent bands preferring soft', () => {
        const selected = band.selectRelistenBands([
            { hint: 'music', startSec: 0, endSec: 60, durationSec: 60 },
            { hint: 'soft', startSec: 120, endSec: 180, durationSec: 60 },
            { hint: 'noisy', startSec: 200, endSec: 260, durationSec: 60 },
        ], { primaryHint: 'music', maxBands: 2 });
        assert.strictEqual(selected[0].hint, 'soft');
        assert.strictEqual(selected.length, 2);
    });

    it('accepts soft re-listen when recovering more text', () => {
        const ok = band.shouldAcceptBandRelisten(
            [{ text: 'あ' }],
            [{ text: 'ありがとう' }, { text: 'ございます' }],
            'soft',
        );
        assert.strictEqual(ok, true);
        const no = band.shouldAcceptBandRelisten(
            [{ text: 'はっきりした対白です' }],
            [{ text: '…' }],
            'soft',
        );
        assert.strictEqual(no, false);
    });

    it('defaults acousticBandAdapt to auto and skips speed unless on', () => {
        assert.strictEqual(band.shouldRunAcousticBandAdapt({}), true);
        assert.strictEqual(band.shouldRunAcousticBandAdapt({ perfProfile: 'speed' }), false);
        assert.strictEqual(band.shouldRunAcousticBandAdapt({
            perfProfile: 'speed',
            acousticBandAdapt: 'on',
        }), true);
        assert.strictEqual(band.shouldRunAcousticBandAdapt({ acousticBandAdapt: 'off' }), false);
    });

    it('prefers softDense over musicLikely and remaps music→soft on av_soft', () => {
        assert.strictEqual(band.hintFromProbe({ softDense: true, musicLikely: true }), 'soft');
        assert.strictEqual(band.remapHintForContentProfile('music', 'av_soft'), 'soft');
        assert.strictEqual(band.remapHintForContentProfile('music', 'film'), 'music');
        assert.strictEqual(band.remapHintForContentProfile('soft', 'av_soft'), 'soft');
    });
});
