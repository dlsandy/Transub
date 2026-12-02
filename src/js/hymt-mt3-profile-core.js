/**
 * Hy-MT3 policy profile (pure): stop / Style / sampling / window / quality-retry /
 * context sanitize / blank-window downgrade / multi-line delimiter lead-in.
 * Keep Hy-MT2 knobs out of this file — deep-dive MT3 here only.
 * Watchability anchors / film-setting live in hymt-mt3-watchability-core.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubHyMt3Profile = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function hymtMt3ProfileFactory() {
    function loadWatchability() {
        try {
            return (typeof module !== 'undefined' && module.exports)
                ? require('./hymt-mt3-watchability-core')
                : (global && global.TransubHyMt3Watchability);
        } catch (_) {
            return null;
        }
    }

    /** Shared dense stop strings (also used by Hy-MT2 GGUF). */
    const HYMT_ASCII_STOP_TOKENS = Object.freeze([
        '<|hy_end_of_assistant|>',
        '<|hy_User|>',
        '<|hy_Assistant|>',
        '<|hy_begin_of_sentence|>',
    ]);

    /**
     * Hy-MT3-30B (hy_v3) uses fullwidth ｜ / underscore tokens in the chat template.
     * Missing these lets role/think markers leak into cues and scramble numbered windows.
     */
    const HYMT3_30B_STOP_TOKENS = Object.freeze([
        '<｜hy_User｜>',
        '<｜hy_Assistant｜>',
        '<｜hy_begin▁of▁sentence｜>',
        '<｜hy_▁pad▁｜>',
        '<|eos|>',
        '<|endoftext|>',
        ...HYMT_ASCII_STOP_TOKENS,
    ]);

    /** Hy-MT3-7B dense chat template uses startoftext / eos extras. */
    const HYMT3_7B_STOP_TOKENS = Object.freeze([
        '<|eos|>',
        '<|endoftext|>',
        '<|startoftext|>',
        '<|extra_0|>',
        '<|extra_4|>',
        ...HYMT_ASCII_STOP_TOKENS,
    ]);

    /**
     * Auto window for Hy-MT3-30B (general). Prefer 2 over 3 — MoE + abliterated weights
     * scrub/misalign more on wider windows; misaligned windows still downgrade to 1.
     */
    const HYMT3_WINDOW_LINES_DEFAULT = 2;
    /**
     * Soft-AV Hy-MT3-30B: single-line (watchability) — 2-line windows increased neighbor bleed.
     * Fragile ASR scraps also force 1 via resolveHyMt3AutoWindowLines.
     */
    const HYMT3_WINDOW_LINES_SOFT_AV = 1;
    /** Manual / explicit ceiling for Hy-MT3-30B (4-line windows still scrub heavily). */
    const HYMT3_WINDOW_LINES_CAP = 3;

    /**
     * Hy-MT3-30B subtitle sampling (non-thinking).
     * Cooler than official 0.7/top_p 1.0 (invent); keep rep 1.05 so oral stacks survive.
     */
    const HYMT3_30B_INFERENCE = Object.freeze({
        temperature: 0.5,
        top_p: 0.6,
        top_k: 20,
        repetition_penalty: 1.05,
    });

    /** Hy-MT3-7B subtitle sampling (non-thinking) — same subtitle cooling as 30B. */
    const HYMT3_7B_INFERENCE = Object.freeze({
        temperature: 0.5,
        top_p: 0.6,
        top_k: 20,
        repetition_penalty: 1.05,
    });

    const HYMT3_STYLE_SPOKEN = '自然口语化简体中文字幕对白；听感顺口、短句易读优先于字面堆砌；忠实原意与极性、不漏译不错译；忌书面腔与翻译腔；允许按中文对白习惯重组语序与语气词，勿为顺口改动作/对象/否定；不臆造原文没有的情节、人名或旁白';
    const HYMT3_STYLE_SOFT_MUNDANE = '自然口语化简体中文字幕对白；听感自然、像人说话；忠实语义不漏译不错译；忌字字硬译与书面腔；禁止臆造成人向内容或额外情节';
    const HYMT3_STYLE_SOFT_ADULT = '自然口语化简体中文字幕对白；原文有成人语义则忠实传达、不净化不拒译；听感自然、短句易读优先于字面堆砌；不漏译不错译；允许口语重组，勿改核心语义；忌书面腔；不臆造原文没有的内容';

    const HYMT3_QUALITY_RETRY_MISS = '【重译】口语短句完整译出本行语义；禁止省略号或语气词敷衍、忌书面堆砌。';
    const HYMT3_QUALITY_RETRY_WRONG = '【重译】按本行语义完整译成口语短句；禁止臆造原文没有的情节；人称/称呼与上文一致。';
    const HYMT3_QUALITY_RETRY_INVENT = '【重译】只译本行日语为口语短句；禁止写入邻句、梗概或旁白。';
    const HYMT3_QUALITY_RETRY_FORMAL = '【重译】改成自然口语短句；忌公文套话与书面堆砌。';

    /**
     * Soft-AV wrong reasons Hy-MT3 may still quality-retry (skip invent storms).
     * formal_register is MT3-only post gate.
     */
    const HYMT3_SOFT_ALLOW_WRONG_RE = /^(?:echo|topic_miss|anchor_miss|address_drift|voice_flip|formal_register)$/;

    /**
     * A/B smoke checklist titles (provenance only — not runtime gates).
     * Same ASR → Hy-MT2 vs Hy-MT3; score formal / bleed / blank / address_drift.
     */
    const HYMT3_AB_SMOKE_NOTES = Object.freeze([
        'Pick 3–5 titles spanning soft-AV interview + general film dialogue',
        'Freeze ASR; only swap engineLlmMtModel hy-mt2* ↔ hy-mt3*',
        'Score: formal_register hits, neighbor bleed, blank/echo, address_drift',
        'Do not add title-gated rules — only reusable JA/ZH patterns',
    ]);

    function isHyMt3Model(modelIdOrFamily) {
        const s = String(modelIdOrFamily || '').trim().toLowerCase();
        if (!s) return false;
        return /^hy-?mt3/i.test(s);
    }

    function isHyMt330bModel(modelIdOrFamily) {
        const s = String(modelIdOrFamily || '').trim().toLowerCase();
        if (!s || !isHyMt3Model(s)) return false;
        return /30b|a3b|mix-?(?:12|16)/i.test(s);
    }

    function resolveHyMt3StopTokens(modelIdOrFamily) {
        if (isHyMt330bModel(modelIdOrFamily)) return [...HYMT3_30B_STOP_TOKENS];
        if (isHyMt3Model(modelIdOrFamily)) return [...HYMT3_7B_STOP_TOKENS];
        return null;
    }

    function stripHyMt3StopLeak(text) {
        let out = String(text || '');
        for (const tok of HYMT3_30B_STOP_TOKENS) {
            if (tok && out.includes(tok)) out = out.split(tok).join('');
        }
        return out;
    }

    function resolveHyMt3Inference(modelIdOrFamily) {
        if (isHyMt330bModel(modelIdOrFamily)) return HYMT3_30B_INFERENCE;
        if (isHyMt3Model(modelIdOrFamily)) return HYMT3_7B_INFERENCE;
        return null;
    }

    function clampHyMt3WindowLines(n) {
        const raw = Math.max(1, Math.round(Number(n) || 1));
        return Math.min(HYMT3_WINDOW_LINES_CAP, raw);
    }

    function resolveHyMt3AutoWindowLines(options = {}) {
        const watch = loadWatchability();
        const chunkCues = options.chunkCues || options._chunkCues || null;
        const fragile = options.fragile === true
            || options._hyMtFragileChunk === true
            || (chunkCues && watch?.chunkHasHyMt3FragileJa?.(chunkCues))
            || (options.chunkSourceText
                && watch?.looksLikeHyMt3FragileJa?.(options.chunkSourceText))
            || (options._chunkSourceText
                && watch?.looksLikeHyMt3FragileJa?.(options._chunkSourceText));
        if (fragile) return 1;
        if (options.softAv === true) return HYMT3_WINDOW_LINES_SOFT_AV;
        return HYMT3_WINDOW_LINES_DEFAULT;
    }

    function appendHyMt3StyleClauses(style) {
        let out = String(style || '');
        if (!out) return out;
        const watch = loadWatchability();
        const disambig = watch?.HYMT3_CONTEXT_DISAMBIG_CLAUSE || watch?.HYMT3_HALF_CUE_CLAUSE;
        if (disambig && !out.includes('仅供消歧')) {
            out = `${out}；${disambig}`;
        }
        const ban = watch?.HYMT3_FORMAL_BAN_CLAUSE;
        if (ban && !out.includes('谨致以')) {
            out = `${out}；${ban}`;
        }
        return out;
    }

    function resolveHyMt3StyleHint(opts = {}) {
        let style;
        if (!opts.softAv) {
            style = HYMT3_STYLE_SPOKEN;
        } else if (opts.softAdult) {
            style = HYMT3_STYLE_SOFT_ADULT;
        } else {
            style = HYMT3_STYLE_SOFT_MUNDANE;
        }
        return appendHyMt3StyleClauses(style);
    }

    function reasonsLookLikeInvent(reasons = []) {
        return (Array.isArray(reasons) ? reasons : [])
            .some((r) => /^(?:adult_invent|plot_invent|balloon|over_inflate)$/.test(String(r || '')));
    }

    function reasonsLookLikeFormal(reasons = []) {
        return (Array.isArray(reasons) ? reasons : [])
            .some((r) => String(r || '') === 'formal_register');
    }

    function reasonsLookLikeNarrowWrong(reasons = []) {
        return (Array.isArray(reasons) ? reasons : [])
            .some((r) => /^(?:topic_miss|anchor_miss|address_drift|voice_flip|echo)$/.test(String(r || '')));
    }

    /**
     * Typed quality re-MT user lines (oral completeness; no stiff 字面完整).
     * @param {string[]} [reasons]
     */
    function resolveHyMt3QualityRetryHint(reasons = []) {
        const list = Array.isArray(reasons) ? reasons : [];
        if (reasonsLookLikeFormal(list)) return HYMT3_QUALITY_RETRY_FORMAL;
        if (reasonsLookLikeInvent(list)) return HYMT3_QUALITY_RETRY_INVENT;
        if (list.some((r) => /invent|balloon|topic|anchor|voice_flip|address/.test(String(r || '')))) {
            return HYMT3_QUALITY_RETRY_WRONG;
        }
        return HYMT3_QUALITY_RETRY_MISS;
    }

    /**
     * 【背景信息】 / neighbor sanitize for Hy-MT3.
     * soft-AV / fragile → address-only (or omit) prev ZH; invent retry → drop film + prev ZH.
     * @returns {{ omitFilmBrief: boolean, omitPrevTranslation: boolean, addressOnlyPrev: boolean, stripLongPrevZh: boolean, maxPrevZhChars: number|null, maxPrevLines: number|null }}
     */
    function resolveHyMt3ContextPolicy(options = {}, chunkCues = null) {
        const watch = loadWatchability();
        const list = Array.isArray(chunkCues) ? chunkCues : (options._chunkCues || options.chunkCues || null);
        const joined = list
            ? list.map((c) => String(c?.text || '')).join('\n')
            : String(options._chunkSourceText || options.chunkSourceText || '');
        const softAv = options.softAv === true
            || String(options.contentProfile || options.senseProfile || '').toLowerCase() === 'av_soft'
            || options.softHyMt === true;
        const fragile = options.fragile === true
            || options._hyMtFragileChunk === true
            || (list && watch?.chunkHasHyMt3FragileJa?.(list))
            || (joined && watch?.looksLikeHyMt3FragileJa?.(joined));
        const inventRetry = options._qualityRetry === true
            && reasonsLookLikeInvent(options.qualityReasons);
        const formalRetry = options._qualityRetry === true
            && reasonsLookLikeFormal(options.qualityReasons);

        const out = {
            omitFilmBrief: false,
            omitPrevTranslation: false,
            addressOnlyPrev: false,
            stripLongPrevZh: false,
            maxPrevZhChars: null,
            maxPrevLines: null,
        };
        if (inventRetry || formalRetry) {
            out.omitFilmBrief = true;
            out.omitPrevTranslation = true;
            out.maxPrevLines = 0;
            return out;
        }
        if (fragile) {
            out.omitFilmBrief = true;
            out.omitPrevTranslation = true;
            out.maxPrevLines = 1;
            return out;
        }
        if (softAv) {
            // Keep short oral continuity (e.g. 老师，等一下); drop essay-length neighbor ZH.
            out.stripLongPrevZh = true;
            out.maxPrevZhChars = 12;
            out.maxPrevLines = 1;
        }
        return out;
    }

    /**
     * Apply context policy onto prompt options (pure; returns shallow copy).
     */
    function applyHyMt3ContextPolicyToOptions(options = {}, chunkCues = null) {
        const policy = resolveHyMt3ContextPolicy(options, chunkCues);
        const watch = loadWatchability();
        const next = { ...options };
        if (policy.omitFilmBrief) {
            delete next.filmBrief;
            next.filmSettingHint = '';
            next.hyMtFilmSettingHint = '';
        }
        if (policy.maxPrevLines === 0) {
            next.previousSourceText = '';
            next.prevSourceText = '';
            next.previousTranslationText = '';
            next.prevTranslationText = '';
            return next;
        }
        const prevZh = String(next.previousTranslationText || next.prevTranslationText || '').trim();
        const sanitized = watch?.sanitizeHyMt3PreviousTranslation?.(prevZh, policy) ?? (
            policy.omitPrevTranslation ? '' : prevZh
        );
        next.previousTranslationText = sanitized;
        next.prevTranslationText = sanitized;
        return next;
    }

    /**
     * Official Delimiters-flavored multi-line lead (numbered rows).
     * Keeps Style short; stresses equal numbered separators.
     */
    function buildHyMt3MultiLineLead({ lead, style, lineCount } = {}) {
        const n = Math.max(2, Math.round(Number(lineCount) || 2));
        const leadIn = String(lead || '请将以下文本翻译为简体中文。').trim();
        const styleBody = String(style || HYMT3_STYLE_SPOKEN).trim();
        return (
            `${leadIn}注意翻译的风格要严格符合【${styleBody}】。`
            + `原文共${n}行并已编号；你必须保留等量的编号行分隔，按相同编号逐行输出译文（格式「1. 译文」），`
            + '绝对不可遗漏、合并、跳过或改写编号；注意只需要输出翻译后的结果，不要额外解释：'
        );
    }

    /**
     * Mid-window blank/leak → action for Hy-MT3 (stricter than Hy-MT2).
     * @returns {'none'|'blank_retry'|'downgrade'}
     */
    function resolveHyMt3BlankWindowAction({ blankCount, cueCount } = {}) {
        const blanks = Math.max(0, Math.round(Number(blankCount) || 0));
        const total = Math.max(0, Math.round(Number(cueCount) || 0));
        if (total <= 1 || blanks <= 0) return 'none';
        const ratio = blanks / total;
        // Full collapse only when every cue is blank, or majority blanks on wider windows.
        if (blanks >= total) return 'downgrade';
        if (ratio > 0.5 && blanks >= 2) return 'downgrade';
        // Faster than MT2 (3 / 0.4): ≥2 blanks or ≥25% or small-window single blank → recover.
        if (blanks >= 2 || ratio >= 0.25 || (total <= 3 && blanks >= 1)) {
            return 'blank_retry';
        }
        return 'none';
    }

    function isHyMt3SoftAllowWrongReason(reason) {
        return HYMT3_SOFT_ALLOW_WRONG_RE.test(String(reason || ''));
    }

    return {
        HYMT3_30B_STOP_TOKENS,
        HYMT3_7B_STOP_TOKENS,
        HYMT3_WINDOW_LINES_DEFAULT,
        HYMT3_WINDOW_LINES_SOFT_AV,
        HYMT3_WINDOW_LINES_CAP,
        HYMT3_30B_INFERENCE,
        HYMT3_7B_INFERENCE,
        HYMT3_STYLE_SPOKEN,
        HYMT3_STYLE_SOFT_MUNDANE,
        HYMT3_STYLE_SOFT_ADULT,
        HYMT3_QUALITY_RETRY_WRONG,
        HYMT3_QUALITY_RETRY_MISS,
        HYMT3_QUALITY_RETRY_INVENT,
        HYMT3_QUALITY_RETRY_FORMAL,
        HYMT3_SOFT_ALLOW_WRONG_RE,
        HYMT3_AB_SMOKE_NOTES,
        isHyMt3Model,
        isHyMt330bModel,
        resolveHyMt3StopTokens,
        stripHyMt3StopLeak,
        resolveHyMt3Inference,
        clampHyMt3WindowLines,
        resolveHyMt3AutoWindowLines,
        appendHyMt3StyleClauses,
        resolveHyMt3StyleHint,
        resolveHyMt3QualityRetryHint,
        resolveHyMt3ContextPolicy,
        applyHyMt3ContextPolicyToOptions,
        buildHyMt3MultiLineLead,
        resolveHyMt3BlankWindowAction,
        isHyMt3SoftAllowWrongReason,
        reasonsLookLikeInvent,
        reasonsLookLikeFormal,
        reasonsLookLikeNarrowWrong,
    };
}));
