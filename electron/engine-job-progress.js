/**
 * Engine batch → UI progress mapping (pure).
 */
const stageWeights = require('../src/js/stage-time-weights-core');

/** @type {ReturnType<typeof stageWeights.resolveStageTimeWeights>|null} */
let lockedProgressWeights = null;

/** @type {ReturnType<typeof createStageWallTracker>|null} */
let batchStageWallTracker = null;

/** Fallback constants matching classic dual bands (tests + soften default). */
const TRANSLATE_LOAD_LO = stageWeights.CLASSIC_DUAL_BANDS.mtLoadLo;
const TRANSLATE_WORK_LO = stageWeights.CLASSIC_DUAL_BANDS.mtWorkLo;
const TRANSLATE_BAND_HI = stageWeights.CLASSIC_DUAL_BANDS.mtHi;

/** @type {Map<string, { sawWork: boolean, entryEmitted: boolean, maxDone?: number, maxTotal?: number }>} */
const translateProgressSessions = new Map();

function normalizeProgressFileKey(filePath) {
    return String(filePath || '').replace(/\//g, '\\').toLowerCase();
}

function setProgressWeights(weights) {
    lockedProgressWeights = weights && typeof weights === 'object' ? weights : null;
}

function getProgressWeights() {
    return lockedProgressWeights;
}

function clearProgressWeights() {
    lockedProgressWeights = null;
}

function resolveMtCatalogHints(mtModelId) {
    const id = String(mtModelId || '').trim();
    const hints = { mtModelId: id, engineMtModel: id };
    if (!id) return hints;
    try {
        const sakura = require('../src/js/sakura-mt-catalog-core');
        const entry = sakura?.findCatalogEntry?.(id);
        if (!entry) return hints;
        if (Number.isFinite(Number(entry.weightGiB))) hints.mtWeightGiB = Number(entry.weightGiB);
        if (Number.isFinite(Number(entry.paramBillion))) hints.mtParamBillion = Number(entry.paramBillion);
        if (Number.isFinite(Number(entry.activeParamBillion))) {
            hints.mtActiveParamBillion = Number(entry.activeParamBillion);
        }
        if (entry.moe === true) hints.moe = true;
    } catch { /* catalog optional */ }
    return hints;
}

/**
 * Resolve + optionally lock progress weights for a batch/item options bag.
 * @param {object} [merged]
 * @param {object} [extra]
 */
function buildProgressWeightsForOptions(merged = {}, extra = {}) {
    const task = String(extra.task || merged.task || merged.engineTask || 'dual').trim();
    const asrModel = String(
        extra.asrModel || merged.engineAsrModel || merged.asrModel || '',
    ).trim();
    const mtModelId = String(
        extra.mtModelId
        || merged.engineMtModel
        || merged.sakuraMtModel
        || merged.llmMtModel
        || merged.mtModel
        || '',
    ).trim();
    let historyShares = extra.historyShares || null;
    if (!historyShares && extra.historyEntries) {
        historyShares = stageWeights.historySharesFromEntries(extra.historyEntries, {
            device: merged.device || extra.device,
            task,
            asrModel,
            mtModel: mtModelId,
        });
    }
    const hints = resolveMtCatalogHints(mtModelId);
    return stageWeights.resolveStageTimeWeights({
        task,
        asrModel,
        engineAsrModel: asrModel,
        mtModelId,
        engineMtModel: mtModelId,
        historyShares,
        ...hints,
        ...extra.mtHints,
    });
}

function beginBatchStageWallTracking() {
    batchStageWallTracker = createStageWallTracker();
    return batchStageWallTracker;
}

function observeBatchStageWall(stage, nowMs = Date.now()) {
    if (!batchStageWallTracker) return null;
    return batchStageWallTracker.observe(stage, nowMs);
}

function snapshotBatchStageWall(nowMs = Date.now()) {
    if (!batchStageWallTracker) return null;
    return batchStageWallTracker.snapshot(nowMs);
}

function endBatchStageWallTracking(nowMs = Date.now()) {
    const snap = batchStageWallTracker ? batchStageWallTracker.snapshot(nowMs) : null;
    batchStageWallTracker = null;
    return snap;
}

function resolveActiveBands(task) {
    if (lockedProgressWeights?.bands) return lockedProgressWeights.bands;
    return stageWeights.bandsFromPayload(null, task);
}

function resolveTranslateCaps() {
    const t = lockedProgressWeights?.translate;
    if (t && Number.isFinite(Number(t.loadLo))) {
        return {
            loadLo: Number(t.loadLo),
            workLo: Number(t.workLo),
            bandHi: Number(t.bandHi),
        };
    }
    const b = lockedProgressWeights?.bands;
    if (b && Number.isFinite(Number(b.mtLoadLo))) {
        return {
            loadLo: Number(b.mtLoadLo),
            workLo: Number(b.mtWorkLo),
            bandHi: Number(b.mtHi),
        };
    }
    return {
        loadLo: TRANSLATE_LOAD_LO,
        workLo: TRANSLATE_WORK_LO,
        bandHi: TRANSLATE_BAND_HI,
    };
}

function getTranslateProgressSession(filePath) {
    const key = normalizeProgressFileKey(filePath);
    if (!key) return { sawWork: false, entryEmitted: false, maxDone: 0, maxTotal: 0 };
    let session = translateProgressSessions.get(key);
    if (!session) {
        session = { sawWork: false, entryEmitted: false, maxDone: 0, maxTotal: 0 };
        translateProgressSessions.set(key, session);
    }
    return session;
}

function translateRatioCap(done, total, caps = null) {
    const c = caps || resolveTranslateCaps();
    const d = Math.max(0, Number(done) || 0);
    const t = Math.max(0, Number(total) || 0);
    if (t <= 0) return null;
    if (d <= 0) return c.loadLo;
    return Math.round(
        c.workLo + (d / t) * (c.bandHi - c.workLo),
    );
}

function applyTranslateProgressFloor(fields, session = {}, floor) {
    const caps = resolveTranslateCaps();
    const f = Number(floor);
    const p = Number(fields.percent ?? fields.itemProgress);
    if (!Number.isFinite(f) || !Number.isFinite(p) || p >= f) return fields;
    const done = Number(session.maxDone) || 0;
    const total = Number(session.maxTotal) || 0;
    if (f >= caps.bandHi - 1 && done <= 0) return fields;
    if (total > 0) {
        const cap = translateRatioCap(done, total, caps);
        if (cap != null && f > cap + 3) return fields;
    }
    return {
        ...fields,
        percent: f,
        itemProgress: f,
    };
}

function resetTranslateProgressSession(filePath) {
    const key = normalizeProgressFileKey(filePath);
    if (key) translateProgressSessions.delete(key);
}

function clearTranslateProgressSessions() {
    translateProgressSessions.clear();
}

function parseTranslateWorkNumerator(detail) {
    const text = String(detail || '');
    // Engine SSE / external_http: "翻译 40/1283". Ignore adapter chunk labels
    // (推理翻译 2/5, Sakura 翻译 2/5, 分块翻译, 窗口 5/10) — those are batch-local, not job-wide.
    if (/(?:Sakura|推理|重新|分块|机器|Hy-MT2|GalTransl|TranslateGemma)\s*翻译/i.test(text)) return null;
    const m = text.match(/(?:^|[^a-zA-Z])翻译\s+(\d+)\s*[/／]\s*(\d+)/i);
    if (!m) return null;
    const done = Number(m[1]);
    const total = Number(m[2]);
    if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return null;
    return { done: Math.max(0, done), total };
}

function isPreTranslateProgressStage(stage) {
    const s = String(stage || '').toLowerCase();
    return !s || s === 'starting' || s === 'queued' || s === 'model' || s === 'vad'
        || s === 'vad_failover' || s === 'denoise' || s === 'separate' || s === 'scene'
        || s === 'transcribe' || s === 'asr' || s === 'running' || s === 'asr-second-opinion'
        || s === 'source_cleanup' || s === 'asr_semantic_repair' || s === 'semantic_repair'
        || s === 'pre_mt_qc';
}

/**
 * Hold premature translate-band spikes (engine done@100 remapped to mtHi, adapter pct 100)
 * until batch detail shows real cue progress.
 * @param {object} fields
 * @param {{ sawWork?: boolean, entryEmitted?: boolean }} session
 * @param {{ floor?: number }} [opts]
 * @returns {object}
 */
function softenTranslateProgressFields(fields = {}, session = {}, opts = {}) {
    const stage = String(fields.stage || fields.itemStage || '').toLowerCase();
    if (stage !== 'translate' && stage !== 'mt') return fields;
    const pct = Number(fields.percent ?? fields.itemProgress);
    if (!Number.isFinite(pct)) return fields;
    const caps = resolveTranslateCaps();

    const detail = String(fields.detail || fields.itemDetail || '');
    const batch = parseTranslateWorkNumerator(detail);
    if (batch && batch.total > 0) {
        if (batch.done > 0) session.sawWork = true;
        session.maxDone = Math.max(Number(session.maxDone) || 0, batch.done);
        session.maxTotal = Math.max(Number(session.maxTotal) || 0, batch.total);
    }
    const workDone = batch?.done ?? session.maxDone ?? 0;
    const workTotal = batch?.total ?? session.maxTotal ?? 0;
    const ratioCap = translateRatioCap(workDone, workTotal, caps);
    let result = null;
    if (ratioCap != null) {
        const headroom = workDone <= 0 ? 5 : 2;
        if (pct > ratioCap + headroom) {
            if (workDone <= 0 && !session.entryEmitted) {
                session.entryEmitted = true;
                result = {
                    ...fields,
                    percent: caps.loadLo,
                    itemProgress: caps.loadLo,
                    detail: detail && !/完成|done|finished/i.test(detail)
                        ? detail
                        : '翻译加载中…',
                };
            } else {
                const capped = Math.min(pct, ratioCap + headroom);
                result = {
                    ...fields,
                    percent: capped,
                    itemProgress: capped,
                };
            }
        }
    }

    if (!result && !session.sawWork && pct > caps.workLo) {
        if (!session.entryEmitted) {
            session.entryEmitted = true;
            result = {
                ...fields,
                percent: caps.loadLo,
                itemProgress: caps.loadLo,
                detail: detail && !/完成|done|finished/i.test(detail)
                    ? detail
                    : '翻译加载中…',
            };
        } else {
            result = {
                ...fields,
                percent: Math.min(pct, caps.loadLo + 5),
                itemProgress: Math.min(pct, caps.loadLo + 5),
            };
        }
    }

    return applyTranslateProgressFloor(result || fields, session, opts.floor);
}

function mapEngineStageToItemStage(stage) {
    const s = String(stage || '').toLowerCase();
    if (!s || s === 'queued' || s === 'starting' || s === 'status') return 'starting';
    if (s === 'model' || s === 'vad' || s === 'denoise' || s === 'separate') return s;
    if (s === 'scene' || s === 'vad_failover' || s === 'cleanup') return s;
    if (s === 'source_cleanup') return 'source_cleanup';
    if (s === 'asr_semantic_repair' || s === 'semantic_repair') return 'semantic_repair';
    if (s === 'pre_mt_qc') return 'pre_mt_qc';
    if (s === 'translate' || s === 'mt') return 'translate';
    if (s === 'polish' || s === 'plot_polish') return 'cleanup';
    if (s === 'save' || s === 'write') return 'save';
    if (s === 'qc_fix' || s === 'qc') return 'qc_fix';
    if (s === 'qc_loop' || s === 'loop') return 'qc_loop';
    if (s === 'postprocess' || s === 'finalize') return 'postprocess';
    if (s === 'done' || s === 'batch_done') return 'done';
    if (s === 'cancelled') return 'cancelled';
    if (s === 'error' || s === 'failed') return 'failed';
    if (s === 'running' || s === 'asr' || s === 'asr-second-opinion' || s === 'transcribe') {
        return 'transcribe';
    }
    // Preserve unknown named stages (do not collapse to ASR — that rolls the UI pipe back).
    return s;
}

/** Concise stage labels for main-window engine log (match status badges). */
const ENGINE_STAGE_ZH = Object.freeze({
    starting: '启动',
    denoise: '轻度降噪',
    separate: '人声分离',
    scene: '场景切分',
    vad: '语音检测',
    vad_failover: 'VAD 回退',
    cleanup: '译文校正',
    source_cleanup: '原文校正',
    semantic_repair: '原文校正',
    pre_mt_qc: '译前质量门闸',
    qc_loop: 'QC 闭环',
    model: '加载识别模型',
    transcribe: '原文听写',
    translate: '翻译',
    save: '保存',
    postprocess: '字幕后期处理',
    qc_fix: '译文校正 · QC修复',
    done: '完成',
    failed: '失败',
    cancelled: '已取消',
    download: '下载',
    trim: '截取',
    cancel: '取消',
});

function engineStageZh(stage) {
    const s = String(stage || '').toLowerCase();
    return ENGINE_STAGE_ZH[s] || '处理中';
}

function clampPct(value, lo = 0, hi = 100) {
    return stageWeights.clampPct(value, lo, hi);
}

function scaleBand(localPct, lo, hi) {
    return stageWeights.scaleBand(localPct, lo, hi);
}

function taskHasMt(task) {
    return stageWeights.taskHasMt(task);
}

/**
 * Mirror transub_engine.progress.remap_job_progress — map stage-local percent to job-wide.
 * Engine SSE events are already remapped; call this only for bridge-originated ticks.
 * @param {string} task
 * @param {object} [event]
 * @param {object} [weightsOrBands] locked weights, bands object, or progressBands payload
 */
function remapJobProgress(task, event = {}, weightsOrBands = null) {
    const bands = weightsOrBands?.bands
        || (weightsOrBands && Number.isFinite(Number(weightsOrBands.asrHi)) ? weightsOrBands : null)
        || resolveActiveBands(task);
    return stageWeights.remapWithBands(task, event, bands);
}

/**
 * @param {string} engineTask
 * @param {object} payload bridge onProgress / sendProgress fields
 */
function remapBridgeProgress(engineTask, payload = {}) {
    const remapped = remapJobProgress(engineTask, {
        stage: payload.stage || payload.itemStage,
        percent: payload.percent ?? payload.itemProgress,
    });
    return {
        ...payload,
        stage: remapped.stage,
        percent: remapped.percent,
    };
}

function buildUiProgress({
    file,
    index1,
    total,
    stage,
    detail,
    percent,
    error,
    subtitlePath,
    sourceSubtitlePath,
    targetSubtitlePath,
    bilingualSubtitlePath,
    processedSec,
    mediaDurationSec,
    resumable,
    resumeFromJobId,
    errorCode,
    recovery,
    asrModel,
    primaryAsr,
    asrAttempts,
    asrFailedOver,
    rtfx,
    filmAudioEnhance,
} = {}) {
    const itemStage = mapEngineStageToItemStage(stage);
    let phase = 'running';
    if (itemStage === 'done') phase = 'done';
    else if (itemStage === 'cancelled') phase = 'cancelled';
    else if (itemStage === 'failed') phase = 'failed';
    const itemProgress = Number.isFinite(Number(percent)) ? Number(percent) : (
        phase === 'done' ? 100 : (
            itemStage === 'starting' || itemStage === 'model' || itemStage === 'vad'
            || itemStage === 'denoise' || itemStage === 'separate'
            || itemStage === 'scene' || itemStage === 'vad_failover' || itemStage === 'cleanup' ? 0 : undefined
        )
    );
    const totalSec = Number(mediaDurationSec);
    const currentSec = Number(processedSec);
    const dualPhase = itemStage === 'translate'
        ? 'translate'
        : (itemStage === 'transcribe' ? 'source' : null);
    const asr = String(asrModel || '').trim();
    const primary = String(primaryAsr || '').trim();
    const attempts = Math.floor(Number(asrAttempts) || 0);
    const rtfxN = Number(rtfx);
    return {
        fullPath: file,
        index: index1,
        total,
        phase,
        itemStage,
        itemDualPhase: dualPhase,
        itemDetail: detail || stage || '',
        itemProgress,
        error: phase === 'failed' ? (error || detail || '失败') : undefined,
        errorCode: phase === 'failed' ? (errorCode || undefined) : undefined,
        resumable: phase === 'failed' ? !!resumable : undefined,
        resumeFromJobId: phase === 'failed' && resumable ? (resumeFromJobId || '') : undefined,
        recovery: phase === 'failed' ? (recovery || undefined) : undefined,
        subtitlePath,
        sourceSubtitlePath,
        targetSubtitlePath,
        bilingualSubtitlePath,
        videoCurrentSec: Number.isFinite(currentSec) && currentSec >= 0 ? currentSec : undefined,
        videoTotalSec: Number.isFinite(totalSec) && totalSec > 0 ? totalSec : undefined,
        asrModel: asr || undefined,
        primaryAsr: primary || undefined,
        asrAttempts: attempts > 0 ? attempts : undefined,
        asrFailedOver: asrFailedOver === true || (asr && primary && asr !== primary && attempts > 1)
            ? true
            : undefined,
        rtfx: Number.isFinite(rtfxN) && rtfxN > 0 ? rtfxN : undefined,
        filmAudioEnhance: filmAudioEnhance == null ? undefined : !!filmAudioEnhance,
    };
}

function extractOutputPaths(result) {
    const outputs = Array.isArray(result?.outputs) ? result.outputs : [];
    const dual = outputs.find((o) => o?.role === 'dual') || null;
    const source = outputs.find((o) => o?.role === 'source') || null;
    const target = outputs.find((o) => (
        o?.role === 'zh' || o?.role === 'target' || o?.role === 'translation'
    )) || null;
    const timingAudio = outputs.find((o) => {
        const role = String(o?.role || '').toLowerCase();
        return role === 'timing-audio' || role === 'timing_audio' || role === 'qc-audio';
    }) || null;
    const any = outputs[0] || null;
    return {
        subtitlePath: dual?.path || target?.path || source?.path || any?.path || '',
        sourceSubtitlePath: source?.path || '',
        targetSubtitlePath: target?.path || '',
        bilingualSubtitlePath: dual?.path || '',
        timingAudioPath: timingAudio?.path || '',
    };
}

function mapEngineResultsToHistoryOutputs(results) {
    return (Array.isArray(results) ? results : []).map((r) => ({
        videoPath: String(r?.path || '').trim(),
        subtitlePath: String(r?.subtitlePath || '').trim(),
        sourceSubtitlePath: String(r?.sourceSubtitlePath || '').trim(),
        targetSubtitlePath: String(r?.targetSubtitlePath || '').trim(),
        bilingualSubtitlePath: String(r?.bilingualSubtitlePath || '').trim(),
        status: r?.cancelled ? 'cancelled' : (r?.ok ? 'done' : 'failed'),
        ellipsisLeft: Number(r?.ellipsisLeft) || 0,
        underfillLeft: Number(r?.underfillLeft) || 0,
        bareHaLeft: Number(r?.bareHaLeft) || 0,
        underLickLeft: Number(r?.underLickLeft) || 0,
        blankRecovered: Number(r?.blankRecovered) || 0,
        blankRounds: Number(r?.blankRounds) || 0,
        blankLeft: Number(r?.blankLeft) || 0,
        qcLoopRetranscribed: Number(r?.qcLoopRetranscribed) || 0,
        qcLoopRetranslated: Number(r?.qcLoopRetranslated) || 0,
        qcIssueCount: Number(r?.qcIssueCount) || 0,
    })).filter((o) => o.subtitlePath || o.videoPath);
}

/**
 * Bucket a stage name into prep / asr / mt / finish for stageWallSec history.
 */
function stageWallBucket(stage) {
    const s = String(stage || '').toLowerCase();
    if (!s || s === 'starting' || s === 'queued' || s === 'denoise' || s === 'separate'
        || s === 'scene' || s === 'vad' || s === 'vad_failover' || s === 'model'
        || s === 'preprocess' || s === 'audio') {
        return 'prep';
    }
    if (s === 'translate' || s === 'mt' || s === 'pip') return 'mt';
    if (s === 'cleanup' || s === 'save' || s === 'write' || s === 'qc_fix' || s === 'qc'
        || s === 'qc_loop' || s === 'postprocess' || s === 'finalize' || s === 'done'
        || s === 'batch_done') {
        return 'finish';
    }
    return 'asr';
}

function createStageWallTracker() {
    /** @type {{ bucket: string, sinceMs: number }|null} */
    let active = null;
    const totals = { prep: 0, asr: 0, mt: 0, finish: 0 };

    function observe(stage, nowMs = Date.now()) {
        const bucket = stageWallBucket(stage);
        const now = Number(nowMs) || Date.now();
        if (active) {
            const dt = Math.max(0, (now - active.sinceMs) / 1000);
            if (dt > 0 && totals[active.bucket] != null) {
                totals[active.bucket] += dt;
            }
        }
        active = { bucket, sinceMs: now };
        return { ...totals };
    }

    function snapshot(nowMs = Date.now()) {
        observe(active?.bucket || 'finish', nowMs);
        active = { bucket: active?.bucket || 'finish', sinceMs: Number(nowMs) || Date.now() };
        return {
            prep: Math.round(totals.prep),
            asr: Math.round(totals.asr),
            mt: Math.round(totals.mt),
            finish: Math.round(totals.finish),
        };
    }

    function reset() {
        active = null;
        totals.prep = 0;
        totals.asr = 0;
        totals.mt = 0;
        totals.finish = 0;
    }

    return { observe, snapshot, reset };
}

module.exports = {
    TRANSLATE_LOAD_LO,
    TRANSLATE_WORK_LO,
    TRANSLATE_BAND_HI,
    setProgressWeights,
    getProgressWeights,
    clearProgressWeights,
    resolveMtCatalogHints,
    buildProgressWeightsForOptions,
    resolveActiveBands,
    resolveTranslateCaps,
    getTranslateProgressSession,
    resetTranslateProgressSession,
    clearTranslateProgressSessions,
    normalizeProgressFileKey,
    parseTranslateWorkNumerator,
    translateRatioCap,
    applyTranslateProgressFloor,
    isPreTranslateProgressStage,
    softenTranslateProgressFields,
    mapEngineStageToItemStage,
    ENGINE_STAGE_ZH,
    engineStageZh,
    clampPct,
    scaleBand,
    taskHasMt,
    remapJobProgress,
    remapBridgeProgress,
    buildUiProgress,
    extractOutputPaths,
    mapEngineResultsToHistoryOutputs,
    stageWallBucket,
    createStageWallTracker,
    beginBatchStageWallTracking,
    observeBatchStageWall,
    snapshotBatchStageWall,
    endBatchStageWallTracking,
    toProgressBandsPayload: stageWeights.toProgressBandsPayload,
    resolveStageTimeWeights: stageWeights.resolveStageTimeWeights,
};
