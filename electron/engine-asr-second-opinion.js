/**
 * Post-ASR second opinion on low-confidence windows (same-model re-decode,
 * or a safer sibling for fragile CT2). Nested inside engine batch:
 * allowDuringBatch + skip compute lock. Range jobs keep ASR weights loaded;
 * VRAM is released once after the burst.
 */
const path = require('path');
const fs = require('fs');
const core = require('../src/js/asr-second-opinion-core');
const { asString, asPlainObject } = require('./ipc-validate');

function buildSecondOpinionRangeOptions(options, sibling) {
    const asr = String(sibling || '').trim().toLowerCase();
    const extra = {};
    if (asr.includes('sensevoice')) {
        extra.engineVadModel = 'fsmn-vad';
    }
    return {
        ...options,
        engineAsrModel: sibling,
        ...extra,
        task: 'transcribe',
        smartTranslate: false,
        releaseGpuAfter: false,
    };
}

function loadSubtitleCues(subPath) {
    const filePath = asString(subPath, 4096).trim();
    if (!filePath || !fs.existsSync(filePath)) return [];
    try {
        const { parseSubtitle } = require('./subtitle-format');
        const raw = fs.readFileSync(filePath, 'utf8');
        const ext = path.extname(filePath).replace(/^\./, '').toLowerCase() || 'srt';
        const parsed = parseSubtitle(raw, ext);
        return (parsed.cues || []).map((c, i) => ({
            index: i,
            startMs: Number(c.startMs) || 0,
            endMs: Number(c.endMs) || 0,
            text: String(c.text || '').trim(),
        })).filter((c) => c.text);
    } catch (_) {
        return [];
    }
}

function loadLowConfidenceIndexes(subPath, cues) {
    try {
        const { readSubtitleMeta } = require('./subtitle-meta');
        const metaCore = require('../src/js/subtitle-meta-core');
        const read = readSubtitleMeta(subPath);
        if (!read?.ok || !read.meta) {
            return { lowIndexes: [], annotations: [] };
        }
        const anns = metaCore.mergeConfidenceAnnotations(cues, read.meta, {});
        const lowIndexes = anns.map((a, i) => (a?.low ? i : -1)).filter((i) => i >= 0);
        return { lowIndexes, annotations: anns };
    } catch (_) {
        return { lowIndexes: [], annotations: [] };
    }
}

function writeSubtitleCues(subPath, cues) {
    const filePath = asString(subPath, 4096).trim();
    if (!filePath) return { ok: false, error: 'no_path' };
    try {
        const { writeSubtitleDocument } = require('./extensions-bridge');
        const { parseSubtitle } = require('./subtitle-format');
        const raw = fs.readFileSync(filePath, 'utf8');
        const ext = path.extname(filePath).replace(/^\./, '').toLowerCase() || 'srt';
        const doc = parseSubtitle(raw, ext);
        const written = writeSubtitleDocument(filePath, {
            cues: (cues || []).map((c) => ({
                startMs: c.startMs,
                endMs: c.endMs,
                text: c.text,
            })),
            format: doc.format || ext,
            header: doc.header,
            backupMode: 'off',
        });
        return { ok: !!written?.ok, error: written?.error, path: filePath };
    } catch (err) {
        return { ok: false, error: err.message || String(err) };
    }
}

/**
 * @param {{
 *   mediaPath: string,
 *   subtitlePath: string,
 *   primaryAsr?: string,
 *   options?: object,
 *   onProgress?: Function,
 *   onLog?: Function,
 * }} input
 */
