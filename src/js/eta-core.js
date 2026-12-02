/**
 * Batch ETA helpers — shared by main (tray) and renderer.
 */
(function (global, factory) {
    const api = factory(global);
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubEta = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function etaCoreFactory(global) {
    function stageWeightsApi() {
        try {
            if (typeof require === 'function') {
                return require('./stage-time-weights-core');
            }
        } catch { /* browser */ }
        return (global && global.TransubStageTimeWeights) || null;
    }

    const DEFAULT_WALL_FACTOR = 0.35;
    const PRE_TRANSCRIBE_FLOOR_SEC = 25;
    const MIN_PROGRESS_ETA_ELAPSED_SEC = 12;
    const PROGRESS_STALL_SEC = 45;
    const HIGH_PROGRESS_TAIL_FLOOR = 0.35;
    /** Classic fallback when weights unavailable. */
    const TRANSLATE_PROGRESS_LO = 65;
    const TRANSLATE_PROGRESS_HI = 95;
    const TRANSLATE_ETA_MAX_SEC = 12 * 3600;

    function median(nums) {
        const sw = stageWeightsApi();
        if (sw?.median) return sw.median(nums);
        const list = (Array.isArray(nums) ? nums : [])
            .map((n) => Number(n))
            .filter((n) => Number.isFinite(n) && n > 0)
            .sort((a, b) => a - b);
        if (!list.length) return null;
        const mid = Math.floor(list.length / 2);
        return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
    }

    function resolveMtEtaScale(opts = {}) {
        const sw = stageWeightsApi();
        if (sw?.resolveMtEtaScale) return sw.resolveMtEtaScale(opts);
        return 1;
    }

    function normalizeModelKey(id) {
        return String(id || '').trim().toLowerCase();
    }

    function entryAsrModel(entry) {
        return normalizeModelKey(entry?.asrModel || entry?.options?.engineAsrModel || entry?.options?.asrModel);
    }

    function entryMtModel(entry) {
        return normalizeModelKey(
            entry?.mtModel
            || entry?.options?.engineMtModel
            || entry?.options?.sakuraMtModel
            || entry?.options?.llmMtModel,
        );
    }

    function entryWallSec(entry) {
        let wallSec = Number(entry?.wallSec);
        if (!Number.isFinite(wallSec) || wallSec <= 0) {
            const start = Date.parse(entry?.startedAt || '');
            const end = Date.parse(entry?.finishedAt || '');
            if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
                wallSec = (end - start) / 1000;
            }
        }
        return wallSec;
    }

    /**
     * Derive wallSec / totalDurationSec rates from task history entries.
     * Prefers device+task+asr+mt fingerprint; relaxes to task+mt, then device+task.
     * @returns {number|null} seconds of wall time per second of media
     */
    function rateFromHistory(entries, {
        device,
        task,
        asrModel,
        mtModel,
        maxSamples = 20,
    } = {}) {
        const wantDevice = String(device || '').trim();
        const wantTask = String(task || '').trim();
        const wantAsr = normalizeModelKey(asrModel);
        const wantMt = normalizeModelKey(mtModel);
        const list = Array.isArray(entries) ? entries : [];

        function collect(matchFn) {
            const rates = [];
            for (const entry of list) {
                if (!entry || entry.cancelled) continue;
                if (!matchFn(entry)) continue;
                const wallSec = entryWallSec(entry);
                const totalDur = Number(entry.totalDurationSec) || 0;
                if (wallSec > 0 && totalDur > 0) {
                    rates.push(wallSec / totalDur);
                }
                if (rates.length >= maxSamples) break;
            }
            return rates;
        }

        const full = collect((entry) => {
            const d = String(entry.device || entry.options?.device || '').trim();
            const t = String(entry.task || entry.options?.task || '').trim();
            if (wantDevice && d && d !== wantDevice) return false;
            if (wantTask && t && t !== wantTask) return false;
            if (wantAsr) {
                const a = entryAsrModel(entry);
                if (a && a !== wantAsr) return false;
            }
            if (wantMt) {
                const m = entryMtModel(entry);
                if (m && m !== wantMt) return false;
            }
            return true;
        });
        if (full.length >= 2) return median(full);

        if (wantMt) {
            const byMt = collect((entry) => {
                const t = String(entry.task || entry.options?.task || '').trim();
                if (wantTask && t && t !== wantTask) return false;
                const m = entryMtModel(entry);
                return !m || m === wantMt;
            });
            if (byMt.length >= 2) return median(byMt);
        }

        const loose = collect((entry) => {
            const d = String(entry.device || entry.options?.device || '').trim();
            const t = String(entry.task || entry.options?.task || '').trim();
            if (wantDevice && d && d !== wantDevice) return false;
            if (wantTask && t && t !== wantTask) return false;
            return true;
        });
        return median(loose);
    }

    function batchProgressPct({ index, total, itemProgress }) {
        const i = Math.max(0, Number(index) || 0);
        const t = Math.max(0, Number(total) || 0);
        const itemPct = Math.max(0, Math.min(100, Number(itemProgress) || 0));
        if (t <= 0 || i <= 0) return Math.round(itemPct);
        return Math.min(99, Math.round(((i - 1) + itemPct / 100) / t * 100));
    }

    function pendingItemsMediaSec(items, activePath) {
        const activeKey = String(activePath || '').replace(/\//g, '\\').toLowerCase();
        let pendingMediaSec = 0;
        let preFloor = 0;
        for (const item of items) {
            if (!item) continue;
            const st = String(item.status || '');
            if (st === 'done' || st === 'skipped' || st === 'failed' || st === 'error') continue;
            const key = String(item.path || '').replace(/\//g, '\\').toLowerCase();
            if (activeKey && key === activeKey) continue;
            const dur = Math.max(0, Number(item.duration) || 0);
            pendingMediaSec += dur;
            preFloor += Math.min(PRE_TRANSCRIBE_FLOOR_SEC, 15);
        }
        return { pendingMediaSec, preFloor };
    }

    /**
     * Engine SSE "翻译 N/M" (job-wide). Ignore adapter chunk labels.
     * @returns {{ done: number, total: number }|null}
     */
    function parseTranslateCueProgress(detail) {
        const text = String(detail || '');
        if (/(?:Sakura|推理|重新|分块|机器|Hy-MT2|Index-Translate|GalTransl|TranslateGemma)\s*翻译/i.test(text)) {
            return null;
        }
        const m = text.match(/(?:^|[^a-zA-Z])翻译\s+(\d+)\s*[/／]\s*(\d+)/i);
        if (!m) return null;
        const done = Number(m[1]);
        const total = Number(m[2]);
        if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return null;
        return { done: Math.max(0, done), total };
    }

    function resolveTranslateBand(opts = {}) {
        const bands = opts.progressBands || opts.stageWeights?.bands || opts.bands;
        if (bands && Number.isFinite(Number(bands.mtLoadLo)) && Number.isFinite(Number(bands.mtHi))) {
            return {
                lo: Number(bands.mtLoadLo),
                workLo: Number(bands.mtWorkLo != null ? bands.mtWorkLo : bands.mtLoadHi) || Number(bands.mtLoadLo),
                hi: Number(bands.mtHi),
            };
        }
        const tr = opts.stageWeights?.translate;
        if (tr && Number.isFinite(Number(tr.loadLo))) {
            return { lo: Number(tr.loadLo), workLo: Number(tr.workLo), hi: Number(tr.bandHi) };
        }
        return { lo: TRANSLATE_PROGRESS_LO, workLo: 70, hi: TRANSLATE_PROGRESS_HI };
    }

    /** Map overall job % (translate band) → local MT progress 0–100. */
    function translateBandLocalPct(itemProgress, opts = {}) {
        const band = resolveTranslateBand(opts);
        const p = Math.max(0, Math.min(100, Number(itemProgress) || 0));
        if (p <= band.lo) return 0;
        if (p >= band.hi) return 99;
        const span = Math.max(1, band.hi - band.lo);
        return ((p - band.lo) / span) * 100;
    }

    function estimateTranslateElapsedSec(opts = {}, elapsedSec = 0, wallFactor = DEFAULT_WALL_FACTOR) {
        const stageElapsed = Number(opts.translateStageElapsedSec);
        if (Number.isFinite(stageElapsed) && stageElapsed > 0) return stageElapsed;
        const startedAt = Number(opts.translateStageStartedAt) || 0;
        if (startedAt > 0) {
            return Math.max(0, (Date.now() - startedAt) / 1000);
        }
        const band = resolveTranslateBand(opts);
        const itemProgress = Math.max(1, Math.min(99, Number(opts.itemProgress) || 0));
        const mediaSec = Math.max(0, Number(opts.videoTotalSec) || 0);
        const asrWallCap = mediaSec > 0 ? mediaSec * wallFactor * 1.25 : elapsedSec * 0.85;
        const asrWallEst = Math.min(
            elapsedSec * Math.min(1, band.lo / itemProgress),
            asrWallCap,
        );
        return Math.max(8, elapsedSec - asrWallEst);
    }

    function estimateActiveItemRemainMediaSec(opts = {}) {
        const stage = String(opts.itemStage || '');
        const dur = Math.max(0, Number(opts.videoTotalSec) || 0);
        const cur = Math.max(0, Number(opts.videoCurrentSec) || 0);
        const itemProgress = Math.max(0, Math.min(99, Number(opts.itemProgress) || 0));
        const mtScale = stage === 'translate' ? resolveMtEtaScale(opts) : 1;
        const shares = opts.stageWeights?.expectedShares;

        if (stage === 'transcribe' || stage === 'source_cleanup' || stage === 'semantic_repair') {
            const total = dur || cur;
            return Math.max(0, total - cur);
        }

        const totalDur = dur || cur;
        if (itemProgress >= 8) {
            const localRemain = stage === 'translate'
                ? Math.max(0, (100 - translateBandLocalPct(itemProgress, opts)) / 100)
                : Math.max(0, (100 - itemProgress) / 100);
            let postShare;
            if (stage === 'translate') {
                postShare = shares?.mt != null ? Number(shares.mt) : 0.55 * mtScale;
            } else if (stage === 'qc_fix') {
                postShare = shares?.finish != null ? Number(shares.finish) * 0.5 : 0.08;
            } else if (stage === 'cleanup') {
                postShare = shares?.finish != null ? Number(shares.finish) * 0.7 : 0.12;
            } else {
                postShare = shares?.finish != null ? Number(shares.finish) : 0.18;
            }
            return totalDur * postShare * localRemain;
        }

        if (stage === 'translate') {
            const mtShare = shares?.mt != null ? Number(shares.mt) : 0.55 * mtScale;
            return totalDur * mtShare;
        }
        if (stage === 'qc_fix') return totalDur * 0.08;
        if (stage === 'cleanup' || stage === 'save') return totalDur * 0.12;
        if (stage === 'starting' || stage === 'vad' || stage === 'model' || !stage) {
            return totalDur > 0 ? totalDur : 0;
        }
        return totalDur * Math.max(0, (100 - itemProgress) / 100);
    }

    /**
     * Prefer cue-count / translate-band progress over ASR-polluted overall %.
     */
    function estimateTranslateRemainWallSec(opts = {}, ctx = {}) {
        const elapsedSec = Math.max(0, Number(ctx.elapsedSec) || 0);
        const wallFactor = Number(ctx.wallFactor) > 0 ? Number(ctx.wallFactor) : DEFAULT_WALL_FACTOR;
        const itemProgress = Math.max(0, Math.min(99, Number(opts.itemProgress) || 0));
        const mtElapsed = estimateTranslateElapsedSec(opts, elapsedSec, wallFactor);
        const cues = (Number.isFinite(Number(opts.translateDone)) && Number.isFinite(Number(opts.translateTotal)))
            ? {
                done: Math.max(0, Number(opts.translateDone) || 0),
                total: Math.max(0, Number(opts.translateTotal) || 0),
            }
            : parseTranslateCueProgress(opts.itemDetail);

        if (cues && cues.done >= 1 && cues.total > cues.done && mtElapsed >= 8) {
            return (mtElapsed / cues.done) * (cues.total - cues.done);
        }

        const local = translateBandLocalPct(itemProgress, opts);
        if (local >= 5 && mtElapsed >= MIN_PROGRESS_ETA_ELAPSED_SEC) {
            return (mtElapsed / local) * (100 - local);
        }

        const tailMedia = estimateActiveItemRemainMediaSec({
            ...opts,
            itemStage: 'translate',
            itemProgress,
        });
        return tailMedia * wallFactor;
    }

    function estimateAsrRemainWallSec(opts = {}, ctx = {}) {
        const dur = Math.max(0, Number(opts.videoTotalSec) || 0);
        const cur = Math.max(0, Number(opts.videoCurrentSec) || 0);
        const remainMedia = Math.max(0, (dur || cur) - cur);
        const rtfx = Number(opts.rtfx);
        if (Number.isFinite(rtfx) && rtfx > 0.05 && remainMedia > 0) {
            return remainMedia / rtfx;
        }
        const elapsedSec = Math.max(0, Number(ctx.elapsedSec) || 0);
        const itemProgress = Math.max(0, Math.min(99, Number(opts.itemProgress) || 0));
        if (itemProgress >= 8 && elapsedSec >= MIN_PROGRESS_ETA_ELAPSED_SEC) {
            return (elapsedSec / itemProgress) * (100 - itemProgress);
        }
        const wallFactor = Number(ctx.wallFactor) > 0 ? Number(ctx.wallFactor) : DEFAULT_WALL_FACTOR;
        return remainMedia * wallFactor;
    }

    /**
     * Estimate remaining wall seconds for the rest of the batch.
     */
    function estimateEtaSec(opts = {}) {
        const rate = Number(opts.rate);
        const wallFactor = Number.isFinite(rate) && rate > 0 ? rate : DEFAULT_WALL_FACTOR;
        const items = Array.isArray(opts.items) ? opts.items : [];
        const activePath = String(opts.activePath || '').replace(/\//g, '\\').toLowerCase();
        const itemProgress = Math.max(0, Math.min(99, Number(opts.itemProgress) || 0));
        const activeStartedAt = Number(opts.activeStartedAt) || 0;
        const lastProgressBumpAt = Number(opts.lastProgressBumpAt) || 0;
        const itemStage = String(opts.itemStage || '');
        const { pendingMediaSec, preFloor } = pendingItemsMediaSec(items, activePath);
        const pendingScale = itemStage === 'translate' ? Math.max(1, Math.sqrt(resolveMtEtaScale(opts))) : 1;
        const pendingWall = pendingMediaSec * wallFactor * pendingScale + preFloor;

        let activeRemainWall = 0;
        let activePreFloor = 0;
        const activeItem = items.find(
            (it) => String(it?.path || '').replace(/\//g, '\\').toLowerCase() === activePath,
        );

        if (activePath && activeItem) {
            const st = String(activeItem.status || '');
            if (st !== 'done' && st !== 'skipped' && st !== 'failed' && st !== 'error') {
                const elapsedSec = activeStartedAt > 0
                    ? Math.max(0, (Date.now() - activeStartedAt) / 1000)
                    : 0;
                const mediaOpts = {
                    ...opts,
                    itemStage,
                    videoCurrentSec: opts.videoCurrentSec,
                    videoTotalSec: opts.videoTotalSec || activeItem.duration,
                    itemProgress,
                };
                const tailMedia = estimateActiveItemRemainMediaSec(mediaOpts);
                const tailWall = tailMedia * wallFactor;
                const stallSec = lastProgressBumpAt > 0
                    ? Math.max(0, (Date.now() - lastProgressBumpAt) / 1000)
                    : 0;
                const postAsrStage = itemStage === 'translate' || itemStage === 'qc_fix'
                    || itemStage === 'cleanup' || itemStage === 'save';
                const asrStage = itemStage === 'transcribe' || itemStage === 'source_cleanup'
                    || itemStage === 'semantic_repair' || itemStage === 'pre_mt_qc';

                if (itemStage === 'translate') {
                    activeRemainWall = estimateTranslateRemainWallSec(mediaOpts, {
                        elapsedSec,
                        wallFactor,
                    });
                } else if (asrStage) {
                    activeRemainWall = estimateAsrRemainWallSec(mediaOpts, {
                        elapsedSec,
                        wallFactor,
                    });
                } else if (itemProgress >= 8 && elapsedSec >= MIN_PROGRESS_ETA_ELAPSED_SEC) {
                    activeRemainWall = (elapsedSec / itemProgress) * (100 - itemProgress);
                } else {
                    activeRemainWall = tailWall;
                    if (itemStage === 'starting' || itemStage === 'vad' || itemStage === 'model' || !itemStage) {
                        activePreFloor = PRE_TRANSCRIBE_FLOOR_SEC;
                    }
                }

                if (postAsrStage && itemProgress >= 70 && itemStage !== 'translate') {
                    activeRemainWall = Math.min(
                        activeRemainWall,
                        Math.max(tailWall, HIGH_PROGRESS_TAIL_FLOOR * tailWall + 15),
                    );
                }
                if (itemStage === 'translate') {
                    activeRemainWall = Math.min(activeRemainWall, TRANSLATE_ETA_MAX_SEC);
                }
                if (postAsrStage && stallSec >= PROGRESS_STALL_SEC) {
                    activeRemainWall = Math.max(activeRemainWall, tailWall);
                }
            }
        }

        const eta = activeRemainWall + activePreFloor + pendingWall;
        return Math.max(0, Math.round(eta));
    }

    function formatEtaCompact(sec) {
        const s = Math.max(0, Math.floor(Number(sec) || 0));
        if (s < 60) return `约 ${s}s`;
        const m = Math.floor(s / 60);
        const r = s % 60;
        if (m < 60) return r > 0 ? `约 ${m}分${r}秒` : `约 ${m} 分钟`;
        const h = Math.floor(m / 60);
        const rm = m % 60;
        return rm > 0 ? `约 ${h}小时${rm}分` : `约 ${h} 小时`;
    }

    function buildTrayTooltip({ batchPct, index, total, etaText } = {}) {
        const parts = ['Transub 字幕工厂'];
        const i = Number(index) || 0;
        const t = Number(total) || 0;
        const pct = Number(batchPct);
        if (t > 0 && i > 0) {
            parts.push(`第 ${i}/${t}`);
        }
        if (Number.isFinite(pct)) {
            parts.push(`${Math.max(0, Math.min(100, Math.round(pct)))}%`);
        }
        if (etaText) parts.push(`剩余 ${etaText}`);
        return parts.join(' · ');
    }

    return {
        DEFAULT_WALL_FACTOR,
        PRE_TRANSCRIBE_FLOOR_SEC,
        MIN_PROGRESS_ETA_ELAPSED_SEC,
        TRANSLATE_PROGRESS_LO,
        TRANSLATE_PROGRESS_HI,
        median,
        rateFromHistory,
        batchProgressPct,
        parseTranslateCueProgress,
        translateBandLocalPct,
        resolveMtEtaScale,
        resolveTranslateBand,
        estimateEtaSec,
        formatEtaCompact,
        buildTrayTooltip,
    };
}));
