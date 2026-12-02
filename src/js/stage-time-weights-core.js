/**
 * Expected wall-clock stage shares → job-wide progress bands.
 * Shared by engine remap, renderer fallback, and ETA.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubStageTimeWeights = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function stageTimeWeightsFactory() {
    const PREP_SHARE = 0.04;
    const FINISH_SHARE = 0.05;
    const MID_SHARE = 1 - PREP_SHARE - FINISH_SHARE; // 0.91
    const BASE_ASR_UNITS = 60;
    const BASE_MT_UNITS = 30;
    const MIN_HISTORY_SAMPLES = 2;

    /** Classic dual bands (light MT / no model hints). */
    const CLASSIC_DUAL_BANDS = Object.freeze({
        prepLo: 1,
        prepHi: 5,
        asrLo: 5,
        asrHi: 65,
        sourceCleanupLo: 62,
        sourceCleanupHi: 65,
        mtLoadLo: 65,
        mtLoadHi: 70,
        mtWorkLo: 70,
        mtHi: 95,
        finishLo: 95,
        finishHi: 100,
        polishLo: 95,
        polishHi: 97,
        saveLo: 97,
        saveHi: 98,
        qcLo: 98,
        qcHi: 100,
    });

    const CLASSIC_ASR_ONLY_BANDS = Object.freeze({
        prepLo: 1,
        prepHi: 5,
        asrLo: 5,
        asrHi: 92,
        sourceCleanupLo: 88,
        sourceCleanupHi: 92,
        mtLoadLo: 88,
        mtLoadHi: 92,
        mtWorkLo: 92,
        mtHi: 95,
        finishLo: 92,
        finishHi: 100,
        polishLo: 92,
        polishHi: 98,
        saveLo: 96,
        saveHi: 98,
        qcLo: 98,
        qcHi: 100,
    });

    function taskHasMt(task) {
        const t = String(task || '').trim().toLowerCase();
        return t === 'translate_mt' || t === 'dual' || t === 'translate';
    }

    /**
     * Slow local LLM MT scale (>=1). Kept here so progress bands + ETA share one prior.
     * @returns {number}
     */
    function resolveMtEtaScale(opts = {}) {
        const id = String(opts.mtModelId || opts.engineMtModel || opts.mtModel || '').trim().toLowerCase();
        const weight = Number(opts.mtWeightGiB);
        const billion = Number(opts.mtParamBillion);
        const activeBillion = Number(opts.mtActiveParamBillion);
        let scale = 1;
        if (/hy-?mt2-30b|30b-a3b-heretic|heretic-apex/i.test(id)) {
            scale = Math.max(scale, 10);
        } else if (/hy-?mt2-7b|translategemma-27|qwen.*72b|llama.*70b/i.test(id)) {
            scale = Math.max(scale, 3.5);
        } else if (/translategemma-12|sakura-14|galtransl-14/i.test(id)) {
            scale = Math.max(scale, 2.2);
        }
        if (Number.isFinite(weight) && weight >= 9) {
            scale = Math.max(scale, Math.min(14, weight / 1.2));
        } else if (Number.isFinite(billion) && billion >= 20) {
            scale = Math.max(scale, Math.min(12, billion / 3));
        } else if (opts.moe === true && Number.isFinite(activeBillion) && activeBillion > 0 && billion >= 20) {
            scale = Math.max(scale, 8);
        }
        return scale;
    }

    /** Higher = faster ASR (fewer wall units for the same media). */
    function resolveAsrSpeedPrior(asrModel) {
        const id = String(asrModel || '').trim().toLowerCase();
        if (!id) return 1;
        if (/sensevoice|firered/.test(id)) return 1.4;
        if (/qwen3?-?asr.*0\.6|qwen.*0\.6b/.test(id)) return 1.25;
        if (/qwen3?-?asr.*1\.7|qwen.*1\.7b/.test(id)) return 1.0;
        if (/anime-whisper|kotoba|large-v3|whisper-large|whisper.*large/.test(id)) return 0.7;
        if (/medium|small|base|tiny/.test(id)) return 1.15;
        return 1;
    }

    function clampPct(n, lo = 0, hi = 100) {
        const x = Number(n);
        if (!Number.isFinite(x)) return lo;
        return Math.max(lo, Math.min(hi, x));
    }

    function roundBand(n) {
        return Math.max(1, Math.min(99, Math.round(Number(n) || 0)));
    }

    function median(nums) {
        const list = (Array.isArray(nums) ? nums : [])
            .map((n) => Number(n))
            .filter((n) => Number.isFinite(n) && n > 0)
            .sort((a, b) => a - b);
        if (!list.length) return null;
        const mid = Math.floor(list.length / 2);
        return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
    }

    function normalizeModelKey(id) {
        return String(id || '').trim().toLowerCase();
    }

    /**
     * @param {object} [history]
     * @param {number} [history.asrShare]
     * @param {number} [history.mtShare]
     * @param {number} [history.prepShare]
     * @param {number} [history.finishShare]
     * @param {number} [history.samples]
     */
    function blendShares(prior, history) {
        const samples = Math.max(0, Number(history?.samples) || 0);
        if (!history || samples < MIN_HISTORY_SAMPLES) return prior;
        const alpha = Math.min(0.75, 0.35 + samples * 0.08);
        const pick = (key, fallback) => {
            const h = Number(history[key]);
            const p = Number(prior[key]);
            if (!Number.isFinite(h) || h <= 0) return p;
            if (!Number.isFinite(p) || p <= 0) return h;
            return (1 - alpha) * p + alpha * h;
        };
        const blended = {
            prep: pick('prepShare', prior.prep),
            asr: pick('asrShare', prior.asr),
            mt: pick('mtShare', prior.mt),
            finish: pick('finishShare', prior.finish),
        };
        const sum = blended.prep + blended.asr + blended.mt + blended.finish;
        if (!(sum > 0)) return prior;
        return {
            prep: blended.prep / sum,
            asr: blended.asr / sum,
            mt: blended.mt / sum,
            finish: blended.finish / sum,
        };
    }

    function sharesToBands(shares, hasMt) {
        if (!hasMt) {
            const prepHi = roundBand(1 + shares.prep * 99);
            const asrHi = Math.max(prepHi + 8, roundBand(prepHi + shares.asr * 99));
            const finishLo = Math.min(98, Math.max(asrHi, roundBand(100 - shares.finish * 99)));
            return {
                prepLo: 1,
                prepHi: Math.min(prepHi, 8),
                asrLo: Math.min(prepHi, 8),
                asrHi: Math.min(finishLo, Math.max(asrHi, 85)),
                sourceCleanupLo: Math.max(Math.min(finishLo, asrHi) - 4, Math.min(finishLo, asrHi) - 1),
                sourceCleanupHi: Math.min(finishLo, Math.max(asrHi, 88)),
                mtLoadLo: Math.min(finishLo, Math.max(asrHi, 88)),
                mtLoadHi: Math.min(finishLo + 2, 94),
                mtWorkLo: Math.min(finishLo + 2, 94),
                mtHi: Math.min(finishLo + 3, 95),
                finishLo: Math.min(finishLo, 96),
                finishHi: 100,
                polishLo: Math.min(finishLo, 96),
                polishHi: 98,
                saveLo: 96,
                saveHi: 98,
                qcLo: 98,
                qcHi: 100,
            };
        }

        const prepHi = Math.max(3, Math.min(8, roundBand(PREP_SHARE * 100)));
        let asrHi = roundBand(prepHi + shares.asr * 100);
        let mtHi = roundBand(asrHi + shares.mt * 100);
        // Keep room for finish band (~3–6 pts) and avoid collapsing ASR/MT.
        asrHi = Math.max(prepHi + 6, Math.min(88, asrHi));
        mtHi = Math.max(asrHi + 8, Math.min(97, mtHi));
        if (mtHi < 90) mtHi = Math.min(97, Math.max(mtHi, 90));
        const mtSpan = mtHi - asrHi;
        const loadSpan = Math.max(2, Math.min(6, Math.round(mtSpan * 0.18)));
        const mtLoadHi = asrHi + loadSpan;
        const mtWorkLo = mtLoadHi;
        const cleanupSpan = Math.max(2, Math.min(4, Math.round((asrHi - prepHi) * 0.06)));
        const sourceCleanupLo = Math.max(asrHi - cleanupSpan, asrHi - 4);
        const finishLo = mtHi;
        const polishHi = Math.min(99, finishLo + Math.max(2, Math.round((100 - finishLo) * 0.4)));
        const saveLo = polishHi;
        const saveHi = Math.min(99, saveLo + 1);
        return {
            prepLo: 1,
            prepHi,
            asrLo: prepHi,
            asrHi,
            sourceCleanupLo,
            sourceCleanupHi: asrHi,
            mtLoadLo: asrHi,
            mtLoadHi,
            mtWorkLo,
            mtHi,
            finishLo,
            finishHi: 100,
            polishLo: finishLo,
            polishHi,
            saveLo,
            saveHi,
            qcLo: Math.min(99, saveHi),
            qcHi: 100,
        };
    }

    /**
     * Resolve locked stage weights for a job/batch.
     * @param {object} [opts]
     * @param {string} [opts.task]
     * @param {string} [opts.asrModel]
     * @param {string} [opts.engineAsrModel]
     * @param {string} [opts.mtModel]
     * @param {string} [opts.engineMtModel]
     * @param {string} [opts.mtModelId]
     * @param {number} [opts.mtWeightGiB]
     * @param {object} [opts.historyShares]
     * @returns {{
     *   hasMt: boolean,
     *   expectedShares: { prep:number, asr:number, mt:number, finish:number },
     *   bands: object,
     *   wallFactorPrior: number,
     *   mtScale: number,
     *   asrSpeedPrior: number,
     *   translate: { loadLo:number, workLo:number, bandHi:number },
     * }}
     */
    function resolveStageTimeWeights(opts = {}) {
        const task = String(opts.task || 'dual').trim();
        const hasMt = taskHasMt(task);
        const asrModel = String(opts.asrModel || opts.engineAsrModel || '').trim();
        const mtScale = hasMt ? resolveMtEtaScale(opts) : 1;
        const asrSpeedPrior = resolveAsrSpeedPrior(asrModel);

        let prior;
        if (!hasMt) {
            prior = {
                prep: PREP_SHARE,
                asr: MID_SHARE,
                mt: 0,
                finish: FINISH_SHARE,
            };
        } else {
            const asrUnits = BASE_ASR_UNITS / Math.max(0.35, asrSpeedPrior);
            const mtUnits = BASE_MT_UNITS * mtScale;
            const mid = asrUnits + mtUnits;
            prior = {
                prep: PREP_SHARE,
                asr: MID_SHARE * (asrUnits / mid),
                mt: MID_SHARE * (mtUnits / mid),
                finish: FINISH_SHARE,
            };
        }

        const expectedShares = blendShares(prior, opts.historyShares);
        const bands = sharesToBands(expectedShares, hasMt);

        // Cold-start wall factor: mediaSec → wall. Dual light ≈ 0.35; heavy MT inflates.
        let wallFactorPrior = 0.35;
        if (hasMt) {
            wallFactorPrior = 0.35 * (0.55 + 0.45 * Math.min(mtScale, 10) / Math.max(asrSpeedPrior, 0.5));
            if (task === 'dual') wallFactorPrior = Math.max(wallFactorPrior, 0.55);
        } else {
            wallFactorPrior = 0.35 / Math.max(asrSpeedPrior, 0.5);
        }

        return {
            hasMt,
            expectedShares,
            bands,
            wallFactorPrior,
            mtScale,
            asrSpeedPrior,
            asrModel: normalizeModelKey(asrModel),
            mtModel: normalizeModelKey(opts.mtModelId || opts.engineMtModel || opts.mtModel || ''),
            translate: {
                loadLo: bands.mtLoadLo,
                workLo: bands.mtWorkLo,
                bandHi: bands.mtHi,
            },
        };
    }

    /**
     * Compact band payload for engine job request (progressBands).
     */
    function toProgressBandsPayload(weights) {
        const w = weights && weights.bands ? weights : resolveStageTimeWeights(weights || {});
        const b = w.bands || CLASSIC_DUAL_BANDS;
        return {
            prepHi: b.prepHi,
            asrLo: b.asrLo,
            asrHi: b.asrHi,
            sourceCleanupLo: b.sourceCleanupLo,
            sourceCleanupHi: b.sourceCleanupHi,
            mtLoadLo: b.mtLoadLo,
            mtLoadHi: b.mtLoadHi,
            mtWorkLo: b.mtWorkLo,
            mtHi: b.mtHi,
            finishLo: b.finishLo,
            polishLo: b.polishLo,
            polishHi: b.polishHi,
            saveLo: b.saveLo,
            saveHi: b.saveHi,
            qcLo: b.qcLo,
            qcHi: b.qcHi,
            hasMt: w.hasMt !== false,
        };
    }

    function bandsFromPayload(payload, task) {
        if (payload && typeof payload === 'object' && Number.isFinite(Number(payload.asrHi))) {
            const hasMt = payload.hasMt != null ? !!payload.hasMt : taskHasMt(task);
            return {
                prepLo: 1,
                prepHi: Number(payload.prepHi) || (hasMt ? CLASSIC_DUAL_BANDS.prepHi : CLASSIC_ASR_ONLY_BANDS.prepHi),
                asrLo: Number(payload.asrLo) || 5,
                asrHi: Number(payload.asrHi),
                sourceCleanupLo: Number(payload.sourceCleanupLo) || Number(payload.asrHi) - 3,
                sourceCleanupHi: Number(payload.sourceCleanupHi) || Number(payload.asrHi),
                mtLoadLo: Number(payload.mtLoadLo) || Number(payload.asrHi),
                mtLoadHi: Number(payload.mtLoadHi) || Number(payload.mtWorkLo) || Number(payload.asrHi) + 5,
                mtWorkLo: Number(payload.mtWorkLo) || Number(payload.mtLoadHi) || Number(payload.asrHi) + 5,
                mtHi: Number(payload.mtHi) || 95,
                finishLo: Number(payload.finishLo) || Number(payload.mtHi) || 95,
                finishHi: 100,
                polishLo: Number(payload.polishLo) || Number(payload.finishLo) || Number(payload.mtHi) || 95,
                polishHi: Number(payload.polishHi) || 97,
                saveLo: Number(payload.saveLo) || 97,
                saveHi: Number(payload.saveHi) || 98,
                qcLo: Number(payload.qcLo) || 98,
                qcHi: Number(payload.qcHi) || 100,
            };
        }
        return taskHasMt(task) ? { ...CLASSIC_DUAL_BANDS } : { ...CLASSIC_ASR_ONLY_BANDS };
    }

    function scaleBand(localPct, lo, hi) {
        const ratio = clampPct(localPct) / 100;
        return Math.round(lo + (hi - lo) * ratio);
    }

    /**
     * Map stage-local percent → job-wide using dynamic bands.
     * Mirrors remapped engine progress.py.
     */
    function remapWithBands(task, event = {}, bandsInput = null) {
        const ev = { ...event };
        const stage = String(ev.stage || '').trim().toLowerCase();
        const raw = clampPct(ev.percent);
        const hasMt = taskHasMt(task);
        const b = bandsInput && typeof bandsInput === 'object' && Number.isFinite(Number(bandsInput.asrHi))
            ? bandsInput
            : bandsFromPayload(bandsInput, task);

        let overall;
        if (stage === 'done' || stage === 'batch_done') {
            overall = 100;
        } else if (stage === 'error' || stage === 'failed' || stage === 'cancelled') {
            overall = raw > 0 ? Math.round(raw) : Math.round(clampPct(ev.percent));
        } else if (stage === 'starting' || stage === 'queued') {
            overall = 1;
        } else if (['preprocess', 'denoise', 'separate', 'audio', 'scene'].includes(stage)) {
            overall = scaleBand(raw, b.prepLo || 1, b.prepHi);
        } else if (['model', 'vad', 'vad_failover'].includes(stage)) {
            overall = scaleBand(Math.max(raw, 5), Math.min(2, b.prepHi), b.prepHi);
        } else if (['asr_semantic_repair', 'semantic_repair', 'source_cleanup', 'pre_mt_qc'].includes(stage)) {
            overall = scaleBand(raw, b.sourceCleanupLo, b.sourceCleanupHi);
        } else if (stage === 'pip') {
            overall = scaleBand(Math.max(raw, 8), b.mtLoadLo, b.mtLoadHi);
        } else if (stage === 'translate' || stage === 'mt') {
            const local = clampPct(raw);
            if (hasMt && local <= 8) {
                overall = scaleBand((local / 8) * 100, b.mtLoadLo, b.mtLoadHi);
            } else if (hasMt) {
                overall = scaleBand(((local - 8) / 92) * 100, b.mtWorkLo, b.mtHi);
            } else {
                overall = scaleBand(local, b.mtWorkLo, b.mtHi);
            }
        } else if (stage === 'cleanup') {
            overall = scaleBand(raw, b.polishLo, b.polishHi);
        } else if (stage === 'postprocess' || stage === 'finalize') {
            overall = scaleBand(raw, Math.max(b.saveLo - 1, b.polishHi), Math.min(99, b.qcLo));
        } else if (stage === 'save' || stage === 'write') {
            overall = scaleBand(raw, b.saveLo, b.saveHi);
        } else if (stage === 'qc_fix' || stage === 'qc' || stage === 'qc_loop') {
            overall = scaleBand(raw, b.qcLo, b.qcHi);
        } else if (['transcribe', 'asr', 'running', 'asr-second-opinion'].includes(stage)) {
            overall = scaleBand(raw, b.asrLo, b.asrHi);
        } else {
            overall = Math.round(raw);
        }

        if (stage !== 'done' && stage !== 'batch_done' && overall >= 100) overall = 99;
        if (overall < 1 && !['error', 'failed', 'cancelled'].includes(stage)) overall = 1;

        return {
            ...ev,
            stage: stage || ev.stage,
            percent: overall,
        };
    }

    /**
     * Derive stage share medians from history entries with stageWallSec.
     */
    function historySharesFromEntries(entries, {
        device,
        task,
        asrModel,
        mtModel,
        maxSamples = 20,
    } = {}) {
        const wantDevice = normalizeModelKey(device);
        const wantTask = String(task || '').trim();
        const wantAsr = normalizeModelKey(asrModel);
        const wantMt = normalizeModelKey(mtModel);
        const prep = [];
        const asr = [];
        const mt = [];
        const finish = [];
        const list = Array.isArray(entries) ? entries : [];
        for (const entry of list) {
            if (!entry || entry.cancelled) continue;
            const d = normalizeModelKey(entry.device || entry.options?.device);
            const t = String(entry.task || entry.options?.task || '').trim();
            const a = normalizeModelKey(entry.asrModel || entry.options?.engineAsrModel);
            const m = normalizeModelKey(entry.mtModel || entry.options?.engineMtModel);
            if (wantDevice && d && d !== wantDevice) continue;
            if (wantTask && t && t !== wantTask) continue;
            if (wantAsr && a && a !== wantAsr) continue;
            if (wantMt && m && m !== wantMt) continue;
            const sw = entry.stageWallSec;
            if (!sw || typeof sw !== 'object') continue;
            const total = (Number(sw.prep) || 0) + (Number(sw.asr) || 0)
                + (Number(sw.mt) || 0) + (Number(sw.finish) || 0);
            if (total < 8) continue;
            prep.push((Number(sw.prep) || 0) / total);
            asr.push((Number(sw.asr) || 0) / total);
            mt.push((Number(sw.mt) || 0) / total);
            finish.push((Number(sw.finish) || 0) / total);
            if (prep.length >= maxSamples) break;
        }
        if (prep.length < MIN_HISTORY_SAMPLES) return null;
        return {
            prepShare: median(prep),
            asrShare: median(asr),
            mtShare: median(mt),
            finishShare: median(finish),
            samples: prep.length,
        };
    }

    return {
        PREP_SHARE,
        FINISH_SHARE,
        MID_SHARE,
        MIN_HISTORY_SAMPLES,
        CLASSIC_DUAL_BANDS,
        CLASSIC_ASR_ONLY_BANDS,
        taskHasMt,
        resolveMtEtaScale,
        resolveAsrSpeedPrior,
        resolveStageTimeWeights,
        toProgressBandsPayload,
        bandsFromPayload,
        remapWithBands,
        scaleBand,
        historySharesFromEntries,
        median,
        clampPct,
    };
}));
