/**
 * Run polish / QC / 简繁 / preset for one batch item before emitting phase=done.
 * Keeps the next file from starting until this item's post-task chain finishes.
 */
const fs = require('fs');
const path = require('path');
const { remapBridgeProgress } = require('./engine-job-progress');
const itemPaths = require('../src/js/item-posttask-paths-core');
const postTaskProgress = require('../src/js/per-item-qc-pipeline-core');
const { isPostTaskStopRequested, cancelledPostTaskResult } = require('./engine-batch-item');

function normalizeQcFixMode(raw) {
    return postTaskProgress.normalizeQcFixMode(raw);
}

function isTranslateLikeTask(task) {
    const t = String(task || '').trim().toLowerCase();
    return t === 'translate' || t === 'dual' || t === 'translate_mt';
}

function normalizeChineseVariant(raw) {
    const allowed = new Set(['simplified', 'traditional', 'traditional-tw', 'traditional-hk']);
    const v = String(raw || 'simplified').trim().toLowerCase();
    return allowed.has(v) ? v : 'simplified';
}

function emitProgress(onProgress, engineTask, patch = {}) {
    if (typeof onProgress !== 'function') return;
    // patch.percent is stage-local 0–100; remap into job-wide bands.
    const remapped = remapBridgeProgress(engineTask, {
        stage: patch.stage,
        percent: patch.percent,
    });
    onProgress({
        ...patch,
        stage: remapped.stage || patch.stage,
        percent: remapped.percent,
        itemStage: patch.itemStage || remapped.stage || patch.stage,
        itemProgress: remapped.percent,
        itemDetail: patch.detail || patch.itemDetail || '',
        phase: 'running',
    });
}

function buildItemRecord(outPaths = {}, mediaPath = '') {
    return {
        path: mediaPath,
        subtitlePath: outPaths.subtitlePath || '',
        sourceSubtitlePath: outPaths.sourceSubtitlePath || '',
        targetSubtitlePath: outPaths.targetSubtitlePath || '',
        bilingualSubtitlePath: outPaths.bilingualSubtitlePath || '',
        timingAudioPath: String(outPaths.timingAudioPath || '').trim(),
    };
}

async function runSpacePunctPass(paths, { onLog } = {}) {
    const { applySubtitlePostprocess } = require('./extensions-bridge');
    for (const subPath of paths) {
        try {
            const res = applySubtitlePostprocess(subPath, {
                spaceAfterChinesePunctuation: true,
                backupMode: 'off',
            });
            if (res?.ok && res.written) {
                onLog?.(`后处理 ${path.basename(subPath)} · ${res.summary || '句读后空格'}`);
            }
        } catch (err) {
            onLog?.(`后处理跳过 ${path.basename(subPath)}：${err.message || err}`);
        }
    }
}

function createSubtitleDocCache() {
    const cache = new Map();
    const { readSubtitleDocument } = require('./extensions-bridge');
    return {
        read(subPath) {
            const p = String(subPath || '').trim();
            if (!p) return { ok: false };
            if (cache.has(p)) return cache.get(p);
            const doc = readSubtitleDocument(p);
            cache.set(p, doc);
            return doc;
        },
        invalidate(subPath) {
            cache.delete(String(subPath || '').trim());
        },
        invalidateAll() {
            cache.clear();
        },
    };
}

function resolvePostBatchQcScanOptions(options = {}) {
    let qc;
    try {
        qc = require('../src/js/subtitle-qc-core');
    } catch {
        return { checkFluency: true, gapMs: 1, ...options };
    }
    return typeof qc.defaultPostBatchQcScanOptions === 'function'
        ? qc.defaultPostBatchQcScanOptions(options)
        : { checkFluency: true, gapMs: 1, ...options };
}

function scanDocIssueCount(doc, options = {}) {
    if (!doc?.ok || !Array.isArray(doc.cues)) return 0;
    let qc;
    try {
        qc = require('../src/js/subtitle-qc-core');
    } catch {
        return 0;
    }
    const { summary } = qc.scanCueIssues(doc.cues, resolvePostBatchQcScanOptions(options));
    return Number(summary?.total) || 0;
}

async function scanPathIssueCount(subPath, docCache = null, options = {}) {
    if (!subPath) return 0;
    try {
        const doc = docCache
            ? docCache.read(subPath)
            : require('./extensions-bridge').readSubtitleDocument(subPath);
        return scanDocIssueCount(doc, options);
    } catch {
        return 0;
    }
}

/** Task-list QC count uses the primary editable track (same file as subtitle editor). */
async function scanItemPrimaryQcIssueCount(item, docCache = null, options = {}) {
    const primary = itemPaths.pickSubtitlePath(item);
    if (!primary) return 0;
    return scanPathIssueCount(primary, docCache, options);
}

async function runBasicQcFix(subPath, ctx = {}) {
    const filePath = String(subPath || '').trim();
    if (!filePath) return { ok: false, error: 'missing_path' };

    const pairPath = String(ctx.pairPath || '').trim();
    if (pairPath && path.resolve(pairPath) !== path.resolve(filePath)) {
        try {
            const keep = require('./transcript-keep');
            const { rematerializeSubtitlePairFiles } = require('./mt-pair-rematerialize');
            const { readSubtitleDocument } = require('./extensions-bridge');
            const doc = readSubtitleDocument(filePath);
            const pairDoc = readSubtitleDocument(pairPath);
            if (
                doc?.ok
                && pairDoc?.ok
                && keep.cuesHaveBrokenTimeline(doc.cues)
                && !keep.cuesHaveBrokenTimeline(pairDoc.cues)
            ) {
                const rem = rematerializeSubtitlePairFiles(filePath, pairPath, {
                    force: true,
                    preferPositional: true,
                    backupMode: 'off',
                });
                if (rem?.written) {
                    ctx.onLog?.(`QC 一键修复前已按原文重铺时间轴：${path.basename(filePath)}`);
                }
            }
        } catch { /* optional */ }
    }

    const { applySubtitlePostprocess } = require('./extensions-bridge');
    return applySubtitlePostprocess(filePath, {
        cpsSplit: true,
        fixOverlap: true,
        fixCpsByExtend: true,
        enforceMinDur: true,
        enforceMaxDur: true,
        fixInvalid: true,
        // Guard MFYD-185 unpack on collapsed tracks (default in subtitle-qc-core).
        skipBrokenTimelineTimingFix: true,
        compressRepetition: true,
        removeNoise: true,
        removeHallucinations: true,
        removeDuplicates: true,
        maxCps: 18,
        maxSec: 10,
        gapMs: 1,
        backupMode: 'off',
    });
}

async function runSilenceSplit(subPath, mediaPath, maxChars, pairPath = '') {
    if (!(maxChars > 0) || !mediaPath) return null;
    const qcSilenceSplit = require('./qc-silence-split');
    const { readSubtitleDocument, writeSubtitleDocument } = require('./extensions-bridge');
    const doc = readSubtitleDocument(subPath);
    if (!doc?.ok || !Array.isArray(doc.cues) || !doc.cues.length) return null;

    const pair = String(pairPath || '').trim();
    if (
        pair
        && path.resolve(pair) !== path.resolve(subPath)
        && typeof qcSilenceSplit.runQcSilenceSplitOnPairedCues === 'function'
    ) {
        const pairDoc = readSubtitleDocument(pair);
        if (pairDoc?.ok && Array.isArray(pairDoc.cues) && pairDoc.cues.length === doc.cues.length) {
            const applied = await qcSilenceSplit.runQcSilenceSplitOnPairedCues(
                doc.cues,
                pairDoc.cues,
                { mediaPath, maxChars, backupMode: 'off' },
            );
            if (applied.stats?.skipped || !(applied.stats?.splitCount > 0)) {
                return {
                    ok: true,
                    written: false,
                    summary: qcSilenceSplit.summarizeQcSilenceSplit(applied.stats),
                };
            }
            const writtenTgt = writeSubtitleDocument(subPath, {
                cues: applied.cues,
                format: doc.format,
                header: doc.header,
                backupMode: 'off',
            });
            if (!writtenTgt.ok) return writtenTgt;
            writeSubtitleDocument(pair, {
                cues: applied.pairCues,
                format: pairDoc.format,
                header: pairDoc.header,
                backupMode: 'off',
            });
            return {
                ok: true,
                written: true,
                summary: qcSilenceSplit.summarizeQcSilenceSplit(applied.stats),
            };
        }
    }

    const applied = await qcSilenceSplit.runQcSilenceSplitOnCues(doc.cues, {
        mediaPath,
        maxChars,
        backupMode: 'off',
    });
    if (applied.stats?.skipped || !(applied.stats?.splitCount > 0)) {
        return { ok: true, written: false, summary: qcSilenceSplit.summarizeQcSilenceSplit(applied.stats) };
    }
    const written = writeSubtitleDocument(subPath, {
        cues: applied.cues,
        format: doc.format,
        header: doc.header,
        backupMode: 'off',
    });
    if (!written.ok) return written;
    return {
        ok: true,
        written: true,
        summary: qcSilenceSplit.summarizeQcSilenceSplit(applied.stats),
    };
}

