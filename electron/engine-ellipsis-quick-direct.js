/**
 * Inference / GalTransl: after 译后清洗, single-cue 直译 of leftover …
 * Default: one pass only. Post-task always follows with blank-MT final
 * (recoverAllEllipsis); EXTRA rounds here were serial windowLines:1 burns
 * with almost no extra fills, then blank-MT re-hit the same slots.
 */
const path = require('path');
const { isPostTaskStopRequested, cancelledPostTaskResult } = require('./engine-batch-item');

/** Extra substantive rounds after first pass (0 = rely on blank-MT final). */
const EXTRA_SUBSTANTIVE_ROUNDS = 0;

/** Late-job cleanup band for nested Sakura chunk pct (avoid 97%→10% regression). */
const ELLIPSIS_QUICK_DIRECT_PCT_LO = 96;
const ELLIPSIS_QUICK_DIRECT_PCT_HI = 99;

/**
 * Map Sakura adapter-local 0–100 into cleanup band 96–99.
 * Non-finite / missing → mid-band 97.
 */
function mapEllipsisQuickDirectNestedPct(localPct) {
    const local = Number(localPct);
    if (!Number.isFinite(local) || local < 0) return 97;
    const clamped = Math.min(100, local);
    const span = ELLIPSIS_QUICK_DIRECT_PCT_HI - ELLIPSIS_QUICK_DIRECT_PCT_LO;
    return Math.round(ELLIPSIS_QUICK_DIRECT_PCT_LO + (clamped / 100) * span);
}

function resolveSentenceModelId(options = {}) {
    // Prefer sentence MT (hybrid / TG / Chimera) over chat polish model.
    return String(
        options.hybridMtModelId
        || options.engineLlmMtModel
        || options.engineMtModel
        || options.smartTranslateModelId
        || '',
    ).trim();
}

function mergeFilledCues(zhCues, translatedCues, isLiteralBlank) {
    const map = new Map();
    for (const c of translatedCues || []) {
        const idx = Number(c?.index);
        if (!Number.isInteger(idx)) continue;
        const text = String(c?.text ?? '').trim();
        if (!text || isLiteralBlank(text)) continue;
        map.set(idx, String(c.text ?? ''));
    }
    let filled = 0;
    const cues = (zhCues || []).map((c) => {
        const idx = Number(c.index);
        if (!Number.isInteger(idx) || !map.has(idx)) return c;
        filled += 1;
        return { ...c, text: map.get(idx) };
    });
    return { cues, filled };
}

function loadEllipsisPolicy() {
    try {
        return require('../src/js/hymt-ellipsis-policy-core');
    } catch {
        return null;
    }
}

/**
 * Keep only slots that policy says recover:lexical_blank on substantive JA.
 * Todo cues are JA source cues (text = JA); ZH is assumed blank「…」.
 */
function filterSubstantiveLexicalTodo(todo, policy) {
    if (!Array.isArray(todo) || !todo.length) return [];
    if (!policy?.planEllipsisSlotAction) return todo;
    return todo.filter((c) => {
        const ja = String(c?.text || '').trim();
        if (!ja) return false;
        if (policy.isSubstantiveJa && !policy.isSubstantiveJa(ja)) return false;
        const plan = policy.planEllipsisSlotAction(ja, '…', {}) || {};
        return plan.action === 'recover' && plan.reason === 'lexical_blank';
    });
}

/**
 * @returns {Promise<{ filled: number, left: number, skipped?: boolean, cancelled?: boolean, rounds?: number }>}
 */
