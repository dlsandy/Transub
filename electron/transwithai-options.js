/**
 * Lightweight TransWithAI options helpers (no dual-core / no job runners).
 * Used by cold-start get-options IPC without loading the full bridge.
 */

const path = require('path');

const { DEFAULT_AUDIO_SUFFIXES } = require('../src/js/media-extensions-core');

const DEFAULT_INSTALL_PATH = 'F:\\UltraTools\\TransWithAI';
const AUDIO_SUFFIXES = DEFAULT_AUDIO_SUFFIXES;

const POST_TASK_OPTION_KEYS = new Set([
    'closeWindowOnComplete',
    'postTaskAction',
    'quitAppOnComplete',
    'shutdownOnComplete',
    'shutdownDelaySec',
    'openOutputFolderOnComplete',
    'sleepOnComplete',
    'playSoundOnComplete',
    'lastOutputDir',
]);

const DEFAULT_SESSION_POST_TASK = {
    closeWindowOnComplete: false,
    postTaskAction: 'none',
    quitAppOnComplete: false,
    shutdownOnComplete: false,
    shutdownDelaySec: 60,
    openOutputFolderOnComplete: false,
    sleepOnComplete: false,
    playSoundOnComplete: false,
    lastOutputDir: '',
};

function stripPostTaskFields(options = {}) {
    const out = { ...options };
    POST_TASK_OPTION_KEYS.forEach((key) => { delete out[key]; });
    return out;
}

function inferPostTaskAction(options = {}) {
    const action = String(options.postTaskAction || '').trim();
    if (['shutdown', 'quit', 'none', 'open_folder', 'sleep'].includes(action)) return action;
    if (options.sleepOnComplete) return 'sleep';
    if (options.openOutputFolderOnComplete) return 'open_folder';
    if (options.shutdownOnComplete) return 'shutdown';
    if (options.quitAppOnComplete) return 'quit';
    return 'none';
}

function normalizePostTaskOptions(options = {}) {
    const postTaskAction = inferPostTaskAction(options);
    return {
        postTaskAction,
        closeWindowOnComplete: !!options.closeWindowOnComplete,
        quitAppOnComplete: postTaskAction === 'quit' || postTaskAction === 'shutdown',
        shutdownOnComplete: postTaskAction === 'shutdown',
        shutdownDelaySec: Math.max(0, Math.min(600, Number(options.shutdownDelaySec) || 60)),
        // Derive strictly from action — do not OR legacy flags or sticky session values linger.
        openOutputFolderOnComplete: postTaskAction === 'open_folder',
        sleepOnComplete: postTaskAction === 'sleep',
        playSoundOnComplete: !!options.playSoundOnComplete,
        lastOutputDir: String(options.lastOutputDir || '').trim(),
    };
}