async function runItemQcAutoFix({
    item,
    paths,
    mediaPath,
    options,
    primaryAsr = '',
    engineTask,
    onProgress,
    onLog,
    event,
    shouldStop = null,
    signal = null,
}) {
    const mode = normalizeQcFixMode(options.postBatchQcFixMode);
    if (options.postBatchQc === false && mode === 'none') {
        return { issueCount: 0, qcFixedMode: '', qcFixedWritten: false, qcFixedSummary: '' };
    }
    if (isPostTaskStopRequested({ shouldStop, signal })) {
        return cancelledPostTaskResult({ issueCount: 0 });
    }

    emitProgress(onProgress, engineTask, {
        stage: 'qc_fix',
        percent: 0,
        detail: 'QC检测中…',
        itemStage: 'qc_fix',
    });

    const docCache = createSubtitleDocCache();
    let issueCount = await scanItemPrimaryQcIssueCount(item, docCache);
    const silenceMax = (() => {
        const maxChars = Number(options.qcSilenceSplitChars);
        return Number.isFinite(maxChars) && maxChars >= 0 ? maxChars : 15;
    })();

    const repairRequested = postTaskProgress.shouldRunQcRepairPass(mode);
    if (!repairRequested) {
        if (issueCount <= 0 && silenceMax > 0) {
            const srcSidecar = String(item.sourceSubtitlePath || '').trim();
            for (const subPath of paths) {
                const pairPath = itemPaths.resolveQcSemanticPairPath(item, subPath) || srcSidecar;
                await runSilenceSplit(subPath, mediaPath, silenceMax, pairPath);
            }
        }
        return { issueCount, qcFixedMode: '', qcFixedWritten: false, qcFixedSummary: '' };
    }

    let smartEntitled = true;
    if (mode === 'smart') {
        try {
            const { requireQcSmartFix } = require('./advanced-bridge');
            smartEntitled = !!requireQcSmartFix().ok;
        } catch {
            smartEntitled = false;
        }
    }
    const repairMode = postTaskProgress.resolveQcRepairMode(mode, {
        smartEntitled,
        perfProfile: options.perfProfile,
    });

    emitProgress(onProgress, engineTask, {
        stage: 'qc_fix',
        percent: 10,
        detail: repairMode === 'smart' ? 'QC 智能修复 (Pro)…' : 'QC 一键修复…',
        itemStage: 'qc_fix',
    });
    if (repairMode === 'smart') {
        onLog?.('QC 智能修复 (Pro)…');
    } else if (mode === 'smart' && postTaskProgress.isSpeedPerfProfile(options.perfProfile)) {
        onLog?.('转写偏好为速度：QC 智能修复已改为一键修复…');
    } else if (mode === 'smart' && !smartEntitled) {
        onLog?.('QC 智能修复需 Pro，已改为一键修复…');
    } else {
        onLog?.('QC 一键修复…');
    }

    let qcFixedWritten = false;
    const summaryParts = [];
    let skipDialogueContentShiftRepair = options.skipDialogueContentShiftRepair === true;

    if (repairMode === 'smart') {
        const { runQcSmartFix } = require('./advanced-bridge');
        const profile = options.contentProfile || options.senseProfile || 'unknown';
        let preset = {};
        try {
            const profileApi = require('../src/js/content-profile-core');
            preset = profileApi.qcPresetForProfile?.(profile) || {};
        } catch { /* ignore */ }
        const { resolveQcRetranscribeEngineContext } = require('./engine-qc-retranscribe-options');
        const qcEngineCtx = resolveQcRetranscribeEngineContext({
            ...options,
            primaryAsr,
            _batchMode: true,
            allowDuringBatch: true,
        });
        const srcSidecar = String(item.sourceSubtitlePath || '').trim();
        for (const subPath of paths) {
            const pairPath = itemPaths.resolveQcSemanticPairPath(item, subPath);
            const sourceForAsr = pairPath || srcSidecar || subPath;
            try {
                const res = await runQcSmartFix({
                    path: subPath,
                    mediaPath,
                    profile,
                    ...preset,
                    engineOptions: qcEngineCtx.options,
                    primaryAsr: qcEngineCtx.primaryAsr,
                    _batchMode: true,
                    allowDuringBatch: true,
                    llmSplit: options.qcSmartLlmSplit !== false,
                    retranscribeConnected: options.qcSmartRetranscribe !== false,
                    smartFix: true,
                    pairPath: pairPath || srcSidecar || undefined,
                    sourcePath: pairPath || srcSidecar || undefined,
                    sourceSubtitlePath: sourceForAsr,
                    subtitlePath: subPath,
                    semanticReview: options.qcSmartSemanticReview !== false && !!pairPath,
                    intensity: options.qcSmartIntensity || preset.intensity || 'light',
                    maxRetranscribeRanges: Number(options.qcSmartMaxRetranscribeRanges) || 8,
                    qcSilenceSplitChars: silenceMax,
                    // Waveform edge-snap / valley split / Laya Score triage
                    waveformTiming: options.waveformTiming !== false && options.qcWaveformTiming !== false,
                    qcWaveformTiming: options.qcWaveformTiming !== false,
                    waveformTimingLaya: options.waveformTimingLaya !== false,
                    waveformEdgeSnap: options.waveformEdgeSnap !== false,
                    waveformValleySplit: options.waveformValleySplit !== false,
                    maxEdgeSnaps: Number(options.maxEdgeSnaps) || 16,
                    maxCandidates: Number(options.maxCandidates || options.waveformMaxCandidates) || 28,
                    waveformMaxCandidates: Number(options.waveformMaxCandidates || options.maxCandidates) || 28,
                    timingAudioPath: options.timingAudioPath
                        || item?.timingAudioPath
                        || '',
                    waveformAudioPath: options.waveformAudioPath
                        || options.timingAudioPath
                        || item?.timingAudioPath
                        || '',
                    outputDir: options.outputDir
                        || (mediaPath ? require('path').dirname(String(mediaPath)) : ''),
                    jevDecisionMode: options.jevDecisionMode,
                    jevDecisionEndpoint: options.jevDecisionEndpoint,
                    jevDecisionMinConfidence: options.jevDecisionMinConfidence,
                    backupMode: 'off',
                    subtitleTargetLang: options.subtitleTargetLang || options.targetLang,
                    targetLang: options.targetLang || options.subtitleTargetLang,
                    targetLanguage: options.targetLanguage,
                    chineseSubtitleVariant: options.chineseSubtitleVariant,
                    translateMode: options.translateMode,
                    shouldStop,
                    signal,
                    isCancelled: () => isPostTaskStopRequested({ shouldStop, signal }),
                    onLog: (line) => onLog?.(line),
                    onProgress: (info) => {
                        emitProgress(onProgress, engineTask, {
                            stage: 'qc_fix',
                            percent: Number(info?.pct) || 50,
                            detail: info?.message || info?.detail || 'QC 智能修复 (Pro)…',
                            itemStage: 'qc_fix',
                        });
                    },
                }, event);
                docCache.invalidate(subPath);
                if (res?.ok === false) {
                    onLog?.(`QC 智能修复失败 ${path.basename(subPath)}：${res.error || res.code || '未知'}，改为一键修复…`);
                    const fallback = await runBasicQcFix(subPath, {
                        pairPath: pairPath || srcSidecar || '',
                        onLog,
                    });
                    docCache.invalidate(subPath);
                    if (fallback?.ok && fallback.written) {
                        qcFixedWritten = true;
                        if (fallback.summary) summaryParts.push(fallback.summary);
                    }
                    if (silenceMax > 0) {
                        await runSilenceSplit(
                            subPath,
                            mediaPath,
                            silenceMax,
                            pairPath || srcSidecar || '',
                        );
                    }
                    docCache.invalidate(subPath);
                } else {
                    if (res?.written) qcFixedWritten = true;
                    const line = res?.summary || (res?.written ? '已写回' : '智能处理无文本变更');
                    onLog?.(`QC 智能修复 ${path.basename(subPath)} · ${line}`);
                    if (line) summaryParts.push(line);
                    // QC 改过原文/条数后禁止整轨「错位回正」，否则易旋转移位成省略号风暴。
                    if (
                        Number(res?.retranscribe?.okCount) > 0
                        || res?.rematerialized
                        || /局部重转写/.test(String(res?.summary || ''))
                    ) {
                        skipDialogueContentShiftRepair = true;
                    }
                }
            } catch (err) {
                onLog?.(`QC 智能修复跳过 ${path.basename(subPath)}：${err.message || err}`);
            }
        }
    } else if (repairMode === 'fix') {
        const srcSidecar = String(item.sourceSubtitlePath || '').trim();
        for (const subPath of paths) {
            try {
                const pairPath = itemPaths.resolveQcSemanticPairPath(item, subPath);
                const res = await runBasicQcFix(subPath, {
                    pairPath: pairPath || srcSidecar || '',
                    onLog,
                });
                docCache.invalidate(subPath);
                if (res?.ok && res.written) {
                    qcFixedWritten = true;
                    onLog?.(`QC 修复 ${path.basename(subPath)} · ${res.summary || '已写回'}`);
                    if (res.summary) summaryParts.push(res.summary);
                }
                if (silenceMax > 0) {
                    await runSilenceSplit(
                        subPath,
                        mediaPath,
                        silenceMax,
                        pairPath || srcSidecar || '',
                    );
                }
                docCache.invalidate(subPath);
            } catch (err) {
                onLog?.(`QC 修复跳过 ${path.basename(subPath)}：${err.message || err}`);
            }
        }
    }

    docCache.invalidateAll();
    issueCount = await scanItemPrimaryQcIssueCount(item, docCache);
    return {
        issueCount,
        qcFixedMode: repairMode,
        qcFixedWritten,
        qcFixedSummary: summaryParts.join('；').slice(0, 200),
        skipDialogueContentShiftRepair,
    };
}

async function runChineseConvert(paths, variant, { engineTask, onProgress, onLog } = {}) {
    if (!variant || variant === 'simplified') return;
    const { applySubtitlePostprocess } = require('./extensions-bridge');
    emitProgress(onProgress, engineTask, {
        stage: 'save',
        percent: 0,
        detail: '简繁转换中…',
        itemStage: 'save',
    });
    for (const subPath of paths) {
        try {
            const res = applySubtitlePostprocess(subPath, {
                chineseSubtitleVariant: variant,
                backupMode: 'off',
            });
            if (res?.ok && res.written) {
                onLog?.(`${path.basename(subPath)} · ${res.chinese?.summary || res.summary || '简繁转换'}`);
            }
        } catch (err) {
            onLog?.(`简繁转换跳过 ${path.basename(subPath)}：${err.message || err}`);
        }
    }
}

