/**
 * Resolve an installed Sakura/GalTransl model and run sentence MT for smart-translate hybrid.
 */
const core = require('../src/js/smart-translate-hybrid-core');
const sakuraCatalog = require('../src/js/sakura-mt-catalog-core');
const llmFs = require('./advanced-llm-fs');
const { asString, asPlainObject } = require('./ipc-validate');

function listInstalledTranslateOnlyIds() {
    const ids = [];
    const seen = new Set();
    const push = (id) => {
        const key = String(id || '').trim();
        if (!key || seen.has(key.toLowerCase())) return;
        seen.add(key.toLowerCase());
        ids.push(key);
    };
    try {
        for (const entry of sakuraCatalog.listCatalog() || []) {
            if (llmFs.isModelInstalled(entry)) push(entry.id);
        }
    } catch (_) { /* ignore */ }
    return ids;
}

function resolveHybridPreferredId(input = {}) {
    return asString(
        input.preferredId
            || input.hybridMtModelId
            || input.engineLlmMtModel
            || input.engineMtModel,
        128,
    ).trim();
}

function resolveHybridChunkModelId(preferredId, targetOpts = {}) {
    let preferred = asString(preferredId, 128).trim();
    const installedIds = listInstalledTranslateOnlyIds();
    try {
        const hymtCore = require('../src/js/hymt-translate-core');
        if (hymtCore.isHyMtModel?.(preferred)) {
            const ladderOpts = {
                contentProfile: targetOpts.contentProfile || targetOpts.senseProfile,
                senseProfile: targetOpts.senseProfile || targetOpts.contentProfile,
                vramGb: targetOpts.vramGb,
                preferLargerHyMt: targetOpts.preferLargerHyMt,
                preferSmallerHyMt: targetOpts.preferSmallerHyMt,
            };
            if (typeof hymtCore.maybeDowngradeHyMtModelId === 'function') {
                preferred = hymtCore.maybeDowngradeHyMtModelId(preferred, installedIds, ladderOpts)
                    || preferred;
            }
            if (typeof hymtCore.maybeUpgradeHyMtModelId === 'function') {
                preferred = hymtCore.maybeUpgradeHyMtModelId(preferred, installedIds, ladderOpts)
                    || preferred;
            }
        }
    } catch { /* keep preferred */ }
    return core.pickHybridMtModelId({
        preferredId: preferred,
        installedIds,
        subtitleTargetLang: targetOpts.subtitleTargetLang,
        targetLang: targetOpts.targetLang,
        chineseSubtitleVariant: targetOpts.chineseSubtitleVariant,
        language: targetOpts.language,
        contentProfile: targetOpts.contentProfile,
        senseProfile: targetOpts.senseProfile,
        strongAv: targetOpts.strongAv,
        vramGb: targetOpts.vramGb,
    });
}

function modelLabel(modelId) {
    const id = asString(modelId, 128).trim();
    if (!id) return '';
    try {
        const entry = sakuraCatalog.findCatalogEntry(id);
        if (entry?.name) return entry.name;
    } catch (_) { /* ignore */ }
    try {
        const managedCatalog = require('../src/js/advanced-managed-llm-catalog-core');
        const entry = managedCatalog.findCatalogEntry(id);
        if (entry?.name) return entry.name;
    } catch (_) { /* ignore */ }
    return id;
}

/**
 * @param {{
 *   enabled?: *,
 *   language?: string,
 *   cues?: Array,
 *   preferredId?: string,
 * }} input
 */
