/**
 * Pro ASR semantic repair runner (LLM inference on JA source cues).
 */
const core = require('../src/js/asr-semantic-repair-core');
const { readAdvancedDoc } = require('./advanced-license-data');
const { requireAsrSemanticRepair } = require('./advanced-gates');
const { asPlainObject, asString } = require('./ipc-validate');

function loadReconstructCore() {
    const { loadClosedContextReconstructCore } = require('./advanced-closed-api');
    return loadClosedContextReconstructCore();
}

function missingReconstructCoreError() {
    return {
        ok: false,
        error: '未找到闭源转录语义校正模块（安装目录 _advanced）。请使用完整发行包或重新安装。',
        code: 'advanced_module_missing',
    };
}

function emitRepairLoadProgress(onProgress, info) {
    if (typeof onProgress !== 'function') return;
    const message = String(info?.message || info?.detail || '').trim();
    if (!message) return;
    try {
        onProgress({
            stage: 'asr_semantic_repair',
            detail: message,
            percent: Number.isFinite(Number(info?.percent)) ? Number(info.percent) : 50,
            itemDualPhase: 'source',
        });
    } catch (_) { /* ignore */ }
}

function releaseManagedLlmAfterJob(llm, input = {}) {
    if (llm?.source !== 'managed') return;
    if (input._batchMode || input._engineExternalMt) return;
    if (input.signal?.aborted) {
        try { require('./advanced-llama-server').stopLlamaServer(); } catch (_) { /* ignore */ }
        return;
    }
    try { require('./advanced-llama-server').scheduleIdleStop(); } catch (_) { /* ignore */ }
}

/**
 * Apply repair updates with optional Laya accept/revert on substantial / soft-drift edits.
 */
async function applyRepairUpdatesWithLayaGate(cues, updates, {
    allowIndexes,
    langKey,
    options = {},
    signal,
    onLog,
} = {}) {
    const applyOpts = { allowIndexes, langKey, ...options };
    const split = typeof core.splitRepairUpdatesForLayaGate === 'function'
        ? core.splitRepairUpdatesForLayaGate(cues, updates, applyOpts)
        : { direct: updates, gated: [], hardReject: [] };

    let working = cues;
    let rejected = Number(split.hardReject?.length) || 0;
    let skippedTrivial = 0;
    let layaAccepted = 0;
    let layaReverted = 0;

    if (split.direct?.length) {
        const applied = core.applyRepairUpdates(working, split.direct, applyOpts);
        working = applied.cues;
        rejected += Number(applied.rejected) || 0;
        skippedTrivial += Number(applied.skippedTrivial) || 0;
    }

    if (split.gated?.length) {
        let gatedAccepted = split.gated.map((g) => ({ index: g.index, text: g.text || g.after }));
        try {
            const { prepareJevDecideReady, decideChoiceChunks } = require('./jev-decide');
            const auth = await prepareJevDecideReady(options);
            if (auth.ok) {
                const built = core.buildRepairGateJevRequest(split.gated);
                if (built.items?.length) {
                    const decided = await decideChoiceChunks({
                        auth,
                        items: built.items,
                        buildRequest: (chunk) => core.buildRepairGateJevRequest(chunk),
                        partition: (answers, chunk, minConfidence) => (
                            core.partitionRepairGateJevAnswers(answers, chunk, minConfidence)
                        ),
                        signal,
                        timeoutMs: 30000,
                    });
                    const acceptIds = new Set(
                        (decided.accept || []).map((x) => String(x.id || `r${x.index}`)),
                    );
                    const rejectIds = new Set(
                        (decided.reject || []).map((x) => String(x.id || `r${x.index}`)),
                    );
                    // Undecided soft-fail: apply as today (trust LLM) unless softLengthDrift
                    gatedAccepted = [];
                    for (const g of split.gated) {
                        const id = String(g.id || `r${g.index}`);
                        if (rejectIds.has(id)) {
                            layaReverted += 1;
                            rejected += 1;
                            continue;
                        }
                        if (acceptIds.has(id) || !g.softLengthDrift) {
                            if (acceptIds.has(id)) layaAccepted += 1;
                            gatedAccepted.push({ index: g.index, text: g.text || g.after });
                            continue;
                        }
                        // soft length-drift without confident Laya accept → keep reject
                        rejected += 1;
                        layaReverted += 1;
                    }
                    if (layaAccepted || layaReverted) {
                        onLog?.(
                            `转录语义校正：Laya 门控采纳 ${layaAccepted} / 回退 ${layaReverted}`,
                        );
                    }
                }
            }
        } catch (_) { /* soft-fail → apply gated as-is except softLengthDrift */ }

        if (gatedAccepted.length) {
            const applied = core.applyRepairUpdates(working, gatedAccepted, applyOpts);
            working = applied.cues;
            rejected += Number(applied.rejected) || 0;
            skippedTrivial += Number(applied.skippedTrivial) || 0;
        }
    }

    return {
        cues: working,
        rejected,
        skippedTrivial,
        layaAccepted,
        layaReverted,
    };
}

