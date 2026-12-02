const assert = require('assert');
const policy = require('../src/js/film-audio-auto-policy-core');
const { parseVocalClarityProbeLog } = require('../electron/ffmpeg-bridge');

describe('film-audio-auto-policy', () => {
    it('normalizes mode and migrates legacy bool', () => {
        assert.strictEqual(policy.normalizeMode('auto'), 'auto');
        assert.strictEqual(policy.normalizeMode('', { filmAudioEnhance: true }), 'on');
        assert.strictEqual(policy.normalizeMode(null, { filmAudioEnhance: false }), 'off');
        assert.strictEqual(policy.derivePersistedFilmAudioEnhance('auto', true), false);
        assert.strictEqual(policy.derivePersistedFilmAudioEnhance('on', true), true);
    });

    it('gates on/auto without pro or model', () => {
        assert.deepStrictEqual(
            policy.gateFilmAudioEnhanceModeSelection('on', { entitled: false }),
            { ok: false, reason: 'pro' },
        );
        assert.deepStrictEqual(
            policy.gateFilmAudioEnhanceModeSelection('auto', { entitled: true, modelReady: false }),
            { ok: false, reason: 'model' },
        );
        assert.deepStrictEqual(
            policy.gateFilmAudioEnhanceModeSelection('off', { entitled: false }),
            { ok: true, reason: '' },
        );
    });

    it('on/off short-circuit without probe', () => {
        const off = policy.resolveFilmAudioEnhanceForJob({
            mode: 'off',
            entitled: true,
            modelReady: true,
        });
        assert.strictEqual(off.filmAudioEnhance, false);
        assert.strictEqual(off.ranProbe, false);

        const on = policy.resolveFilmAudioEnhanceForJob({
            mode: 'on',
            entitled: true,
            modelReady: true,
        });
        assert.strictEqual(on.filmAudioEnhance, true);
        assert.strictEqual(on.reason, 'mode_on');
    });

    it('auto enables on low SNR including soft beds', () => {
        const low = policy.resolveFilmAudioEnhanceForJob({
            mode: 'auto',
            entitled: true,
            modelReady: true,
            probed: true,
            medianProxySnrDb: 8,
        });
        assert.strictEqual(low.filmAudioEnhance, true);
        assert.strictEqual(low.reason, 'low_snr');
        assert.ok(String(low.note).includes('开启'));

        const softLow = policy.resolveFilmAudioEnhanceForJob({
            mode: 'auto',
            entitled: true,
            modelReady: true,
            probed: true,
            medianProxySnrDb: 5,
            acoustic: { softDense: true, hint: 'soft' },
        });
        assert.strictEqual(softLow.filmAudioEnhance, true);
        assert.strictEqual(softLow.reason, 'low_snr_soft');
        assert.ok(String(softLow.note).includes('软声'));

        const softOk = policy.resolveFilmAudioEnhanceForJob({
            mode: 'auto',
            entitled: true,
            modelReady: true,
            probed: true,
            medianProxySnrDb: 18,
            acoustic: { softSparse: true, hint: 'soft' },
        });
        assert.strictEqual(softOk.filmAudioEnhance, false);
        assert.strictEqual(softOk.reason, 'snr_ok_soft');

        const fail = policy.resolveFilmAudioEnhanceForJob({
            mode: 'auto',
            entitled: true,
            modelReady: true,
            probed: true,
            medianProxySnrDb: null,
        });
        assert.strictEqual(fail.filmAudioEnhance, false);
        assert.strictEqual(fail.reason, 'probe_failed');
    });

    it('protects on/off from hint overrides', () => {
        assert.strictEqual(
            policy.protectFilmAudioEnhanceFromHints({ filmAudioEnhance: false }, 'on').filmAudioEnhance,
            true,
        );
        assert.strictEqual(
            policy.protectFilmAudioEnhanceFromHints({ filmAudioEnhance: true }, 'off').filmAudioEnhance,
            false,
        );
        assert.ok(
            !Object.prototype.hasOwnProperty.call(
                policy.protectFilmAudioEnhanceFromHints({ filmAudioEnhance: false }, 'auto'),
                'filmAudioEnhance',
            ),
        );
    });

    it('plans up to three clarity windows within first 30 minutes', () => {
        const wins = policy.planClarityWindows({ durationSec: 7200 });
        assert.ok(wins.length >= 1 && wins.length <= 3);
        assert.ok(wins[0].durationSec >= 8);
        const cap = policy.CLARITY_SAMPLE_CAP_SEC;
        assert.strictEqual(cap, 30 * 60);
        for (const w of wins) {
            assert.ok(w.startSec + w.durationSec <= cap + 0.5, `window past 30m: ${JSON.stringify(w)}`);
        }
        // Long soft films: windows should spread across the capped prefix, not cluster in act 1.
        if (wins.length >= 2) {
            assert.ok(wins[wins.length - 1].startSec - wins[0].startSec > 400);
        }

        const short = policy.planClarityWindows({ durationSec: 900 });
        assert.ok(short.every((w) => w.startSec + w.durationSec <= 900 + 0.5));
    });

    it('plans near-start windows when duration is unknown', () => {
        const wins = policy.planClarityWindows({ durationSec: 0 });
        assert.ok(wins.length >= 1);
        assert.strictEqual(wins[0].startSec, 0);
        assert.ok(wins.every((w) => w.startSec < 200));
    });

    it('separator readiness uses backends map and can fall back', () => {
        const probe = {
            ok: true,
            backend: 'demucs',
            status: 'need_install',
            installed: false,
            backends: {
                demucs: { status: 'need_install', installed: false },
                'mel-band-roformer': { status: 'ready', installed: true },
            },
        };
        assert.strictEqual(
            policy.isSeparatorBackendReadyFromProbe(probe, 'demucs'),
            false,
        );
        assert.strictEqual(
            policy.isSeparatorBackendReadyFromProbe(probe, 'mini-bs-roformer-v2.5'),
            false,
        );
        assert.strictEqual(
            policy.findReadySeparatorBackend(probe, 'demucs'),
            'mel-band-roformer',
        );
    });
});

describe('parseVocalClarityProbeLog', () => {
    it('computes proxy SNR from multi mean_volume lines', () => {
        const log = [
            '[silencedetect @] silence_start: 1.0',
            '[silencedetect @] silence_end: 2.0',
            '[Parsed_volumedetect_0 @] mean_volume: -18.0 dB',
            '[Parsed_volumedetect_0 @] max_volume: -6.0 dB',
            '[Parsed_volumedetect_1 @] mean_volume: -14.0 dB',
            '[Parsed_volumedetect_2 @] mean_volume: -28.0 dB',
        ].join('\n');
        const hit = parseVocalClarityProbeLog(log, 15);
        assert.strictEqual(hit.speechMeanDb, -14);
        assert.strictEqual(hit.noiseFloorDb, -28);
        assert.strictEqual(hit.proxySnrDb, 14);
    });
});