function decideHybridChunkMt(input = {}) {
    const preferredId = resolveHybridPreferredId(input);
    // Explicit general LLM (星火 / Qwen / …) in the sentence slot: skip specialist
    // hybrid and let the dialogue model translate line-by-line — never remap to GalTransl.
    if (preferredId && !core.isTranslateOnlyLike(preferredId)) {
        return {
            ok: false,
            reason: 'not_translate_only',
            modelId: '',
            name: '',
            preferredId,
        };
    }
    const modelId = resolveHybridChunkModelId(preferredId, {
        targetLang: input.targetLang,
        subtitleTargetLang: input.subtitleTargetLang,
        chineseSubtitleVariant: input.chineseSubtitleVariant,
        language: input.language,
        contentProfile: input.contentProfile,
        senseProfile: input.senseProfile,
        strongAv: input.strongAv,
        vramGb: input.vramGb,
    });
    const gate = core.shouldUseHybridChunkMt({
        enabled: input.enabled,
        language: input.language,
        cues: input.cues,
        modelId,
        targetLang: input.targetLang,
        subtitleTargetLang: input.subtitleTargetLang,
        chineseSubtitleVariant: input.chineseSubtitleVariant,
        targetLanguage: input.targetLanguage,
    });
    return {
        ...gate,
        modelId: gate.ok ? modelId : '',
        name: gate.ok ? modelLabel(modelId) : '',
        preferredId,
    };
}

/**
 * Later engine batches already have a film brief — skip loading the chat LLM.
 */
function canRunHybridChunkOnly(input = {}) {
    const p = input && typeof input === 'object' ? input : {};
    if (!core.normalizeHybridMtOption(p.smartTranslateHybridMt)) {
        return { ok: false, reason: 'disabled' };
    }
    if (!(p.filmBrief || p.skipFilmBrief)) {
        return { ok: false, reason: 'need_brief' };
    }
    return decideHybridChunkMt({
        enabled: true,
        language: p.language || p.sourceLanguage,
        cues: p.cues,
        preferredId: resolveHybridPreferredId(p),
        targetLang: p.targetLang,
        subtitleTargetLang: p.subtitleTargetLang,
        chineseSubtitleVariant: p.chineseSubtitleVariant,
        targetLanguage: p.targetLanguage,
    });
}

/**
 * Prefer a small installed Instruct for film brief when hybrid will unload it.
 */
function pickHybridBriefModelId(requestedId) {
    const managedCatalog = require('../src/js/advanced-managed-llm-catalog-core');
    if (typeof managedCatalog.pickHybridBriefModelId !== 'function') {
        return asString(requestedId, 128).trim();
    }
    const installedIds = [];
    try {
        for (const entry of managedCatalog.listCatalog() || []) {
            if (managedCatalog.isTranslateOnlyModel(entry)) continue;
            if (llmFs.isModelInstalled(entry)) installedIds.push(entry.id);
        }
    } catch (_) { /* ignore */ }
    return managedCatalog.pickHybridBriefModelId({
        requestedId: asString(requestedId, 128).trim(),
        installedIds,
    }) || asString(requestedId, 128).trim();
}

function listInstalledChatModelIds() {
    const managedCatalog = require('../src/js/advanced-managed-llm-catalog-core');
    const ids = [];
    try {
        for (const entry of managedCatalog.listCatalog() || []) {
            if (managedCatalog.isTranslateOnlyModel(entry)) continue;
            if (llmFs.isModelInstalled(entry)) ids.push(entry.id);
        }
    } catch (_) { /* ignore */ }
    return ids;
}

function pickInstalledSmartTranslateModelId(requestedId) {
    const managedCatalog = require('../src/js/advanced-managed-llm-catalog-core');
    if (typeof managedCatalog.pickInstalledSmartTranslateModelId !== 'function') {
        return asString(requestedId, 128).trim();
    }
    // Chat path only — never keep Sakura/Gal/Hy-MT/TG/Hunyuan as dialog LLM.
    return managedCatalog.pickInstalledSmartTranslateModelId({
        requestedId: asString(requestedId, 128).trim(),
        installedIds: listInstalledChatModelIds(),
        forChat: true,
    }) || '';
}

