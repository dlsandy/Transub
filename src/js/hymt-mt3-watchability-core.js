/**
 * Hy-MT3 watchability helpers (pure): short domain term anchors for oral ZH subtitles.
 * Prefer Style +「参考下面的翻译」hits over long preference dumps.
 * Reusable JA/ZH patterns only — title codes are fixture provenance, not runtime gates.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubHyMt3Watchability = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function hymtMt3WatchabilityFactory() {
    /**
     * Compact JA→ZH anchors (interview / insurance / condolence / greeting / polite).
     * Only injected when `match` hits the chunk (or term is a literal substring).
     * Keep short — Hy-MT3 follows terminology better than long bans.
     */
    const HYMT3_DOMAIN_ANCHORS = Object.freeze([
        // Insurance / condolence (soft-AV interview windows)
        { term: '構えなく', translation: '别拘束', match: /構えなく|構えないで/ },
        { term: 'お悔やみ', translation: '哀悼', match: /お悔やみ|おくやみ|お悔み/ },
        { term: 'ご愁傷', translation: '节哀', match: /ご愁傷|ご清きょう|ご清祥|ご清傷/ },
        { term: 'ご主人様', translation: '老爷', match: /ご主人様/ },
        { term: 'にかけられた', translation: '投保的', match: /にかけられた|弊社にかけ/ },
        { term: '生命保険', translation: '人寿保险', match: /生命保険/ },
        { term: 'お支払い', translation: '赔付', match: /お支払い/ },
        { term: 'お振込み', translation: '汇款', match: /お振込み|お振り込み/ },
        { term: '遠慮なく', translation: '别客气', match: /遠慮なく/ },
        // Greeting / leave-taking (oral, not 公文)
        { term: '初めまして', translation: '初次见面', match: /初めまして|はじめまして/ },
        { term: 'おはようございます', translation: '早上好', match: /おはようございます/ },
        { term: 'お疲れ様', translation: '辛苦了', match: /お疲れ様|お疲れさま|お疲れさん/ },
        { term: 'よろしくお願いします', translation: '请多关照', match: /よろしく(?:お願い(?:します|いたします))?/ },
        { term: 'お待ちしておりました', translation: '久等了', match: /お待ちしておりました|お待ちしてました/ },
        { term: '行ってきます', translation: '我出门了', match: /行ってきます/ },
        { term: '行ってらっしゃい', translation: '一路顺风', match: /行ってらっしゃい|いってらっしゃい/ },
        { term: 'ただいま', translation: '我回来了', match: /ただいま/ },
        { term: 'おかえり', translation: '欢迎回来', match: /おかえり(?:なさい)?/ },
        { term: 'いただきます', translation: '我开动了', match: /いただきます/ },
        { term: 'ごちそうさま', translation: '多谢款待', match: /ごちそうさま|ご馳走様/ },
        { term: 'お大事に', translation: '多保重', match: /お大事に/ },
        // Polite spoken (avoid 敬请/谨此 style)
        { term: 'すみません', translation: '不好意思', match: /すみません|すいません/ },
        { term: 'ありがとう', translation: '谢谢', match: /ありがとう(?:ございます)?/ },
        { term: '大丈夫', translation: '没事', match: /大丈夫/ },
        { term: '構いません', translation: '没关系', match: /構いません|かまいません/ },
        { term: 'かしこまりました', translation: '好的', match: /かしこまりました/ },
        { term: '承知しました', translation: '知道了', match: /承知(?:しました|いたしました)/ },
        { term: '失礼します', translation: '失礼了', match: /失礼(?:します|いたします|しました|いたしました)/ },
        { term: '恐れ入ります', translation: '劳驾', match: /恐れ入ります|おそれいります/ },
        { term: 'お手数', translation: '麻烦您了', match: /お手数(?:ですが|をかけ|をおかけ)?/ },
        { term: '差し支えなければ', translation: '方便的话', match: /差し支えなければ|さしつかえなければ/ },
        { term: 'お世話になって', translation: '承蒙关照', match: /お世話になって/ },
    ]);

    /** Appended into MT3 Style strings — keep short. */
    const HYMT3_FORMAL_BAN_CLAUSE = '忌「谨致以」「最诚挚」「事宜」「据此」「敬请」等公文套话';
    /**
     * Anti-bleed for 【背景信息】/邻句 — do NOT ask MT3 to invent omitted subjects from plot.
     * (Half-cue "补全省略" previously encouraged synopsis/neighbor bleed into cues.)
     */
    const HYMT3_CONTEXT_DISAMBIG_CLAUSE = '邻句与片源短设定仅供消歧；禁止把上文或梗概写入本行译文';
    /** @deprecated alias — kept for older tests; prefer HYMT3_CONTEXT_DISAMBIG_CLAUSE */
    const HYMT3_HALF_CUE_CLAUSE = HYMT3_CONTEXT_DISAMBIG_CLAUSE;

    /**
     * Bureaucratic / document ZH that Hy-MT3 over-completeness often invents for oral JA.
     * Used as a quality-retry gate — not an exhaustive ban list in Style.
     */
    const HYMT3_FORMAL_ZH_RE = /谨致以|最诚挚|事宜|据此|敬请|谨此|深表(?:哀悼|歉意|谢意)|特此|予以|敬启|此致|为盼|函告|敬希/;

    /**
     * Ultra-short film setting for Hy-MT3 【背景信息】 (disambiguation only).
     * No timeline / long synopsis — avoids brief poisoning of oral cues.
     */
    function formatHyMt3FilmSettingHint(filmBrief, options = {}) {
        const b = filmBrief && typeof filmBrief === 'object' ? filmBrief : null;
        if (!b) return '';
        const maxSyn = Math.max(24, Math.min(96, Number(options.maxSynopsisChars) || 72));
        const maxChars = Math.max(1, Math.min(6, Number(options.maxCharacters) || 4));
        const parts = [];
        const genre = String(b.genre || '').trim().slice(0, 24);
        const tone = String(b.tone || '').trim().slice(0, 40);
        let syn = String(b.synopsis || b.summary || '').trim();
        if (syn) {
            syn = syn.split(/[。！？\n]/u)[0] || syn;
            syn = syn.replace(/\s+/g, ' ').trim().slice(0, maxSyn);
        }
        if (genre) parts.push(`类型：${genre}`);
        if (syn) parts.push(`设定：${syn}`);
        if (tone) parts.push(`语气：${tone}`);
        const names = [];
        const seen = new Set();
        for (const c of (Array.isArray(b.characters) ? b.characters : [])) {
            if (names.length >= maxChars) break;
            const n = String(c?.name || '').trim();
            if (!n || seen.has(n)) continue;
            seen.add(n);
            names.push(n);
        }
        if (names.length) parts.push(`人物：${names.join('、')}`);
        if (!parts.length) return '';
        return `片源短设定（仅消歧，禁止写入本行译文）：${parts.join('；')}`;
    }

    function collectHyMt3DomainTerms(sourceText, options = {}) {
        const src = String(sourceText || '');
        if (!src.trim()) return [];
        const max = Math.max(1, Math.min(8, Number(options.maxTerms) || 6));
        const out = [];
        const seen = new Set();
        for (const a of HYMT3_DOMAIN_ANCHORS) {
            if (out.length >= max) break;
            const term = String(a.term || '').trim();
            const translation = String(a.translation || '').trim();
            if (!term || !translation) continue;
            const hit = a.match instanceof RegExp
                ? a.match.test(src)
                : src.includes(term);
            if (!hit) continue;
            const key = `${term}\0${translation}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push({ term, translation });
        }
        return out;
    }

    /**
     * Truncated / ASR-scrap JA that should not be "translated to completion".
     * Used by callers to prefer 1-line windows / minimal prompts.
     */
    function looksLikeHyMt3FragileJa(text) {
        const t = String(text || '').trim();
        if (!t) return true;
        const bare = t.replace(/[\s　]+/g, '');
        if (bare.length <= 2) return true;
        // Mid-sentence cut (trailing 、/いた) or honorific ASR scrap.
        if (/、$|、いた$|ご清きょう|ご清祥|ご清傷|ご愁傷/u.test(bare)) return true;
        // Pure name-salad: long mostly-kanji glue without predicate particles
        // (avoid flagging normal polite lines like お待ちしておりました).
        {
            const kanjiN = (bare.match(/[\u4e00-\u9fff]/g) || []).length;
            if (bare.length >= 10 && kanjiN >= 8 && (kanjiN / bare.length) >= 0.75
                && !/[をがはにでとへも。．、!?？]/u.test(bare)
                && /^[\u4e00-\u9fffぁ-んァ-ンー・]+$/u.test(bare)) {
                return true;
            }
        }
        return false;
    }

    function chunkHasHyMt3FragileJa(cues) {
        const list = Array.isArray(cues) ? cues : [];
        return list.some((c) => looksLikeHyMt3FragileJa(c?.text));
    }

    /** True when ZH looks like bureaucratic / letter register (oral subtitle poison). */
    function looksLikeHyMt3FormalRegisterZh(zhText) {
        const t = String(zhText || '').trim();
        if (!t || t.length < 4) return false;
        return HYMT3_FORMAL_ZH_RE.test(t);
    }

    /**
     * Short address / vocative ZH safe to keep as neighbor context.
     * Longer neighbor essays are dropped under soft-AV / fragile MT3 policy.
     */
    function looksLikeHyMt3AddressOnlyZh(zhText) {
        const t = String(zhText || '').trim();
        if (!t || t.length > 12) return false;
        if (/^(?:\.\.\.|……|…)+$/.test(t)) return false;
        return /^(?:你|您|老师|先生|小姐|前辈|学长|学姐|桑|酱|君|老爷|夫人|少爷)[\u4e00-\u9fff·・ぁ-んァ-ンー]{0,6}[。．.!！?？…]*$/u.test(t);
    }

    /**
     * Apply MT3 neighbor-ZH sanitize policy.
     * @param {string} prevZh
     * @param {{ omitPrevTranslation?: boolean, addressOnlyPrev?: boolean, stripLongPrevZh?: boolean, maxPrevZhChars?: number }} [policy]
     */
    function sanitizeHyMt3PreviousTranslation(prevZh, policy = {}) {
        const t = String(prevZh || '').trim();
        if (!t) return '';
        if (policy.omitPrevTranslation === true) return '';
        if (policy.addressOnlyPrev === true) {
            return looksLikeHyMt3AddressOnlyZh(t) ? t : '';
        }
        // Soft-AV: keep short oral continuity; drop neighbor essays that bleed into cues.
        if (policy.stripLongPrevZh === true) {
            const max = Math.max(8, Math.min(48, Number(policy.maxPrevZhChars) || 16));
            if (t.length > max) return '';
        }
        return t;
    }

    return {
        HYMT3_DOMAIN_ANCHORS,
        HYMT3_FORMAL_BAN_CLAUSE,
        HYMT3_CONTEXT_DISAMBIG_CLAUSE,
        HYMT3_HALF_CUE_CLAUSE,
        HYMT3_FORMAL_ZH_RE,
        formatHyMt3FilmSettingHint,
        collectHyMt3DomainTerms,
        looksLikeHyMt3FragileJa,
        chunkHasHyMt3FragileJa,
        looksLikeHyMt3FormalRegisterZh,
        looksLikeHyMt3AddressOnlyZh,
        sanitizeHyMt3PreviousTranslation,
    };
}));