function shouldSkipFakeGreetingForMt(options = {}) {
    if (options.skipFakeGreeting === true) return true;
    if (options.smartTranslate === true) return true;
    const mode = String(options.translateMode || '').trim().toLowerCase();
    return mode === 'smart';
}

async function runFinalMtSanitizePass(item, options = {}, { engineTask, onProgress, onLog } = {}) {
    if (options.mtSanitize === false) return { changed: 0 };
    const srcPath = String(item?.sourceSubtitlePath || '').trim();
    if (!srcPath) return { changed: 0 };
    const batchPostprocessPlan = require('./engine-batch-postprocess-plan');
    const uniqueZh = batchPostprocessPlan.collectUniqueZhSubtitlePaths(item, {
        resolve: path.resolve,
        existsSync: (p) => require('fs').existsSync(p),
    });
    if (!uniqueZh.length) return { changed: 0 };

    emitProgress(onProgress, engineTask, {
        stage: 'cleanup',
        percent: 95,
        detail: '后处理：译后清洗…',
        itemStage: 'cleanup',
    });

    const { sanitizeMtSubtitlePair } = require('./extensions-bridge');
    let lightSanitize = {};
    try {
        const modeApi = require('../src/js/settings-options-normalize-core');
        const sakuraCore = require('../src/js/sakura-translate-core');
        if (modeApi.isInferenceTranslateMode?.(options.translateMode)) {
            lightSanitize = sakuraCore.resolveLightMtFinalizeSanitizeOpts?.({
                modelId: options.engineLlmMtModel || options.engineMtModel,
            }) || {};
        }
    } catch { /* optional */ }
    let totalChanged = 0;
    for (const zhPath of uniqueZh) {
        try {
            const sm = sanitizeMtSubtitlePair(zhPath, srcPath, {
                contentProfile: options.contentProfile || options.senseProfile,
                senseProfile: options.senseProfile || options.contentProfile,
                sakuraNsfwPrompt: options.sakuraNsfwPrompt,
                nsfwPrompt: options.nsfwPrompt,
                smartTranslateFaithfulTone: options.smartTranslateFaithfulTone
                    || options.faithfulTone,
                faithfulTone: options.faithfulTone
                    || options.smartTranslateFaithfulTone,
                applyNsfwLexicon: options.applyNsfwLexicon,
                skipFakeGreeting: shouldSkipFakeGreetingForMt(options),
                subtitleTargetLang: options.subtitleTargetLang || options.targetLang,
                targetLang: options.targetLang || options.subtitleTargetLang,
                targetLanguage: options.targetLanguage,
                chineseSubtitleVariant: options.chineseSubtitleVariant,
                backupMode: 'off',
                skipDialogueContentShiftRepair: options.skipDialogueContentShiftRepair === true,
                ...lightSanitize,
            });
            if (sm?.ok && sm.changed) {
                totalChanged += Number(sm.changed) || 0;
                onLog?.(`${sm.summary || '译后清洗'} ${path.basename(zhPath)}`);
            }
        } catch (err) {
            onLog?.(`译后清洗跳过 ${path.basename(zhPath)}：${err.message || err}`);
        }
    }
    return { changed: totalChanged };
}

async function runBlankMtRetranslatePass(item, options = {}, { engineTask, onProgress, onLog, event, shouldStop, signal } = {}) {
    if (options.postBatchBlankRetranslate === false) {
        return { recovered: 0, left: 0, leftIndexes: [], exhaustedIndexes: [] };
    }
    const srcPath = String(item?.sourceSubtitlePath || '').trim();
    if (!srcPath) return { recovered: 0, left: 0, leftIndexes: [], exhaustedIndexes: [] };
    const batchPostprocessPlan = require('./engine-batch-postprocess-plan');
    const uniqueZh = batchPostprocessPlan.collectUniqueZhSubtitlePaths(item, {
        resolve: path.resolve,
        existsSync: (p) => require('fs').existsSync(p),
    });
    if (!uniqueZh.length) return { recovered: 0, left: 0, leftIndexes: [], exhaustedIndexes: [] };

    emitProgress(onProgress, engineTask, {
        stage: 'cleanup',
        percent: 5,
        detail: '空白重译…',
        itemStage: 'cleanup',
    });

    const { runBlankMtRetryForSubtitlePair } = require('./engine-blank-mt-retry');
    let blankPolicy = null;
    try {
        blankPolicy = require('../src/js/blank-mt-retry-policy-core');
    } catch { /* optional */ }
    let totalRecovered = 0;
    let totalRounds = 0;
    let totalRetried = 0;
    let leftIndexes = [];
    let exhaustedIndexes = [];
    for (const zhPath of uniqueZh) {
        if (isPostTaskStopRequested({ shouldStop, signal })) {
            return {
                recovered: totalRecovered,
                left: leftIndexes.length,
                leftIndexes,
                exhaustedIndexes,
                cancelled: true,
                blankRounds: totalRounds,
            };
        }
        try {
            const res = await runBlankMtRetryForSubtitlePair({
                zhPath,
                jaPath: srcPath,
                options,
                skipLlmIndexes: options.blankMtSkipLlmIndexes || options.blankExhaustedIndexes,
                forceRetranslateIndexes: options.forceRetranslateIndexes,
                event,
                shouldStop,
                signal,
                onProgress: (info) => {
                    emitProgress(onProgress, engineTask, {
                        stage: 'cleanup',
                        percent: Number(info?.pct) || Number(info?.percent) || 50,
                        detail: info?.detail || info?.message || '空白重译…',
                        itemStage: 'cleanup',
                    });
                },
                onLog,
            });
            if (res?.cancelled || res?.code === 'cancelled') {
                return {
                    recovered: totalRecovered + (Number(res?.recovered) || 0),
                    left: leftIndexes.length,
                    leftIndexes,
                    exhaustedIndexes,
                    cancelled: true,
                    blankRounds: totalRounds,
                };
            }
            if (res?.ok && res.recovered) {
                totalRecovered += Number(res.recovered) || 0;
                onLog?.(`${res.summary || '空白重译'} ${path.basename(zhPath)}`);
            } else if (res?.ok === false && res.error) {
                onLog?.(`空白重译跳过 ${path.basename(zhPath)}：${res.error}`);
            }
            totalRounds += Number(res?.rounds) || 0;
            totalRetried += Number(res?.retried) || 0;
            leftIndexes = blankPolicy?.mergeBlankIndexLists?.(leftIndexes, res?.leftIndexes)
                || leftIndexes;
            exhaustedIndexes = blankPolicy?.mergeBlankIndexLists?.(
                exhaustedIndexes,
                res?.exhaustedIndexes,
            ) || exhaustedIndexes;
        } catch (err) {
            onLog?.(`空白重译跳过 ${path.basename(zhPath)}：${err.message || err}`);
        }
    }
    return {
        recovered: totalRecovered,
        left: leftIndexes.length,
        leftIndexes,
        exhaustedIndexes,
        blankRounds: totalRounds,
        blankRetried: totalRetried,
    };
}

/**
 * Final delivery: delete ZH cues whose text is only … / ... / blank MT placeholders,
 * and drop paired JA rows when lists are aligned (true delete + renumber).
 */
async function runDropUselessEllipsisPass(item, options = {}, { engineTask, onProgress, onLog } = {}) {
    let mayDrop = options.dropUselessEllipsis !== false;
    try {
        const policy = require('../src/js/mt-delivery-policy-core');
        if (typeof policy.mayDropUselessEllipsis === 'function') {
            mayDrop = policy.mayDropUselessEllipsis(options);
        }
    } catch { /* keep mayDrop */ }
    if (!mayDrop) {
        if (options.postBatchRemoveNoise === false) {
            onLog?.('已跳过省略号杂音清理（未勾选「完成后清理杂音 / 幻觉短句」）');
        }
        return { dropped: 0, skipped: true };
    }
    const srcPath = String(item?.sourceSubtitlePath || '').trim();
    const batchPostprocessPlan = require('./engine-batch-postprocess-plan');
    const uniqueZh = batchPostprocessPlan.collectUniqueZhSubtitlePaths(item, {
        resolve: path.resolve,
        existsSync: (p) => require('fs').existsSync(p),
    });
    if (!uniqueZh.length) return { dropped: 0 };

    emitProgress(onProgress, engineTask, {
        stage: 'cleanup',
        percent: 98,
        detail: '后处理：删除仅省略号条目…',
        itemStage: 'cleanup',
    });

    const { removeEllipsisOnlyDeliveryPair } = require('./extensions-bridge');
    let totalDropped = 0;
    // ZH-only delivery still must drop bare「…」(DLDSS-575 shipped 9 flash ellipsis
    // when sourceSubtitlePath was missing and this pass returned early).
    for (const zhPath of uniqueZh) {
        try {
            const sm = removeEllipsisOnlyDeliveryPair(zhPath, srcPath, {
                backupMode: 'off',
                writeSource: options.writeSource !== false,
                contentProfile: options.contentProfile || options.senseProfile || 'av_soft',
                senseProfile: options.senseProfile || options.contentProfile || 'av_soft',
                smartTranslateFaithfulTone: options.smartTranslateFaithfulTone !== false,
                sakuraNsfwPrompt: options.sakuraNsfwPrompt !== false,
                postBatchRemoveNoise: options.postBatchRemoveNoise !== false,
            });
            if (sm?.ok && (Number(sm?.dropped) || 0) > 0) {
                totalDropped += Number(sm.dropped) || 0;
                onLog?.(`${sm.summary || `删除仅省略号条目 ${sm.dropped} 条`} ${path.basename(zhPath)}`);
            } else if (sm?.ok && (Number(sm?.detFilled) || 0) > 0) {
                onLog?.(`${sm.summary || `省略号确定性补全 ${sm.detFilled} 条`} ${path.basename(zhPath)}`);
            } else if (sm?.ok === false && sm.error) {
                onLog?.(`删除仅省略号条目跳过 ${path.basename(zhPath)}：${sm.error}`);
            }
        } catch (err) {
            onLog?.(`删除仅省略号条目跳过 ${path.basename(zhPath)}：${err.message || err}`);
        }
    }
    return { dropped: totalDropped };
}