async function runAsrSecondOpinionPass(input = {}) {
    const options = asPlainObject(input.options);
    const mediaPath = asString(input.mediaPath, 4096).trim();
    const subtitlePath = asString(input.subtitlePath || input.sourceSubtitlePath, 4096).trim();
    const primaryAsr = asString(
        input.primaryAsr || options.engineAsrModel || '',
        128,
    ).trim();

    if (!core.shouldRunAsrSecondOpinion({
        ...options,
        primaryAsr,
        contentProfile: options.contentProfile || options.senseProfile || input.contentProfile,
        asrSecondOpinion: options.asrSecondOpinion ?? input.asrSecondOpinion,
    })) {
        return { ok: true, skipped: true, reason: 'disabled_or_auto_skip' };
    }
    const gapOnly = false;
    if (!mediaPath || !fs.existsSync(mediaPath)) {
        return { ok: true, skipped: true, reason: 'no_media' };
    }
    if (!subtitlePath || !fs.existsSync(subtitlePath)) {
        return { ok: true, skipped: true, reason: 'no_subtitle' };
    }

    const cues = loadSubtitleCues(subtitlePath);
    if (cues.length < 4) {
        return { ok: true, skipped: true, reason: 'few_cues' };
    }
    const { lowIndexes, annotations } = loadLowConfidenceIndexes(subtitlePath, cues);
    const smartCore = (() => {
        try { return require('../src/js/subtitle-qc-smart-core'); } catch { return null; }
    })();
    const rangePolicy = require('./engine-range-asr-policy');
    const contentProfile = options.contentProfile || options.senseProfile || input.contentProfile;
    const mediaDurationMs = await resolveMediaDurationMs(mediaPath, cues, options, input);
    let bandByIndex = options.bandByIndex || options.cueRiskBands || null;
    if (!bandByIndex) {
        try {
            const { readSubtitleMeta } = require('./subtitle-meta');
            const read = readSubtitleMeta(subtitlePath);
            bandByIndex = read?.meta?.cueRiskBands || read?.meta?.bandByIndex || null;
        } catch { /* optional */ }
    }
    const planned = core.planAsrSecondOpinion(cues, lowIndexes, {
        maxRanges: Number(options.asrSecondOpinionMaxRanges) || core.DEFAULT_MAX_RANGES,
        minLowCues: Number(options.asrSecondOpinionMinLow) || core.DEFAULT_MIN_LOW_CUES,
        minRangeMs: Number(options.asrSecondOpinionMinRangeMs) || core.DEFAULT_MIN_RANGE_MS,
        strictThreshold: Number(options.asrSecondOpinionStrictThreshold)
            || core.DEFAULT_STRICT_LOW_THRESHOLD,
        minGapMs: Number(options.asrSecondOpinionMinGapMs) || undefined,
        mediaDurationMs,
        contentProfile,
        primaryAsr,
        includeTimelineGaps: options.asrSecondOpinionIncludeGaps,
        gapOnly,
        annotations,
        bandByIndex,
        cueRiskBands: bandByIndex,
        buildRanges: smartCore?.buildQcRetranscribeRanges
            ? (list, indexes, opts) => smartCore.buildQcRetranscribeRanges(list, indexes, opts)
            : undefined,
    });
    if (!planned.ok) {
        return {
            ok: true,
            skipped: true,
            reason: planned.reason,
            lowConfidenceCueCount: lowIndexes.length,
            riskyLowCueCount: (planned.lowIndexes || []).length,
            hallucCueCount: (planned.hallucIndexes || []).length,
            gapWindowCount: planned.gapWindowCount || 0,
            skippedRanges: planned.skippedRanges || [],
        };
    }
    const onLogEarly = typeof input.onLog === 'function' ? input.onLog : null;
    const stats = planned.planStats || {};
    onLogEarly?.(
        `ASR 二次听写：低置信 ${stats.riskyLowCueCount ?? (planned.lowIndexes || []).length}`
        + ` · 幻觉 ${(stats.hallucCueCount ?? (planned.hallucIndexes || []).length) || 0}`
        + ` · 空洞 ${stats.gapWindowCount ?? planned.gapWindowCount ?? 0}`
        + ` · 实跑 ${planned.ranges.length}`,
    );
    if ((planned.skippedRanges || []).length) {
        const n = planned.skippedRanges.length;
        const reasons = [...new Set(planned.skippedRanges.map((r) => r.skipReason).filter(Boolean))];
        onLogEarly?.(
            `ASR 二次听写：跳过 ${n} 个过短/空窗${reasons.length ? `（${reasons.join(',')}）` : ''}`,
        );
    }

    let installedIds = null;
    try {
        const { listInstalledAsrIds } = require('./env-check');
        const installRoot = asString(options.engineInstallPath || '', 4096).trim();
        if (installRoot) installedIds = listInstalledAsrIds(installRoot);
    } catch (_) {
        installedIds = null;
    }
    const opinionModels = core.listSecondOpinionAsrModels(primaryAsr, {
        candidates: rangePolicy.buildBatchAsrCandidates(primaryAsr),
        installedIds,
        gapFill: gapOnly,
        reusePrimary: false,
        asrSecondOpinionModel: options.asrSecondOpinionModel,
    }).filter((id) => String(id || '').trim().toLowerCase()
        !== String(primaryAsr || '').trim().toLowerCase());
    if (!opinionModels.length) {
        return { ok: true, skipped: true, reason: 'no_sibling_model' };
    }

    const onProgress = typeof input.onProgress === 'function' ? input.onProgress : null;
    const onLog = typeof input.onLog === 'function' ? input.onLog : null;
    const {
        transcribeRangeWithEngine,
        ensureEngineRunning,
    } = require('./engine-bridge');
    const metaCore = require('../src/js/subtitle-meta-core');
    const { mergeRangeAsrConfidenceMeta } = require('./asr-confidence-seed');

    // Fragile CT2 (anime/kotoba) still prefers a safer sibling. Other backends
    // re-decode with the primary still loaded; respawn if the engine child died.

    let siblingIdx = 0;
    const soModelOpts = {
        installedIds,
        gapFill: gapOnly,
        reusePrimary: false,
        asrSecondOpinionModel: options.asrSecondOpinionModel,
    };
    // Auto: lock to first ranked sibling for the whole job (gap windows keep that pick too
    // when user pinned; only auto may still re-rank gaps via pickSecondOpinionAsrModelForRange).
    const pinnedSo = typeof core.resolvePinnedSecondOpinionModel === 'function'
        ? core.resolvePinnedSecondOpinionModel(primaryAsr, options.asrSecondOpinionModel, soModelOpts)
        : '';
    let sibling = pinnedSo
        || core.pickSecondOpinionAsrModelForRange(
            planned.ranges[0],
            primaryAsr,
            opinionModels,
            soModelOpts,
        )
        || opinionModels[siblingIdx];
    // Hard rule: never same-model second opinion.
    if (String(sibling || '').toLowerCase() === String(primaryAsr || '').toLowerCase()) {
        sibling = '';
    }
    if (!sibling) {
        return { ok: true, skipped: true, reason: 'no_sibling_model' };
    }
    if (pinnedSo) {
        opinionModels.length = 0;
        opinionModels.push(sibling);
    }
    onLogEarly?.(
        gapOnly
            ? `ASR 对白空洞补听：${sibling}（Galgame 漏句窗，不依赖二次听写开关）`
            : (pinnedSo
                ? `ASR 二次听写：指定模型 ${sibling}（不回退）`
                : `ASR 二次听写：兄弟模型 ${sibling}`),
    );
    try {
        const ensure = await ensureEngineRunning({
            ...options,
            forceRestart: false,
        });
        if (!ensure?.ok) {
            const again = await ensureEngineRunning({
                ...options,
                forceRestart: true,
            });
            if (again?.ok) {
                onLog?.('ASR 二次听写：引擎已重新拉起');
            }
        }
    } catch (_) { /* best-effort */ }

    let working = cues.map((c) => ({ ...c }));
    let replacedWindows = 0;
    let attempted = 0;
    let engineRestarts = 0;
    /** @type {{ startMs: number, endMs: number }[]} */
    const acceptedRanges = [];

    const isEngineDownish = (res) => {
        const code = String(res?.code || '');
        const err = String(res?.error || '');
        return code === 'compute_busy'
            || /引擎未响应|连接被拒绝|ECONNREFUSED|fetch failed|引擎未运行|健康检查|进程退出/i.test(err);
    };

    // Settings pick (or auto top-1) is sticky — never fall back to another sibling mid-job.
    const advanceSibling = (_reason) => false;

    // Optional Laya path triage: skip redecode when primary already looks good enough.
    let ranges = planned.ranges.slice();
    try {
        const { runAsrPathTriageGate } = require('./jev-laya-pipelines');
        const cand = ranges.slice(0, 16).map((range, ri) => {
            const primarySlice = (cues || []).filter((c) => {
                const sm = Number(c?.startMs);
                const em = Number(c?.endMs);
                return Number.isFinite(sm) && Number.isFinite(em)
                    && sm >= range.startMs - 20 && em <= range.endMs + 20;
            });
            const primary = primarySlice.map((c) => String(c?.text || '').trim()).filter(Boolean).join('\n');
            return {
                id: `a${ri}`,
                index: ri,
                primary,
                startMs: range.startMs,
                endMs: range.endMs,
                range,
                signals: range.reason || range.kind || '',
            };
        }).filter((c) => c.primary);
        // Path triage only helps when some windows might still be "good enough".
        // Hallucination / low_confidence ranges are already priority-picked — Laya
        // almost always votes redecode (0 skips), so skip the round-trip.
        const allPriorityFlagged = cand.length > 0 && cand.every((c) => (
            /halluc|low_conf|gap|dialogue/i.test(String(c.signals || ''))
        ));
        if (cand.length >= 2 && !allPriorityFlagged) {
            const triage = await runAsrPathTriageGate(cand, options, { onLog });
            if (!triage.skipped && (triage.decided || 0) > 0) {
                const skipIdx = new Set((triage.accept || []).map((x) => Number(x.index)));
                if (skipIdx.size) {
                    const before = ranges.length;
                    ranges = ranges.filter((_, ri) => !skipIdx.has(ri));
                    if (before !== ranges.length) {
                        onLog?.(
                            `ASR 二次听写：Laya 路径分流跳过 ${before - ranges.length} 段重解码`,
                        );
                    }
                }
            }
        } else if (allPriorityFlagged && cand.length >= 2) {
            onLog?.(
                `ASR 二次听写：跳过 Laya 路径分流（${cand.length} 段均为优先坏窗）`,
            );
        }
    } catch { /* soft */ }

    for (let i = 0; i < ranges.length; i += 1) {
        const range = ranges[i];
        attempted += 1;
        if (pinnedSo) {
            sibling = pinnedSo;
        } else {
            sibling = core.pickSecondOpinionAsrModelForRange(
                range,
                primaryAsr,
                opinionModels,
                soModelOpts,
            ) || sibling;
        }
        if (String(sibling || '').toLowerCase() === String(primaryAsr || '').toLowerCase()) {
            continue;
        }
        const kindLabel = range?.source === 'dialogue_gap'
            ? '对白空洞'
            : (range?.source === 'gap' || range?.kind === 'gap'
                ? '空洞'
                : (range?.source === 'hallucination' || range?.kind === 'hallucination' ? '幻觉' : '低置信'));
        onProgress?.({
            stage: 'asr-second-opinion',
            detail: `ASR二次听写(${kindLabel}) ${i + 1}/${planned.ranges.length}（${sibling}）`,
            range: i + 1,
            totalRanges: planned.ranges.length,
        });
        try {
            const primarySlice = working.filter(
                (c) => Number(c.startMs) < range.endMs && Number(c.endMs) > range.startMs,
            );
            // One sibling only — avoid SenseVoice empty → tiny → turbo on micro clips.
            const rangeOpts = buildSecondOpinionRangeOptions(options, sibling);
            const res = await transcribeRangeWithEngine({
                mediaPath,
                startMs: range.startMs,
                endMs: range.endMs,
                padMs: 350,
                subtitlePath,
                asrModel: sibling,
                asrCandidates: [sibling],
                allowDuringBatch: true,
                _skipComputeLock: true,
                options: rangeOpts,
            }, {
                allowDuringBatch: true,
                _skipComputeLock: true,
                options: rangeOpts,
                onProgress: (info) => onProgress?.({
                    stage: 'asr-second-opinion',
                    detail: info?.detail || info?.message || `二次听写 ${i + 1}/${planned.ranges.length}`,
                }),
            });

            if (!res?.ok && isEngineDownish(res) && engineRestarts < 2) {
                engineRestarts += 1;
                try {
                    const again = await ensureEngineRunning({
                        ...options,
                        forceRestart: true,
                    });
                    if (again?.ok) {
                        onLog?.(`ASR 二次听写：引擎崩溃后已重启（第 ${engineRestarts} 次）`);
                    }
                } catch (_) { /* ignore */ }
                advanceSibling('引擎异常');
                i -= 1;
                attempted -= 1;
                continue;
            }

            if (!res?.ok || !Array.isArray(res.cues) || !res.cues.length) {
                continue;
            }
            const winner = core.chooseSecondOpinionWinner(primarySlice, res.cues);
            let useOpinion = !!winner.useOpinion;
            let winnerCues = winner.cues;
            if (!useOpinion && core.isAmbiguousSecondOpinionKeep?.(winner, primarySlice, res.cues)) {
                try {
                    const { prepareJevDecideReady, decideChoiceChunks } = require('./jev-decide');
                    const auth = await prepareJevDecideReady(options);
                    if (auth.ok) {
                        const primaryText = primarySlice.map((c) => String(c?.text || '').trim()).filter(Boolean).join('\n');
                        const opinionText = res.cues.map((c) => String(c?.text || '').trim()).filter(Boolean).join('\n');
                        const built = core.buildSecondOpinionJevRequest([{
                            id: `r${i}`,
                            primaryText,
                            opinionText,
                            startMs: range.startMs,
                            endMs: range.endMs,
                        }]);
                        if (built.items?.length) {
                            const decided = await decideChoiceChunks({
                                auth,
                                items: built.items,
                                buildRequest: () => built,
                                partition: (answers, chunk, minConfidence) => {
                                    const part = core.partitionSecondOpinionJevAnswers(
                                        answers,
                                        chunk,
                                        minConfidence,
                                    );
                                    return {
                                        accept: part.useOpinion,
                                        reject: part.keepPrimary,
                                        undecided: part.undecided,
                                        decided: part.decided,
                                    };
                                },
                                signal: options.signal,
                                timeoutMs: 25000,
                            });
                            if (decided.accept?.length) {
                                useOpinion = true;
                                winnerCues = res.cues;
                                onLog?.(`ASR 二次听写：Laya 选用二票（窗 ${i + 1}）`);
                            } else if (decided.reject?.length) {
                                onLog?.(`ASR 二次听写：Laya 保留主票（窗 ${i + 1}）`);
                            }
                        }
                    }
                } catch (_) { /* soft-fail → heuristic keep */ }
            }
            if (!useOpinion) continue;
            const replacedDoc = metaCore.replaceCuesInTimeRange(
                working,
                range.startMs,
                range.endMs,
                winnerCues,
            );
            working = replacedDoc.cues.map((c, idx) => ({
                index: idx,
                startMs: c.startMs,
                endMs: c.endMs,
                text: c.text,
            }));
            replacedWindows += 1;
            acceptedRanges.push({ startMs: range.startMs, endMs: range.endMs });
            try {
                mergeRangeAsrConfidenceMeta(subtitlePath, res.cues, {
                    startMs: range.startMs,
                    endMs: range.endMs,
                    allowHeuristic: true,
                });
            } catch (_) { /* ignore */ }
        } catch (err) {
            onLog?.(`ASR 二次听写窗 ${i + 1} 跳过: ${err?.message || err}`);
            if (engineRestarts < 2) {
                engineRestarts += 1;
                try {
                    await ensureEngineRunning({ ...options, forceRestart: true });
                } catch (_) { /* ignore */ }
                advanceSibling('异常');
            }
        }
    }

    if (attempted > 0) {
        try {
            const { releaseGpuAfterQcRetranscribeBurst } = require('./engine-qc-retranscribe-options');
            await releaseGpuAfterQcRetranscribeBurst(options);
            onLog?.('ASR 二次听写：窗间保持显存，现已释放');
        } catch (_) { /* llama afterAsr / next item will also try */ }
    }

    if (!replacedWindows) {
        return {
            ok: true,
            skipped: false,
            replacedWindows: 0,
            attempted,
            sibling,
            siblingsTried: opinionModels.slice(0, siblingIdx + 1),
            lowConfidenceCueCount: lowIndexes.length,
            riskyLowCueCount: (planned.lowIndexes || []).length,
            hallucCueCount: (planned.hallucIndexes || []).length,
            gapWindowCount: planned.gapWindowCount || 0,
            planRanges: planned.ranges.length,
            skippedRanges: planned.skippedRanges || [],
        };
    }

    const written = writeSubtitleCues(subtitlePath, working);
    let targetBlanked = 0;
    const targetPath = asString(
        input.targetSubtitlePath || options.targetSubtitlePath || '',
        4096,
    ).trim();
    if (
        written.ok
        && targetPath
        && targetPath !== subtitlePath
        && fs.existsSync(targetPath)
        && acceptedRanges.length
    ) {
        try {
            const targetCues = loadSubtitleCues(targetPath);
            // loadSubtitleCues drops empty — re-read full list for blanking
            const { parseSubtitle } = require('./subtitle-format');
            const raw = fs.readFileSync(targetPath, 'utf8');
            const ext = path.extname(targetPath).replace(/^\./, '').toLowerCase() || 'srt';
            const doc = parseSubtitle(raw, ext);
            const full = (doc.cues || []).map((c, i) => ({
                index: i,
                startMs: Number(c.startMs) || 0,
                endMs: Number(c.endMs) || 0,
                text: String(c.text || '').trim(),
            }));
            const blanked = core.blankTargetCuesForRanges(full.length ? full : targetCues, acceptedRanges);
            if (blanked.blankedCount > 0) {
                const tw = writeSubtitleCues(targetPath, blanked.cues);
                if (tw.ok) {
                    targetBlanked = blanked.blankedCount;
                    onLog?.(
                        `ASR 二次听写：译文档对齐清空 ${targetBlanked} 条为「${blanked.placeholder}」→ ${path.basename(targetPath)}`,
                    );
                }
            }
        } catch (err) {
            onLog?.(`ASR 二次听写：译文档对齐跳过: ${err?.message || err}`);
        }
    }

    onLog?.(`ASR 二次听写：采纳 ${replacedWindows}/${attempted} 窗（${sibling}）`);
    return {
        ok: !!written.ok,
        skipped: false,
        replacedWindows,
        attempted,
        sibling,
        siblingsTried: opinionModels.slice(0, siblingIdx + 1),
        lowConfidenceCueCount: lowIndexes.length,
        riskyLowCueCount: (planned.lowIndexes || []).length,
        hallucCueCount: (planned.hallucIndexes || []).length,
        gapWindowCount: planned.gapWindowCount || 0,
        planRanges: planned.ranges.length,
        skippedRanges: planned.skippedRanges || [],
        targetBlanked,
        path: subtitlePath,
        error: written.error,
    };
}

async function resolveMediaDurationMs(mediaPath, cues, options = {}, input = {}) {
    const explicit = Number(options.mediaDurationMs || input.mediaDurationMs);
    if (Number.isFinite(explicit) && explicit > 0) return Math.round(explicit);
    const fromCues = (Array.isArray(cues) ? cues : []).reduce(
        (max, c) => Math.max(max, Number(c?.endMs) || 0),
        0,
    );
    try {
        const { probeVideo } = require('./ffmpeg-bridge');
        const probed = await Promise.race([
            probeVideo(mediaPath, options.ffprobePath),
            new Promise((resolve) => setTimeout(() => resolve({ ok: false }), 4000)),
        ]);
        const sec = Number(probed?.duration) || 0;
        if (probed?.ok && sec > 0) {
            return Math.max(fromCues, Math.round(sec * 1000));
        }
    } catch (_) { /* cue fallback */ }
    return fromCues;
}

module.exports = {
    runAsrSecondOpinionPass,
    loadSubtitleCues,
    loadLowConfidenceIndexes,
    resolveMediaDurationMs,
    buildSecondOpinionRangeOptions,
};
