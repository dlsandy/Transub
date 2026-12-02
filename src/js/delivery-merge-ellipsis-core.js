/**
 * Detect bare「…」left after MT/window merge absorbed the neighbor into the previous ZH cue.
 * Pure helpers — Electron prune / blank-MT skip call these.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubDeliveryMergeEllipsis = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function deliveryMergeEllipsisFactory() {
    function isBareEllipsisZh(text) {
        const t = String(text || '').trim();
        return !t || /^(?:\.\.\.|……|…|[·.•\s])+$/u.test(t);
    }

    function cjkLen(text) {
        return Array.from(String(text || '').replace(/[\s\u3000]+/g, '')).length;
    }

    function normalizeAbsorbText(text) {
        return String(text || '')
            .replace(/[\s\u3000]+/g, '')
            .replace(/[…⋯.。，,、！!？?：:；;"""''「」『』（）()【】\[\]~～—\-·・]/g, '')
            .toLowerCase();
    }

    function loadEllipsisPolicy() {
        try {
            return (typeof module !== 'undefined' && module.exports)
                ? require('./hymt-ellipsis-policy-core')
                : (global && global.TransubHyMtEllipsisPolicy);
        } catch (_) {
            return null;
        }
    }

    function loadSpokenFill() {
        try {
            return (typeof module !== 'undefined' && module.exports)
                ? require('./mt-spoken-short-fill-zh-core')
                : (global && global.TransubSpokenShortFillZh);
        } catch (_) {
            return null;
        }
    }

    /**
     * Resolve a short ZH gloss for curJa (det-fill only — never invent via LLM).
     */
    function resolveNeighborFillZh(curJa, options = {}) {
        const ja = String(curJa || '').trim();
        if (!ja) return '';
        if (options.fill) {
            const forced = String(options.fill).trim();
            if (forced && !isBareEllipsisZh(forced)) return forced;
        }
        const ellipsis = loadEllipsisPolicy();
        try {
            const hit = ellipsis?.deterministicEllipsisFill?.(ja, options);
            if (hit && !isBareEllipsisZh(hit)) return String(hit).trim();
        } catch (_) { /* optional */ }
        try {
            const spoken = loadSpokenFill();
            const hit = spoken?.fillSpokenShortJaZh?.(ja);
            if (hit && !isBareEllipsisZh(hit)) return String(hit).trim();
        } catch (_) { /* optional */ }
        try {
            const plan = ellipsis?.planEllipsisSlotAction?.(ja, '…', options) || null;
            const hit = String(plan?.fill || '').trim();
            if (hit && !isBareEllipsisZh(hit)) return hit;
        } catch (_) { /* optional */ }
        return '';
    }

    /**
     * True when haystack likely already contains needle (full or long halves).
     */
    function textContainsAbsorbNeedle(haystack, needle, { minNeedle = 2 } = {}) {
        const h = normalizeAbsorbText(haystack);
        const n = normalizeAbsorbText(needle);
        if (!h || !n || n.length < minNeedle) return false;
        if (h.includes(n)) return true;
        if (n.length >= 4) {
            const half = Math.max(2, Math.floor(n.length / 2));
            if (h.includes(n.slice(0, half)) && h.includes(n.slice(-half))) return true;
        }
        if (n.length >= 6) {
            const third = Math.max(2, Math.floor(n.length / 3));
            let hits = 0;
            if (h.includes(n.slice(0, third))) hits += 1;
            if (h.includes(n.slice(third, third * 2))) hits += 1;
            if (h.includes(n.slice(-third))) hits += 1;
            if (hits >= 2) return true;
        }
        return false;
    }

    /**
     * Shared CJK ideographs between JA and ZH (资料←資料 keeps 料; 注意 often from 気をつけ via fill).
     */
    function sharedIdeographCount(jaText, zhText) {
        const zh = String(zhText || '');
        const jaChars = [...String(jaText || '')].filter((ch) => /[\u4e00-\u9fff]/u.test(ch));
        if (!jaChars.length || !zh) return 0;
        let n = 0;
        const seen = new Set();
        for (const ch of jaChars) {
            if (seen.has(ch)) continue;
            seen.add(ch);
            if (zh.includes(ch)) n += 1;
        }
        return n;
    }

    /**
     * Prev ZH is long enough that it likely already covers prevJa + curJa.
     */
    function zhLooksOverfullForPair(prevZh, prevJa, curJa) {
        const zhLen = cjkLen(prevZh);
        const prevLen = cjkLen(prevJa);
        const curLen = cjkLen(curJa);
        if (zhLen < 6 || curLen < 4 || prevLen < 2) return false;
        // Surplus beyond a faithful prev-only ZH (JA→ZH often ~0.7–1.1×).
        const expectedPrev = Math.max(3, Math.floor(prevLen * 0.85));
        const surplus = zhLen - expectedPrev;
        const need = Math.max(3, Math.floor(curLen * 0.4));
        if (surplus < need) return false;
        // Absolute cover of both JA lines (rough).
        if (zhLen < Math.max(8, Math.floor((prevLen + curLen) * 0.5))) return false;
        return true;
    }

    /**
     * @param {{
     *   prevZh?: string,
     *   prevJa?: string,
     *   curZh?: string,
     *   curJa?: string,
     *   fill?: string,
     * }} input
     * @returns {{ hit: boolean, reason?: string, fill?: string }}
     */
    function detectMergeResidueEllipsis(input = {}) {
        const prevZh = String(input.prevZh || '').trim();
        const prevJa = String(input.prevJa || '').trim();
        const curZh = String(input.curZh || '').trim();
        const curJa = String(input.curJa || '').trim();
        if (!isBareEllipsisZh(curZh)) return { hit: false, reason: 'not_ellipsis' };
        if (!prevZh || isBareEllipsisZh(prevZh)) return { hit: false, reason: 'no_prev_zh' };
        if (!curJa || cjkLen(curJa) < 4) return { hit: false, reason: 'short_cur_ja' };

        const fill = resolveNeighborFillZh(curJa, input);
        if (fill && textContainsAbsorbNeedle(prevZh, fill, { minNeedle: 2 })) {
            return { hit: true, reason: 'prev_contains_fill', fill };
        }

        const ideographs = sharedIdeographCount(curJa, prevZh);
        const overfull = zhLooksOverfullForPair(prevZh, prevJa, curJa);
        if (overfull && ideographs >= 2) {
            return { hit: true, reason: 'overfull_shared_ideograph', fill: fill || undefined };
        }
        // Strong overfull alone when cur JA is clearly dialogue-length and prev ZH
        // grew well past prev JA (Hy-MT window glued two turns into one slot).
        if (
            overfull
            && cjkLen(curJa) >= 6
            && cjkLen(prevZh) >= cjkLen(prevJa) + Math.max(4, Math.floor(cjkLen(curJa) * 0.45))
        ) {
            return { hit: true, reason: 'overfull_pair_cover', fill: fill || undefined };
        }
        return { hit: false, reason: 'no_absorb', fill: fill || undefined };
    }

    /**
     * Whether an unrecovered / filled ellipsis slot should be pair-dropped as merge residue
     * (content already lives on the previous ZH cue).
     */
    function shouldDropMergeResidueEllipsis(input = {}) {
        const det = detectMergeResidueEllipsis(input);
        return !!det.hit;
    }

    /**
     * Extend previous cue end to cover the absorbed neighbor (timing continuity).
     */
    function extendCueEndMs(prevCue, absorbedCue) {
        if (!prevCue || !absorbedCue) return prevCue;
        const prevEnd = Number(prevCue.endMs);
        const absEnd = Number(absorbedCue.endMs);
        if (Number.isFinite(absEnd) && (!Number.isFinite(prevEnd) || absEnd > prevEnd)) {
            prevCue.endMs = absEnd;
        }
        return prevCue;
    }

    return {
        isBareEllipsisZh,
        cjkLen,
        normalizeAbsorbText,
        resolveNeighborFillZh,
        textContainsAbsorbNeedle,
        sharedIdeographCount,
        zhLooksOverfullForPair,
        detectMergeResidueEllipsis,
        shouldDropMergeResidueEllipsis,
        extendCueEndMs,
    };
}));