async function runTextPresetInsert(paths, groupId, { engineTask, onProgress, onLog } = {}) {
    const wantId = String(groupId || '').trim();
    if (!wantId) return;
    const { applyTextPresetGroupToSubtitle } = require('./post-batch-text-preset');
    emitProgress(onProgress, engineTask, {
        stage: 'save',
        percent: 50,
        detail: '插入字幕预设…',
        itemStage: 'save',
    });
    for (const subPath of paths) {
        try {
            const res = applyTextPresetGroupToSubtitle(subPath, wantId, {});
            if (res?.ok && res.written) {
                onLog?.(`${path.basename(subPath)} · ${res.summary || '已插入预设组'}`);
            }
        } catch (err) {
            onLog?.(`预设插入跳过 ${path.basename(subPath)}：${err.message || err}`);
        }
    }
}

function isSourceTrackSubtitlePath(subPath, item = {}) {
    const p = path.resolve(String(subPath || ''));
    if (!p || p === '.') return false;
    const src = String(item?.sourceSubtitlePath || '').trim();
    if (src && path.resolve(src) === p) return true;
    const base = path.basename(p);
    // Shelf 原文 / 转录 keep copies — always source-language watermark.
    if (/\.original\./i.test(base) || /_original\./i.test(base)) return true;
    if (/\.transcribe\./i.test(base) || /_transcribe\./i.test(base)) return true;
    if (/\.src\.|_src\.|\.source\./i.test(base)) return true;
    return false;
}

function resolveCreditLangForPath(subPath, item = {}, options = {}) {
    const creditCore = require('../src/js/subtitle-software-credit-core');
    const p = path.resolve(String(subPath || ''));
    if (isSourceTrackSubtitlePath(subPath, item)) {
        return creditCore.resolveSourceCreditLang(options.language);
    }
    const bi = String(item?.bilingualSubtitlePath || '').trim();
    if (bi && path.resolve(bi) === p) return 'bilingual';
    // Heuristic: JA / KO / EN / source sidecars keep source-language credit.
    const base = path.basename(p);
    if (/[.\\_-]ja(?:\.|$)/i.test(base)) return 'ja';
    if (/[.\\_-]ko(?:\.|$)/i.test(base)) return 'ko';
    if (/[.\\_-]en(?:\.|$)/i.test(base)) return 'en';
    if (/[.\\_-](?:zh|chs|cht)(?:\.|$)/i.test(base)) return 'zh';
    if (/\.dual\.|\.bi\.|bilingual/i.test(base) && options.mergeBilingualSubtitles) {
        return 'bilingual';
    }
    try {
        const { resolveMtTargetFields } = require('./sanitize-target-opts');
        const fields = resolveMtTargetFields(options);
        if (!fields.isZhTarget) {
            return creditCore.normalizeCreditLang(
                fields.engineTargetLanguage || fields.subtitleTargetLang || 'en',
            ) || 'en';
        }
    } catch { /* zh default */ }
    return 'zh';
}

function creditLangLogTag(lang, { isSource = false } = {}) {
    const mode = String(lang || '').trim().toLowerCase();
    if (mode === 'bilingual') return '双语';
    if (isSource) {
        if (mode === 'ja') return '原文JA';
        if (mode === 'ko') return '原文KO';
        if (mode === 'zh') return '原文ZH';
        if (mode === 'en') return '原文EN';
        return `原文${mode.toUpperCase() || 'EN'}`;
    }
    return '译文';
}

async function runSoftwareCreditInsert(paths, {
    mediaPath,
    item = {},
    options = {},
    engineTask,
    onProgress,
    onLog,
} = {}) {
    if (options.insertSoftwareCredit === false) return;
    const { applySoftwareCreditToSubtitle } = require('./subtitle-software-credit');
    emitProgress(onProgress, engineTask, {
        stage: 'postprocess',
        percent: 85,
        detail: '插入软件信息…',
        itemStage: 'postprocess',
    });

    const targets = [];
    const seen = new Set();
    const push = (p) => {
        const v = String(p || '').trim();
        if (!v || !/\.(srt|vtt|lrc)$/i.test(v)) return;
        let key;
        try {
            key = path.resolve(v);
        } catch {
            return;
        }
        if (seen.has(key)) return;
        seen.add(key);
        targets.push(v);
    };
    for (const p of (Array.isArray(paths) ? paths : [])) push(p);
    // Keep JA↔ZH cue counts aligned: localized credit on source track.
    push(item.sourceSubtitlePath);
    // Shelf「原文字幕」is snapshotted before credit insert (first-write-only). Always
    // watermark that sidecar too — otherwise 原文缺软件信息 while 译文/转录有.
    try {
        const { resolveOriginalSubtitlePath } = require('./subtitle-shelf');
        push(resolveOriginalSubtitlePath(mediaPath, options));
    } catch { /* optional */ }

    let sharedMediaDurationMs = Number(options.mediaDurationMs) || 0;
    for (const subPath of targets) {
        try {
            const lang = resolveCreditLangForPath(subPath, item, options);
            const isSource = isSourceTrackSubtitlePath(subPath, item);
            const res = await applySoftwareCreditToSubtitle(subPath, {
                mediaPath,
                mediaDurationMs: sharedMediaDurationMs > 0 ? sharedMediaDurationMs : undefined,
                ffprobePath: options.ffprobePath || options.ffmpegPath,
                lang,
                dualLineOrder: options.dualLineOrder,
            });
            if (sharedMediaDurationMs <= 0 && Number(res?.mediaDurationMs) > 0) {
                sharedMediaDurationMs = Number(res.mediaDurationMs);
            }
            if (res?.ok && res.written) {
                const langTag = creditLangLogTag(lang, { isSource });
                onLog?.(`${path.basename(subPath)} · ${res.summary || '已插入软件信息'}（${langTag}）`);
            } else if (res?.ok === false && res.error) {
                onLog?.(`软件信息跳过 ${path.basename(subPath)}：${res.error}`);
            }
        } catch (err) {
            onLog?.(`软件信息跳过 ${path.basename(subPath)}：${err.message || err}`);
        }
    }
}

/**
 * Re-apply viewing punct / noise / compress / filler compact after QC + blank re-MT.
 * Earlier applyPostBatchPipeline can be undone by retranscribe or recovered MT text.
 */
