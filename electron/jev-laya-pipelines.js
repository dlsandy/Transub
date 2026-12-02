/**
 * Async Laya pipeline runners for Pro wedges (soft-fail everywhere).
 */
const jevCore = require('../src/js/jev-decision-core');
const jevPerf = require('../src/js/jev-laya-perf-core');
const pipe = require('../src/js/jev-laya-pipeline-core');
const { prepareJevDecideReady, decideChoiceChunks, invokeSystemOneWithSplitRetry } = require('./jev-decide');

function telemetryFromOptions(options = {}) {
    if (options._layaTelemetry && typeof options._layaTelemetry.record === 'function') {
        return options._layaTelemetry;
    }
    if (options.jevTelemetry || options.jevDecisionTelemetry || options.debugLaya) {
        const sink = jevPerf.createTelemetrySink(options);
        options._layaTelemetry = sink;
        return sink;
    }
    return null;
}

function skippedGate(candidates, reason) {
    return {
        accept: [],
        reject: [],
        undecided: candidates || [],
        decided: 0,
        skipped: true,
        reason,
    };
}

/** Map legacy task names → wedge ids used by balanced profile. */
function resolveWedgeId(task, wedge) {
    if (wedge) return String(wedge);
    const t = String(task || '').trim();
    const map = {
        recycle_soft_clear: 'recycle_soft_clear',
        address_consistency_gate: 'address_consistency',
        plot_polish_gate: 'polish_gate',
        accept_revert: 'accept_revert',
        faithfulness_verify: 'faithfulness_verify',
        semantic_repair: 'semantic_repair',
    };
    return map[t] || t || 'accept_revert';
}

async function runAcceptRevertGate(candidates, options = {}, {
    task = 'accept_revert',
    wedge = '',
    buildRequest,
    partition = pipe.partitionAcceptRevert,
    onLog,
    logLabel = 'Laya',
    minCandidates = 1,
} = {}) {
    const wedgeId = resolveWedgeId(task, wedge);
    if (!jevPerf.shouldRunLayaWedge(options, wedgeId)) {
        return skippedGate(candidates, 'wedge_profile_skip');
    }
    if (jevPerf.shouldSkipTinyCandidateSet(candidates, minCandidates)) {
        return skippedGate(candidates, 'too_few');
    }
    const empty = skippedGate(candidates, 'no_auth');
    if (!candidates?.length) return empty;
    const auth = await prepareJevDecideReady(options, { onLog });
    if (!auth.ok) return empty;
    const builder = typeof buildRequest === 'function'
        ? buildRequest
        : (chunk) => pipe.buildAcceptRevertRequest(task, chunk);
    const decided = await decideChoiceChunks({
        auth,
        items: candidates,
        buildRequest: builder,
        partition: (answers, chunk, minConfidence) => partition(answers, chunk, minConfidence),
        signal: options.signal,
        timeoutMs: options.jevTimeoutMs || 30000,
        wedge: wedgeId,
        options,
        telemetry: telemetryFromOptions(options),
    });
    if (decided.decided && onLog) {
        onLog(`${logLabel}：采纳 ${decided.accept?.length || 0} / 回退 ${decided.reject?.length || 0}`);
    }
    return decided;
}

async function runKeepSwapGate(candidates, options = {}, { onLog } = {}) {
    return runAcceptRevertGate(candidates, options, {
        task: 'hymt_keep_swap',
        wedge: 'hymt_keep_swap',
        buildRequest: (chunk) => pipe.buildKeepSwapRequest(chunk),
        partition: pipe.partitionKeepSwap,
        onLog,
        logLabel: 'Laya Hy-MT',
    });
}

async function runSemanticApplyGate(candidates, options = {}, { onLog } = {}) {
    return runAcceptRevertGate(candidates, options, {
        task: 'bilingual_semantic_apply',
        wedge: 'bilingual_semantic_apply',
        buildRequest: (chunk) => pipe.buildSemanticApplyRequest(chunk),
        partition: pipe.partitionAcceptRevert,
        onLog,
        logLabel: 'Laya 语义采纳',
    });
}

async function runQcActionGate(candidates, options = {}, { onLog } = {}) {
    return runAcceptRevertGate(candidates, options, {
        task: 'qc_action',
        wedge: 'qc_action',
        buildRequest: (chunk) => pipe.buildQcActionRequest(chunk),
        partition: pipe.partitionQcAction,
        onLog,
        logLabel: 'Laya QC动作',
        minCandidates: 2,
    });
}

async function runEditorConflictGate(candidates, options = {}, { onLog } = {}) {
    return runAcceptRevertGate(candidates, options, {
        task: 'editor_conflict',
        wedge: 'editor_conflict',
        buildRequest: (chunk) => pipe.buildEditorConflictRequest(chunk),
        partition: pipe.partitionEditorConflict,
        onLog,
        logLabel: 'Laya 编辑冲突',
    });
}