async function runEllipsisQuickDirectPass(item, options = {}, ctx = {}) {
    const { engineTask, onProgress, onLog, event, shouldStop, signal } = ctx;
    let blankPolicy = null;
    try {
        blankPolicy = require('../src/js/blank-mt-retry-policy-core');
    } catch { /* optional */ }
    if (!blankPolicy?.isInferenceBlankDirectFinalize?.(options)) {
        return { filled: 0, left: 0, skipped: true };
    }
    const srcPath = String(item?.sourceSubtitlePath || '').trim();
    if (!srcPath) return { filled: 0, left: 0, skipped: true };

    const batchPostprocessPlan = require('./engine-batch-postprocess-plan');
    const uniqueZh = batchPostprocessPlan.collectUniqueZhSubtitlePaths(item, {
        resolve: path.resolve,
        existsSync: (p) => require('fs').existsSync(p),
    });
    if (!uniqueZh.length) return { filled: 0, left: 0, skipped: true };

    const sakuraCore = require('../src/js/sakura-translate-core');
    const { readSubtitleDocument, writeSubtitleDocument } = require('./extensions-bridge');
    const { runSakuraTranslate } = require('./sakura-translate');
    const ellipsisPolicy = loadEllipsisPolicy();
    const modelId = resolveSentenceModelId(options);
    const isLiteralBlank = typeof sakuraCore.isLiteralBlankTranslation === 'function'
        ? (t) => sakuraCore.isLiteralBlankTranslation(t)
        : (t) => {
            const s = String(t || '').trim();
            return !s || /^(?:\.\.\.|……|…)+$/.test(s);
        };

    const maxRounds = 1 + Math.max(0, Number(options.ellipsisQuickDirectExtraRounds) || EXTRA_SUBSTANTIVE_ROUNDS);
    let totalFilled = 0;
    let left = 0;
    let roundsRun = 0;
    /** Indexes that already burned LLM / stayed blank — follow-up blank-MT must skip LLM. */
    const attemptedIndexes = new Set();

    for (const zhPath of uniqueZh) {
        if (isPostTaskStopRequested({ shouldStop, signal })) {
            return cancelledPostTaskResult({ filled: totalFilled, left, rounds: roundsRun });
        }
        let zhDoc = readSubtitleDocument(zhPath);
        const jaDoc = readSubtitleDocument(srcPath);
        if (!zhDoc?.ok || !jaDoc?.ok) continue;

        let workingCues = zhDoc.cues || [];
        let pathFilled = 0;

        for (let round = 0; round < maxRounds; round += 1) {
            if (isPostTaskStopRequested({ shouldStop, signal })) {
                return cancelledPostTaskResult({ filled: totalFilled, left, rounds: roundsRun });
            }
            let todo = typeof sakuraCore.collectCuesForEllipsisQuickDirect === 'function'
                ? sakuraCore.collectCuesForEllipsisQuickDirect(jaDoc.cues, workingCues, { maxCount: 1e9 })
                : [];
            // Round 0: all collectable blanks; later rounds: substantive lexical only.
            if (round > 0) {
                todo = filterSubstantiveLexicalTodo(todo, ellipsisPolicy);
            } else if (ellipsisPolicy?.planEllipsisSlotAction) {
                // Still skip explicit delete-class JA on the first pass.
                todo = todo.filter((c) => {
                    const ja = String(c?.text || '').trim();
                    const plan = ellipsisPolicy.planEllipsisSlotAction(ja, '…', {}) || {};
                    return plan.action !== 'delete';
                });
            }
            if (!todo.length) break;

            // Det-fill stock shorts BEFORE LLM — otherwise へー/たい/失礼しま burn a
            // Sakura pass and often come back as bare「…」.
            if (ellipsisPolicy?.deterministicEllipsisFill || ellipsisPolicy?.planEllipsisSlotAction) {
                const detCues = [];
                const stillTodo = [];
                for (const c of todo) {
                    const ja = String(c?.text || '').trim();
                    const plan = ellipsisPolicy.planEllipsisSlotAction?.(ja, '…', {}) || null;
                    let fill = String(plan?.fill || '').trim();
                    if (!fill || fill === '…') {
                        fill = String(ellipsisPolicy.deterministicEllipsisFill?.(ja, options) || '').trim();
                    }
                    if (fill && fill !== '…' && !isLiteralBlank(fill)) {
                        detCues.push({ index: c.index, text: fill });
                    } else {
                        stillTodo.push(c);
                    }
                }
                if (detCues.length) {
                    const detMerged = mergeFilledCues(workingCues, detCues, isLiteralBlank);
                    pathFilled += detMerged.filled;
                    totalFilled += detMerged.filled;
                    workingCues = detMerged.cues;
                    if (detMerged.filled > 0) {
                        writeSubtitleDocument(zhPath, {
                            cues: workingCues,
                            format: zhDoc.format,
                            header: zhDoc.header,
                            backupMode: 'off',
                        });
                        onLog?.(`省略号直译 · ${path.basename(zhPath)} · 确定性回填 ${detMerged.filled} 条`);
                    }
                }
                todo = stillTodo;
            }
            if (!todo.length) break;

            for (const c of todo) {
                const idx = Number(c?.index);
                if (Number.isInteger(idx)) attemptedIndexes.add(idx);
            }
            roundsRun += 1;
            onProgress?.({
                stage: 'cleanup',
                percent: 97,
                detail: `省略号直译 ${todo.length} 条…`,
                itemStage: 'cleanup',
            });
            onLog?.(
                round === 0
                    ? `省略号直译 · ${path.basename(zhPath)} · ${todo.length} 条（编辑器同款邻窗）`
                    : `省略号直译补轮 ${round + 1}/${maxRounds} · ${path.basename(zhPath)} · ${todo.length} 条（实词空白）`,
            );

            // Same model + neighbor window as editor「批量重译」(… equals) — not
            // storm-hardened windowLines:1, which left mass lexical「…」that the
            // editor could fill with one click.
            let parity = {
                editorParity: true,
                windowLines: 8,
                _blankRetry: false,
                _skipBlankRetry: true,
                hyMtMinimalPrompt: false,
            };
            try {
                const blankMt = require('./engine-blank-mt-retry');
                if (typeof blankMt.resolveEditorParitySakuraBlankOpts === 'function') {
                    parity = blankMt.resolveEditorParitySakuraBlankOpts(modelId);
                }
            } catch { /* keep defaults */ }
            const win = Math.max(1, Number(parity.windowLines) || 8);
            const mt = await runSakuraTranslate({
                cues: todo,
                modelId,
                glossary: options.glossary,
                windowLines: win,
                // Full-track neighbors so sparse blanks still see dialogue context.
                contextSourceCues: jaDoc.cues,
                contextTranslatedCues: workingCues,
                _ellipsisQuickDirect: true,
                _blankRetry: parity._blankRetry === true,
                _skipBlankRetry: parity._skipBlankRetry !== false,
                // Main MT already quality-retried; do not re-spin 漏翻 on neighbors.
                _skipQualityRetry: true,
                hyMtMinimalPrompt: parity.hyMtMinimalPrompt === true,
                _skipMtSanitize: true,
                _skipFinalEllipsisDirect: true,
                _skipAlignAudit: true,
                _batchMode: true,
                _skipComputeLock: true,
                contentProfile: options.contentProfile || options.senseProfile,
                senseProfile: options.senseProfile || options.contentProfile,
                skipFakeGreeting: true,
                smartTranslateFaithfulTone: options.smartTranslateFaithfulTone || options.faithfulTone,
                faithfulTone: options.faithfulTone || options.smartTranslateFaithfulTone,
                sakuraNsfwPrompt: options.sakuraNsfwPrompt,
                applyNsfwLexicon: options.applyNsfwLexicon,
                subtitleTargetLang: options.subtitleTargetLang || options.targetLang,
                targetLang: options.targetLang || options.subtitleTargetLang,
                event,
                signal,
                shouldStop,
                onProgress: (info) => {
                    // Sakura chunk pct is local 0–100; remap into late cleanup band.
                    onProgress?.({
                        stage: 'cleanup',
                        percent: mapEllipsisQuickDirectNestedPct(info?.pct ?? info?.percent),
                        detail: info?.detail || '省略号直译…',
                        itemStage: 'cleanup',
                    });
                },
                onLog,
            });
            if (mt?.cancelled || mt?.code === 'cancelled' || isPostTaskStopRequested({ shouldStop, signal })) {
                return cancelledPostTaskResult({ filled: totalFilled, left, rounds: roundsRun });
            }
            const merged = mergeFilledCues(workingCues, mt?.cues || [], isLiteralBlank);
            pathFilled += merged.filled;
            totalFilled += merged.filled;
            workingCues = merged.cues;
            if (merged.filled > 0) {
                writeSubtitleDocument(zhPath, {
                    cues: workingCues,
                    format: zhDoc.format,
                    header: zhDoc.header,
                    backupMode: 'off',
                });
            }
            // No progress on a substantive-only round → stop early.
            if (round > 0 && merged.filled === 0) break;
        }

        const stillRaw = typeof sakuraCore.collectCuesForEllipsisQuickDirect === 'function'
            ? sakuraCore.collectCuesForEllipsisQuickDirect(jaDoc.cues, workingCues, { maxCount: 1e9 })
            : [];
        const still = filterSubstantiveLexicalTodo(stillRaw, ellipsisPolicy);
        left += still.length;
        for (const c of still) {
            const idx = Number(c?.index);
            if (Number.isInteger(idx)) attemptedIndexes.add(idx);
        }
        onLog?.(
            pathFilled
                ? `省略号直译完成 ${pathFilled} 条${still.length ? `（实词仍剩 ${still.length}）` : ''} · ${path.basename(zhPath)}`
                : `省略号直译无进展 · ${path.basename(zhPath)}`,
        );
    }
    return {
        filled: totalFilled,
        left,
        rounds: roundsRun,
        attemptedIndexes: [...attemptedIndexes],
        exhaustedIndexes: [...attemptedIndexes],
    };
}

module.exports = {
    runEllipsisQuickDirectPass,
    mergeFilledCues,
    resolveSentenceModelId,
    filterSubstantiveLexicalTodo,
    mapEllipsisQuickDirectNestedPct,
    EXTRA_SUBSTANTIVE_ROUNDS,
    ELLIPSIS_QUICK_DIRECT_PCT_LO,
    ELLIPSIS_QUICK_DIRECT_PCT_HI,
};