async function runFinalPostBatchPolish(paths, item, options = {}, {
    engineTask,
    translateLike = false,
    onProgress,
    onLog,
} = {}) {
    const list = (Array.isArray(paths) ? paths : []).filter(Boolean);
    if (!list.length) return;

    emitProgress(onProgress, engineTask, {
        stage: 'cleanup',
        percent: 99,
        detail: '后处理：观影精简…',
        itemStage: 'cleanup',
    });

    const { applyPostBatchPipeline } = require('./post-batch-pipeline');
    try {
        applyPostBatchPipeline(list, {
            ...options,
            engineTask,
            sourceSubtitlePath: options.sourceSubtitlePath
                || item?.sourceSubtitlePath
                || '',
            // CPS already ran earlier / in QC; avoid re-splitting recovered cues.
            postBatchCpsSplit: false,
        }, {
            onLog,
        });
    } catch (err) {
        onLog?.(`观影后处理跳过：${err.message || err}`);
    }

    
    // fillBlank after viewing punct (… can reappear / slots reopen).
    if (translateLike) {
        try {
            const mtSanitize = require('../src/js/mt-sanitize-core');
            const { readSubtitleDocument, writeSubtitleDocument } = require('./extensions-bridge');
            const batchPostprocessPlan = require('./engine-batch-postprocess-plan');
            const uniqueZh = batchPostprocessPlan.collectUniqueZhSubtitlePaths(item, {
                resolve: path.resolve,
                existsSync: (p) => require('fs').existsSync(p),
            });
            const jaPath = String(item?.sourceSubtitlePath || '').trim();
            let jaCues = [];
            if (jaPath) {
                const jaDoc = readSubtitleDocument(jaPath);
                if (jaDoc?.ok) jaCues = jaDoc.cues || [];
            }
            if (jaCues.length && typeof mtSanitize.fillBlankZhSlotsFromJa === 'function') {
                let anyFilled = false;
                for (const zhPath of uniqueZh) {
                    if (jaPath && path.resolve(jaPath) === path.resolve(zhPath)) continue;
                    const zhDoc = readSubtitleDocument(zhPath);
                    if (!zhDoc?.ok) continue;
                    const filled = mtSanitize.fillBlankZhSlotsFromJa(zhDoc.cues || [], jaCues);
                    if (!(filled?.filled > 0)) continue;
                    anyFilled = true;
                    const written = writeSubtitleDocument(zhPath, {
                        cues: filled.cues,
                        format: zhDoc.format,
                        header: zhDoc.header,
                        backupMode: 'off',
                    });
                    if (written?.ok) {
                        onLog?.(`空白补译 · ${path.basename(zhPath)} · 润色后确定性补全 ${filled.filled} 条`);
                    }
                }
                // Det-fill can reintroduce「…」/顿号；再跑一轮观影清标点。
                if (anyFilled) {
                    try {
                        applyPostBatchPipeline(uniqueZh, {
                            ...options,
                            engineTask,
                            sourceSubtitlePath: jaPath || options.sourceSubtitlePath || '',
                            postBatchCpsSplit: false,
                            postBatchRemoveNoise: false,
                            postBatchCompressRepetition: false,
                        }, { onLog });
                    } catch (err2) {
                        onLog?.(`补全后观影精简跳过：${err2.message || err2}`);
                    }
                }
            }
        } catch (err) {
            onLog?.(`润色后空白补全失败：${err.message || err}`);
        }
    }

    if (!translateLike) return { underfillLeft: 0, underfillStats: null };

    const batchPostprocessPlan = require('./engine-batch-postprocess-plan');
    const {
        dropDiscourse,
        dropOnomatopoeia,
        shouldCompact,
    } = batchPostprocessPlan.resolveInterjectionDropFlags(options);
    if (shouldCompact) {
        try {
            const { compactPureInterjectionSubtitlePair } = require('./extensions-bridge');
            const uniqueZh = batchPostprocessPlan.collectUniqueZhSubtitlePaths(item, {
                resolve: path.resolve,
                existsSync: (p) => require('fs').existsSync(p),
            });
            const jaPath = String(item?.sourceSubtitlePath || '').trim();
            for (const zhPath of uniqueZh) {
                if (jaPath && path.resolve(jaPath) === path.resolve(zhPath)) continue;
                const cm = compactPureInterjectionSubtitlePair(zhPath, jaPath, {
                    backupMode: 'off',
                    dropDiscourse,
                    dropOnomatopoeia,
                });
                if (cm?.ok && cm.dropped) {
                    onLog?.(`${cm.summary || '清除语气/拟声'} ${path.basename(zhPath)}`);
                }
            }
        } catch (err) {
            onLog?.(`清除语气/拟声跳过：${err.message || err}`);
        }
    }

    // Opening content-shift repair (IENF-450): hy-MT first pass skips whole-track
    // rotate; head-only shift still needs a late pass after sanitize/compact.
    if (options.skipDialogueHeadShiftRepair !== true) {
        try {
            const creditCore = require('../src/js/subtitle-software-credit-core');
            const { readSubtitleDocument, writeSubtitleDocument } = require('./extensions-bridge');
            const uniqueZh = batchPostprocessPlan.collectUniqueZhSubtitlePaths(item, {
                resolve: path.resolve,
                existsSync: (p) => require('fs').existsSync(p),
            });
            const jaPath = String(item?.sourceSubtitlePath || '').trim();
            if (jaPath && fs.existsSync(jaPath)) {
                const jaDoc = readSubtitleDocument(jaPath);
                if (jaDoc?.ok && Array.isArray(jaDoc.cues)) {
                    for (const zhPath of uniqueZh) {
                        if (path.resolve(jaPath) === path.resolve(zhPath)) continue;
                        if (!fs.existsSync(zhPath)) continue;
                        const zhDoc = readSubtitleDocument(zhPath);
                        if (!zhDoc?.ok || !Array.isArray(zhDoc.cues)) continue;
                        const fixed = creditCore.repairDetectedDialogueContentShift(
                            zhDoc.cues,
                            jaDoc.cues,
                            {
                                // Allow head repair even when whole-track was skipped earlier.
                                skipDialogueContentShiftRepair: false,
                                skipDialogueHeadShiftRepair: false,
                            },
                        );
                        if (fixed?.changed && Array.isArray(fixed.cues)) {
                            const written = writeSubtitleDocument(zhPath, {
                                cues: fixed.cues,
                                format: zhDoc.format,
                                header: zhDoc.header,
                                backupMode: 'off',
                            });
                            if (written?.ok) {
                                const scope = fixed.scope || fixed.detected?.scope || 'shift';
                                onLog?.(
                                    `对白错位回正 · ${path.basename(zhPath)} · ${scope}`
                                    + ` +${fixed.offset} · 改 ${fixed.repaired} 条`,
                                );
                            }
                        }
                    }
                }
            }
        } catch (err) {
            onLog?.(`对白错位回正跳过：${err.message || err}`);
        }
    }

    // Last: underfill QC after viewing punct + compact (bare「哈」/欠译「舔」/JA leak).
    let underfillLeft = 0;
    let underfillStats = null;
    try {
        const { applyDeliveryUnderfillRepair } = require('./delivery-underfill-repair');
        const uniqueZh = batchPostprocessPlan.collectUniqueZhSubtitlePaths(item, {
            resolve: path.resolve,
            existsSync: (p) => require('fs').existsSync(p),
        });
        const jaPath = String(item?.sourceSubtitlePath || '').trim();
        if (jaPath) {
            for (const zhPath of uniqueZh) {
                if (path.resolve(jaPath) === path.resolve(zhPath)) continue;
                const uf = applyDeliveryUnderfillRepair(zhPath, jaPath, {
                    backupMode: 'off',
                    skipFillBlank: false,
                });
                if (uf?.ok) {
                    underfillLeft += Number(uf.totalLeft) || 0;
                    underfillStats = uf.stats || underfillStats;
                    if (uf.repaired > 0 || uf.totalLeft > 0) {
                        onLog?.(`${uf.summary || '欠译护栏'} · ${path.basename(zhPath)}`);
                    }
                } else if (uf?.error) {
                    onLog?.(`欠译护栏跳过 ${path.basename(zhPath)}：${uf.error}`);
                }
            }
        }
    } catch (err) {
        onLog?.(`欠译护栏失败：${err.message || err}`);
    }
    return { underfillLeft, underfillStats };
}

/**
 * @param {{
 *   mediaPath: string,
 *   outPaths: object,
 *   options: object,
 *   engineTask?: string,
 *   polishAlreadyDone?: boolean,
 *   onProgress?: Function,
 *   onLog?: Function,
 *   event?: object,
 *   shouldStop?: Function,
 *   signal?: AbortSignal,
 * }} ctx
 */
