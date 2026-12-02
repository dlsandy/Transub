/**
 * Settings option normalize / clamp helpers (pure — no DOM).
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubSettingsOptionsNormalize = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function settingsOptionsNormalizeFactory() {
    const POST_BATCH_QC_FIX_MODES = Object.freeze(['none', 'fix', 'smart']);
    /** Toolbar / settings: off | on | auto (SNR probe before ASR). */
    const FILM_AUDIO_ENHANCE_MODES = Object.freeze(['off', 'on', 'auto']);
    const VIEWING_CLEAN_MODES = Object.freeze(['off', 'light', 'clear']);
    const CHINESE_SUBTITLE_VARIANTS = Object.freeze([
        'simplified',
        'traditional',
        'traditional-tw',
        'traditional-hk',
    ]);
    const SUBTITLE_BAK_MODES = Object.freeze(['off', 'beside', 'appBackup']);
    const AUTO_UPDATE_INTERVALS = Object.freeze(['off', 'daily', 'weekly', 'monthly']);

    function numOrFinite(value, fallback) {
        const n = Number(value);
        return Number.isFinite(n) ? n : fallback;
    }

    function normalizePostBatchQcFixMode(value) {
        const mode = String(value || '').trim().toLowerCase();
        if (!mode) return 'smart';
        return POST_BATCH_QC_FIX_MODES.includes(mode) ? mode : 'none';
    }

    /**
     * Persistable film-audio enhance mode.
     * Missing/empty mode migrates from legacy `filmAudioEnhance` bool → on|off.
     * @param {*} value
     * @param {{ filmAudioEnhance?: boolean }} [ctx]
     */
    function normalizeFilmAudioEnhanceMode(value, ctx = {}) {
        const mode = String(value == null ? '' : value).trim().toLowerCase();
        if (FILM_AUDIO_ENHANCE_MODES.includes(mode)) return mode;
        if (mode === '' || value == null) {
            return ctx.filmAudioEnhance ? 'on' : 'off';
        }
        return 'off';
    }

    /** Derived engine bool: only forced-on mode is true at persist time. */
    function filmAudioEnhanceFromMode(mode) {
        return normalizeFilmAudioEnhanceMode(mode) === 'on';
    }

    /** UI / enhanceForVadOnly: on and auto may run separation. */
    function filmAudioEnhanceModeAllowsSeparation(mode) {
        const m = normalizeFilmAudioEnhanceMode(mode);
        return m === 'on' || m === 'auto';
    }

    function normalizeViewingCleanMode(value, fallback = 'clear') {
        const mode = String(value || '').trim().toLowerCase();
        if (VIEWING_CLEAN_MODES.includes(mode)) return mode;
        return VIEWING_CLEAN_MODES.includes(fallback) ? fallback : 'clear';
    }

    function normalizeChineseSubtitleVariant(raw) {
        const cv = String(raw || 'simplified');
        return CHINESE_SUBTITLE_VARIANTS.includes(cv) ? cv : 'simplified';
    }

    function chineseSubtitleVariantLabel(variant) {
        if (variant === 'simplified') return '转简体';
        if (variant === 'traditional-hk') return '转繁体（香港）';
        if (variant === 'traditional-tw') return '转繁体（台湾字形）';
        return '转繁体（台湾）';
    }

    function loadSubtitleTargetLangApi() {
        try {
            if (typeof module !== 'undefined' && module.exports) {
                return require('./subtitle-target-lang-core');
            }
        } catch { /* optional */ }
        return (typeof globalThis !== 'undefined' && globalThis.TransubSubtitleTargetLang)
            || null;
    }

    /**
     * Persistable 成片目标语 (independent of uiLocale).
     * Accepts canonical codes or legacy form values (simplified / en / …).
     */
    function normalizeSubtitleTargetLang(value, fallbackVariant = 'simplified') {
        const api = loadSubtitleTargetLangApi();
        if (api?.normalizePersistedSubtitleTargetLang) {
            return api.normalizePersistedSubtitleTargetLang(value, fallbackVariant);
        }
        const v = String(value || '').trim().toLowerCase();
        if (v === 'en' || v === 'ja' || v === 'ko') return v;
        if (v === 'zh-hans' || v === 'simplified') return 'zh-Hans';
        if (v === 'zh-hant-hk' || v === 'traditional-hk') return 'zh-Hant-HK';
        if (v === 'zh-hant-tw' || v === 'traditional-tw') return 'zh-Hant-TW';
        if (v === 'zh-hant' || v === 'traditional') return 'zh-Hant';
        const fromVariant = normalizeChineseSubtitleVariant(fallbackVariant);
        if (fromVariant === 'traditional-hk') return 'zh-Hant-HK';
        if (fromVariant === 'traditional-tw') return 'zh-Hant-TW';
        if (fromVariant === 'traditional') return 'zh-Hant';
        return 'zh-Hans';
    }

    /**
     * Form select value for 目标语言 chip / settings (legacy variant keys + en/ja/ko).
     */
    function normalizeSubtitleTargetFormValue(raw) {
        const api = loadSubtitleTargetLangApi();
        const s = String(raw || '').trim();
        // 目标芯片「原文」只表示 task=transcribe，不能当成成片目标语持久化。
        if (api?.isSourceTargetFormValue?.(s) || s === 'source' || s === 'original') {
            return 'simplified';
        }
        if (api?.isIntlSubtitleFormValue?.(s)) return s.toLowerCase();
        if (s === 'en' || s === 'ja' || s === 'ko') return s;
        if (api?.formValueFromTargetLang && api?.normalizeSubtitleTargetLang) {
            const n = api.normalizeSubtitleTargetLang(s) || api.targetLangFromFormValue?.(s);
            if (n) return api.formValueFromTargetLang(n);
        }
        return normalizeChineseSubtitleVariant(s);
    }

    /**
     * Main-window 目标 chip value (includes 原文). Distinct from chineseSubtitleVariant /
     * subtitleTargetForm which are成片/OpenCC targets and must not store `source`.
     */
    function normalizeSubtitleTargetChipValue(raw) {
        const api = loadSubtitleTargetLangApi();
        const s = String(raw || '').trim();
        if (!s) return '';
        if (api?.isSourceTargetFormValue?.(s) || s === 'source' || s === 'original' || s === 'transcribe') {
            return 'source';
        }
        return normalizeSubtitleTargetFormValue(s);
    }

    function clampVadMaxSingleSegmentMs(raw) {
        const text = String(raw ?? '').trim();
        const n = text === '' ? NaN : Number(text);
        if (!Number.isFinite(n)) return 30000;
        return Math.max(5000, Math.min(60000, Math.round(n)));
    }

    function clampHallucinationSilenceThreshold(raw) {
        if (raw == null || String(raw).trim() === '') return null;
        const n = Number(raw);
        if (!Number.isFinite(n) || n <= 0) return null;
        return Math.max(0.1, Math.min(30, n));
    }

    function clampTranscriptKeepLimit(_raw) {
        return 0;
    }

    function clampTranscriptKeepDays(_raw) {
        return 0;
    }

    function normalizeSubtitleBakMode(value) {
        const v = String(value || '');
        return SUBTITLE_BAK_MODES.includes(v) ? v : 'off';
    }

    /** TEN / FireRed VAD frames, or Qwen ForcedAligner word timestamps. */
    function normalizeTimingAlignModel(value) {
        const raw = String(value || '').trim().toLowerCase().replace(/_/g, '-');
        if (!raw) return 'firered';
        if (raw === 'firered' || raw === 'firered-vad' || raw === 'fire-red' || raw === 'fireredvad') {
            return 'firered';
        }
        if (
            raw === 'qwen3-forced-aligner-0.6b'
            || raw.startsWith('qwen3-forced')
            || (raw.includes('align') && raw.includes('force'))
        ) {
            return 'qwen3-forced-aligner-0.6b';
        }
        if (raw === 'ten' || raw === 'ten-vad' || raw === 'vad' || raw === 'auto') {
            return 'ten';
        }
        return 'firered';
    }

    function normalizeStartupWindow(value) {
        return value === 'editor' ? 'editor' : 'generator';
    }

    function resolveExternalImportCore() {
        if (typeof module !== 'undefined' && module.exports) {
            try { return require('./external-import-action-core'); } catch { /* ignore */ }
        }
        const g = typeof globalThis !== 'undefined' ? globalThis : null;
        return (g && g.TransubExternalImportAction) || null;
    }

    function normalizeExternalImportAction(value) {
        const core = resolveExternalImportCore();
        if (core && typeof core.normalizeExternalImportAction === 'function') {
            return core.normalizeExternalImportAction(value);
        }
        const raw = String(value || '').trim().toLowerCase();
        if (raw === 'list_only' || raw === 'list_and_start' || raw === 'list_when_idle') return raw;
        return 'list_when_idle';
    }

    function resolveI18nCore() {
        if (typeof module !== 'undefined' && module.exports) {
            try { return require('./i18n-core'); } catch { /* ignore */ }
        }
        const g = typeof globalThis !== 'undefined' ? globalThis : null;
        return (g && g.TransubI18nCore) || null;
    }

    function normalizeUiLocale(value) {
        const core = resolveI18nCore();
        if (core && typeof core.normalizeUiLocale === 'function') {
            return core.normalizeUiLocale(value);
        }
        const s = String(value || '').trim();
        const known = ['zh-Hans', 'zh-Hant-TW', 'en', 'ja', 'ko'];
        return known.includes(s) ? s : 'zh-Hans';
    }

    function normalizeAutoUpdateCheckInterval(value) {
        const v = String(value || '').trim().toLowerCase();
        if (!v) return 'weekly';
        return AUTO_UPDATE_INTERVALS.includes(v) ? v : 'off';
    }

    function resolveTranslateStyleCore() {
        if (typeof module !== 'undefined' && module.exports) {
            try { return require('./translate-style-core'); } catch { /* ignore */ }
        }
        const g = typeof globalThis !== 'undefined' ? globalThis : null;
        return (g && g.TransubTranslateStyle) || null;
    }

    function normalizeTranslateStyleOptions(options = {}, { entitled = true } = {}) {
        try {
            const core = resolveTranslateStyleCore();
            if (core?.normalizeTranslateStyleOptions) {
                return core.normalizeTranslateStyleOptions(options, { entitled });
            }
        } catch { /* ignore */ }
        // Renderer fallback when translate-style-core is not yet on globalThis —
        // must preserve enabled; never force false (that wiped chip toggles on save).
        const raw = options && typeof options === 'object' ? options.translateStyleEnabled : false;
        const enabled = raw === true || raw === 1 || raw === '1' || raw === 'true' || raw === 'on';
        let preset = String(options?.translateStylePreset || 'natural_spoken').trim() || 'natural_spoken';
        if (preset === 'custom' && entitled === false) preset = 'natural_spoken';
        const note = preset === 'custom'
            ? String(options?.translateStyleCustomNote || '').trim().slice(0, 200)
            : '';
        return {
            translateStyleEnabled: enabled,
            translateStylePreset: preset,
            translateStyleCustomNote: note,
        };
    }

    function clampPolishSampleLimit(raw) {
        const n = Number(raw);
        if (!Number.isFinite(n)) return 72;
        return Math.max(4, Math.min(96, Math.round(n)));
    }

    function clampQcSmartMaxRetranscribeRanges(raw) {
        const n = Number(raw);
        if (!Number.isFinite(n)) return 8;
        return Math.max(1, Math.min(24, Math.round(n)));
    }

    /** 0 = disabled; default 22. QC repair silence-splits cues longer than this. */
    function clampQcSilenceSplitChars(raw) {
        if (raw == null || String(raw).trim() === '') return 22;
        const n = Number(raw);
        if (!Number.isFinite(n)) return 22;
        return Math.max(0, Math.min(500, Math.round(n)));
    }

    function normalizeQcSmartIntensity(value) {
        const v = String(value || '').trim().toLowerCase();
        if (v === 'medium' || v === 'strong' || v === 'light') return v;
        return 'medium';
    }

    /** ASR low-confidence second opinion: auto | on | off (default auto) */
    function normalizeAsrSecondOpinion(value) {
        if (value === false || value === 0) return 'off';
        if (value === true || value === 1) return 'on';
        const s = String(value == null ? 'auto' : value).trim().toLowerCase();
        if (s === 'false' || s === '0' || s === 'off' || s === 'no') return 'off';
        if (s === 'true' || s === '1' || s === 'on' || s === 'always') return 'on';
        if (s === 'auto') return 'auto';
        return 'auto';
    }

    /** Preferred sibling ASR for second opinion: auto | model id */
    function normalizeAsrSecondOpinionModel(value) {
        const s = String(value == null ? '' : value).trim();
        if (!s) return 'auto';
        const low = s.toLowerCase();
        if (low === 'auto' || low === 'default' || low === 'none') return 'auto';
        return s.slice(0, 128);
    }

    /** Hy-MT multi-cue window: auto | 1 | 2 | 3 | 4 (persisted as string) */
    function normalizeHyMtWindowLines(value) {
        try {
            const hymt = (typeof module !== 'undefined' && module.exports)
                ? require('./hymt-translate-core')
                : (typeof globalThis !== 'undefined' && globalThis.TransubHyMtTranslate);
            if (hymt?.normalizeHyMtWindowLinesOption) {
                const pref = hymt.normalizeHyMtWindowLinesOption(value);
                return pref === 'auto' ? 'auto' : String(pref);
            }
        } catch { /* fall through */ }
        if (value == null || value === '') return 'auto';
        const s = String(value).trim().toLowerCase();
        if (!s || s === 'auto' || s === 'default') return 'auto';
        const n = Number(s);
        if (Number.isFinite(n) && n >= 1) return String(Math.max(1, Math.min(4, Math.round(n))));
        return 'auto';
    }

    function normalizeSensevoiceRichTags(value) {
        try {
            const api = (typeof globalThis !== 'undefined' && globalThis.TransubSensevoiceRichTags)
                || (typeof window !== 'undefined' && window.TransubSensevoiceRichTags)
                || (typeof module !== 'undefined' && module.exports
                    ? require('./sensevoice-rich-tags-core')
                    : null);
            if (api?.normalizeSensevoiceRichTagsMode) {
                return api.normalizeSensevoiceRichTagsMode(value);
            }
        } catch { /* optional */ }
        const v = String(value == null ? 'sidecar' : value).trim().toLowerCase();
        if (v === 'off' || v === 'false' || v === '0') return 'off';
        if (v === 'sdh') return 'sdh';
        return 'sidecar';
    }

    function normalizeSensevoiceEmotionMtStyle(value) {
        try {
            const api = (typeof globalThis !== 'undefined' && globalThis.TransubSensevoiceEmotionMtStyle)
                || (typeof window !== 'undefined' && window.TransubSensevoiceEmotionMtStyle)
                || (typeof module !== 'undefined' && module.exports
                    ? require('./sensevoice-emotion-mt-style-core')
                    : null);
            if (api?.normalizeSensevoiceEmotionMtStyle) {
                return api.normalizeSensevoiceEmotionMtStyle(value);
            }
        } catch { /* optional */ }
        const v = String(value == null ? '' : value).trim().toLowerCase();
        if (!v) return 'off';
        if (v === 'hint' || v === 'on') return 'hint';
        if (v === 'hint+polish' || v === 'hint_polish') return 'hint+polish';
        return 'off';
    }

    function normalizeGlossaryPromptInjectMode(value) {
        try {
            const api = (typeof globalThis !== 'undefined' && globalThis.TransubSubtitleGlossary)
                || (typeof window !== 'undefined' && window.TransubSubtitleGlossary)
                || (typeof module !== 'undefined' && module.exports
                    ? require('./subtitle-glossary-core')
                    : null);
            if (api?.normalizeGlossaryPromptInjectMode) {
                return api.normalizeGlossaryPromptInjectMode(value);
            }
        } catch { /* optional */ }
        const v = String(value == null ? 'hitOnly' : value).trim().toLowerCase();
        if (v === 'legacy' || v === 'all' || v === 'full') return 'legacy';
        return 'hitOnly';
    }

    function clampGlossaryAlwaysCharacterMax(value) {
        try {
            const api = (typeof globalThis !== 'undefined' && globalThis.TransubSubtitleGlossary)
                || (typeof window !== 'undefined' && window.TransubSubtitleGlossary)
                || (typeof module !== 'undefined' && module.exports
                    ? require('./subtitle-glossary-core')
                    : null);
            if (api?.clampGlossaryAlwaysCharacterMax) {
                return api.clampGlossaryAlwaysCharacterMax(value);
            }
        } catch { /* optional */ }
        const n = Number(value);
        if (!Number.isFinite(n)) return 8;
        return Math.max(0, Math.min(16, Math.round(n)));
    }

    /** Quality pipeline v2: auto (follow perfProfile) | on | off */
    function normalizeQualityPipelineMode(value) {
        try {
            const policy = (typeof globalThis !== 'undefined' && globalThis.TransubQualityPipelinePolicy)
                || (typeof window !== 'undefined' && window.TransubQualityPipelinePolicy)
                || (typeof module !== 'undefined' && module.exports
                    ? require('./quality-pipeline-policy-core')
                    : null);
            if (policy?.normalizeQualityPipelineMode) {
                return policy.normalizeQualityPipelineMode(value);
            }
        } catch (_) { /* browser / optional */ }
        const v = String(value == null ? 'auto' : value).trim().toLowerCase();
        if (v === 'on' || v === 'true' || v === '1' || v === 'always') return 'on';
        if (v === 'off' || v === 'false' || v === '0' || v === 'no') return 'off';
        return 'auto';
    }

    function clampPostQcLoopMaxPasses(value) {
        try {
            const policy = (typeof globalThis !== 'undefined' && globalThis.TransubQualityPipelinePolicy)
                || (typeof window !== 'undefined' && window.TransubQualityPipelinePolicy)
                || (typeof module !== 'undefined' && module.exports
                    ? require('./quality-pipeline-policy-core')
                    : null);
            if (policy?.clampPostQcLoopMaxPasses) {
                return policy.clampPostQcLoopMaxPasses(value);
            }
        } catch (_) { /* optional */ }
        const n = Number(value);
        if (!Number.isFinite(n)) return 2;
        return Math.max(0, Math.min(2, Math.round(n)));
    }

    /** Qwen3-ASR island batch: auto | conservative | aggressive */
    function normalizeQwenAsrBatchMode(value) {
        const core = (typeof globalThis !== 'undefined' ? globalThis.TransubQwenAsrBatch : null)
            || (typeof window !== 'undefined' ? window.TransubQwenAsrBatch : null);
        if (core && typeof core.normalizeQwenAsrBatchMode === 'function') {
            return core.normalizeQwenAsrBatchMode(value);
        }
        const v = String(value ?? '').trim().toLowerCase();
        if (v === 'conservative' || v === 'safe' || v === 'low') return 'conservative';
        if (v === 'aggressive' || v === 'fast' || v === 'high') return 'aggressive';
        return 'auto';
    }

    /** Qwen3-ASR generate backend: hf | llamacpp */
    function normalizeQwenAsrRuntime(value) {
        const core = (typeof globalThis !== 'undefined' ? globalThis.TransubQwenAsrRuntime : null)
            || (typeof window !== 'undefined' ? window.TransubQwenAsrRuntime : null);
        if (core && typeof core.normalizeQwenAsrRuntime === 'function') {
            return core.normalizeQwenAsrRuntime(value);
        }
        try {
            if (typeof require === 'function') {
                return require('./qwen-asr-runtime-core').normalizeQwenAsrRuntime(value);
            }
        } catch (_) { /* optional */ }
        const v = String(value ?? '').trim().toLowerCase();
        if (v === 'llamacpp' || v === 'llama' || v === 'llama.cpp' || v === 'gguf' || v === 'mtmd') {
            return 'llamacpp';
        }
        return 'hf';
    }

    /** Pro ASR semantic repair: off | auto | thorough */
    function normalizeAsrSemanticRepair(value) {
        if (value === false || value === 0) return 'off';
        const s = String(value == null ? 'auto' : value).trim().toLowerCase();
        if (s === 'false' || s === '0' || s === 'off' || s === 'no') return 'off';
        if (s === 'thorough' || s === 'full' || s === 'all' || s === 'on' || s === 'true' || s === '1') {
            return 'thorough';
        }
        return 'auto';
    }

    /** Pro Jev decision assist: auto | off */
    function normalizeJevDecisionMode(value) {
        try {
            const jev = (typeof module !== 'undefined' && module.exports)
                ? require('./jev-decision-core')
                : (typeof globalThis !== 'undefined' && globalThis.TransubJevDecision);
            if (jev?.normalizeJevDecisionMode) return jev.normalizeJevDecisionMode(value);
        } catch { /* fall through */ }
        if (value === false || value === 0) return 'off';
        const s = String(value == null ? 'auto' : value).trim().toLowerCase();
        if (s === 'false' || s === '0' || s === 'off' || s === 'no') return 'off';
        return 'auto';
    }

    function clampJevMinConfidence(raw) {
        try {
            const jev = (typeof module !== 'undefined' && module.exports)
                ? require('./jev-decision-core')
                : (typeof globalThis !== 'undefined' && globalThis.TransubJevDecision);
            if (jev?.clampJevMinConfidence) return jev.clampJevMinConfidence(raw);
        } catch { /* fall through */ }
        const n = Number(raw);
        if (!Number.isFinite(n)) return 0.55;
        return Math.max(0.48, Math.min(0.99, Math.round(n * 100) / 100));
    }

    function getJevPerf() {
        try {
            return (typeof module !== 'undefined' && module.exports)
                ? require('./jev-laya-perf-core')
                : (typeof globalThis !== 'undefined' && globalThis.TransubJevLayaPerf);
        } catch {
            return null;
        }
    }

    function normalizeJevWedgeProfile(value) {
        const perf = getJevPerf();
        if (perf?.normalizeWedgeProfile) return perf.normalizeWedgeProfile(value);
        const s = String(value == null ? 'full' : value).trim().toLowerCase();
        return s === 'balanced' ? 'balanced' : 'full';
    }

    function normalizeJevConfPreset(value) {
        const perf = getJevPerf();
        if (perf?.normalizeConfPreset) return perf.normalizeConfPreset(value);
        const s = String(value == null ? 'custom' : value).trim().toLowerCase();
        if (s === 'lenient' || s === 'strict' || s === 'balanced' || s === 'custom') return s;
        return 'custom';
    }

    function clampJevScoreConcurrency(raw) {
        const perf = getJevPerf();
        if (perf?.clampScoreConcurrency) return perf.clampScoreConcurrency(raw);
        const n = Number(raw);
        return n >= 2 ? 2 : 1;
    }

    function resolveJevMinConfidence(options = {}) {
        const perf = getJevPerf();
        if (perf?.resolveMinConfidence) return perf.resolveMinConfidence(options);
        return clampJevMinConfidence(options.jevDecisionMinConfidence);
    }

    function normalizeJevEndpointPref(value) {
        try {
            const jev = (typeof module !== 'undefined' && module.exports)
                ? require('./jev-decision-core')
                : (typeof globalThis !== 'undefined' && globalThis.TransubJevDecision);
            if (jev?.normalizeJevEndpointPref) return jev.normalizeJevEndpointPref(value);
        } catch { /* fall through */ }
        const s = String(value == null ? 'local' : value).trim();
        return s || 'local';
    }

    /** Empty / invalid → null (caller uses film built-in defaults). */
    function optionalFiniteNumber(raw, { min, max } = {}) {
        if (raw == null || String(raw).trim() === '') return null;
        const n = Number(raw);
        if (!Number.isFinite(n)) return null;
        let out = n;
        if (Number.isFinite(min)) out = Math.max(min, out);
        if (Number.isFinite(max)) out = Math.min(max, out);
        return out;
    }

    /**
     * Persisted separator id (`demucs` | `mel-band-roformer`). Legacy Mini-BS → Demucs.
     * @param {unknown} raw
     * @returns {string}
     */
    function normalizeFilmSeparatorBackend(raw) {
        try {
            const mod = (typeof require === 'function')
                ? require('./film-separator-backend-core')
                : (typeof globalThis !== 'undefined' ? globalThis.TransubFilmSeparatorBackend : null);
            if (mod && typeof mod.normalizeFilmSeparatorBackend === 'function') {
                return mod.normalizeFilmSeparatorBackend(raw);
            }
        } catch {
            /* fall through */
        }
        const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
        if (s === 'mel-band-roformer' || s === 'melband-roformer' || s === 'mel-band') {
            return 'mel-band-roformer';
        }
        if (s.startsWith('mini-bs') || s === 'minibs') {
            return 'demucs';
        }
        return 'demucs';
    }

    /** Demucs long-media auto-split threshold (minutes). 0 = disabled. Default 150. */
    function clampFilmDemucsAutoSplitMinutes(raw) {
        if (raw == null || String(raw).trim() === '') return 150;
        const n = Number(raw);
        if (!Number.isFinite(n)) return 150;
        return Math.max(0, Math.min(720, Math.round(n)));
    }

    /** Demucs outer chunk length (minutes) when auto-split triggers. Default 60. */
    function clampFilmDemucsChunkMinutes(raw) {
        if (raw == null || String(raw).trim() === '') return 60;
        const n = Number(raw);
        if (!Number.isFinite(n)) return 60;
        return Math.max(10, Math.min(240, Math.round(n)));
    }

    /**
     * Normalize translate mode:
     * - llm: 推理翻译 (Sakura/Gal free path)
     * - external: 外部翻译 (BYOK OpenAI-compat sentence MT)
     * - dialog: 智能翻译 (Pro · single chat LLM line-by-line)
     * - smart: 混合翻译 (Pro · sentence MT + polish; persisted id kept for BC)
     * Aliases: sakura/engine→llm; byok/openai→external; hybrid/advanced/mixed→smart; chat/llm_line→dialog.
     */
    function normalizeTranslateMode(raw) {
        const m = String(raw || '').trim().toLowerCase();
        if (m === 'external' || m === 'byok' || m === 'external_mt' || m === 'openai') return 'external';
        if (m === 'smart' || m === 'hybrid' || m === 'advanced' || m === 'mixed') return 'smart';
        if (m === 'dialog' || m === 'smart_dialog' || m === 'llm_line' || m === 'chat') return 'dialog';
        if (m === 'sakura' || m === 'engine' || m === 'llm') return 'llm';
        return 'llm';
    }

    /** Pro modes: 智能翻译 (dialog) or 混合翻译 (smart). */
    function isProTranslateMode(raw) {
        const m = normalizeTranslateMode(raw);
        return m === 'smart' || m === 'dialog';
    }

    /** 混合翻译 only (sentence specialist + polish). */
    function isHybridTranslateMode(raw) {
        return normalizeTranslateMode(raw) === 'smart';
    }

    /** 智能翻译 only (single dialog model). */
    function isDialogTranslateMode(raw) {
        return normalizeTranslateMode(raw) === 'dialog';
    }

    /** 推理翻译 only (Sakura/GalTransl free path — not Pro dialog/hybrid). */
    function isInferenceTranslateMode(raw) {
        return normalizeTranslateMode(raw) === 'llm';
    }

    /** 外部翻译 (BYOK OpenAI-compat sentence MT). */
    function isExternalTranslateMode(raw) {
        return normalizeTranslateMode(raw) === 'external';
    }

    /**
     * Persist engineMtModel from translate mode + form picks.
     * Pro / external → ''; llm → LLM id (Opus retired).
     */
    function resolveEngineMtModelForPersist(mode, opusMtModel, llmMtModel) {
        if (isProTranslateMode(mode) || isExternalTranslateMode(mode)) return '';
        return String(llmMtModel || '');
    }

    /**
     * Legacy boolean flags derived from viewing-clean three-way modes.
     */
    function viewingCleanModesToLegacyFlags(punctMode, interjectionMode, onomatopoeiaMode) {
        const punct = normalizeViewingCleanMode(punctMode, 'clear');
        const interj = normalizeViewingCleanMode(interjectionMode, 'clear');
        const onomato = normalizeViewingCleanMode(onomatopoeiaMode, 'clear');
        return {
            postBatchSimplifyViewingPunctuation: punct !== 'off',
            postBatchCompactPureInterjections: interj === 'clear' || onomato === 'clear',
        };
    }

    function normalizeAutoScanFolders(raw) {
        const list = Array.isArray(raw) ? raw : [];
        const out = [];
        const seen = new Set();
        for (const entry of list) {
            const folder = String(entry || '').trim();
            if (!folder) continue;
            const key = folder.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(folder);
        }
        return out;
    }

    const WIZARD_TARGET_LANG_IDS = Object.freeze([
        'zh-Hans', 'zh-Hant', 'en', 'ja', 'ko',
    ]);

    function normalizeWizardContentTypes(raw) {
        // Legacy key: now stores wizard preset ids (free-form builtin ids).
        return normalizeWizardPresetIds(raw);
    }

    function normalizeWizardPresetIds(raw) {
        const list = Array.isArray(raw) ? raw : [];
        const out = [];
        const seen = new Set();
        for (const item of list) {
            const id = String(item || '').trim();
            if (!id || seen.has(id) || id.length > 128) continue;
            seen.add(id);
            out.push(id);
        }
        return out;
    }

    function normalizeWizardTargetLangs(raw) {
        const list = Array.isArray(raw) ? raw : [];
        const out = [];
        const seen = new Set();
        for (const item of list) {
            const id = String(item || '').trim();
            if (!WIZARD_TARGET_LANG_IDS.includes(id) || seen.has(id)) continue;
            seen.add(id);
            out.push(id);
        }
        return out.length ? out : ['zh-Hans'];
    }

    function loadBurnCoreApi() {
        try {
            if (typeof module !== 'undefined' && module.exports) {
                return require('./subtitle-burn-core');
            }
        } catch { /* optional */ }
        return (typeof globalThis !== 'undefined' && globalThis.TransubSubtitleBurnCore) || null;
    }

    function normalizeBurnSettingsOptions(input = {}) {
        const burn = loadBurnCoreApi();
        if (burn?.normalizeBurnSettingsOptions) {
            return burn.normalizeBurnSettingsOptions(input);
        }
        const src = input && typeof input === 'object' ? input : {};
        const clamp = (n, min, max, fb) => {
            const v = Math.round(Number(n));
            return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fb;
        };
        const cont = String(src.burnContainer || 'mp4').toLowerCase() === 'mkv' ? 'mkv' : 'mp4';
        const encRaw = String(src.burnEncoderId || 'libx264').trim().toLowerCase() || 'libx264';
        const encOk = ['libx264', 'h264_nvenc', 'h264_qsv', 'h264_amf'].includes(encRaw);
        const audio = String(src.burnAudioMode || 'copy').toLowerCase() === 'aac' ? 'aac' : 'copy';
        const res = String(src.burnResolutionId || 'source').trim().toLowerCase();
        const resOk = ['source', '1080p', '720p', '480p'].includes(res) ? res : 'source';
        const fps = String(src.burnFpsId || 'source').trim();
        const fpsOk = ['source', '23.976', '24', '25', '30', '60'].includes(fps) ? fps : 'source';
        const speed = String(src.burnEncodeSpeedId || 'medium').toLowerCase();
        const speedOk = ['slow', 'medium', 'fast'].includes(speed) ? speed : 'medium';
        const suffix = String(src.burnOutputSuffix || 'burned')
            .trim()
            .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
            .slice(0, 40) || 'burned';
        return {
            burnContainer: cont,
            burnEncoderId: encOk ? encRaw : 'libx264',
            burnAudioMode: audio,
            burnCrf: clamp(src.burnCrf, 14, 28, 18),
            burnResolutionId: resOk,
            burnFpsId: fpsOk,
            burnEncodeSpeedId: speedOk,
            burnOutputSuffix: suffix,
            burnOutputDir: String(src.burnOutputDir || '').trim(),
        };
    }

    function normalizeTargetSubtitleNaming(value) {
        try {
            const dual = (typeof module !== 'undefined' && module.exports)
                ? require('./dual-subtitle-core')
                : (typeof globalThis !== 'undefined' ? globalThis.TransubDualSubtitle : null);
            if (dual?.normalizeTargetSubtitleNaming) {
                return dual.normalizeTargetSubtitleNaming(value);
            }
        } catch { /* optional */ }
        const raw = String(value || '').trim().toLowerCase();
        if (raw === 'lang' || raw === 'suffix' || raw === 'tagged') return 'lang';
        return 'media';
    }

    return {
        POST_BATCH_QC_FIX_MODES,
        FILM_AUDIO_ENHANCE_MODES,
        VIEWING_CLEAN_MODES,
        CHINESE_SUBTITLE_VARIANTS,
        SUBTITLE_BAK_MODES,
        AUTO_UPDATE_INTERVALS,
        numOrFinite,
        normalizePostBatchQcFixMode,
        normalizeFilmAudioEnhanceMode,
        filmAudioEnhanceFromMode,
        filmAudioEnhanceModeAllowsSeparation,
        normalizeViewingCleanMode,
        normalizeChineseSubtitleVariant,
        chineseSubtitleVariantLabel,
        normalizeSubtitleTargetLang,
        normalizeSubtitleTargetFormValue,
        normalizeSubtitleTargetChipValue,
        clampVadMaxSingleSegmentMs,
        clampHallucinationSilenceThreshold,
        clampTranscriptKeepLimit,
        clampTranscriptKeepDays,
        clampPolishSampleLimit,
        clampQcSmartMaxRetranscribeRanges,
        clampQcSilenceSplitChars,
        normalizeQcSmartIntensity,
        normalizeAsrSecondOpinion,
        normalizeAsrSecondOpinionModel,
        normalizeHyMtWindowLines,
        normalizeSensevoiceRichTags,
        normalizeSensevoiceEmotionMtStyle,
        normalizeGlossaryPromptInjectMode,
        clampGlossaryAlwaysCharacterMax,
        normalizeQualityPipelineMode,
        clampPostQcLoopMaxPasses,
        normalizeFilmSeparatorBackend,
        clampFilmDemucsAutoSplitMinutes,
        clampFilmDemucsChunkMinutes,
        normalizeQwenAsrBatchMode,
        normalizeQwenAsrRuntime,
        normalizeAsrSemanticRepair,
        normalizeJevDecisionMode,
        clampJevMinConfidence,
        normalizeJevWedgeProfile,
        normalizeJevConfPreset,
        clampJevScoreConcurrency,
        resolveJevMinConfidence,
        normalizeJevEndpointPref,
        optionalFiniteNumber,
        normalizeSubtitleBakMode,
        normalizeTimingAlignModel,
        normalizeStartupWindow,
        normalizeExternalImportAction,
        normalizeUiLocale,
        normalizeAutoUpdateCheckInterval,
        normalizeTranslateStyleOptions,
        normalizeTargetSubtitleNaming,
        normalizeTranslateMode,
        isProTranslateMode,
        isHybridTranslateMode,
        isDialogTranslateMode,
        isInferenceTranslateMode,
        isExternalTranslateMode,
        resolveEngineMtModelForPersist,
        viewingCleanModesToLegacyFlags,
        normalizeAutoScanFolders,
        normalizeWizardContentTypes,
        normalizeWizardPresetIds,
        normalizeWizardTargetLangs,
        WIZARD_TARGET_LANG_IDS,
        normalizeBurnSettingsOptions,
    };
}));
