const assert = require('assert');
const interview = require('../src/js/asr-interview-band-core');
const band = require('../src/js/acoustic-band-core');

describe('asr-interview-band-core', () => {
    function cue(startSec, text, dur = 2) {
        return {
            startMs: Math.round(startSec * 1000),
            endMs: Math.round((startSec + dur) * 1000),
            text,
        };
    }

    it('scores polite interview turns higher than moan scraps', () => {
        assert.ok(interview.scoreInterviewCue('よろしくお願いします。お仕事は何ですか？') >= 5);
        assert.ok(interview.scoreInterviewCue('んっ') < 0);
    });

    it('plans lexical interview bands from ですます dialogue', () => {
        const cues = [];
        for (let i = 0; i < 8; i += 1) {
            cues.push(cue(30 + i * 8, '今日はよろしくお願いします。お仕事について教えてください。'));
        }
        // Body AV-ish scraps later
        for (let i = 0; i < 6; i += 1) {
            cues.push(cue(900 + i * 5, 'んっ'));
        }
        const bands = interview.planInterviewBandsFromCues(cues, {
            durationSec: 1200,
            contentProfile: 'av_soft',
        });
        assert.ok(bands.length >= 1, 'expected interview band');
        assert.strictEqual(bands[0].hint, 'interview');
        assert.ok(bands[0].endSec > bands[0].startSec);
    });

    it('flags sparse soft-AV intro vs dense body', () => {
        const cues = [];
        // Sparse polite intro (~12 min)
        cues.push(cue(60, 'どうも、おはようございます。'));
        cues.push(cue(180, '自己紹介をお願いします。'));
        cues.push(cue(320, '趣味は何ですか？'));
        // Dense body
        for (let i = 0; i < 40; i += 1) {
            cues.push(cue(900 + i * 12, `本文のセリフです番号${i}`));
        }
        const bands = interview.planInterviewBandsFromCues(cues, {
            durationSec: 1800,
            contentProfile: 'av_soft',
        });
        assert.ok(bands.some((b) => b.source === 'sparse_intro' || b.source === 'polite_intro' || b.hint === 'interview'));
    });

    it('maps interview patch to more sensitive VAD without raising base', () => {
        const ws = band.resolveBandPatch('interview', {
            engineVadModel: 'whisperseg-asmr',
            vadThreshold: 0.18,
        });
        assert.strictEqual(ws.overrides.vadThreshold, 0.12);
        const ten = band.resolveBandPatch('interview', {
            engineVadModel: 'ten-vad',
            vadThreshold: 0.4,
        });
        assert.strictEqual(ten.overrides.vadThreshold, 0.28);
        const already = band.resolveBandPatch('interview', {
            engineVadModel: 'whisperseg-asmr',
            vadThreshold: 0.10,
        });
        assert.strictEqual(already.overrides.vadThreshold, 0.10);
    });

    it('prefers interview bands in selectRelistenBands', () => {
        const selected = band.selectRelistenBands([
            { hint: 'music', startSec: 0, endSec: 60, durationSec: 60 },
            { hint: 'interview', startSec: 10, endSec: 100, durationSec: 90 },
            { hint: 'soft', startSec: 120, endSec: 180, durationSec: 60 },
        ], { primaryHint: 'neutral', maxBands: 2 });
        assert.strictEqual(selected[0].hint, 'interview');
    });

    it('soft patch does not raise av_soft WhisperSeg 0.18', () => {
        const soft = band.resolveBandPatch('soft', {
            engineVadModel: 'whisperseg-asmr',
            contentProfile: 'av_soft',
            vadThreshold: 0.18,
        });
        assert.strictEqual(soft.overrides.vadThreshold, 0.18);
    });

    it('does not let a long polite intro starve mid-file talk islands', () => {
        const cues = [];
        // Opening interview (~8 min)
        for (let i = 0; i < 10; i += 1) {
            cues.push(cue(40 + i * 40, '今日はよろしくお願いします。お仕事について教えてください。'));
        }
        // Mid-file talk island (~40 min) — interview-AV hybrid body chat
        for (let i = 0; i < 8; i += 1) {
            cues.push(cue(2400 + i * 20, 'どうでした？満足してくれますか？教えてください。'));
        }
        // Late talk island (~90 min)
        for (let i = 0; i < 6; i += 1) {
            cues.push(cue(5400 + i * 18, 'いい声出しますね。気持ちはどうですか？'));
        }
        const bands = interview.planInterviewBandsFromCues(cues, {
            durationSec: 8200,
            contentProfile: 'av_soft',
        });
        assert.ok(bands.length >= 3, `expected diversified bands, got ${bands.length}`);
        assert.ok(
            bands.some((b) => b.startSec >= 2000 && b.startSec < 3000),
            'expected mid-file talk island in plan',
        );
        assert.ok(
            bands.some((b) => b.startSec >= 5000),
            'expected late talk island in plan',
        );
    });

    it('round-robins chunks across islands instead of greedily filling from intro', () => {
        const islands = [
            { hint: 'interview', startSec: 0, endSec: 1320, durationSec: 1320, scoreSum: 400, source: 'mixed' },
            { hint: 'interview', startSec: 2300, endSec: 2490, durationSec: 190, scoreSum: 60, source: 'lexical' },
            { hint: 'interview', startSec: 4850, endSec: 5180, durationSec: 330, scoreSum: 55, source: 'lexical' },
        ];
        const chunks = interview.chunkBands(islands, { maxBands: 6, chunkSec: 480, maxChunksPerBand: 2 });
        assert.ok(chunks.some((c) => c.startSec >= 2300), 'mid island kept');
        assert.ok(chunks.some((c) => c.startSec >= 4850), 'late island kept');
        assert.ok(chunks.filter((c) => c.startSec < 1400).length <= 2, 'intro capped per-band');
    });
});