function shouldSkipLlmFilmBrief(input = {}) {
    const decided = decideHybridChunkMt({
        enabled: input.enabled,
        language: input.language || input.sourceLanguage,
        cues: input.cues,
        preferredId: resolveHybridPreferredId(input),
        targetLang: input.targetLang,
        subtitleTargetLang: input.subtitleTargetLang,
        chineseSubtitleVariant: input.chineseSubtitleVariant,
        targetLanguage: input.targetLanguage,
    });
    return !!core.shouldSkipLlmFilmBrief({
        enabled: input.enabled,
        language: input.language || input.sourceLanguage,
        cues: input.cues,
        modelId: decided.modelId,
        llmSource: input.llmSource,
        hasByokKey: !!input.hasByokKey,
        filmBrief: input.filmBrief,
        skipFilmBrief: input.skipFilmBrief,
    });
}

/**
 * After a local chat-model film brief, free VRAM before loading Sakura.
 */
async function releaseChatLlmForHybridChunk(payload = {}) {
    const p = asPlainObject(payload);
    const preferredId = asString(p.preferredId, 128).trim();
    const modelId = resolveHybridChunkModelId(preferredId);
    if (!core.shouldReleaseChatLlmForHybridChunk({
        enabled: p.enabled,
        language: p.language || p.sourceLanguage,
        cues: p.cues,
        modelId,
        baseUrl: p.baseUrl,
    })) {
        return { released: false, modelId };
    }
    const onProgress = typeof p.onProgress === 'function' ? p.onProgress : null;
    const name = modelLabel(modelId);
    onProgress?.({
        phase: 'chunk',
        message: `影片简要已就绪，正在释放对话模型并加载 ${name || modelId}…`,
        pct: 9,
        hybridMt: true,
        hybridHandoff: true,
        hybridMtModelId: modelId,
    });
    try {
        const llama = require('./advanced-llama-server');
        if (typeof llama.stopLlamaServerAsync === 'function') {
            await llama.stopLlamaServerAsync();
        } else {
            llama.stopLlamaServer();
        }
    } catch (_) { /* ignore */ }
    const rawDelay = Number(p.vramReleaseMs);
    const wait = Number.isFinite(rawDelay)
        ? Math.max(0, Math.min(3000, rawDelay))
        : 400;
    if (wait > 0 && !p.signal?.aborted) {
        await new Promise((resolve) => setTimeout(resolve, wait));
    }
    return { released: true, modelId, name };
}

