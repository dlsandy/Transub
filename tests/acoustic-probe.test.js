const assert = require('assert');
const {
    parseAcousticProbeLog,
    parseVocalClarityProbeLog,
    buildVocalClarityFilterComplex,
} = require('../electron/ffmpeg-bridge');

describe('ffmpeg acoustic probe parse', () => {
    it('flags music-like dense loud audio', () => {
        // Loud flat bed (true BGM): mean above softDense ceiling, low crest
        const log = [
            '[silencedetect @] silence_start: 0.1',
            '[silencedetect @] silence_end: 0.2',
            '[Parsed_volumedetect_0 @] mean_volume: -12.0 dB',
            '[Parsed_volumedetect_0 @] max_volume: -4.0 dB',
        ].join('\n');
        const hit = parseAcousticProbeLog(log, 12);
        assert.strictEqual(hit.ok, true);
        assert.ok(hit.musicLikely);
        assert.ok(!hit.softDense);
        assert.strictEqual(hit.hint, 'music');
    });

    it('flags continuous soft bed as soft, not music', () => {
        // DLDSS-584 mid-scene shape: silence≈0, mean≈−20, dyn≈15 (moans/breath)
        const log = [
            '[Parsed_volumedetect_0 @] mean_volume: -20.0 dB',
            '[Parsed_volumedetect_0 @] max_volume: -5.1 dB',
        ].join('\n');
        const hit = parseAcousticProbeLog(log, 12);
        assert.ok(hit.softDense);
        assert.ok(!hit.musicLikely);
        assert.strictEqual(hit.hint, 'soft');
    });

    it('flags soft sparse dialogue', () => {
        const log = [
            '[silencedetect @] silence_start: 0.0',
            '[silencedetect @] silence_end: 3.0',
            '[silencedetect @] silence_start: 5.0',
            '[silencedetect @] silence_end: 9.0',
            '[Parsed_volumedetect_0 @] mean_volume: -38.0 dB',
            '[Parsed_volumedetect_0 @] max_volume: -12.0 dB',
        ].join('\n');
        const hit = parseAcousticProbeLog(log, 12);
        assert.ok(hit.softSparse);
        assert.strictEqual(hit.hint, 'soft');
    });

    it('flags noisy floor', () => {
        // ~3s silence / 12s → ratio 0.25; mean −20 → elevated floor, not music/soft
        const log = [
            '[silencedetect @] silence_start: 1.0',
            '[silencedetect @] silence_end: 2.5',
            '[silencedetect @] silence_start: 6.0',
            '[silencedetect @] silence_end: 7.5',
            '[Parsed_volumedetect_0 @] mean_volume: -20.0 dB',
            '[Parsed_volumedetect_0 @] max_volume: -8.0 dB',
        ].join('\n');
        const hit = parseAcousticProbeLog(log, 12);
        assert.ok(hit.noisyFloor);
        assert.strictEqual(hit.hint, 'noisy');
    });

    it('parses vocal clarity proxy SNR', () => {
        const log = [
            '[silencedetect @] silence_start: 0.5',
            '[silencedetect @] silence_end: 1.5',
            '[Parsed_volumedetect_0 @] mean_volume: -16.0 dB',
            '[Parsed_volumedetect_0 @] max_volume: -4.0 dB',
            '[Parsed_volumedetect_1 @] mean_volume: -12.0 dB',
            '[Parsed_volumedetect_2 @] mean_volume: -30.0 dB',
        ].join('\n');
        const hit = parseVocalClarityProbeLog(log, 15);
        assert.strictEqual(hit.speechMeanDb, -12);
        assert.strictEqual(hit.noiseFloorDb, -30);
        assert.strictEqual(hit.proxySnrDb, 18);
    });

    it('builds labeled asplit clarity graph for filter_complex (not -af)', () => {
        const graph = buildVocalClarityFilterComplex(-35, 0.35);
        assert.match(graph, /asplit=3\[full\]\[sp\]\[hp\]/);
        assert.match(graph, /\[full\].*volumedetect\[fullout\]/);
        assert.match(graph, /anullsink/);
        assert.ok(!graph.includes('-af'));
    });

    it('estimates proxy SNR from single volumedetect (fallback path)', () => {
        const log = [
            '[silencedetect @] silence_start: 0.5',
            '[silencedetect @] silence_end: 1.5',
            '[Parsed_volumedetect_0 @] mean_volume: -20.0 dB',
            '[Parsed_volumedetect_0 @] max_volume: -5.0 dB',
        ].join('\n');
        const hit = parseVocalClarityProbeLog(log, 15);
        assert.ok(Number.isFinite(hit.proxySnrDb));
        assert.ok(hit.proxySnrDb > 0);
    });
});
