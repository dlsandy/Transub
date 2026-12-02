/**
 * Restore dropped leading office/title vocatives (社長、… → 社长，…).
 * Also restores Title + hesitation + short body (社長、あの、手 → 社长，那个，手).
 * Cue-pattern only — never title-gated.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtTitleVocativeRecover = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtTitleVocativeRecoverFactory() {
    /** @type {Record<string, string>} */
    const TITLE_ZH = Object.freeze({
        社長: '社长',
        部長: '部长',
        課長: '课长',
        主任: '主任',
        店長: '店长',
        会長: '会长',
        専務: '专务',
        常務: '常务',
        先輩: '前辈',
        先生: '老师',
        博士: '博士',
        教授: '教授',
        院長: '院长',
        所長: '所长',
    });

    const TITLE_ALT = Object.keys(TITLE_ZH).join('|');
    const LEAD_TITLE_RE = new RegExp(
        `^(${TITLE_ALT})[、,，]\\s*(.+)$`,
        'u',
    );
    const BODY_ALT = '手|足|顔|頭|腰|胸|口|目|耳|鼻|肩|脚|指|膝|腕';
    const TITLE_HESITATION_BODY_RE = new RegExp(
        `^(${TITLE_ALT})[、,，]\\s*(あの|その|えっと)[、,，…·.\\s]*(${BODY_ALT})[。．.!！?？\\s]*$`,
        'u',
    );

    function bodyToZh(jaBody) {
        const b = String(jaBody || '');
        if (b === '頭') return '头';
        if (b === '顔') return '脸';
        return b;
    }

    /**
     * @param {string} sourceText
     * @returns {{ ja: string, zh: string }|null}
     */
    function matchLeadingTitleVocativeJa(sourceText) {
        const src = String(sourceText || '').trim();
        if (!src) return null;
        const m = src.match(LEAD_TITLE_RE);
        if (!m) return null;
        const ja = m[1];
        const zh = TITLE_ZH[ja];
        if (!zh) return null;
        return { ja, zh };
    }

    /**
     * @param {string} sourceText
     * @returns {{ titleZh: string, hesZh: string, bodyZh: string, want: string }|null}
     */
    function matchTitleHesitationBodyJa(sourceText) {
        const src = String(sourceText || '').trim();
        if (!src) return null;
        const m = src.match(TITLE_HESITATION_BODY_RE);
        if (!m) return null;
        const titleZh = TITLE_ZH[m[1]];
        if (!titleZh) return null;
        const hesZh = '那个';
        const bodyZh = bodyToZh(m[3]);
        return {
            titleZh,
            hesZh,
            bodyZh,
            want: `${titleZh}，${hesZh}，${bodyZh}`,
        };
    }

    /**
     * @param {string} text
     * @param {string} [sourceText]
     * @returns {{ text: string, changed: boolean }}
     */
    function repairDroppedTitleVocativeZh(text, sourceText = '') {
        const cur = String(text ?? '').trim();
        const src = String(sourceText || '').trim();
        if (!cur || !src) return { text: cur, changed: false };

        const hit = matchLeadingTitleVocativeJa(src);
        if (!hit) return { text: cur, changed: false };

        // Already addressed (JA or ZH title at head / mid)
        if (cur.includes(hit.zh) || cur.includes(hit.ja)) {
            return { text: cur, changed: false };
        }
        // Another leading vocative already present — leave intentional register
        if (/^(?:社长|部长|课长|主任|店长|会长|专务|常务|前辈|老师|博士|教授|院长|所长|少爷|大叔|阿姨|哥哥|姐姐)[，,、\s]/u
            .test(cur)) {
            return { text: cur, changed: false };
        }

        return {
            text: `${hit.zh}，${cur}`,
            changed: true,
        };
    }

    /**
     * 社長、あの、手 → 社长，那个，手 (MT often keeps only「那个」).
     * @param {string} text
     * @param {string} [sourceText]
     * @returns {{ text: string, changed: boolean }}
     */
    function repairTitleHesitationBodyZh(text, sourceText = '') {
        const original = String(text ?? '');
        let cur = original.trim();
        const src = String(sourceText || '').trim();
        if (!src) return { text: original, changed: false };

        const hit = matchTitleHesitationBodyJa(src);
        if (!hit) return { text: original, changed: false };

        const bare = cur.replace(/[。．.!！?？…·.\s]+$/u, '');
        if (bare === hit.want || cur === hit.want) {
            return { text: original, changed: false };
        }
        // Already complete enough (has title + body)
        if (cur.includes(hit.titleZh) && cur.includes(hit.bodyZh)) {
            return { text: original, changed: false };
        }

        const underfill =
            !cur
            || /^(?:…+|⋯+)$/u.test(cur)
            || /^(?:那个|那个…|那个……)$/u.test(cur)
            || new RegExp(`^${hit.titleZh}，?那个[…·.]*$`, 'u').test(bare)
            || new RegExp(`^${hit.titleZh}，?那个[，,、]?$`, 'u').test(bare)
            || bare === hit.titleZh
            || bare === hit.bodyZh
            || bare === hit.hesZh
            || bare === `${hit.hesZh}${hit.bodyZh}`
            || bare === `${hit.titleZh}，${hit.hesZh}${hit.bodyZh}`;

        if (!underfill) return { text: original, changed: false };

        return { text: hit.want, changed: true };
    }

    return {
        TITLE_ZH,
        matchLeadingTitleVocativeJa,
        matchTitleHesitationBodyJa,
        repairDroppedTitleVocativeZh,
        repairTitleHesitationBodyZh,
    };
}));