async function runAsrPathTriageGate(candidates, options = {}, { onLog } = {}) {
    return runAcceptRevertGate(candidates, options, {
        task: 'asr_path_triage',
        wedge: 'asr_path_triage',
        buildRequest: (chunk) => pipe.buildAsrPathTriageRequest(chunk),
        partition: pipe.partitionAsrPathTriage,
        onLog,
        logLabel: 'Laya ASR路径',
    });
}

async function runTimingSplitMergeGate(candidates, options = {}, { onLog } = {}) {
    return runAcceptRevertGate(candidates, options, {
        task: 'timing_split_merge',
        wedge: 'timing_split_merge',
        buildRequest: (chunk) => pipe.buildTimingSplitMergeRequest(chunk),
        partition: pipe.partitionTimingSplitMerge,
        onLog,
        logLabel: 'Laya 切句',
    });
}

/**
 * Score-rank a list of cue candidates; returns Map id→score (partial).
 * Adaptive batch (8→16) + optional concurrency 2 + split depth cap.
 */
async function runScoreRank(candidates, options = {}, {
    task = 'score_rank',
    wedge = '',
    instructionsLead,
    signal,
} = {}) {
    const out = new Map();
    const wedgeId = wedge || task;
    if (!jevPerf.shouldRunLayaWedge(options, wedgeId)) return out;
    if (!candidates?.length) return out;
    const auth = await prepareJevDecideReady(options);
    if (!auth.ok) return out;
    const { invokeSystemOne } = require('./jev-client');
    const t0 = Date.now();
    let consecutiveOk = 0;
    let lastFailed = false;
    const batchSize = jevPerf.resolveScoreBatchSize({ consecutiveOk, lastFailed }, options);
    const chunks = jevCore.chunkPairsForSystemOne(candidates, batchSize);
    const concurrency = jevPerf.resolveScoreConcurrency(options);
    const telemetry = telemetryFromOptions(options);

    async function runChunk(chunk) {
        if (signal?.aborted || options.signal?.aborted) return { scores: new Map(), ok: false };
        const built = pipe.buildScoreRankRequest(task, chunk, { instructionsLead });
        if (!built.items?.length) return { scores: new Map(), ok: true };
        const res = await invokeSystemOneWithSplitRetry(invokeSystemOne, {
            apiKey: auth.apiKey || '',
            endpoint: auth.endpoint,
            model: auth.model,
            state: built.state,
            questions: built.questions,
            signal: signal || options.signal,
            timeoutMs: Math.min(45000, Number(options.jevTimeoutMs) || 30000),
            jevSplitDepth: options.jevSplitDepth,
        });
        if (!res?.ok || !res.answers) return { scores: new Map(), ok: false, splitRetries: res?.splitRetries };
        const scores = pipe.pickScores(res.answers, built.items, auth.minConfidence);
        return { scores, ok: true, splitRetries: res?.splitRetries };
    }

    let splitRetries = 0;
    if (concurrency >= 2 && chunks.length > 1) {
        const results = await jevPerf.mapChunksLimited(chunks, runChunk, 2);
        for (const r of results) {
            if (!r) continue;
            splitRetries += Number(r.splitRetries) || 0;
            if (r.ok) consecutiveOk += 1;
            else {
                lastFailed = true;
                consecutiveOk = 0;
            }
            for (const [id, score] of (r.scores || new Map()).entries()) out.set(id, score);
        }
    } else {
        // Sequential with adaptive size for subsequent slices when early failure.
        let i = 0;
        while (i < candidates.length) {
            if (signal?.aborted || options.signal?.aborted) break;
            const size = jevPerf.resolveScoreBatchSize({ consecutiveOk, lastFailed }, options);
            const chunk = candidates.slice(i, i + size);
            i += size;
            const r = await runChunk(chunk);
            splitRetries += Number(r.splitRetries) || 0;
            if (r.ok) {
                consecutiveOk += 1;
                lastFailed = false;
            } else {
                lastFailed = true;
                consecutiveOk = 0;
            }
            for (const [id, score] of (r.scores || new Map()).entries()) out.set(id, score);
        }
    }

    if (typeof telemetry?.record === 'function') {
        telemetry.record({
            wedge: wedgeId,
            kind: 'score',
            candidates: candidates.length,
            chunks: chunks.length,
            decided: out.size,
            undecided: Math.max(0, candidates.length - out.size),
            splitRetries,
            ms: Date.now() - t0,
            batchSize,
            concurrency,
        });
    }
    return out;
}

async function runPreMtSoftHold(candidates, options = {}, { onLog } = {}) {
    const decided = await runAcceptRevertGate(candidates, options, {
        task: 'pre_mt_soft_hold',
        wedge: 'pre_mt_soft_hold',
        buildRequest: (chunk) => pipe.buildPreMtHoldRequest(chunk),
        partition: pipe.partitionPreMtHold,
        onLog,
        logLabel: 'Laya 译前hold',
        minCandidates: 2,
    });
    // accept = hold, reject = allow_mt
    return {
        hold: decided.accept || [],
        allow: decided.reject || [],
        undecided: decided.undecided || [],
        decided: decided.decided || 0,
        skipped: !!decided.skipped,
        reason: decided.reason,
    };
}

