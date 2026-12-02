/**
 * Interview / talk-segment detection from ASR cues (pure).
 * Used post-primary ASR to plan sensitive-VAD re-listen bands.
 *
 * Heuristics are reusable JA/ZH interview patterns (polite copula, questions,
 * studio greetings) — not title-specific. Soft-AV intros that look sparse vs
 * the body also get a capped interview-shaped band.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubAsrInterviewBand = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function asrInterviewBandFactory() {
    const HINT = 'interview';
    const DEFAULT_WINDOW_SEC = 90;
    const DEFAULT_MIN_BAND_SEC = 45;
    /** Enough for open + mid-file talk islands (interview-AV hybrids). */
    const DEFAULT_MAX_BANDS = 5;
    /** Keep range ASR bounded (was 420s — still too long on 10GB + Qwen). */
    const DEFAULT_CHUNK_SEC = 240;
    /** Per source island — stops one long intro from eating the whole quota. */
    const DEFAULT_MAX_CHUNKS_PER_BAND = 1;
    const DEFAULT_MAX_INTRO_SEC = 22 * 60;

    /** Studio / interview openings & soft talk markers (JA). */
    const INTERVIEW_LEX = /よろしく|お疲れ様|おつかれ|取材|撮影|お仕事|恋愛|どうして|なんで|ちなみに|例えば|たとえば|自己紹介|お名前|出身|趣味|いかが|どう思い|どう感じ|聞かせて|教えてください|対談|インタビュー/;
    const POLITE = /です|ます|でした|ました|ください|ございます|ですね|ますね|でしょうか/;
    const QUESTION = /[？?]|ですか|ますか|かな[？?]?$|っすか/;
    /** Adult / moan scrap — veto interview scoring (opaque-safe surface patterns). */
    const MOANISH = /んっ+|あっ+|あぁ+|アァ+|イ[ックッ]|んぁ|はぁ+|ハア+|ん゛/;

    function cueStartSec(c) {
        return Math.max(0, (Number(c?.startMs) || 0) / 1000);
    }

    function cueEndSec(c) {
        const s = cueStartSec(c);
        return Math.max(s + 0.2, (Number(c?.endMs) || 0) / 1000);
    }

    function normalizeCueText(text) {
        return String(text || '').replace(/\s+/g, '').trim();
    }

    function isPunctOnly(text) {
        const t = normalizeCueText(text);
        return !t || /^[.…。．・…!！?？~～\-—♪]+$/.test(t);
    }

    /**
     * Score one cue for interview-likeness. Higher = more talk/interview.
     */
    function scoreInterviewCue(text) {
        const t = normalizeCueText(text);
        if (!t || isPunctOnly(t)) return -1;
        let score = 0;
        if (MOANISH.test(t) && t.length <= 8) return -4;
        if (MOANISH.test(t)) score -= 3;
        if (POLITE.test(t)) score += 2;
        if (QUESTION.test(t)) score += 2;
        if (INTERVIEW_LEX.test(t)) score += 3;
        if (t.length >= 14) score += 1;
        if (t.length >= 28) score += 1;
        if (t.length <= 2) score -= 1;
        // Continuous polite endings strongly suggest talk, not AV body.
        const politeHits = (t.match(/です|ます/g) || []).length;
        if (politeHits >= 2) score += 2;
        return score;
    }

    function windowStats(cues) {
        let scoreSum = 0;
        let scored = 0;
        let polite = 0;
        let moan = 0;
        let lexical = 0;
        for (const c of cues) {
            const t = normalizeCueText(c?.text);
            if (!t || isPunctOnly(t)) continue;
            const s = scoreInterviewCue(t);
            scoreSum += s;
            scored += 1;
            if (POLITE.test(t)) polite += 1;
            if (MOANISH.test(t) && t.length <= 10) moan += 1;
            if (INTERVIEW_LEX.test(t) || QUESTION.test(t)) lexical += 1;
        }
        return {
            cueCount: scored,
            scoreSum,
            meanScore: scored ? scoreSum / scored : 0,
            polite,
            moan,
            lexical,
        };
    }

    function isInterviewWindow(stats, opts = {}) {
        const minCues = Math.max(2, Number(opts.minCues) || 3);
        const minMean = Number.isFinite(Number(opts.minMeanScore))
            ? Number(opts.minMeanScore)
            : 1.2;
        const minSum = Number.isFinite(Number(opts.minScoreSum))
            ? Number(opts.minScoreSum)
            : 6;
        if (!stats || stats.cueCount < minCues) return false;
        if (stats.moan >= Math.max(2, Math.ceil(stats.cueCount * 0.45))) return false;
        // Soft-AV dialogue is full of です/ます — require interview lexicon / questions.
        if (opts.requireLexical === true && (stats.lexical || 0) < 1) return false;
        if (stats.meanScore >= minMean && stats.scoreSum >= minSum) return true;
        if (stats.lexical >= 2 && stats.polite >= 2 && stats.meanScore >= 0.8) return true;
        return false;
    }

    /**
     * Slide over cues; return raw interview windows (may overlap after merge).
     */
    function detectLexicalInterviewWindows(cues = [], opts = {}) {
        const list = (Array.isArray(cues) ? cues : [])
            .filter((c) => c && !isPunctOnly(c.text))
            .slice()
            .sort((a, b) => cueStartSec(a) - cueStartSec(b));
        if (!list.length) return [];

        const windowSec = Math.max(30, Number(opts.windowSec) || DEFAULT_WINDOW_SEC);
        const hopSec = Math.max(20, Number(opts.hopSec) || Math.floor(windowSec * 0.55));
        const mediaEnd = cueEndSec(list[list.length - 1]);
        const out = [];

        for (let t = 0; t < mediaEnd; t += hopSec) {
            const end = t + windowSec;
            const slice = list.filter((c) => {
                const s = cueStartSec(c);
                return s >= t && s < end;
            });
            const stats = windowStats(slice);
            if (!isInterviewWindow(stats, opts)) continue;
            out.push({
                hint: HINT,
                startSec: Math.round(t * 10) / 10,
                endSec: Math.round(end * 10) / 10,
                durationSec: Math.round(windowSec * 10) / 10,
                source: 'lexical',
                scoreSum: stats.scoreSum,
                meanScore: Math.round(stats.meanScore * 100) / 100,
                cueCount: stats.cueCount,
            });
        }
        return out;
    }

    function mergeAdjacentWindows(windows = [], opts = {}) {
        const minBandSec = Math.max(20, Number(opts.minBandSec) || DEFAULT_MIN_BAND_SEC);
        const gapSec = Math.max(0, Number(opts.mergeGapSec) || 25);
        const list = (Array.isArray(windows) ? windows : [])
            .slice()
            .sort((a, b) => (a.startSec || 0) - (b.startSec || 0));
        if (!list.length) return [];

        const merged = [];
        let cur = { ...list[0] };
        for (let i = 1; i < list.length; i += 1) {
            const w = list[i];
            if ((w.startSec || 0) <= (cur.endSec || 0) + gapSec) {
                cur.endSec = Math.max(cur.endSec || 0, w.endSec || 0);
                cur.scoreSum = (cur.scoreSum || 0) + (w.scoreSum || 0);
                cur.cueCount = Math.max(cur.cueCount || 0, w.cueCount || 0);
                cur.meanScore = Math.max(cur.meanScore || 0, w.meanScore || 0);
                if (w.source && cur.source && w.source !== cur.source) {
                    cur.source = 'mixed';
                }
                continue;
            }
            cur.durationSec = Math.round(((cur.endSec || 0) - (cur.startSec || 0)) * 10) / 10;
            if (cur.durationSec >= minBandSec) merged.push(cur);
            cur = { ...w };
        }
        cur.durationSec = Math.round(((cur.endSec || 0) - (cur.startSec || 0)) * 10) / 10;
        if (cur.durationSec >= minBandSec) merged.push(cur);
        return merged;
    }

    /**
     * Soft-AV / talk: sparse intro vs denser body → treat as interview-shaped band.
     */
    function detectSparseIntroInterviewBand(cues = [], opts = {}) {
        const durationSec = Math.max(0, Number(opts.durationSec) || 0);
        const profile = String(opts.contentProfile || opts.senseProfile || '').toLowerCase();
        if (durationSec < 10 * 60) return null;
        if (profile && profile !== 'av_soft' && profile !== 'talk' && profile !== 'unknown') {
            return null;
        }

        const introEndSec = Math.min(
            Math.max(8 * 60, durationSec * 0.22),
            Number(opts.maxIntroSec) || DEFAULT_MAX_INTRO_SEC,
            durationSec * 0.4,
        );
        const list = Array.isArray(cues) ? cues : [];
        const intro = list.filter((c) => cueStartSec(c) < introEndSec && !isPunctOnly(c.text));
        const body = list.filter((c) => cueStartSec(c) >= introEndSec && !isPunctOnly(c.text));
        const introRate = intro.length / Math.max(1, introEndSec);
        const bodyDur = Math.max(1, durationSec - introEndSec);
        const bodyRate = body.length / bodyDur;
        const stats = windowStats(intro);

        const sparseVsBody = body.length >= 12
            && introRate < bodyRate * 0.55
            && introRate < 0.085;
        const politeIntro = stats.polite >= 3 && stats.meanScore >= 0.9 && stats.moan <= 1;
        if (!sparseVsBody && !politeIntro) return null;
        // Avoid labeling a moan-heavy intro as interview.
        if (stats.moan >= 3 && stats.polite <= 1) return null;

        return {
            hint: HINT,
            startSec: 0,
            endSec: Math.round(introEndSec * 10) / 10,
            durationSec: Math.round(introEndSec * 10) / 10,
            source: sparseVsBody ? 'sparse_intro' : 'polite_intro',
            scoreSum: stats.scoreSum,
            meanScore: Math.round(stats.meanScore * 100) / 100,
            cueCount: stats.cueCount,
        };
    }

    function expandBandToChunks(band, chunkSec, maxChunks) {
        const start = Math.max(0, Number(band.startSec) || 0);
        const end = Math.max(start + 1, Number(band.endSec) || start + (Number(band.durationSec) || 0));
        const cap = Math.max(1, maxChunks);
        if (end - start <= chunkSec + 30) {
            return [{
                ...band,
                startSec: start,
                endSec: end,
                durationSec: Math.round((end - start) * 10) / 10,
                hint: HINT,
            }].slice(0, cap);
        }
        const chunks = [];
        for (let t = start; t < end - 15 && chunks.length < cap; t += chunkSec) {
            const e = Math.min(end, t + chunkSec);
            chunks.push({
                ...band,
                startSec: Math.round(t * 10) / 10,
                endSec: Math.round(e * 10) / 10,
                durationSec: Math.round((e - t) * 10) / 10,
                hint: HINT,
            });
        }
        return chunks;
    }

    /**
     * Cap long interview spans into chunks so range ASR stays bounded.
     * Round-robins across source islands so a long soft-AV intro cannot starve
     * mid-file talk / interview islands (interview-AV hybrids).
     */
    function chunkBands(bands = [], opts = {}) {
        const chunkSec = Math.max(120, Number(opts.chunkSec) || DEFAULT_CHUNK_SEC);
        const maxBands = Math.max(1, Math.min(8, Number(opts.maxBands) || DEFAULT_MAX_BANDS));
        const maxPerBand = Math.max(
            1,
            Math.min(4, Number(opts.maxChunksPerBand) || DEFAULT_MAX_CHUNKS_PER_BAND),
        );
        const sorted = (Array.isArray(bands) ? bands : [])
            .slice()
            .sort((a, b) => {
                const sa = (b.scoreSum || 0) - (a.scoreSum || 0);
                if (sa !== 0) return sa;
                return (a.startSec || 0) - (b.startSec || 0);
            });

        const groups = sorted.map((b) => expandBandToChunks(b, chunkSec, maxPerBand));
        const out = [];
        let depth = 0;
        let progressed = true;
        while (out.length < maxBands && progressed) {
            progressed = false;
            for (const group of groups) {
                if (out.length >= maxBands) break;
                if (depth < group.length) {
                    out.push(group[depth]);
                    progressed = true;
                }
            }
            depth += 1;
        }
        return out
            .sort((a, b) => (a.startSec || 0) - (b.startSec || 0))
            .slice(0, maxBands);
    }

    /**
     * Polite/sparse intro often extends into sparse AV body; clip to early lexical
     * evidence (+ pad) so mid-file talk islands keep re-listen quota.
     */
    function clipIntroToLexicalEvidence(intro, lexicalBands = [], opts = {}) {
        if (!intro) return null;
        const list = Array.isArray(lexicalBands) ? lexicalBands : [];
        const early = list.filter((b) => (Number(b.startSec) || 0) < 12 * 60);
        if (!early.length) return intro;
        const earlyEnd = Math.max(...early.map((b) => Number(b.endSec) || 0));
        if (!(earlyEnd > 0)) return intro;
        const padSec = Math.max(30, Number(opts.introLexicalPadSec) || 90);
        const clippedEnd = Math.min(Number(intro.endSec) || earlyEnd, earlyEnd + padSec);
        if (clippedEnd >= (Number(intro.endSec) || 0) - 1) return intro;
        return {
            ...intro,
            endSec: Math.round(clippedEnd * 10) / 10,
            durationSec: Math.round((clippedEnd - (Number(intro.startSec) || 0)) * 10) / 10,
            source: `${intro.source || 'intro'}_clipped`,
        };
    }

    /**
     * Plan interview re-listen bands from primary ASR cues.
     * @returns {Array<{ hint: 'interview', startSec, endSec, durationSec, source }>}
     */
    function planInterviewBandsFromCues(cues = [], opts = {}) {
        const lexical = detectLexicalInterviewWindows(cues, opts);
        const merged = mergeAdjacentWindows(lexical, opts);
        let intro = detectSparseIntroInterviewBand(cues, opts);
        intro = clipIntroToLexicalEvidence(intro, merged, opts);
        const combined = intro
            ? mergeAdjacentWindows([...merged, intro], opts)
            : merged;
        return chunkBands(combined, opts);
    }

    return {
        HINT,
        DEFAULT_WINDOW_SEC,
        DEFAULT_MIN_BAND_SEC,
        DEFAULT_MAX_BANDS,
        DEFAULT_MAX_CHUNKS_PER_BAND,
        DEFAULT_CHUNK_SEC,
        scoreInterviewCue,
        isInterviewWindow,
        detectLexicalInterviewWindows,
        detectSparseIntroInterviewBand,
        mergeAdjacentWindows,
        expandBandToChunks,
        chunkBands,
        clipIntroToLexicalEvidence,
        planInterviewBandsFromCues,
    };
}));