function mergeTransWithAiOptions(input = {}) {
    const { mergeEngineOptions } = require('./engine-options');
    const withEngine = mergeEngineOptions(input);
    const merged = {
        installPath: DEFAULT_INSTALL_PATH,
        device: 'cuda',
        task: 'translate',
        overwrite: true,
        closeWindowOnComplete: false,
        postTaskAction: 'none',
        quitAppOnComplete: false,
        shutdownOnComplete: false,
        shutdownDelaySec: 60,
        subFormats: 'srt',
        modelPath: '',
        transcribeModelPath: '',
        translateModelPath: '',
        logLevel: 'DEBUG',
        mergeSegments: true,
        mergeMaxGapMs: 500,
        mergeMaxDurationMs: 15000,
        maxBatchSize: 8,
        beamSize: 1,
        language: 'ja',
        vadThreshold: 0.3,
        vadMinSpeechDurationMs: 120,
        vadMinSilenceDurationMs: 280,
        vadSpeechPadMs: 120,
        maxInitialTimestamp: 30,
        repetitionPenalty: 1.1,
        noSpeechThreshold: 0.6,
        logProbThreshold: -1,
        compressionRatioThreshold: 2.4,
        hallucinationSilenceThreshold: 2,
        glossaryPromptEnabled: false,
        glossaryMtEnabled: false,
        chineseSubtitleVariant: 'simplified',
        /** Main-window 目标 chip (source|simplified|traditional*|en|ja|ko) */
        subtitleTargetChip: 'simplified',
        /** 成片目标语 (zh-Hans|zh-Hant|…|en|ja|ko); independent of uiLocale */
        subtitleTargetLang: 'zh-Hans',
        /** Remember last manual/auto MT id per 成片语 bucket (zh|en|ja|ko) */
        lastMtByTarget: { zh: '', en: '', ja: '', ko: '' },
        dualTargetSuffix: 'zh-cn',
        dualPrimaryTrack: 'target',
        dualDisplayMode: 'both',
        // Match settings UI default: 译文在上，原文在下
        dualLineOrder: 'target-first',
        // Pref; runtime jobs still apply merge only when task === dual.
        mergeBilingualSubtitles: false,
        deleteSourcesAfterMergeBilingual: false,
        /** Write translation/target sidecar next to media (or output dir). */
        outputWriteTarget: true,
        /** Write source/ASR sidecar (e.g. Movie.src.srt / Movie.ja.srt). */
        outputWriteSource: false,
        /** media = Movie.srt (same basename as video); lang = Movie.zh-cn.srt. */
        targetSubtitleNaming: 'media',
        /** Free default on; Pro UI clears on unlock / first Pro default. */
        insertSoftwareCredit: true,
        includeWords: false,
        karaokeVtt: false,
        releaseGpuAfter: true,
        /** Local LLM: on GPU OOM/busy, auto degrade to CPU. Default off → wait/retry GPU. */
        autoCpuOnGpuBusy: false,
        // Pre-wizard / missing-key default: 智能翻译 (Pro)
        translateMode: 'smart',
        postBatchCpsSplit: true,
        postBatchRemoveNoise: true,
        postBatchCompressRepetition: true,
        // 观影文本精简三档：off | light | clear（默认清除）
        postBatchViewingPunctMode: 'clear',
        postBatchInterjectionMode: 'clear',
        postBatchOnomatopoeiaMode: 'clear',
        // 兼容旧布尔（merge 时会迁移到 *Mode）
        postBatchSimplifyViewingPunctuation: true,
        postBatchCompactPureInterjections: true,
        postBatchContextReconstruct: false,
        smartTranslate: true,
        smartTranslateFaithfulTone: true,
        translateStyleEnabled: false,
        translateStylePreset: 'natural_spoken',
        translateStyleCustomNote: '',
        smartTranslateHybridMt: true,
        smartTranslatePlotPolish: true,
        smartTranslateFaithfulVerify: true,
        smartTranslateAddressConsistency: true,
        smartTranslatePolishSampleLimit: 72,
        /** Pro Laya：auto=忠实复核等优先用本地 System One；off=仅启发式/LLM */
        jevDecisionMode: 'auto',
        jevDecisionEndpoint: 'local',
        jevDecisionWedgeProfile: 'full',
        jevDecisionConfPreset: 'custom',
        jevDecisionMinConfidence: 0.55,
        jevScoreConcurrency: 1,
        /** auto: follow perfProfile; on/off force */
        asrSecondOpinion: 'auto',
        /** Preferred sibling ASR for second opinion: auto | model id */
        asrSecondOpinionModel: 'auto',
        /** Hy-MT multi-cue window: auto | 1 | 2 | 3 | 4 */
        hyMtWindowLines: 'auto',
        sensevoiceRichTags: 'sidecar',
        sensevoiceEmotionMtStyle: 'off',
        sensevoiceSdhExport: false,
        glossaryPromptInjectMode: 'hitOnly',
        glossaryAlwaysCharacterMax: 8,
        glossaryConditionalPostReplace: true,
        qualityPipelineMode: 'auto',
        postQcLoopMaxPasses: 2,
        /** Pro: off | auto (suspicious cues) | thorough (all dialogue cues); all media types */
        asrSemanticRepair: 'auto',
        /** Film Brief sampling: auto = adaptive (~56 cues); full = all cues */
        filmBriefSampleMode: 'auto',
        sakuraNsfwPrompt: null,
        /** off | on | auto (SNR probe before ASR); default off */
        filmAudioEnhanceMode: 'off',
        filmAudioEnhance: false,
        /** demucs | mel-band-roformer (legacy mini-bs* migrates to demucs on save) */
        filmSeparatorBackend: 'demucs',
        /** When filmAudioEnhance: separated vocals feed VAD only; ASR keeps original mix */
        enhanceForVadOnly: true,
        filmVadPreset: false,
        filmVadThreshold: null,
        filmVadMinSpeechDurationMs: null,
        filmVadMinSilenceDurationMs: null,
        filmHallucinationSilenceThreshold: null,
        /** Demucs: auto outer-chunk when media length ≥ this many minutes (0=off). */
        filmDemucsAutoSplitMinutes: 150,
        /** Demucs: outer chunk length in minutes when auto-split triggers. */
        filmDemucsChunkMinutes: 60,
        neuralDiarize: false,
        vadEnabled: true,
        vadSensitive: false,
        vadAggressive: false,
        timingAlign: true,
        timingAlignModel: 'firered',
        /** Cantonese song/MV karaoke post (preset zh-yue-qwen3-song). */
        singingKaraoke: false,
        audioLightDenoise: false,
        autoSuggestSpeakers: false,
        speakerCount: 2,
        perfProfile: 'quality',
        qwenAsrRuntime: 'hf',
        qwenAsrFallbackHf: true,
        qwenAsrBatchMode: 'aggressive',
        vadMaxSingleSegmentMs: 5000,
        smartSplitWithVad: true,
        targetChunkDurationS: 5,
        retranscribeWarmLight: false,
        subtitleBakMode: 'off',
        keepTranscript: true,
        transcriptKeepDir: '',
        transcriptKeepLimit: 0,
        transcriptKeepDays: 0,
        shelfOpenAfterBatch: false,
        trayProgressEnabled: false,
        showTaskResourceUsage: true,
        minimizeToTrayEnabled: true,
        minimizeToTrayOnStart: false,
        trayNotifyEnabled: false,
        rememberLastOpenDir: true,
        lastOpenDir: '',
        autoScanFolders: [],
        autoScanRecursive: true,
        /** Setup-wizard multi-select preferences */
        wizardContentTypes: [],
        wizardPresetIds: [],
        wizardTargetLangs: ['zh-Hans'],
        startupWindow: 'generator',
        subtitleEditorBackend: 'electron',
        subtitleEditorPath: '',
        uiLocale: 'zh-Hans',
        autoUpdateCheckInterval: 'weekly',
        tdpAutoCheckInterval: 'weekly',
        lastTdpAutoCheckAt: '',
        lastAutoUpdateCheckAt: '',
        activePresetId: 'ja-av-qwen3-galgame-ten',
        activeComboPlanId: '',
        mtUseForm: true,
        externalImportAction: 'list_when_idle',
        postBatchQc: true,
        postBatchQcFixMode: 'smart',
        /** QC 修复：字数超过此值则尝试静音分割（0=关闭）。默认 22。 */
        qcSilenceSplitChars: 22,
        qcSmartLlmSplit: true,
        qcSmartRetranscribe: true,
        qcSmartSemanticReview: true,
        qcSmartIntensity: 'medium',
        qcSmartMaxRetranscribeRanges: 8,
        postBatchTextPresetGroupId: '',
        outputDir: '',
        outputMode: 'same',
        audioSuffixes: AUDIO_SUFFIXES,
        ffmpegPath: '',
        burnContainer: 'mp4',
        burnEncoderId: 'libx264',
        burnAudioMode: 'copy',
        burnCrf: 18,
        burnResolutionId: 'source',
        burnFpsId: 'source',
        burnEncodeSpeedId: 'medium',
        burnOutputSuffix: 'burned',
        burnOutputDir: '',
        settingsUiMode: 'standard',
        proxyEnabled: false,
        proxyUrl: '',
        proxyBypass: 'localhost,127.0.0.1,::1,<local>',
        transubStationEnabled: false,
        transubStationUrl: 'http://127.0.0.1:8787',
        transubStationModel: '',
        githubMirrorUrls: (() => {
            try {
                return require('./github-mirrors').DEFAULT_GITHUB_MIRROR_PREFIXES.slice();
            } catch {
                return ['https://g.blfrp.cn/', 'https://gh-proxy.com/', 'https://gh.nxnow.top/', 'https://ghproxy.net/'];
            }
        })(),
        ...withEngine,
    };
    try {
        const { normalizeProxyOptions } = require('./proxy-settings');
        Object.assign(merged, normalizeProxyOptions(merged));
    } catch { /* ignore */ }
    try {
        const { normalizeStationOptions } = require('./transub-station-client');
        Object.assign(merged, normalizeStationOptions(merged));
    } catch { /* ignore */ }
    try {
        const {
            normalizeGithubMirrorPrefixes,
            migrateLegacyGithubMirrorDefaults,
        } = require('./github-mirrors');
        if (Object.prototype.hasOwnProperty.call(input, 'githubMirrorUrls')) {
            merged.githubMirrorUrls = migrateLegacyGithubMirrorDefaults(
                normalizeGithubMirrorPrefixes(
                    Array.isArray(input.githubMirrorUrls)
                        ? input.githubMirrorUrls
                        : String(input.githubMirrorUrls || '').split(/\r?\n/),
                ),
            );
        } else if (!Array.isArray(merged.githubMirrorUrls)) {
            merged.githubMirrorUrls = normalizeGithubMirrorPrefixes(merged.githubMirrorUrls);
        } else {
            merged.githubMirrorUrls = migrateLegacyGithubMirrorDefaults(
                normalizeGithubMirrorPrefixes(merged.githubMirrorUrls),
            );
        }
    } catch { /* ignore */ }
    // Migrate legacy TWAI chunk duration → Engine max single segment when new key absent.
    if ((input.vadMaxSingleSegmentMs == null || input.vadMaxSingleSegmentMs === '')
        && input.targetChunkDurationS != null && input.targetChunkDurationS !== '') {
        const sec = Number(input.targetChunkDurationS);
        if (Number.isFinite(sec) && sec > 0) {
            merged.vadMaxSingleSegmentMs = Math.max(5000, Math.min(60000, Math.round(sec * 1000)));
        }
    } else if (input.vadMaxSingleSegmentMs != null && input.vadMaxSingleSegmentMs !== '') {
        const n = Number(input.vadMaxSingleSegmentMs);
        if (Number.isFinite(n)) {
            merged.vadMaxSingleSegmentMs = Math.max(5000, Math.min(60000, Math.round(n)));
        }
    }
    merged.activePresetId = String(merged.activePresetId || '').trim();
    merged.activeComboPlanId = String(merged.activeComboPlanId || '').trim();
    delete merged.autoSense;
    delete merged.autoDeepSense;
    merged.audioLightDenoise = !!merged.audioLightDenoise;
    merged.autoSuggestSpeakers = !!merged.autoSuggestSpeakers;
    {
        const n = Math.floor(Number(merged.speakerCount));
        merged.speakerCount = Number.isFinite(n) ? Math.max(2, Math.min(8, n)) : 2;
    }
    {
        const v = String(merged.perfProfile || 'quality').trim().toLowerCase();
        merged.perfProfile = v === 'speed' ? 'speed' : 'quality';
    }
    {
        try {
            const { normalizeQwenAsrBatchMode } = require('../src/js/qwen-asr-batch-core');
            merged.qwenAsrBatchMode = normalizeQwenAsrBatchMode(merged.qwenAsrBatchMode);
        } catch {
            const v = String(merged.qwenAsrBatchMode || 'aggressive').trim().toLowerCase();
            merged.qwenAsrBatchMode = (v === 'conservative' || v === 'auto') ? v : 'aggressive';
        }
        try {
            const { normalizeQwenAsrRuntime } = require('../src/js/qwen-asr-runtime-core');
            merged.qwenAsrRuntime = normalizeQwenAsrRuntime(merged.qwenAsrRuntime);
        } catch {
            const v = String(merged.qwenAsrRuntime || 'hf').trim().toLowerCase();
            merged.qwenAsrRuntime = (v === 'llamacpp' || v === 'llama' || v === 'gguf') ? 'llamacpp' : 'hf';
        }
        merged.qwenAsrFallbackHf = merged.qwenAsrFallbackHf !== false;
    }
    delete merged.autoContentProfile;

    // 观影精简三档：优先 *Mode；否则从旧布尔迁移（true→light / clear 由缺省，false→off）
    const normClean = (raw, fallback) => {
        const v = String(raw ?? '').trim().toLowerCase();
        if (v === 'off' || v === 'none') return 'off';
        if (v === 'light' || v === 'mild' || v === 'soft') return 'light';
        if (v === 'clear' || v === 'remove' || v === 'drop' || v === 'full') return 'clear';
        return fallback;
    };
    if (Object.prototype.hasOwnProperty.call(input, 'postBatchViewingPunctMode')) {
        merged.postBatchViewingPunctMode = normClean(input.postBatchViewingPunctMode, 'clear');
    } else if (Object.prototype.hasOwnProperty.call(input, 'postBatchSimplifyViewingPunctuation')) {
        merged.postBatchViewingPunctMode = input.postBatchSimplifyViewingPunctuation === false ? 'off' : 'light';
    } else {
        merged.postBatchViewingPunctMode = normClean(merged.postBatchViewingPunctMode, 'clear');
    }
    if (Object.prototype.hasOwnProperty.call(input, 'postBatchInterjectionMode')) {
        merged.postBatchInterjectionMode = normClean(input.postBatchInterjectionMode, 'clear');
    } else if (Object.prototype.hasOwnProperty.call(input, 'postBatchCompactPureInterjections')) {
        merged.postBatchInterjectionMode = input.postBatchCompactPureInterjections === false ? 'off' : 'clear';
    } else {
        merged.postBatchInterjectionMode = normClean(merged.postBatchInterjectionMode, 'clear');
    }
    if (Object.prototype.hasOwnProperty.call(input, 'postBatchOnomatopoeiaMode')) {
        merged.postBatchOnomatopoeiaMode = normClean(input.postBatchOnomatopoeiaMode, 'clear');
    } else if (Object.prototype.hasOwnProperty.call(input, 'postBatchCompactPureInterjections')
        && !Object.prototype.hasOwnProperty.call(input, 'postBatchOnomatopoeiaMode')) {
        // 旧「精简纯语气词」同时覆盖拟声
        merged.postBatchOnomatopoeiaMode = input.postBatchCompactPureInterjections === false ? 'off' : 'clear';
    } else {
        merged.postBatchOnomatopoeiaMode = normClean(merged.postBatchOnomatopoeiaMode, 'clear');
    }
    // 同步派生布尔，供尚未改完的调用方
    merged.postBatchSimplifyViewingPunctuation = merged.postBatchViewingPunctMode !== 'off';
    merged.postBatchCompactPureInterjections = merged.postBatchInterjectionMode === 'clear'
        || merged.postBatchOnomatopoeiaMode === 'clear';

    // Normalize startup window preference
    const startupRaw = String(merged.startupWindow || '').trim().toLowerCase();
    merged.startupWindow = (startupRaw === 'editor' || startupRaw === 'subtitle-editor')
        ? 'editor'
        : 'generator';

    {
        const backend = String(merged.subtitleEditorBackend ?? 'electron').trim().toLowerCase();
        if (backend === 'external' || backend === 'native' || backend === 'csharp') {
            merged.subtitleEditorBackend = 'external';
        } else if (backend === 'auto') {
            merged.subtitleEditorBackend = 'auto';
        } else {
            merged.subtitleEditorBackend = 'electron';
        }
        merged.subtitleEditorPath = String(merged.subtitleEditorPath || '').trim();
    }

    // Normalize UI locale (interface language; independent of chineseSubtitleVariant / subtitleTargetLang)
    try {
        const { normalizeUiLocale } = require('../src/js/i18n-core');
        merged.uiLocale = normalizeUiLocale(merged.uiLocale);
    } catch {
        const raw = String(merged.uiLocale || '').trim();
        const known = ['zh-Hans', 'zh-Hant-TW', 'en', 'ja', 'ko'];
        merged.uiLocale = known.includes(raw) ? raw : 'zh-Hans';
    }

    // 成片目标语 (independent of uiLocale); backfill from chineseSubtitleVariant when missing
    try {
        const tgt = require('../src/js/subtitle-target-lang-core');
        const inputHadTarget = Object.prototype.hasOwnProperty.call(input, 'subtitleTargetLang')
            || Object.prototype.hasOwnProperty.call(input, 'targetLang')
            || Object.prototype.hasOwnProperty.call(input, 'targetLanguage');
        if (!inputHadTarget) {
            // Defaults seed zh-Hans; prefer legacy chineseSubtitleVariant when caller only set that
            const fromVariant = tgt.targetLangFromFormValue(merged.chineseSubtitleVariant);
            if (fromVariant) merged.subtitleTargetLang = fromVariant;
        }
        merged.subtitleTargetLang = tgt.normalizePersistedSubtitleTargetLang(
            merged.subtitleTargetLang,
            merged.chineseSubtitleVariant || 'simplified',
        );
        if (tgt.isZhSubtitleTarget(merged.subtitleTargetLang)) {
            // Only rewrite variant when target is zh*; keep OpenCC key from target when possible
            const fromTarget = tgt.chineseSubtitleVariantFromTargetLang(merged.subtitleTargetLang);
            if (inputHadTarget || !merged.chineseSubtitleVariant) {
                merged.chineseSubtitleVariant = fromTarget;
            } else if (
                tgt.targetLangFromFormValue(merged.chineseSubtitleVariant)
                !== merged.subtitleTargetLang
                && !['traditional', 'traditional-tw', 'traditional-hk', 'simplified']
                    .includes(String(merged.chineseSubtitleVariant || ''))
            ) {
                merged.chineseSubtitleVariant = fromTarget;
            }
        }
    } catch {
        const raw = String(merged.subtitleTargetLang || '').trim();
        const known = ['zh-Hans', 'zh-Hant', 'zh-Hant-TW', 'zh-Hant-HK', 'en', 'ja', 'ko'];
        if (!known.includes(raw)) {
            const v = String(merged.chineseSubtitleVariant || 'simplified').toLowerCase();
            if (v === 'traditional-hk') merged.subtitleTargetLang = 'zh-Hant-HK';
            else if (v === 'traditional-tw') merged.subtitleTargetLang = 'zh-Hant-TW';
            else if (v === 'traditional') merged.subtitleTargetLang = 'zh-Hant';
            else if (v === 'en' || v === 'ja' || v === 'ko') merged.subtitleTargetLang = v;
            else merged.subtitleTargetLang = 'zh-Hans';
        }
    }

    // Normalize auto update check frequency
    try {
        const { normalizeAutoUpdateCheckInterval } = require('./auto-update-check');
        merged.autoUpdateCheckInterval = normalizeAutoUpdateCheckInterval(merged.autoUpdateCheckInterval);
    } catch {
        const raw = String(merged.autoUpdateCheckInterval || '').trim().toLowerCase();
        merged.autoUpdateCheckInterval = ['off', 'daily', 'weekly', 'monthly'].includes(raw)
            ? raw
            : 'off';
    }
    merged.lastAutoUpdateCheckAt = String(merged.lastAutoUpdateCheckAt || '').trim();
    try {
        const { normalizeTdpAutoCheckInterval } = require('./tdp-auto-check');
        merged.tdpAutoCheckInterval = normalizeTdpAutoCheckInterval(merged.tdpAutoCheckInterval);
    } catch {
        const raw = String(merged.tdpAutoCheckInterval || '').trim().toLowerCase();
        merged.tdpAutoCheckInterval = ['off', 'daily', 'weekly', 'monthly'].includes(raw)
            ? raw
            : 'weekly';
    }
    merged.lastTdpAutoCheckAt = String(merged.lastTdpAutoCheckAt || '').trim();
    merged.shelfOpenAfterBatch = !!merged.shelfOpenAfterBatch;
    merged.rememberLastOpenDir = merged.rememberLastOpenDir !== false;
    merged.lastOpenDir = String(merged.lastOpenDir || '').trim();
    {
        const list = Array.isArray(merged.autoScanFolders) ? merged.autoScanFolders : [];
        const out = [];
        const seen = new Set();
        for (const entry of list) {
            const folder = String(entry || '').trim();
            if (!folder) continue;
            const key = process.platform === 'win32'
                ? folder.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
                : folder.replace(/\\/g, '/').replace(/\/+$/, '');
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(folder);
        }
        merged.autoScanFolders = out;
    }
    merged.autoScanRecursive = merged.autoScanRecursive !== false;
    try {
        const {
            normalizeWizardContentTypes,
            normalizeWizardPresetIds,
            normalizeWizardTargetLangs,
        } = require('../src/js/settings-options-normalize-core');
        merged.wizardContentTypes = normalizeWizardContentTypes(
            merged.wizardContentTypes || merged.wizardPresetIds,
        );
        merged.wizardPresetIds = normalizeWizardPresetIds(
            merged.wizardPresetIds || merged.wizardContentTypes,
        );
        merged.wizardTargetLangs = normalizeWizardTargetLangs(merged.wizardTargetLangs);
    } catch {
        merged.wizardContentTypes = Array.isArray(merged.wizardContentTypes)
            ? merged.wizardContentTypes.slice()
            : (Array.isArray(merged.wizardPresetIds) ? merged.wizardPresetIds.slice() : []);
        merged.wizardPresetIds = Array.isArray(merged.wizardPresetIds)
            ? merged.wizardPresetIds.slice()
            : merged.wizardContentTypes.slice();
        merged.wizardTargetLangs = Array.isArray(merged.wizardTargetLangs)
            && merged.wizardTargetLangs.length
            ? merged.wizardTargetLangs.slice()
            : ['zh-Hans'];
    }

    try {
        const { normalizeExternalImportAction } = require('../src/js/external-import-action-core');
        merged.externalImportAction = normalizeExternalImportAction(merged.externalImportAction);
    } catch {
        merged.externalImportAction = 'list_when_idle';
    }

    // Pro 混合翻译 keeps sentence MT; 智能翻译 (dialog) forces hybrid off but keeps polish/verify.
    // 外部翻译 (external) is free BYOK sentence MT — never Pro smart flags.
    try {
        const {
            normalizeTranslateMode,
            isExternalTranslateMode,
        } = require('../src/js/settings-options-normalize-core');
        let mode = normalizeTranslateMode(merged.translateMode);
        try {
            const byokPolicy = require('../src/js/translate-mode-byok-policy-core');
            const migHint = merged._legacyByokMigrate;
            if (migHint && typeof migHint === 'object') {
                const mig = byokPolicy.migrateTranslateModeFromLegacyByok({
                    translateMode: mode,
                    llmSource: migHint.llmSource,
                    byokReady: !!migHint.byokReady,
                });
                if (mig.migrated) {
                    mode = mig.translateMode;
                    merged._translateModeMigratedFromByok = true;
                }
            }
        } catch { /* optional */ }
        merged.translateMode = mode;
        merged.smartTranslateHybridMt = mode === 'smart';
        if (mode === 'dialog' || mode === 'smart') {
            merged.smartTranslate = true;
            merged.smartTranslatePlotPolish = merged.smartTranslatePlotPolish !== false;
            merged.smartTranslateFaithfulVerify = merged.smartTranslateFaithfulVerify !== false;
            merged.smartTranslateAddressConsistency = merged.smartTranslateAddressConsistency !== false;
        } else {
            merged.smartTranslateHybridMt = false;
            if (isExternalTranslateMode(mode)) {
                merged.smartTranslate = false;
                merged.smartTranslatePlotPolish = false;
                merged.smartTranslateFaithfulVerify = false;
                merged.smartTranslateAddressConsistency = false;
            }
        }
    } catch {
        const rawMode = String(merged.translateMode || '').trim().toLowerCase();
        merged.smartTranslateHybridMt = rawMode === 'smart' || rawMode === 'hybrid';
        if (rawMode === 'dialog' || rawMode === 'smart' || rawMode === 'hybrid') {
            merged.smartTranslate = true;
            merged.smartTranslatePlotPolish = merged.smartTranslatePlotPolish !== false;
            merged.smartTranslateFaithfulVerify = merged.smartTranslateFaithfulVerify !== false;
            merged.smartTranslateAddressConsistency = merged.smartTranslateAddressConsistency !== false;
        } else if (rawMode === 'external' || rawMode === 'byok') {
            merged.translateMode = 'external';
            merged.smartTranslate = false;
            merged.smartTranslateHybridMt = false;
        }
    }
    try {
        const mtRoute = require('../src/js/mt-target-route-core');
        merged.lastMtByTarget = mtRoute.normalizeLastMtByTarget(merged.lastMtByTarget);
        if (!mtRoute.allowSmartHybridForTarget(merged)) {
            // Do not persist a sticky "hybrid on" illusion for intl targets at merge time —
            // keep user preference for zh, but runtime/UI will force off for intl.
        }
    } catch {
        const raw = merged.lastMtByTarget && typeof merged.lastMtByTarget === 'object'
            ? merged.lastMtByTarget
            : {};
        merged.lastMtByTarget = {
            zh: String(raw.zh || '').trim(),
            en: String(raw.en || '').trim(),
            ja: String(raw.ja || '').trim(),
            ko: String(raw.ko || '').trim(),
        };
    }
    try {
        const { normalizeTranslateStyleOptions } = require('../src/js/translate-style-core');
        Object.assign(merged, normalizeTranslateStyleOptions(merged));
    } catch {
        merged.translateStyleEnabled = false;
        merged.translateStylePreset = 'natural_spoken';
        merged.translateStyleCustomNote = '';
    }
    {
        const raw = merged.asrSecondOpinion;
        if (raw === false || raw === 0) merged.asrSecondOpinion = 'off';
        else if (raw === true || raw === 1) merged.asrSecondOpinion = 'on';
        else {
            const s = String(raw == null ? 'auto' : raw).trim().toLowerCase();
            if (s === 'false' || s === '0' || s === 'off' || s === 'no') merged.asrSecondOpinion = 'off';
            else if (s === 'true' || s === '1' || s === 'on' || s === 'always') merged.asrSecondOpinion = 'on';
            else if (s === 'auto') merged.asrSecondOpinion = 'auto';
            else merged.asrSecondOpinion = 'auto';
        }
    }
    {
        try {
            const hymt = require('../src/js/hymt-translate-core');
            const pref = hymt.normalizeHyMtWindowLinesOption?.(merged.hyMtWindowLines);
            merged.hyMtWindowLines = pref === 'auto' || pref == null ? 'auto' : String(pref);
        } catch {
            const s = String(merged.hyMtWindowLines == null ? 'auto' : merged.hyMtWindowLines).trim().toLowerCase();
            if (!s || s === 'auto' || s === 'default') merged.hyMtWindowLines = 'auto';
            else {
                const n = Number(s);
                merged.hyMtWindowLines = Number.isFinite(n) && n >= 1
                    ? String(Math.max(1, Math.min(4, Math.round(n))))
                    : 'auto';
            }
        }
    }
    {
        try {
            const rich = require('../src/js/sensevoice-rich-tags-core');
            merged.sensevoiceRichTags = rich.normalizeSensevoiceRichTagsMode(merged.sensevoiceRichTags);
        } catch {
            const v = String(merged.sensevoiceRichTags || 'sidecar').trim().toLowerCase();
            merged.sensevoiceRichTags = (v === 'off' || v === 'sdh') ? v : 'sidecar';
        }
        try {
            const emo = require('../src/js/sensevoice-emotion-mt-style-core');
            merged.sensevoiceEmotionMtStyle = emo.normalizeSensevoiceEmotionMtStyle(merged.sensevoiceEmotionMtStyle);
        } catch {
            const v = String(merged.sensevoiceEmotionMtStyle || 'off').trim().toLowerCase();
            if (v === 'hint' || v === 'hint+polish' || v === 'hint_polish' || v === 'polish') {
                merged.sensevoiceEmotionMtStyle = (v === 'hint') ? 'hint' : 'hint+polish';
            } else {
                merged.sensevoiceEmotionMtStyle = 'off';
            }
        }
        merged.sensevoiceSdhExport = !!merged.sensevoiceSdhExport
            && merged.sensevoiceRichTags === 'sdh';
        try {
            const gloss = require('../src/js/subtitle-glossary-core');
            merged.glossaryPromptInjectMode = gloss.normalizeGlossaryPromptInjectMode(
                merged.glossaryPromptInjectMode,
            );
            merged.glossaryAlwaysCharacterMax = gloss.clampGlossaryAlwaysCharacterMax(
                merged.glossaryAlwaysCharacterMax,
            );
        } catch {
            merged.glossaryPromptInjectMode = 'hitOnly';
            merged.glossaryAlwaysCharacterMax = 8;
        }
        if (merged.glossaryConditionalPostReplace === false
            || merged.glossaryConditionalPostReplace === 0
            || String(merged.glossaryConditionalPostReplace).toLowerCase() === 'false') {
            merged.glossaryConditionalPostReplace = false;
        } else {
            merged.glossaryConditionalPostReplace = true;
        }
    }
    {
        try {
            const policy = require('../src/js/quality-pipeline-policy-core');
            merged.qualityPipelineMode = policy.normalizeQualityPipelineMode(merged.qualityPipelineMode);
            merged.postQcLoopMaxPasses = policy.clampPostQcLoopMaxPasses(merged.postQcLoopMaxPasses);
        } catch {
            const v = String(merged.qualityPipelineMode == null ? 'auto' : merged.qualityPipelineMode)
                .trim().toLowerCase();
            if (v === 'on' || v === 'true' || v === '1') merged.qualityPipelineMode = 'on';
            else if (v === 'off' || v === 'false' || v === '0') merged.qualityPipelineMode = 'off';
            else merged.qualityPipelineMode = 'auto';
            const n = Number(merged.postQcLoopMaxPasses);
            merged.postQcLoopMaxPasses = Number.isFinite(n)
                ? Math.max(0, Math.min(2, Math.round(n)))
                : 1;
        }
    }
    {
        const raw = merged.asrSemanticRepair;
        if (raw === false || raw === 0) merged.asrSemanticRepair = 'off';
        else {
            const s = String(raw == null ? 'auto' : raw).trim().toLowerCase();
            if (s === 'false' || s === '0' || s === 'off' || s === 'no') merged.asrSemanticRepair = 'off';
            else if (s === 'thorough' || s === 'full' || s === 'all' || s === 'on' || s === 'true' || s === '1') {
                merged.asrSemanticRepair = 'thorough';
            } else merged.asrSemanticRepair = 'auto';
        }
    }
    {
        try {
            const jev = require('../src/js/jev-decision-core');
            merged.jevDecisionMode = jev.normalizeJevDecisionMode(merged.jevDecisionMode);
            merged.jevDecisionEndpoint = jev.normalizeJevEndpointPref(
                merged.jevDecisionEndpoint || merged.jevEndpoint || 'local',
            );
            try {
                const perf = require('../src/js/jev-laya-perf-core');
                merged.jevDecisionWedgeProfile = perf.normalizeWedgeProfile(merged.jevDecisionWedgeProfile);
                merged.jevDecisionConfPreset = perf.normalizeConfPreset(merged.jevDecisionConfPreset);
                merged.jevScoreConcurrency = perf.clampScoreConcurrency(merged.jevScoreConcurrency);
                if (merged.jevDecisionConfPreset !== 'custom') {
                    const presetConf = perf.confidenceForPreset(merged.jevDecisionConfPreset);
                    if (presetConf != null) merged.jevDecisionMinConfidence = presetConf;
                }
            } catch {
                merged.jevDecisionWedgeProfile = 'full';
                merged.jevDecisionConfPreset = 'custom';
                merged.jevScoreConcurrency = 1;
            }
            merged.jevDecisionMinConfidence = jev.clampJevMinConfidence(merged.jevDecisionMinConfidence);
        } catch {
            const s = String(merged.jevDecisionMode == null ? 'auto' : merged.jevDecisionMode).trim().toLowerCase();
            merged.jevDecisionMode = (s === 'off' || s === 'false' || s === '0' || s === 'no') ? 'off' : 'auto';
            merged.jevDecisionEndpoint = String(merged.jevDecisionEndpoint || merged.jevEndpoint || 'local').trim() || 'local';
            const n = Number(merged.jevDecisionMinConfidence);
            merged.jevDecisionMinConfidence = Number.isFinite(n)
                ? Math.max(0.5, Math.min(0.99, Math.round(n * 100) / 100))
                : 0.65;
        }
    }
    {
        const n = Number(merged.smartTranslatePolishSampleLimit);
        merged.smartTranslatePolishSampleLimit = Number.isFinite(n)
            ? Math.max(4, Math.min(96, Math.round(n)))
            : 72;
    }
    {
        const s = String(merged.filmBriefSampleMode || 'auto').trim().toLowerCase();
        merged.filmBriefSampleMode = s === 'full' ? 'full' : 'auto';
    }
    const optFilmNum = (raw, min, max) => {
        if (raw == null || String(raw).trim() === '') return null;
        const n = Number(raw);
        if (!Number.isFinite(n)) return null;
        return Math.max(min, Math.min(max, n));
    };
    merged.filmVadThreshold = optFilmNum(merged.filmVadThreshold, 0.05, 0.95);
    merged.filmVadMinSpeechDurationMs = (() => {
        const n = optFilmNum(merged.filmVadMinSpeechDurationMs, 50, 2000);
        return n == null ? null : Math.round(n);
    })();
    merged.filmVadMinSilenceDurationMs = (() => {
        const n = optFilmNum(merged.filmVadMinSilenceDurationMs, 50, 2000);
        return n == null ? null : Math.round(n);
    })();
    if (merged.filmHallucinationSilenceThreshold === 0 || merged.filmHallucinationSilenceThreshold === '0') {
        merged.filmHallucinationSilenceThreshold = 0;
    } else {
        const h = optFilmNum(merged.filmHallucinationSilenceThreshold, 0.1, 30);
        merged.filmHallucinationSilenceThreshold = h;
    }
    {
        let clampAuto;
        let clampChunk;
        let normalizeSep = null;
        let normalizeEnhanceMode = null;
        let enhanceFromMode = null;
        try {
            ({
                clampFilmDemucsAutoSplitMinutes: clampAuto,
                clampFilmDemucsChunkMinutes: clampChunk,
                normalizeFilmSeparatorBackend: normalizeSep,
                normalizeFilmAudioEnhanceMode: normalizeEnhanceMode,
                filmAudioEnhanceFromMode: enhanceFromMode,
            } = require('../src/js/settings-options-normalize-core'));
        } catch {
            clampAuto = null;
            clampChunk = null;
            normalizeSep = null;
            normalizeEnhanceMode = null;
            enhanceFromMode = null;
        }
        const inputHadEnhanceMode = Object.prototype.hasOwnProperty.call(
            input || {},
            'filmAudioEnhanceMode',
        );
        merged.filmAudioEnhanceMode = typeof normalizeEnhanceMode === 'function'
            ? normalizeEnhanceMode(
                inputHadEnhanceMode ? merged.filmAudioEnhanceMode : undefined,
                { filmAudioEnhance: merged.filmAudioEnhance },
            )
            : (() => {
                if (inputHadEnhanceMode) {
                    const m = String(merged.filmAudioEnhanceMode || '').trim().toLowerCase();
                    if (m === 'on' || m === 'auto' || m === 'off') return m;
                }
                return merged.filmAudioEnhance ? 'on' : 'off';
            })();
        merged.filmAudioEnhance = typeof enhanceFromMode === 'function'
            ? enhanceFromMode(merged.filmAudioEnhanceMode)
            : merged.filmAudioEnhanceMode === 'on';
        merged.filmSeparatorBackend = typeof normalizeSep === 'function'
            ? normalizeSep(merged.filmSeparatorBackend)
            : 'demucs';
        merged.filmDemucsAutoSplitMinutes = typeof clampAuto === 'function'
            ? clampAuto(merged.filmDemucsAutoSplitMinutes)
            : (() => {
                const n = Number(merged.filmDemucsAutoSplitMinutes);
                if (!Number.isFinite(n)) return 150;
                return Math.max(0, Math.min(720, Math.round(n)));
            })();
        merged.filmDemucsChunkMinutes = typeof clampChunk === 'function'
            ? clampChunk(merged.filmDemucsChunkMinutes)
            : (() => {
                const n = Number(merged.filmDemucsChunkMinutes);
                if (!Number.isFinite(n)) return 60;
                return Math.max(10, Math.min(240, Math.round(n)));
            })();
        const modeAllows = merged.filmAudioEnhanceMode === 'on'
            || merged.filmAudioEnhanceMode === 'auto';
        merged.enhanceForVadOnly = modeAllows && !!merged.enhanceForVadOnly;
        merged.filmVadPreset = !!merged.filmVadPreset && !modeAllows;
    }
    merged.qcSmartLlmSplit = merged.qcSmartLlmSplit !== false;
    merged.qcSmartRetranscribe = merged.qcSmartRetranscribe !== false;
    merged.qcSmartSemanticReview = merged.qcSmartSemanticReview !== false;
    {
        const v = String(merged.qcSmartIntensity || '').trim().toLowerCase();
        merged.qcSmartIntensity = (v === 'light' || v === 'strong') ? v : 'medium';
    }
    {
        const n = Number(merged.qcSmartMaxRetranscribeRanges);
        merged.qcSmartMaxRetranscribeRanges = Number.isFinite(n)
            ? Math.max(1, Math.min(24, Math.round(n)))
            : 8;
    }
    merged.postBatchTextPresetGroupId = String(merged.postBatchTextPresetGroupId || '').trim();
    {
        const hasKey = Object.prototype.hasOwnProperty.call(input, 'insertSoftwareCredit');
        merged.insertSoftwareCredit = hasKey
            ? !!input.insertSoftwareCredit
            : true;
        // Ephemeral UI hint — not persisted (stripped by normalize whitelist).
        merged.insertSoftwareCreditIsDefault = !hasKey;
    }

    return {
        ...merged,
        ...normalizePostTaskOptions(merged),
    };
}

function normalizeInstallPath(input) {
    return path.resolve(String(input || DEFAULT_INSTALL_PATH).trim() || DEFAULT_INSTALL_PATH);
}

module.exports = {
    DEFAULT_INSTALL_PATH,
    AUDIO_SUFFIXES,
    POST_TASK_OPTION_KEYS,
    DEFAULT_SESSION_POST_TASK,
    stripPostTaskFields,
    inferPostTaskAction,
    normalizePostTaskOptions,
    mergeTransWithAiOptions,
    normalizeInstallPath,
};