async function runFilmBriefTrust(payload, options = {}) {
    if (!jevPerf.shouldRunLayaWedge(options, 'film_brief_trust')) {
        return { trustHeuristic: null, skipped: true, reason: 'wedge_profile_skip' };
    }
    const auth = await prepareJevDecideReady(options);
    if (!auth.ok) return { trustHeuristic: null, skipped: true, reason: auth.reason };
    const built = pipe.buildFilmBriefTrustRequest(payload);
    const decided = await decideChoiceChunks({
        auth,
        items: built.items,
        buildRequest: () => built,
        partition: (answers, chunk, minConfidence) => (
            pipe.partitionFilmBriefTrust(answers, chunk, minConfidence)
        ),
        signal: options.signal,
        timeoutMs: 20000,
        wedge: 'film_brief_trust',
        options,
        telemetry: telemetryFromOptions(options),
    });
    if (decided.accept?.length) return { trustHeuristic: true, skipped: false };
    if (decided.reject?.length) return { trustHeuristic: false, skipped: false };
    return { trustHeuristic: null, skipped: false, reason: 'undecided' };
}

/**
 * Soft-AV 好舒服×気持ち* underfill: hard-expand sync + Laya Choice soft-band.
 * @returns {{ cues, changed, decided, skipped?, hardExpand?, expand?, keep?, blank? }}
 */
async function runKimochiUnderfillGate(zhCues, jaCues = [], options = {}, { onLog } = {}) {
    const collected = pipe.collectKimochiUnderfillCandidates(zhCues, jaCues, options);
    let hardExpand = collected.hardExpand || [];
    let soft = collected.soft || [];
    const empty = {
        cues: Array.isArray(zhCues) ? zhCues : [],
        changed: 0,
        decided: 0,
        skipped: true,
        hardExpand,
        expand: [],
        keep: [],
        blank: [],
        undecided: soft,
    };
    if (!hardExpand.length && !soft.length) return empty;

    if (!jevPerf.shouldRunLayaWedge(options, 'kimochi_underfill')) {
        // Still apply hard-expand; soft stays undecided (keep stub).
        const applied = pipe.applyKimochiUnderfillDecisions(zhCues, {
            hardExpand,
            expand: [],
            blank: [],
        }, { blankText: options.blankText != null ? options.blankText : '…' });
        return {
            cues: applied.cues,
            changed: applied.changed,
            decided: hardExpand.length,
            skipped: true,
            reason: 'wedge_profile_skip',
            hardExpand,
            expand: [],
            keep: [],
            blank: [],
            undecided: soft,
        };
    }

    let expand = [];
    let keep = [];
    let blank = [];
    let undecided = soft;
    let decided = 0;
    let skipped = !soft.length;

    if (soft.length) {
        const auth = await prepareJevDecideReady(options, { onLog });
        if (!auth.ok) {
            skipped = true;
            undecided = soft;
        } else {
            const part = await decideChoiceChunks({
                auth,
                items: soft,
                buildRequest: (chunk) => pipe.buildKimochiUnderfillRequest(chunk),
                partition: (answers, chunk, minConfidence) => (
                    pipe.partitionKimochiUnderfill(answers, chunk, minConfidence)
                ),
                signal: options.signal,
                timeoutMs: options.jevTimeoutMs || 30000,
                wedge: 'kimochi_underfill',
                options,
                telemetry: telemetryFromOptions(options),
            });
            expand = part.expand || part.accept || [];
            keep = part.keep || part.reject || [];
            blank = part.blank || [];
            undecided = part.undecided || [];
            decided = Number(part.decided) || 0;
            skipped = false;
            if (decided && onLog) {
                onLog(
                    `Laya 気持ち欠译：扩 ${expand.length} / 留 ${keep.length} / 空白重试 ${blank.length}`,
                );
            }
        }
    }

    const applied = pipe.applyKimochiUnderfillDecisions(zhCues, {
        hardExpand,
        expand,
        blank,
    }, { blankText: options.blankText != null ? options.blankText : '…' });

    return {
        cues: applied.cues,
        changed: applied.changed,
        decided: decided + hardExpand.length,
        skipped,
        hardExpand,
        expand,
        keep,
        blank,
        undecided,
    };
}

module.exports = {
    runAcceptRevertGate,
    runKeepSwapGate,
    runSemanticApplyGate,
    runQcActionGate,
    runEditorConflictGate,
    runAsrPathTriageGate,
    runTimingSplitMergeGate,
    runScoreRank,
    runPreMtSoftHold,
    runFilmBriefTrust,
    runKimochiUnderfillGate,
    pipe,
};