async function runHybridChunkTranslate(payload = {}) {
    const p = asPlainObject(payload);
    const { runSakuraTranslate } = require('./sakura-translate');
    const router = require('../src/js/mt-short-cue-router-core');
    const modelId = asString(p.modelId, 128).trim();
    if (!modelId) {
        return { ok: false, error: '缺少推理翻译模型', code: 'no_model' };
    }
    const onProgress = typeof p.onProgress === 'function' ? p.onProgress : null;
    const glossary = p.glossary && typeof p.glossary === 'object'
        ? p.glossary
        : core.glossaryObjectFromTerms([]);
    const castNames = Array.isArray(p.castNames)
        ? p.castNames
        : core.extractCastNames(glossary.entries);
    const cues = Array.isArray(p.cues) ? p.cues : [];
    // After ASR, swapping Sakura 1.5B → GalTransl 7B regularly OOMs / resets llama-server.
    // Murasaki is already a small subtitle MT — 1.5B short-cue hop wastes a full
    // load/unload and was a major reason dedicated hybrid felt “much slower”.
    const shortRouteExplicit = p.hybridShortCueRouting;
    const shortRouteEnabled = (() => {
        if (shortRouteExplicit === false || shortRouteExplicit === 0) return false;
        if (shortRouteExplicit === true || shortRouteExplicit === 1) return true;
        const v = String(shortRouteExplicit ?? '').trim().toLowerCase();
        if (v === 'false' || v === '0' || v === 'off' || v === 'no') return false;
        if (v === 'true' || v === '1' || v === 'on' || v === 'yes') return true;
        if (/murasaki/i.test(modelId)) return false;
        return true;
    })();
    const partition = router.partitionHybridMtCues(cues, {
        mainModelId: modelId,
        installedIds: listInstalledTranslateOnlyIds(),
        enabled: shortRouteEnabled,
        engineExternalMt: !!p._engineExternalMt,
        allowModelSwap: (() => {
            if (p._engineExternalMt) return false;
            if (!shortRouteEnabled) return false;
            try {
                const { isByokSentenceMtPreferred } = require('./sakura-mt-endpoint-resolve');
                if (isByokSentenceMtPreferred(null, p)) return false;
            } catch { /* ignore */ }
            return true;
        })(),
        minRouted: 8,
    });

    const sakuraCommon = {
        glossary,
        castNames,
        filmBrief: p.filmBrief && typeof p.filmBrief === 'object' ? p.filmBrief : null,
        nameMap: p.nameMap,
        sakuraNsfwPrompt: p.sakuraNsfwPrompt,
        nsfwPrompt: p.nsfwPrompt,
        contentProfile: p.contentProfile,
        senseProfile: p.senseProfile,
        faithfulTone: p.faithfulTone,
        smartTranslateFaithfulTone: p.smartTranslateFaithfulTone,
        translateStylePreset: p.translateStylePreset,
        translateStyleCustomNote: p.translateStyleCustomNote,
        applyNsfwLexicon: p.applyNsfwLexicon,
        presetId: p.presetId,
        timeoutMs: p.timeoutMs,
        signal: p.signal,
        dryRun: p.dryRun,
        fileName: p.fileName,
        sourcePath: p.sourcePath,
        path: p.path,
        chineseSubtitleVariant: p.chineseSubtitleVariant,
        subtitleTargetLang: p.subtitleTargetLang || p.targetLang,
        targetLang: p.targetLang || p.subtitleTargetLang,
        targetLanguage: p.targetLanguage,
        language: p.language || p.sourceLanguage,
        // Blank-retry must stay single-cue and must not re-run sakura whole-track
        // 对位审计 (same storm as engine-blank-mt-retry prefer-Sakura path).
        // Main pass: use model profile windows (Murasaki=3). Never default to 1 —
        // that made engine hybrid far slower than dedicated scripts and crashed llama.
        windowLines: typeof core.resolveHybridWindowLines === 'function'
            ? core.resolveHybridWindowLines({
                windowLines: p.windowLines,
                modelId,
                promptFamily: p.promptFamily,
                hyMtWindowLines: p.hyMtWindowLines,
                perfProfile: p.perfProfile,
                contentProfile: p.contentProfile || p.senseProfile,
                senseProfile: p.senseProfile || p.contentProfile,
                glossaryTerms: Array.isArray(p.glossaryTerms)
                    ? p.glossaryTerms
                    : (glossary && typeof glossary === 'object'
                        ? Object.keys(glossary).map((term) => ({
                            term,
                            translation: glossary[term],
                        }))
                        : undefined),
                hyMtMinimalPrompt: !!p.hyMtMinimalPrompt,
                _blankRetry: !!p._blankRetry,
                _skipAlignAudit: !!p._skipAlignAudit,
            })
            : ((p._blankRetry || p._skipAlignAudit)
                ? 1
                : Math.max(1, Math.min(8, Number(p.windowLines) || 3))),
        skipFakeGreeting: p.skipFakeGreeting,
        _blankRetry: !!p._blankRetry,
        _skipAlignAudit: !!p._skipAlignAudit || !!p._blankRetry,
        hyMtMinimalPrompt: !!p.hyMtMinimalPrompt,
        hyMtWindowLines: p.hyMtWindowLines,
        perfProfile: p.perfProfile,
        _batchMode: true,
        _skipComputeLock: true,
        _engineExternalMt: !!p._engineExternalMt,
    };

    const wrapHybridProgress = (modelLabelText, info) => {
        if (!onProgress) return;
        const detail = String(info?.detail || info?.message || '').trim();
        onProgress({
            ...info,
            phase: info?.phase === 'translate' ? 'chunk' : (info?.phase || 'chunk'),
            message: detail
                ? `混合句级（${modelLabelText}）：${detail}`
                : `混合句级（${modelLabelText}）…`,
            hybridMt: true,
            hybridMtModelId: modelId,
            hybridShortCueRouting: partition.routed > 0,
        });
    };

    let smallUpdates = [];
    let smallRouted = 0;
    let llmCuesToRun = cues;
    if (partition.routed > 0 && partition.smallModelId) {
        const smallName = modelLabel(partition.smallModelId);
        onProgress?.({
            phase: 'chunk',
            message: `混合句级：${partition.routed} 条超短句改用 ${smallName}…`,
            hybridMt: true,
            hybridShortCueRouting: true,
            hybridShortCueCount: partition.routed,
        });
        const smallRes = await runSakuraTranslate({
            ...sakuraCommon,
            cues: partition.smallModelCues,
            modelId: partition.smallModelId,
            onProgress: (info) => wrapHybridProgress(smallName, info),
        });
        if (smallRes.ok) {
            smallUpdates = smallRes.cues || [];
            smallRouted = partition.routed;
            llmCuesToRun = partition.llmCues;
            // Free small-model VRAM before loading GalTransl / main MT.
            try {
                const llama = require('./advanced-llama-server');
                if (typeof llama.stopLlamaServerAsync === 'function') {
                    await llama.stopLlamaServerAsync();
                } else {
                    llama.stopLlamaServer();
                }
            } catch (_) { /* ignore */ }
            if (!p.signal?.aborted) {
                await new Promise((resolve) => setTimeout(resolve, 800));
            }
        } else {
            onProgress?.({
                phase: 'chunk',
                message: `混合句级：超短句小模型失败，改由 ${modelLabel(modelId)} 处理…`,
                hybridMt: true,
            });
            llmCuesToRun = cues;
        }
    }

    if (!llmCuesToRun.length) {
        return {
            ok: true,
            cues: router.mergeTranslatedCues(cues, smallUpdates),
            modelId,
            summary: smallRouted
                ? `混合句级 · 超短句 ${smallRouted} 条（${modelLabel(partition.smallModelId)}）`
                : '混合句级 · 无句级条目',
            stats: { hybridShortRouted: smallRouted },
        };
    }

    const mainName = modelLabel(modelId);
    const mainRes = await runSakuraTranslate({
        ...sakuraCommon,
        cues: llmCuesToRun,
        modelId,
        onProgress: (info) => wrapHybridProgress(mainName, info),
    });
    if (!mainRes.ok) return mainRes;

    const merged = router.mergeTranslatedCues(cues, smallUpdates, mainRes.cues || []);
    const summaryParts = [mainRes.summary || `混合句级 ${modelId}`];
    if (smallRouted > 0) {
        summaryParts.unshift(`超短句 ${smallRouted} 条→${modelLabel(partition.smallModelId)}`);
    }
    return {
        ...mainRes,
        cues: merged,
        summary: summaryParts.join(' · '),
        stats: {
            ...(mainRes.stats || {}),
            hybridShortRouted: smallRouted,
        },
    };
}

module.exports = {
    listInstalledTranslateOnlyIds,
    resolveHybridPreferredId,
    resolveHybridChunkModelId,
    decideHybridChunkMt,
    canRunHybridChunkOnly,
    pickHybridBriefModelId,
    pickInstalledSmartTranslateModelId,
    shouldSkipLlmFilmBrief,
    releaseChatLlmForHybridChunk,
    runHybridChunkTranslate,
    modelLabel,
};