async function runItemPostTaskHandoff(ctx = {}) {
    const {
        mediaPath,
        outPaths = {},
        primaryAsr = '',
        polishAlreadyDone = true,
        timingFallback = null,
        onProgress,
        onLog,
        event = null,
        shouldStop = null,
        signal = null,
    } = ctx;
    // Must be `let`: timing-audio merge reassigns below. Destructuring `const options`
    // threw "Assignment to constant variable" and aborted the whole posttask (START-655
    // left all-zero ZH after ASR wrote timing-16k.wav).
    let options = { ...(ctx.options || {}) };
    const engineTask = ctx.engineTask || options.task || 'transcribe';
    const stopCtx = { shouldStop, signal };
    if (isPostTaskStopRequested(stopCtx)) {
        return cancelledPostTaskResult({ issueCount: 0 });
    }

    const item = buildItemRecord(outPaths, mediaPath);
    // Prefer engine mix timing PCM from the ASR job (role=timing-audio).
    const timingAudioPath = String(
        options.timingAudioPath
        || outPaths?.timingAudioPath
        || item.timingAudioPath
        || '',
    ).trim();
    if (timingAudioPath) {
        item.timingAudioPath = timingAudioPath;
        options = {
            ...options,
            timingAudioPath,
            waveformAudioPath: options.waveformAudioPath || timingAudioPath,
            outputDir: options.outputDir || require('path').dirname(String(mediaPath || '')),
        };
    }
    const paths = itemPaths.collectPostBatchPaths(item);
    if (!paths.length) return { ok: true, skipped: true, issueCount: 0 };

    // Snapshot healthy timings before QC / blank / viewing polish can collapse t≈0 piles.
    const timingSnapshots = new Map();
    try {
        const keep = require('./transcript-keep');
        const { readSubtitleDocument } = require('./extensions-bridge');
        for (const p of paths) {
            try {
                const doc = readSubtitleDocument(p);
                if (!doc?.ok || !Array.isArray(doc.cues) || !doc.cues.length) continue;
                const snap = keep.snapshotHealthyCueTimings(doc.cues);
                if (snap.length >= 8) timingSnapshots.set(path.resolve(p), snap);
            } catch { /* optional */ }
        }
    } catch { /* optional */ }

    const chineseVariant = normalizeChineseVariant(options.chineseSubtitleVariant);
    const presetGroupId = String(options.postBatchTextPresetGroupId || '').trim();
    const translateLike = isTranslateLikeTask(engineTask);

    if (!polishAlreadyDone) {
        emitProgress(onProgress, engineTask, {
            stage: 'cleanup',
            percent: 0,
            detail: '后处理中…',
            itemStage: 'cleanup',
        });
        try {
            const { applyPostBatchPipeline } = require('./post-batch-pipeline');
            applyPostBatchPipeline(paths, {
                ...options,
                engineTask,
                sourceSubtitlePath: options.sourceSubtitlePath
                    || item.sourceSubtitlePath
                    || '',
            }, {
                onProgress: (info) => {
                    emitProgress(onProgress, engineTask, {
                        stage: 'cleanup',
                        percent: 50,
                        detail: info?.detail || '后处理中…',
                        itemStage: 'cleanup',
                    });
                },
                onLog,
            });
        } catch (err) {
            onLog?.(`后处理跳过：${err.message || err}`);
        }
    } else if (translateLike) {
        emitProgress(onProgress, engineTask, {
            stage: 'cleanup',
            percent: 80,
            detail: '后处理中…',
            itemStage: 'cleanup',
        });
        await runSpacePunctPass(paths, { onLog });
    }

    if (isPostTaskStopRequested(stopCtx)) {
        onLog?.('任务收尾已停止');
        return cancelledPostTaskResult({ issueCount: 0 });
    }

    const qcEnabled = options.postBatchQc !== false
        || normalizeQcFixMode(options.postBatchQcFixMode) !== 'none';
    let issueCount = 0;
    let qcFixedMode = '';
    let qcFixedWritten = false;
    let qcFixedSummary = '';
    if (qcEnabled) {
        const qcRes = await runItemQcAutoFix({
            item,
            paths,
            mediaPath,
            options,
            primaryAsr,
            engineTask,
            onProgress,
            onLog,
            event,
            shouldStop,
            signal,
        });
        if (qcRes?.cancelled || isPostTaskStopRequested(stopCtx)) {
            onLog?.('任务收尾已停止');
            return cancelledPostTaskResult({
                issueCount: Number(qcRes?.issueCount) || 0,
            });
        }
        issueCount = Number(qcRes?.issueCount) || 0;
        qcFixedMode = String(qcRes?.qcFixedMode || '').trim();
        qcFixedWritten = !!qcRes?.qcFixedWritten;
        qcFixedSummary = String(qcRes?.qcFixedSummary || '').trim();
        if (qcRes?.skipDialogueContentShiftRepair) {
            options.skipDialogueContentShiftRepair = true;
        }
    }

    let qcLoopMeta = { retranscribed: 0, retranslated: 0, skipped: true };
    // Quality pipeline: after QC, closed-loop retranscribe/retranslate (before final sanitize).
    // Plot polish already ran inside MT; viewing polish stays after this block.
    if (translateLike) {
        if (isPostTaskStopRequested(stopCtx)) {
            onLog?.('任务收尾已停止');
            return cancelledPostTaskResult({ issueCount });
        }
        try {
            const { runPostQcLoopHandoff } = require('./engine-post-qc-loop-handoff');
            const loopRes = await runPostQcLoopHandoff({
                item,
                options,
                mediaPath,
                primaryAsr,
                engineTask,
                onProgress,
                onLog,
                event,
                pass: 0,
                shouldStop,
                signal,
            });
            if (loopRes?.cancelled || isPostTaskStopRequested(stopCtx)) {
                onLog?.('QC 闭环已停止');
                return cancelledPostTaskResult({
                    issueCount,
                    qcLoopRetranscribed: Number(loopRes?.retranscribed) || 0,
                    qcLoopRetranslated: Number(loopRes?.retranslated) || 0,
                });
            }
            qcLoopMeta = {
                retranscribed: Number(loopRes?.retranscribed) || 0,
                retranslated: Number(loopRes?.retranslated) || 0,
                skipped: !!loopRes?.skipped,
                reason: loopRes?.reason || '',
            };
            if ((Number(loopRes?.retranscribed) || 0) > 0) {
                options.skipDialogueContentShiftRepair = true;
            }
            if (loopRes?.retranslated || loopRes?.retranscribed) {
                onLog?.(
                    `QC 闭环完成：重转 ${loopRes.retranscribed || 0} 窗 · 补译 ${loopRes.retranslated || 0} 条`,
                );
            } else if (loopRes?.skipped && loopRes?.reason === 'low_signal') {
                onLog?.('QC 闭环跳过：风险/空白信号不足');
            } else if (loopRes?.skipped && loopRes?.reason === 'mt_exhausted') {
                onLog?.('QC 闭环跳过：空白已由主译/空白重译穷尽');
            }
        } catch (err) {
            onLog?.(`QC 闭环跳过：${err.message || err}`);
        }
    }

    if (isPostTaskStopRequested(stopCtx)) {
        onLog?.('任务收尾已停止');
        return cancelledPostTaskResult({ issueCount });
    }

    if (translateLike && options.mtSanitize !== false) {
        await runFinalMtSanitizePass(item, options, { engineTask, onProgress, onLog });
    }

    let blankMeta = { recovered: 0, left: 0, blankRounds: 0 };
    if (translateLike) {
        if (isPostTaskStopRequested(stopCtx)) {
            onLog?.('任务收尾已停止');
            return cancelledPostTaskResult({ issueCount });
        }
        let inferenceDirect = false;
        let blankPolicy = null;
        try {
            blankPolicy = require('../src/js/blank-mt-retry-policy-core');
            inferenceDirect = !!blankPolicy.isInferenceBlankDirectFinalize?.(options);
        } catch { /* optional */ }
        if (inferenceDirect) {
            // 推理 / 混合：省略号直译对齐编辑器「批量重译」同模型邻窗（非单条弱窗）。
            const { runEllipsisQuickDirectPass } = require('./engine-ellipsis-quick-direct');
            const direct = await runEllipsisQuickDirectPass(item, options, {
                engineTask,
                onProgress,
                onLog,
                event,
                shouldStop,
                signal,
            });
            if (direct?.cancelled || isPostTaskStopRequested(stopCtx)) {
                onLog?.('任务收尾已停止');
                return cancelledPostTaskResult({
                    issueCount,
                    blankRecovered: Number(direct?.filled) || 0,
                });
            }
            const directAttempted = [
                ...new Set(
                    [
                        ...(Array.isArray(direct?.attemptedIndexes) ? direct.attemptedIndexes : []),
                        ...(Array.isArray(direct?.exhaustedIndexes) ? direct.exhaustedIndexes : []),
                    ]
                        .map((n) => Number(n))
                        .filter((n) => Number.isInteger(n) && n >= 0),
                ),
            ];
            blankMeta = {
                recovered: Number(direct?.filled) || 0,
                left: Number(direct?.left) || 0,
                blankRounds: Math.max(1, Number(direct?.rounds) || 1),
            };
            // Blank-MT after quick-direct: JA-echo / short stubs still need a pass.
            // Speed profile: skip when quick-direct left no recoverable ellipsis.
            // Indexes already burned in quick-direct: det-fill/delete only — no LLM re-spin.
            const speedPerf = !!blankPolicy?.isSpeedPerfProfile?.(options);
            const needExtraBlank = !speedPerf
                || (Number(direct?.left) || 0) > 0
                || (Number(direct?.underfillLeft) || 0) > 0;
            if (needExtraBlank && !isPostTaskStopRequested(stopCtx)) {
                onLog?.(
                    (Number(direct?.left) || 0) > 0
                        ? `省略号直译仍剩 ${direct.left} 条实词空白 · 追加空白重译（含日文残片/欠译）`
                        : '省略号直译后扫空白/日文残片 · 追加空白重译（编辑器同款）',
                );
                const extra = await runBlankMtRetranslatePass(item, {
                    ...options,
                    blankMtFinalPass: true,
                    recoverAllEllipsis: !speedPerf,
                    blankMtFinalPassKeepSkip: true,
                    blankMtSkipLlmIndexes: directAttempted,
                    blankExhaustedIndexes: directAttempted,
                    attemptedBlankIndexes: directAttempted,
                }, {
                    engineTask,
                    onProgress,
                    onLog,
                    event,
                    shouldStop,
                    signal,
                });
                if (extra?.cancelled || isPostTaskStopRequested(stopCtx)) {
                    onLog?.('任务收尾已停止');
                    return cancelledPostTaskResult({
                        issueCount,
                        blankRecovered: Number(blankMeta.recovered) + (Number(extra?.recovered) || 0),
                    });
                }
                if (!extra?.skipped) {
                    blankMeta = {
                        recovered: Number(blankMeta.recovered) + (Number(extra?.recovered) || 0),
                        left: Number(extra?.left != null ? extra.left : blankMeta.left) || 0,
                        blankRounds: Number(blankMeta.blankRounds) + Math.max(1, Number(extra?.blankRounds) || 1),
                    };
                    if (options.mtSanitize !== false && (Number(extra?.recovered) || 0) > 0) {
                        await runFinalMtSanitizePass(item, options, { engineTask, onProgress, onLog });
                    }
                }
            }
        } else {
            // Final delivery blank pass: keep exhausted skip lists (no LLM re-spin);
            // det-fill still runs. Speed skips recoverAll invent storm.
            const speedPerf = (() => {
                try {
                    const blankPolicy = require('../src/js/blank-mt-retry-policy-core');
                    return !!blankPolicy.isSpeedPerfProfile?.(options);
                } catch {
                    return false;
                }
            })();
            const priorExhausted = [
                ...(Array.isArray(options.blankMtSkipLlmIndexes) ? options.blankMtSkipLlmIndexes : []),
                ...(Array.isArray(options.blankExhaustedIndexes) ? options.blankExhaustedIndexes : []),
                ...(Array.isArray(options.attemptedBlankIndexes) ? options.attemptedBlankIndexes : []),
            ];
            blankMeta = await runBlankMtRetranslatePass(item, {
                ...options,
                blankMtFinalPass: true,
                recoverAllEllipsis: !speedPerf,
                blankMtFinalPassKeepSkip: true,
                blankMtSkipLlmIndexes: priorExhausted,
                blankExhaustedIndexes: priorExhausted,
                attemptedBlankIndexes: priorExhausted,
            }, {
                engineTask,
                onProgress,
                onLog,
                event,
                shouldStop,
                signal,
            }) || blankMeta;
            if (blankMeta?.cancelled || isPostTaskStopRequested(stopCtx)) {
                onLog?.('任务收尾已停止');
                return cancelledPostTaskResult({
                    issueCount,
                    blankRecovered: Number(blankMeta?.recovered) || 0,
                });
            }
            // Re-sanitize after blank recover — invent/glue/homograph guards + delivery finalize.
            if (options.mtSanitize !== false) {
                await runFinalMtSanitizePass(item, options, { engineTask, onProgress, onLog });
            }
        }
        await runDropUselessEllipsisPass(item, options, {
            engineTask,
            onProgress,
            onLog,
        });
    }

    if (isPostTaskStopRequested(stopCtx)) {
        onLog?.('任务收尾已停止');
        return cancelledPostTaskResult({ issueCount });
    }

    // Final viewing polish AFTER QC / blank re-MT — earlier post-batch can be undone by
    // retranscribe or recovered MT text (punctuation, repetition, fillers).
    // Ends with delivery underfill QC (bare「哈」/欠译「舔」) after viewing punct.
    // Prefer cues that QC-loop / blank-MT just filled (esp. former red holds).
    const polishOptions = { ...options };
    if ((Number(qcLoopMeta.retranslated) || 0) > 0 || (Number(blankMeta?.recovered) || 0) > 0) {
        try {
            const { loadBandMeta } = require('./engine-post-qc-loop-handoff');
            const srcPath = String(item?.sourceSubtitlePath || '').trim();
            const holds = loadBandMeta(srcPath)?.holdIndexes || [];
            if (holds.length) polishOptions.preferFilledHoldIndexes = holds;
        } catch { /* optional */ }
    }
    const polishMeta = await runFinalPostBatchPolish(paths, item, polishOptions, {
        engineTask,
        translateLike,
        onProgress,
        onLog,
    }) || {};

    if (presetGroupId) {
        await runTextPresetInsert(paths, presetGroupId, { engineTask, onProgress, onLog });
    }

    if (options.insertSoftwareCredit !== false) {
        await runSoftwareCreditInsert(paths, {
            mediaPath,
            item,
            options,
            engineTask,
            onProgress,
            onLog,
        });
    }

    // Guard: restore timeline if post-batch/credit left a mass t≈0 debris pile.
    // Prefer pre-QC disk snapshot; if that was already corrupted (polish ran earlier in
    // the batch loop), fall back to in-memory jobResult cues (seconds → ms).
    // NOTE: this may rewrite ZH text from pre-OpenCC engine snaps (Simplified) — OpenCC
    // must run AFTER this block (issue #72).
    {
        try {
            const keep = require('./transcript-keep');
            const { readSubtitleDocument, writeSubtitleDocument } = require('./extensions-bridge');
            const creditCore = require('../src/js/subtitle-software-credit-core');

            const fallbackFromEngine = (list) => {
                if (!Array.isArray(list) || !list.length) return [];
                const mapped = list.map((c, i) => {
                    const startSec = Number(c.start ?? c.startSec);
                    const endSec = Number(c.end ?? c.endSec);
                    let startMs = Number(c.startMs);
                    let endMs = Number(c.endMs);
                    if (!Number.isFinite(startMs) || (startMs <= 0 && Number.isFinite(startSec) && startSec > 0.05)) {
                        startMs = Number.isFinite(startSec) ? Math.round(startSec * 1000) : NaN;
                    }
                    if (!Number.isFinite(endMs) || (endMs <= startMs && Number.isFinite(endSec) && endSec > 0.05)) {
                        endMs = Number.isFinite(endSec) ? Math.round(endSec * 1000) : NaN;
                    }
                    if (!Number.isFinite(startMs)) startMs = 0;
                    if (!Number.isFinite(endMs) || endMs <= startMs) endMs = startMs + 1000;
                    return {
                        index: i + 1,
                        startMs,
                        endMs,
                        text: String(c.text || ''),
                    };
                });
                // Keep blank ZH slots — filtering empty text desyncs JA↔ZH index pairs
                // (NAAC ちゅく→"" then prune-by-index shifts the whole restore snap).
                // Refuse all-zero / early-pile snaps — padding endMs must not launder them.
                try {
                    if (keep.cuesLackValidTiming?.(mapped) || keep.cuesHaveBrokenTimeline?.(mapped)) {
                        return [];
                    }
                } catch { /* keep mapped */ }
                return mapped;
            };

            const zhFallback = fallbackFromEngine(timingFallback?.zh || timingFallback?.target);
            const jaFallback = fallbackFromEngine(timingFallback?.ja || timingFallback?.source);

            // Prefer debris-pruned engine cues as restore snap (keeps 祐佳, drops ちゅく/ふせん).
            let zhEngineSnap = zhFallback;
            let jaEngineSnap = jaFallback;
            try {
                const mtSanitize = require('../src/js/mt-sanitize-core');
                if (
                    zhFallback.length
                    && jaFallback.length
                    && typeof mtSanitize.pruneAsrDebrisCuePairs === 'function'
                ) {
                    const pruned = mtSanitize.pruneAsrDebrisCuePairs(zhFallback, jaFallback, {
                        renumberIndexes: false,
                    });
                    if (Array.isArray(pruned?.cues) && Array.isArray(pruned?.sourceCues)
                        && pruned.sourceCues.length > 0) {
                        const cleaned = typeof mtSanitize.sanitizeMtCues === 'function'
                            ? mtSanitize.sanitizeMtCues(pruned.cues, pruned.sourceCues, {
                                contentProfile: options.contentProfile || options.senseProfile || 'av_soft',
                                postBatchRemoveNoise: options.postBatchRemoveNoise !== false,
                                dropAsrDebrisPairs: true,
                            })
                            : null;
                        if (cleaned?.cues?.length && cleaned?.sourceCues?.length) {
                            zhEngineSnap = cleaned.cues;
                            jaEngineSnap = cleaned.sourceCues;
                        } else {
                            zhEngineSnap = pruned.cues;
                            jaEngineSnap = pruned.sourceCues;
                        }
                    }
                }
            } catch { /* optional */ }

            const targets = [...paths];
            const srcPath = String(item?.sourceSubtitlePath || '').trim();
            if (srcPath) targets.push(srcPath);

            // A snap is only safe to write back when it still looks like a real media timeline.
            // All-zero / QC-packed engine ZH used to pass brokenHead (maxStart≈0) and then
            // force-overwrite good (or rematerializable) delivery files (SAN-494 timing-16k).
            const timingSnapSafe = (list) => {
                if (!Array.isArray(list) || list.length < 4) return false;
                try {
                    if (keep.cuesLackValidTiming?.(list)) return false;
                    if (keep.cuesHaveBrokenTimeline?.(list)) return false;
                    if (keep.cuesHaveBrokenHeadTimeline?.(list)) return false;
                } catch {
                    return false;
                }
                return true;
            };

            // Decide once for the JA↔ZH pair — restoring only one side leaves startMs skew.
            let pairNeedsRestore = false;
            const resolvedTargets = [];
            for (const subPath of targets) {
                if (!subPath || !/\.(srt|vtt|lrc)$/i.test(subPath)) continue;
                const key = path.resolve(subPath);
                const doc = readSubtitleDocument(subPath);
                if (!doc?.ok || !Array.isArray(doc.cues)) continue;
                const isSource = !!(srcPath && path.resolve(srcPath) === key);
                const engineFb = isSource ? jaEngineSnap : zhEngineSnap;
                const preSnap = timingSnapshots.get(key) || [];
                const brokenHead = keep.cuesHaveBrokenHeadTimeline(doc.cues)
                    || keep.cuesHaveBrokenTimeline?.(doc.cues)
                    || keep.cuesLackValidTiming?.(doc.cues);
                const divergesFromPre = preSnap.length && timingSnapSafe(preSnap)
                    ? keep.cuesHeadDivergesFromSnapshot(doc.cues, preSnap)
                    : false;
                const divergesFromEngine = engineFb.length && timingSnapSafe(engineFb)
                    ? keep.cuesHeadDivergesFromSnapshot(doc.cues, engineFb)
                    : false;
                if (brokenHead || divergesFromPre || divergesFromEngine) pairNeedsRestore = true;
                resolvedTargets.push({
                    subPath,
                    key,
                    doc,
                    isSource,
                    engineFb,
                    preSnap,
                });
            }
            // Only force engine-pair restore when delivery *count* drifted (unpaired risk).
            // Blind restore whenever a healthy engine snap exists used to overwrite
            // viewing-punct / inline-filler polished ZH with pre-polish「…」text (XVSR/GVH batch).
            if (
                timingSnapSafe(zhEngineSnap)
                && timingSnapSafe(jaEngineSnap)
                && zhEngineSnap.length >= 8
                && jaEngineSnap.length >= 8
            ) {
                const zhRow = resolvedTargets.find((r) => !r.isSource);
                const zhLen = Array.isArray(zhRow?.doc?.cues) ? zhRow.doc.cues.length : 0;
                const drift = zhLen >= 8 && Math.abs(zhLen - zhEngineSnap.length) >= 2;
                if (drift) pairNeedsRestore = true;
            }

            let restoredAny = false;
            for (const row of resolvedTargets) {
                if (!pairNeedsRestore) continue;
                const { subPath, engineFb } = row;
                // Prefer cleaned engine pair only when its timeline is still trustworthy.
                const snap = timingSnapSafe(engineFb)
                    ? engineFb
                    : (timingSnapSafe(row.preSnap) ? row.preSnap : []);
                if (!snap.length) continue;

                let cues = snap.map((c, i) => ({
                    index: i + 1,
                    startMs: c.startMs,
                    endMs: c.endMs,
                    text: c.text,
                }));
                if (options.insertSoftwareCredit !== false) {
                    const lang = resolveCreditLangForPath(subPath, item, options);
                    const applied = creditCore.insertSoftwareCreditIntoCues(cues, {
                        isPro: true,
                        lang,
                        dualLineOrder: options.dualLineOrder,
                        mediaDurationMs: Number(options.mediaDurationMs) || undefined,
                    });
                    if (Array.isArray(applied?.cues)) cues = applied.cues;
                }
                const written = writeSubtitleDocument(subPath, {
                    cues,
                    format: row.doc.format,
                    header: row.doc.header,
                    backupMode: 'off',
                });
                if (written?.ok) {
                    restoredAny = true;
                    onLog?.(
                        `时间轴护栏 · ${path.basename(subPath)} · 已从`
                        + (snap === engineFb ? '任务结果' : '收尾前快照')
                        + '恢复（成对强制）',
                    );
                }
            }

            // Restore writes pre-polish text — re-fill blanks then viewing polish so「…」不回流。
            if (restoredAny && translateLike) {
                try {
                    const { applyPostBatchPipeline } = require('./post-batch-pipeline');
                    const zhOnly = resolvedTargets
                        .filter((r) => !r.isSource)
                        .map((r) => r.subPath)
                        .filter(Boolean);
                    if (zhOnly.length) {
                        const jaPathGuard = String(srcPath || item?.sourceSubtitlePath || '').trim();
                        let jaCuesGuard = [];
                        if (jaPathGuard) {
                            try {
                                const jaDocGuard = readSubtitleDocument(jaPathGuard);
                                if (jaDocGuard?.ok) jaCuesGuard = jaDocGuard.cues || [];
                            } catch { /* optional */ }
                        }
                        const detFillZhOnly = (label) => {
                            try {
                                const mtSanitize = require('../src/js/mt-sanitize-core');
                                if (
                                    !jaCuesGuard.length
                                    || typeof mtSanitize.fillBlankZhSlotsFromJa !== 'function'
                                ) {
                                    return;
                                }
                                let filledN = 0;
                                for (const zhPath of zhOnly) {
                                    if (
                                        jaPathGuard
                                        && path.resolve(jaPathGuard) === path.resolve(zhPath)
                                    ) {
                                        continue;
                                    }
                                    const zhDoc = readSubtitleDocument(zhPath);
                                    if (!zhDoc?.ok) continue;
                                    const filled = mtSanitize.fillBlankZhSlotsFromJa(
                                        zhDoc.cues || [],
                                        jaCuesGuard,
                                    );
                                    if (!(filled?.filled > 0)) continue;
                                    const written = writeSubtitleDocument(zhPath, {
                                        cues: filled.cues,
                                        format: zhDoc.format,
                                        header: zhDoc.header,
                                        backupMode: 'off',
                                    });
                                    if (written?.ok) filledN += filled.filled;
                                }
                                if (filledN > 0) onLog?.(`${label} ${filledN} 条`);
                            } catch (errFill) {
                                onLog?.(`${label}跳过：${errFill.message || errFill}`);
                            }
                        };
                        detFillZhOnly('时间轴护栏后 · 确定性补全');
                        applyPostBatchPipeline(zhOnly, {
                            ...options,
                            engineTask,
                            sourceSubtitlePath: srcPath || options.sourceSubtitlePath || '',
                            postBatchCpsSplit: false,
                        }, { onLog });
                        onLog?.('时间轴护栏后 · 已重跑观影精简');
                        // Viewing polish can re-blank slots — fill again before gate.
                        detFillZhOnly('观影精简后 · 确定性补全');
                    }
                } catch (err) {
                    onLog?.(`护栏后观影精简跳过：${err.message || err}`);
                }
            }

            // Last resort: dead ZH + healthy JA → positional rematerialize (keeps ZH text).
            try {
                const { rematerializeSubtitlePairFiles } = require('./mt-pair-rematerialize');
                const jaTarget = resolvedTargets.find((r) => r.isSource)
                    || (srcPath ? { subPath: srcPath } : null);
                for (const row of resolvedTargets) {
                    if (row.isSource) continue;
                    if (!jaTarget?.subPath) continue;
                    const zhDoc = readSubtitleDocument(row.subPath);
                    const jaDoc = readSubtitleDocument(jaTarget.subPath);
                    if (!zhDoc?.ok || !jaDoc?.ok) continue;
                    if (!keep.cuesHaveBrokenTimeline?.(zhDoc.cues)
                        && !keep.cuesLackValidTiming?.(zhDoc.cues)) {
                        continue;
                    }
                    if (keep.cuesHaveBrokenTimeline?.(jaDoc.cues)
                        || keep.cuesLackValidTiming?.(jaDoc.cues)) {
                        continue;
                    }
                    const rem = rematerializeSubtitlePairFiles(row.subPath, jaTarget.subPath, {
                        force: true,
                        preferPositional: true,
                        backupMode: 'off',
                    });
                    if (rem?.written) {
                        onLog?.(
                            `时间轴护栏 · ${path.basename(row.subPath)} · 已按原文重铺（译文轴失效）`,
                        );
                    }
                }
            } catch { /* optional */ }
        } catch (err) {
            // Fail-closed signal: do not silently stamp a broken ZH timeline as ok.
            onLog?.(`时间轴护栏失败：${err.message || err}`);
            try {
                const keepChk = require('./transcript-keep');
                const { readSubtitleDocument: readSubDoc } = require('./extensions-bridge');
                const zhCheck = String(
                    item?.targetSubtitlePath
                    || item?.subtitlePath
                    || outPaths?.targetSubtitlePath
                    || outPaths?.subtitlePath
                    || '',
                ).trim();
                if (zhCheck) {
                    const doc = readSubDoc(zhCheck);
                    if (doc?.ok && (
                        keepChk.cuesHaveBrokenTimeline?.(doc.cues)
                        || keepChk.cuesLackValidTiming?.(doc.cues)
                    )) {
                        onLog?.(`时间轴护栏 · ${path.basename(zhCheck)} · 译文时间轴仍异常，请检查成片`);
                        if (item && typeof item === 'object') {
                            item.timingGuardFailed = true;
                            item.timingGuardError = String(err.message || err);
                        }
                    }
                }
            } catch { /* best-effort diagnostics only */ }
        }
    }

    // Absolute last file mutation before script convert / gate recount: fill → drop → fill
    // so viewing/timing restore cannot leave recoverable「…」that worsen 片中→收尾.
    if (translateLike) {
        const runFinalDetFill = (label) => {
            try {
                const mtSanitize = require('../src/js/mt-sanitize-core');
                const { readSubtitleDocument, writeSubtitleDocument } = require('./extensions-bridge');
                const batchPostprocessPlan = require('./engine-batch-postprocess-plan');
                const uniqueZh = batchPostprocessPlan.collectUniqueZhSubtitlePaths(item, {
                    resolve: path.resolve,
                    existsSync: (p) => require('fs').existsSync(p),
                });
                const jaPath = String(item?.sourceSubtitlePath || '').trim();
                let jaCues = [];
                if (jaPath) {
                    const jaDoc = readSubtitleDocument(jaPath);
                    if (jaDoc?.ok) jaCues = jaDoc.cues || [];
                }
                if (!jaCues.length || typeof mtSanitize.fillBlankZhSlotsFromJa !== 'function') {
                    return 0;
                }
                let totalFilled = 0;
                for (const zhPath of uniqueZh) {
                    if (path.resolve(zhPath) === path.resolve(jaPath)) continue;
                    const zhDoc = readSubtitleDocument(zhPath);
                    if (!zhDoc?.ok) continue;
                    const filled = mtSanitize.fillBlankZhSlotsFromJa(zhDoc.cues || [], jaCues);
                    if (!(filled?.filled > 0)) continue;
                    totalFilled += filled.filled;
                    writeSubtitleDocument(zhPath, {
                        cues: filled.cues,
                        format: zhDoc.format,
                        header: zhDoc.header,
                        backupMode: 'off',
                    });
                }
                if (totalFilled > 0) {
                    onLog?.(`${label} ${totalFilled} 条`);
                }
                return totalFilled;
            } catch (err) {
                onLog?.(`${label}跳过：${err.message || err}`);
                return 0;
            }
        };
        runFinalDetFill('收尾确定性补全省略号');
        await runDropUselessEllipsisPass(item, options, {
            engineTask,
            onProgress,
            onLog,
        });
        // Second drop after det-fill can surface newly classified ASR debris
        // (e.g. 首りゃす) that was previously counted as lexical_blank recover.
        await runDropUselessEllipsisPass(item, options, {
            engineTask,
            onProgress,
            onLog,
        });
        runFinalDetFill('门禁前确定性补全省略号');
    }

    // OpenCC AFTER timing restore + ellipsis. GalTransl / force pair-restore rewrites ZH
    // from Simplified engine snaps; converting earlier leaves 成片 stuck in 简体 (#72).
    // Yue/zh 听写选繁体时也要跑（task=transcribe，无 MT）。
    const scriptSourceNeedsVariant = (() => {
        const lang = String(options.language || options.sourceLanguage || '').trim().toLowerCase();
        return lang === 'yue' || lang === 'zh-yue' || lang === 'cantonese'
            || lang === 'zh' || lang === 'zh-cn' || lang === 'zh-hans';
    })();
    if ((translateLike || scriptSourceNeedsVariant) && chineseVariant !== 'simplified') {
        await runChineseConvert(paths, chineseVariant, { engineTask, onProgress, onLog });
    }

    const underfillStats = polishMeta.underfillStats || {};
    return {
        ok: true,
        issueCount,
        paths,
        qcFixedMode,
        qcFixedWritten,
        qcFixedSummary,
        underfillLeft: Number(polishMeta.underfillLeft) || 0,
        underfillStats,
        bareHaLeft: Number(underfillStats.bareHa) || 0,
        underLickLeft: Number(underfillStats.underLick) || 0,
        blankRecovered: Number(blankMeta.recovered) || 0,
        blankLeft: Number(blankMeta.left) || 0,
        blankRounds: Number(blankMeta.blankRounds) || 0,
        qcLoopRetranscribed: Number(qcLoopMeta.retranscribed) || 0,
        qcLoopRetranslated: Number(qcLoopMeta.retranslated) || 0,
    };
}

module.exports = {
    normalizeQcFixMode,
    isTranslateLikeTask,
    buildItemRecord,
    resolvePostBatchQcScanOptions,
    scanDocIssueCount,
    scanPathIssueCount,
    scanItemPrimaryQcIssueCount,
    shouldSkipFakeGreetingForMt,
    runFinalMtSanitizePass,
    runBlankMtRetranslatePass,
    runDropUselessEllipsisPass,
    runFinalPostBatchPolish,
    runItemPostTaskHandoff,
    resolveCreditLangForPath,
    isSourceTrackSubtitlePath,
};