async function resolveRepairLlm(doc, input = {}) {
    const { resolveAdvancedLlmConfig } = require('./advanced-llm-resolve');
    const { logAdvancedLlmToEngine } = require('./advanced-llm-log');
    const dryRun = !!input.dryRun
        || !!doc.reconstructMock
        || String(process.env.TRANSUB_ADVANCED_RECONSTRUCT_MOCK || '').trim() === '1'
        || String(process.env.TRANSUB_ADVANCED_RECONSTRUCT_MOCK || '').trim().toLowerCase() === 'true';
    if (dryRun) {
        return { ok: true, dryRun: true, source: 'mock' };
    }
    const llm = await resolveAdvancedLlmConfig(doc, {
        requireReconstructCapable: true,
        afterAsr: input.afterAsr === true,
        signal: input.signal,
        onProgress: (info) => emitRepairLoadProgress(input.onProgress, info),
    });
    if (!llm.ok) return llm;
    if (llm.remappedFrom) {
        const fromLabel = String(llm.remappedFrom);
        const toLabel = String(llm.modelName || llm.modelId || llm.model || '');
        input.onLog?.(
            `转录语义校正：语境位误选翻译专用模型「${fromLabel}」，已改用对话模型「${toLabel}」`,
        );
    }
    logAdvancedLlmToEngine(llm, { feature: '转录语义校正' });
    return llm;
}

/**
 * @param {object[]} engineOrMsCues
 * @param {object} [input]
 * @returns {Promise<{ ok: boolean, cues?: object[], engineCues?: object[], changed?: number, summary?: string, skipped?: boolean, reason?: string, error?: string, code?: string }>}
 */
