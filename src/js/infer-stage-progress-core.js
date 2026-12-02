/**
 * Infer / batch stage progress math (shared with TWAI bridge mapping).
 */
(function (global, factory) {
    const api = factory(global);
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubInferStageProgress = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function inferStageProgressFactory(global) {
    function stageWeightsApi() {
        try {
            if (typeof require === 'function') {
                return require('./stage-time-weights-core');
            }
        } catch { /* browser */ }
        return (global && global.TransubStageTimeWeights) || null;
    }
    const STAGE_LABELS = {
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
        model: '加载识别模型',
        transcribe: '原文听写',
        translate: '翻译中',
        qc_fix: '译文校正 · QC修复',
        qc_loop: 'QC 闭环',
        save: '保存字幕',
        postprocess: '字幕后期处理',
        done: '完成',
        failed: '失败',
    };

    const STAGE_RANK = {
        starting: 0,
        denoise: 1,
        separate: 1,
        vad: 2,
        vad_failover: 2,
        scene: 2,
        model: 3,
        transcribe: 4,
        source_cleanup: 5,
        semantic_repair: 5,
        pre_mt_qc: 5,
        translate: 6,
        cleanup: 7,
        save: 8,
        write: 8,
        qc_fix: 9,
        qc_loop: 9,
        postprocess: 9,
        done: 10,
        failed: 10,
    };

    function stageRank(stage) {
        return STAGE_RANK[stage] ?? 0;
    }

    function scrubProgressDetail(detail) {
        return String(detail || '')
            .trim()
            .replace(/^(转写\s*\/\s*翻译中|转写中|提取原文中|原文提取中|原文听写中|听写进度|翻译进度|翻译中|转写|提取原文|原文提取|原文听写|翻译|识别中)\s*[·•]?\s*/u, '')
            .trim();
    }

    function parseTranslateWorkNumerator(detail) {
        const text = String(detail || '');
        if (/(?:Sakura|推理|重新|分块|机器|Hy-MT2|GalTransl|TranslateGemma)\s*翻译/i.test(text)) return null;
        const m = text.match(/(?:^|[^a-zA-Z])翻译\s+(\d+)\s*[/／]\s*(\d+)/i);
        if (!m) return null;
        const done = Number(m[1]);
        const total = Number(m[2]);
        if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return null;
        return { done: Math.max(0, done), total };
    }

    function resolveInferBands(ctx = {}) {
        const sw = stageWeightsApi();
        if (ctx.bands && Number.isFinite(Number(ctx.bands.asrHi))) return ctx.bands;
        if (ctx.progressBands && sw?.bandsFromPayload) {
            return sw.bandsFromPayload(ctx.progressBands, ctx.task || 'dual');
        }
        if (ctx.stageWeights?.bands) return ctx.stageWeights.bands;
        if (sw?.CLASSIC_DUAL_BANDS) {
            const hasMt = ctx.hasMt != null
                ? !!ctx.hasMt
                : (sw.taskHasMt ? sw.taskHasMt(ctx.task || 'dual') : true);
            return hasMt ? { ...sw.CLASSIC_DUAL_BANDS } : { ...sw.CLASSIC_ASR_ONLY_BANDS };
        }
        return {
            prepHi: 5, asrLo: 5, asrHi: 65, sourceCleanupLo: 62, sourceCleanupHi: 65,
            mtLoadLo: 65, mtLoadHi: 70, mtWorkLo: 70, mtHi: 95,
            polishLo: 95, polishHi: 97, saveLo: 97, saveHi: 98, qcLo: 98, qcHi: 100,
        };
    }

    function capTranslateProgressByWork(mapped, detail, videoProgress = 0, ctx = {}) {
        const b = resolveInferBands(ctx);
        const batch = parseTranslateWorkNumerator(detail);
        if (batch && batch.total > 0) {
            const ratioCap = batch.done <= 0
                ? b.mtLoadLo
                : Math.round(b.mtWorkLo + (batch.done / batch.total) * (b.mtHi - b.mtWorkLo));
            const headroom = batch.done <= 0 ? 5 : 2;
            if (mapped > ratioCap + headroom) {
                return Math.max(b.mtLoadLo, Math.min(mapped, ratioCap + headroom));
            }
            return mapped;
        }
        if (Number.isFinite(mapped) && mapped > videoProgress + 25
            && videoProgress < (b.mtWorkLo + 2) && mapped >= (b.mtHi - 7)) {
            return Math.min(mapped, Math.max(videoProgress + 6, b.mtLoadLo));
        }
        return mapped;
    }

    function scaleBand(localPct, lo, hi) {
        const ratio = Math.max(0, Math.min(100, Number(localPct) || 0)) / 100;
        return Math.round(lo + (hi - lo) * ratio);
    }

    /** Align with transwithai-bridge / engine remap_job_progress (renderer fallback). */
    function mapStageProgress(stage, rawPct = 0, videoCurrentSec = 0, videoTotalSec = 0, ctx = {}) {
        const local = Math.max(0, Math.min(100, Number(rawPct) || 0));
        const mediaSec = Number(videoTotalSec) || 0;
        const currentSec = Number(videoCurrentSec) || 0;
        const b = resolveInferBands(ctx);
        switch (stage) {
            case 'starting':
            case 'vad':
            case 'model':
                return Math.min(b.prepHi, scaleBand(Math.max(local, 5), 1, b.prepHi));
            case 'cleanup':
                return scaleBand(local, b.polishLo, b.polishHi);
            case 'source_cleanup':
            case 'semantic_repair':
            case 'pre_mt_qc':
                return scaleBand(local, b.sourceCleanupLo, b.sourceCleanupHi);
            case 'transcribe': {
                const timelinePct = mediaSec >= 60
                    ? Math.min(100, Math.round((currentSec / mediaSec) * 100))
                    : local;
                return Math.min(b.asrHi, Math.round(b.asrLo + (timelinePct / 100) * (b.asrHi - b.asrLo)));
            }
            case 'translate': {
                if (local <= 8) return scaleBand((local / 8) * 100, b.mtLoadLo, b.mtLoadHi);
                return scaleBand(((local - 8) / 92) * 100, b.mtWorkLo, b.mtHi);
            }
            case 'qc_fix':
            case 'qc_loop':
                return scaleBand(local, b.qcLo, b.qcHi);
            case 'save': return scaleBand(local, b.saveLo, b.saveHi);
            case 'done': return 100;
            default:
                return stageRank(stage) >= stageRank('transcribe')
                    ? Math.min(96, local)
                    : 0;
        }
    }

    function bumpProgress(current, next) {
        const cur = Math.max(0, Math.min(99, Number(current) || 0));
        const nxt = Math.max(0, Math.min(99, Number(next) || 0));
        return Math.max(cur, nxt);
    }

    function isPreTranscribeStage(stage) {
        return stageRank(stage) < stageRank('transcribe');
    }

    /**
     * Pure video progress state transition from an infer/progress payload.
     * @returns {{ itemDualPhase: string, itemStage: string, videoProgress: number, videoTotalSec?: number, videoCurrentSec?: number }|null}
     */
    function applyVideoProgressPayload(state = {}, payload = {}) {
        if (payload.phase !== 'running') return null;
        let itemDualPhase = state.itemDualPhase;
        let itemStage = state.itemStage || 'starting';
        let videoProgress = Number(state.videoProgress) || 0;
        let videoTotalSec = state.videoTotalSec;
        let videoCurrentSec = state.videoCurrentSec;

        if (payload.itemDualPhase && payload.itemDualPhase !== itemDualPhase) {
            itemDualPhase = payload.itemDualPhase;
            itemStage = payload.itemStage || 'starting';
        }
        const stage = payload.itemStage || 'transcribe';
        if (stageRank(stage) >= stageRank(itemStage)) {
            itemStage = stage;
        }

        if (isPreTranscribeStage(itemStage)) {
            if (payload.itemDualPhase && Number.isFinite(Number(payload.itemProgress))) {
                videoProgress = bumpProgress(videoProgress, Number(payload.itemProgress));
                return { itemDualPhase, itemStage, videoProgress, videoTotalSec, videoCurrentSec };
            }
            if (Number.isFinite(Number(payload.itemProgress)) && Number(payload.itemProgress) > 0) {
                videoProgress = bumpProgress(videoProgress, Number(payload.itemProgress));
                if (Number(payload.videoTotalSec) > 0) {
                    videoTotalSec = Number(payload.videoTotalSec);
                    videoCurrentSec = Number(payload.videoCurrentSec) || 0;
                }
                return { itemDualPhase, itemStage, videoProgress, videoTotalSec, videoCurrentSec };
            }
            const bandCtx = {
                bands: payload.progressBands || state.progressBands,
                task: payload.task || state.task,
                stageWeights: payload.stageWeights || state.stageWeights,
            };
            const mappedPrep = mapStageProgress(
                itemStage,
                Number(payload.itemProgress) || 0,
                Number(payload.videoCurrentSec) || 0,
                Number(payload.videoTotalSec) || 0,
                bandCtx,
            );
            videoProgress = bumpProgress(videoProgress, mappedPrep);
            return { itemDualPhase, itemStage, videoProgress, videoTotalSec, videoCurrentSec };
        }

        const bandCtx = {
            bands: payload.progressBands || state.progressBands,
            task: payload.task || state.task,
            stageWeights: payload.stageWeights || state.stageWeights,
        };
        const b = resolveInferBands(bandCtx);
        const mapped = Number.isFinite(Number(payload.itemProgress))
            ? Number(payload.itemProgress)
            : mapStageProgress(
                stage,
                Number(payload.itemProgress) || 0,
                Number(payload.videoCurrentSec) || 0,
                Number(payload.videoTotalSec) || 0,
                bandCtx,
            );
        const progressDetail = payload.itemDetail || payload.detail || '';
        let nextMapped = stage === 'translate'
            ? capTranslateProgressByWork(mapped, progressDetail, videoProgress, bandCtx)
            : mapped;
        // Drop premature save/done hold when real translate ticks arrive.
        if (stage === 'translate' && videoProgress >= (b.mtHi + 1)
            && nextMapped < videoProgress && nextMapped <= b.mtHi) {
            videoProgress = Math.max(0, Math.min(99, nextMapped));
        } else {
            videoProgress = bumpProgress(videoProgress, nextMapped);
        }
        if (Number(payload.videoTotalSec) > 0) {
            videoTotalSec = Number(payload.videoTotalSec);
            videoCurrentSec = Number(payload.videoCurrentSec) || 0;
        }
        return { itemDualPhase, itemStage, videoProgress, videoTotalSec, videoCurrentSec };
    }

    return {
        STAGE_LABELS,
        STAGE_RANK,
        stageRank,
        scrubProgressDetail,
        parseTranslateWorkNumerator,
        capTranslateProgressByWork,
        mapStageProgress,
        bumpProgress,
        isPreTranscribeStage,
        applyVideoProgressPayload,
    };
}));