async function runAsrSemanticRepairOnCues(engineOrMsCues, input = {}) {
    const gate = requireAsrSemanticRepair();
    if (!gate.ok) return gate;

    const options = asPlainObject(input.options || input);
    if (!core.shouldRunAsrSemanticRepair(options)) {
        return { ok: true, skipped: true, reason: 'mode_off' };
    }

    // Always go through engineCuesToRepairMs — it accepts both second-based engine cues
    // and already-ms cues. Do not treat `index` as proof of ms timing (that zeroed
    // MFYD-185 / any ASR row shaped like `{index, start, end, text}`).
    let cues = core.engineCuesToRepairMs(engineOrMsCues);
    if (!cues.length) {
        return { ok: true, skipped: true, reason: 'no_cues' };
    }

    const mode = core.resolveRepairMode(options);
    const targets = core.selectRepairTargets(cues, {
        ...options,
        annotations: input.annotations,
    });
    if (!targets.length) {
        return {
            ok: true,
            skipped: true,
            reason: 'no_targets',
            summary: core.summarizeRepairPlan(targets, mode),
            cues,
            engineCues: core.repairMsToEngineCues(cues),
        };
    }

    const targetIndexes = targets.map((t) => t.index);
    const beforeTexts = cues.map((c) => String(c.text || '').trim());
    const targetIndexSet = new Set(targetIndexes);
    const payloadIndexes = core.expandIndexesWithNeighbors(
        targetIndexes,
        cues.length,
        input.neighborRadius,
    );
    const payload = core.buildRepairCuePayload(cues, payloadIndexes, targetIndexSet);
    const langKey = core.resolveRepairLanguageKey(options, cues);
    const repairCtx = core.buildRepairContext({
        ...options,
        glossary: input.glossary ?? options.glossary,
        primaryAsr: input.primaryAsr ?? options.primaryAsr ?? options.engineAsrModel,
        asrSemanticRepairNote: asString(input.note, 2000).trim(),
    }, cues);
    const doc = readAdvancedDoc().doc;
    const dryRun = !!input.dryRun
        || !!doc.reconstructMock
        || String(process.env.TRANSUB_ADVANCED_RECONSTRUCT_MOCK || '').trim() === '1';

    let llm = { ok: true, dryRun: true, source: 'mock' };
    let totalRejected = 0;
    let totalSkippedTrivial = 0;
    try {
        llm = await resolveRepairLlm(doc, input);
        if (!llm.ok) return llm;

        if (llm.dryRun) {
            const updates = core.mockRepairUpdates(cues, targets);
            const applied = await applyRepairUpdatesWithLayaGate(cues, updates, {
                allowIndexes: targetIndexes,
                langKey,
                options,
                signal: input.signal,
                onLog: input.onLog,
            });
            totalRejected += Number(applied.rejected) || 0;
            totalSkippedTrivial += Number(applied.skippedTrivial) || 0;
            cues = applied.cues;
        } else {
            const reconstructCore = loadReconstructCore();
            if (!reconstructCore || typeof reconstructCore.chunkCues !== 'function') {
                return missingReconstructCoreError();
            }
            const { chatCompletions } = require('./advanced-llm-client');
            const chunks = reconstructCore.chunkCues(payload, {
                windowCues: mode === core.MODE_THOROUGH ? 24 : 18,
                overlapCues: 1,
            });
            const allUpdates = [];
            let parseFailures = 0;
            const parseFailureSnippets = [];
            let emptyApplyChunks = 0;
            const autoEarlyStopEmpty = mode === core.MODE_AUTO
                ? Math.max(1, Math.min(4, Number(input.autoEarlyStopEmptyChunks) || 2))
                : 0;
            for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx += 1) {
                const chunk = chunks[chunkIdx];
                emitRepairLoadProgress(input.onProgress, {
                    message: `转录语义校正 ${chunkIdx + 1}/${chunks.length}…`,
                    percent: 50,
                });
                if (input.signal?.aborted) {
                    return { ok: false, error: '已取消', code: 'aborted' };
                }
                const messages = core.buildRepairChatMessages(chunk.cues, {
                    ...options,
                    allCues: cues,
                    glossary: input.glossary ?? options.glossary,
                    primaryAsr: input.primaryAsr ?? options.primaryAsr ?? options.engineAsrModel,
                    asrSemanticRepairNote: asString(input.note, 2000).trim(),
                    note: asString(input.note, 2000).trim() || core.buildRepairNote(repairCtx),
                });
                const llmOpts = {
                    apiKey: llm.apiKey,
                    baseUrl: llm.baseUrl,
                    model: llm.model,
                    messages,
                    temperature: 0.15,
                    timeoutMs: 120000,
                    signal: input.signal,
                    enableThinking: false,
                    ignoreReasoning: true,
                    max_tokens: core.estimateRepairMaxTokens(chunk.cues.length),
                };
                let res = await chatCompletions(llmOpts);
                if (!res?.ok) {
                    return {
                        ok: false,
                        error: res?.error || '转录语义校正失败',
                        code: res?.code || 'llm_failed',
                        partialChanged: 0,
                    };
                }
                let content = res.content || res.text || res.message || '';
                let parsed = reconstructCore.parseModelResponse(
                    content,
                    chunk.cues.map((c) => c.index),
                );
                if (!parsed.ok) {
                    // Do not echo raw <think> CoT as assistant — that reinforces thinking.
                    // Prefer stripped JSON residue; if none, only re-ask with /no_think.
                    const cleanedAssistant = typeof reconstructCore.stripThinkBlocks === 'function'
                        ? reconstructCore.stripThinkBlocks(content)
                        : String(content || '');
                    const retryUser = '上次输出无法解析。请只输出一个 JSON 对象：'
                        + '{"cues":[{"index":0,"text":"..."}]}，'
                        + '覆盖本批每个 index 各一条，不要解释、不要 Markdown、不要输出思考过程。\n'
                        + '/no_think';
                    const retryMessages = cleanedAssistant
                        ? [
                            ...messages,
                            { role: 'assistant', content: cleanedAssistant.slice(0, 1200) },
                            { role: 'user', content: retryUser },
                        ]
                        : [
                            ...messages,
                            { role: 'user', content: retryUser },
                        ];
                    res = await chatCompletions({
                        ...llmOpts,
                        messages: retryMessages,
                        temperature: 0.05,
                        enableThinking: false,
                        ignoreReasoning: true,
                    });
                    if (res?.ok) {
                        content = res.content || res.text || res.message || '';
                        parsed = reconstructCore.parseModelResponse(
                            content,
                            chunk.cues.map((c) => c.index),
                        );
                    }
                }
                if (!parsed.ok) {
                    parseFailures += 1;
                    const snippet = parsed.snippet || core.snippetRepairModelOutput(content);
                    parseFailureSnippets.push(snippet);
                    input.onLog?.(
                        `转录语义校正解析失败（${chunkIdx + 1}/${chunks.length}）: ${snippet}`,
                    );
                    if (autoEarlyStopEmpty) {
                        emptyApplyChunks += 1;
                        if (emptyApplyChunks >= autoEarlyStopEmpty) {
                            input.onLog?.(
                                `转录语义校正（自动）：连续 ${emptyApplyChunks} 批无有效改动，提前结束`,
                            );
                            break;
                        }
                    }
                    continue;
                }
                if (parsed.incomplete?.length) {
                    const orig = new Map(chunk.cues.map((c) => [c.index, c.text]));
                    for (const idx of parsed.incomplete) {
                        parsed.cues.push({ index: idx, text: orig.get(idx) || '' });
                    }
                }
                const origMap = new Map(chunk.cues.map((c) => [Number(c.index), String(c.text || '').trim()]));
                let chunkMeaningful = 0;
                for (const row of parsed.cues) {
                    const text = String(row?.text ?? '').trim();
                    if (!text) continue;
                    const idx = Number(row.index);
                    allUpdates.push({ index: idx, text });
                    if (text !== (origMap.get(idx) || '')) chunkMeaningful += 1;
                }
                if (autoEarlyStopEmpty) {
                    if (chunkMeaningful === 0) {
                        emptyApplyChunks += 1;
                        if (emptyApplyChunks >= autoEarlyStopEmpty) {
                            input.onLog?.(
                                `转录语义校正（自动）：连续 ${emptyApplyChunks} 批无有效改动，提前结束`,
                            );
                            break;
                        }
                    } else {
                        emptyApplyChunks = 0;
                    }
                }
            }
            if (!allUpdates.length && parseFailures > 0) {
                return {
                    ok: false,
                    error: '模型未返回有效校正',
                    code: 'parse_empty',
                    snippet: parseFailureSnippets[0] || '',
                };
            }
            const applied = await applyRepairUpdatesWithLayaGate(cues, allUpdates, {
                allowIndexes: targetIndexes,
                langKey,
                options,
                signal: input.signal,
                onLog: input.onLog,
            });
            totalRejected += Number(applied.rejected) || 0;
            totalSkippedTrivial += Number(applied.skippedTrivial) || 0;
            cues = applied.cues;
        }

        let domainChanged = 0;
        try {
            if (core.isJaLanguage(options)) {
                const mtSanitize = require('../src/js/mt-sanitize-core');
                if (typeof mtSanitize.correctJaAsrDomainMishearsInCues === 'function') {
                    const pinned = mtSanitize.correctJaAsrDomainMishearsInCues(cues);
                    cues = pinned.cues || cues;
                    domainChanged = Number(pinned.changed) || 0;
                }
            }
        } catch (_) { /* ignore */ }

        const engineCues = core.repairMsToEngineCues(cues);
        const changedIndexes = targetIndexes.filter((idx) => (
            String(cues[idx]?.text || '').trim() !== beforeTexts[idx]
        ));
        const changed = changedIndexes.length;
        const audit = core.buildRepairAuditEntries(beforeTexts, cues, changedIndexes);
        const auditLines = core.formatRepairAuditLogLines(audit);
        const summary = core.formatRepairResultSummary({
            targets,
            mode,
            changed,
            rejected: totalRejected,
            skippedTrivial: totalSkippedTrivial,
            domainChanged,
        });

        return {
            ok: true,
            cues,
            engineCues,
            changed: changed + domainChanged,
            substantiveChanged: changed,
            changedIndexes,
            rejected: totalRejected,
            skippedTrivial: totalSkippedTrivial,
            audit,
            auditLines: changed > 0 ? auditLines : [],
            mode,
            targetCount: targetIndexes.length,
            summary,
            llmSource: llm.source || '',
        };
    } finally {
        releaseManagedLlmAfterJob(llm, input);
    }
}

async function runAsrSemanticRepairWithLock(source, input = {}) {
    const computeLock = require('./compute-task-lock');
    return computeLock.runWithComputeLockUnlessNested({
        kind: 'advanced_asr_semantic_repair',
        owner: 'Pro',
        source: 'asrSemanticRepair',
    }, input, () => runAsrSemanticRepairOnCues(source, input));
}

module.exports = {
    emitRepairLoadProgress,
    runAsrSemanticRepairOnCues,
    runAsrSemanticRepairWithLock,
};
