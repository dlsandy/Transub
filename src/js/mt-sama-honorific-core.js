/**
 * Localize leftover JA 様 address → 大人, and keep Name様、Name様 vocative redup.
 * Cue-shape only — no title gates.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtSamaHonorific = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtSamaHonorificFactory() {
    /** Whole-token / stem prefixes that must not become「…大人」. */
    const PROTECTED_SAMA_FULL = new Set([
        'お客様', 'お客さま', 'お嬢様', 'お嬢さま', 'ご主人様', 'ご主人さま',
        '主人様', '主人さま', 'お父様', 'お父さま', 'お母様', 'お母さま',
        'お疲れ様', 'お疲れさま', 'ご苦労様', 'ご苦労さま', '奥様', '奥さま',
        // Trunc / ASR bare form without お
        '疲れ様', '疲れさま',
        '神様', '神さま', '仏様', '仏さま',
        // Meal thanks — never「ごちそう大人」(さま is lexical, not honorific address)
        'ごちそうさま', 'ごちそう様', '御馳走様', 'ご馳走様',
    ]);

    const PROTECTED_STEM = /^(?:お客|お嬢|ご主人|主人|お父|お母|お疲れ|疲れ|ご苦労|奥|神|仏|ごちそう|ご馳走|御馳走)$/u;

    function escapeRegExp(s) {
        return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /**
     * @param {string} stem
     * @returns {boolean}
     */
    function isProtectedSamaStem(stem) {
        const s = String(stem || '');
        if (!s) return true;
        if (PROTECTED_SAMA_FULL.has(`${s}様`) || PROTECTED_SAMA_FULL.has(`${s}さま`)) return true;
        return PROTECTED_STEM.test(s);
    }

    /**
     * Map a single Name様 / Nameさま token to ZH (大人 / kinship / guest).
     * @param {string} full
     * @param {string} stem
     * @returns {string}
     */
    function glossSamaToken(full, stem) {
        const f = String(full || '');
        const s = String(stem || '');
        if (PROTECTED_SAMA_FULL.has(f) || PROTECTED_SAMA_FULL.has(f.replace(/さま$/u, '様'))) {
            if (/お客/.test(f)) return '客人';
            if (/お嬢/.test(f)) return '大小姐';
            if (/ご?主人/.test(f)) return '主人';
            if (/お父/.test(f)) return '父亲大人';
            if (/お母/.test(f)) return '母亲大人';
            if (/奥/.test(f)) return '太太';
            if (/お疲れ|疲れ様|疲れさま|ご苦労/.test(f)) return '辛苦了';
            if (/ごちそう|ご馳走|御馳走/.test(f)) return '多谢款待';
            if (/神/.test(f)) return '神明';
            if (/仏/.test(f)) return '佛祖';
            return f;
        }
        if (isProtectedSamaStem(s)) return f;
        return `${s}大人`;
    }

    /**
     * Detect JA vocative redup: 関根様、関根様
     * @param {string} sourceText
     * @returns {{ stem: string, punct: string } | null}
     */
    function matchJaSamaVocativeRedup(sourceText) {
        const src = String(sourceText || '').trim();
        const m = src.match(
            /^([一-龯ぁ-んァ-ンー]{1,6})(?:様|さま)[、,，]\s*\1(?:様|さま)([。．.!！?？…\s]*)$/u,
        );
        if (!m) return null;
        if (isProtectedSamaStem(m[1])) return null;
        return { stem: m[1], punct: m[2] || '' };
    }

    /**
     * @param {string} text
     * @param {string} [sourceText]
     * @returns {{ text: string, changed: boolean, flag?: string }}
     */
    function repairSamaHonorificZh(text, sourceText = '') {
        const src = String(sourceText || '');
        let cur = String(text || '');
        if (!cur) return { text: cur, changed: false };
        const before = cur;

        const zhN = (cur.match(/[\u4e00-\u9fff]/g) || []).length;
        const jaKanaN = (cur.match(/[\u3040-\u30ff]/g) || []).length;
        const trimmed = cur.replace(/[。．.!！?？…\s]+$/u, '').trim();
        // Meal thanks — never「ごちそう大人」from さま peel
        {
            const srcBare = String(src || '').replace(/[。．.!！?？…\s]+$/u, '').trim();
            const isGochisoJa = /^(?:ごちそうさま|ごちそう様|ご馳走様|御馳走様)(?:です)?$/u.test(srcBare)
                || /^(?:ごちそうさま|ごちそう様|ご馳走様|御馳走様)(?:です)?$/u.test(trimmed);
            if (isGochisoJa || (/ごちそう大人/.test(cur) && /ごちそう/.test(srcBare || trimmed))) {
                if (cur === '多谢款待') return { text: cur, changed: false };
                return { text: '多谢款待', changed: true, flag: 'sama_honorific' };
            }
            // 疲れ様 / 疲大人 — never honorific「…大人」
            const isTsukareJa = /^(?:お)?疲れ様(?:です)?$/u.test(srcBare)
                || /^(?:お)?疲れさま(?:です)?$/u.test(srcBare)
                || /^(?:お)?疲れ様(?:です)?$/u.test(trimmed);
            if (
                isTsukareJa
                || (/^疲大人/.test(trimmed) && /疲れ/.test(srcBare || trimmed))
            ) {
                if (cur === '辛苦了') return { text: cur, changed: false };
                return { text: '辛苦了', changed: true, flag: 'sama_honorific' };
            }
        }
        const shortVocative = /^(?:[一-龯]{1,4}|[ぁ-んァ-ンー]{2,6})(?:様|さま)(?:[、,，]\s*[一-龯ぁ-んァ-ンー]{1,6}(?:様|さま))?(?:\s*ですよね)?$/u.test(trimmed)
            || /^(?:お|ご)?(?:客|嬢|主人|父|母|疲|苦労|奥)(?:様|さま)(?:です)?$/u.test(trimmed);
        // Do not treat mid-clause ご主人様 as a ZH host — swapping only the honorific
        // leaves JA predicates (主人にバレちゃいますよ) that poison spoken fill.
        // Bare ご主人様 / 主人様 is already covered by shortVocative above.
        const hasZhHost = /对吧|大人|小姐|先生|客人|大小姐|辛苦|太太/.test(cur)
            || (zhN >= 2 && jaKanaN <= 2);
        // Long JA echo / untranslated lines: leave for source_echo (don't mint 客人 mid-JA)
        if (!shortVocative && !hasZhHost && jaKanaN >= 3) {
            return { text: cur, changed: false };
        }

        // Protected compounds first (avoid お客様 → お客/客 + 大人)
        // Include trailing です so ご苦労様です → 辛苦了 (not 辛苦了です).
        cur = cur
            .replace(/お客様|お客さま/gu, '客人')
            .replace(/お嬢様|お嬢さま/gu, '大小姐')
            .replace(/ご主人様|ご主人さま|主人様|主人さま/gu, '主人')
            .replace(/お父様|お父さま/gu, '父亲大人')
            .replace(/お母様|お母さま/gu, '母亲大人')
            .replace(/奥様|奥さま/gu, '太太')
            .replace(/(?:ごちそうさま|ごちそう様|ご馳走様|御馳走様)(?:です)?/gu, '多谢款待')
            .replace(/(?:お疲れ様|お疲れさま|疲れ様|疲れさま|ご苦労様|ご苦労さま)(?:です)?/gu, '辛苦了');

        // Leftover JA 様/さま on person names (2+ kanji / kana stem — not single 客/嬢)
        cur = cur.replace(/([一-龯]{2,4}|[ぁ-んァ-ンー]{2,8})(?:様|さま)/gu, (full, stem) => {
            if (isProtectedSamaStem(stem)) return full;
            return `${stem}大人`;
        });

        // Vocative redup from JA: single「関根大人」→「関根大人、関根大人」
        const redup = matchJaSamaVocativeRedup(src);
        if (redup) {
            const esc = escapeRegExp(redup.stem);
            const single = cur.match(
                new RegExp(`^${esc}(?:大人|様|さま)([。．.!！?？…\\s]*)$`, 'u'),
            );
            if (single) {
                const tail = single[1] || redup.punct || '';
                cur = `${redup.stem}大人、${redup.stem}大人${tail}`;
            } else {
                // Already localized once but collapsed: keep double if JA asks
                const once = cur.match(
                    new RegExp(`^${esc}大人([。．.!！?？…\\s]*)$`, 'u'),
                );
                if (once) cur = `${redup.stem}大人、${redup.stem}大人${once[1] || ''}`;
            }
        }

        // Name様ですよね → Name大人对吧（when ZH still has 様 or is JA echo residue）
        if (/(?:様|さま)\s*ですよね/.test(src) || /(?:様|さま)ですよね/.test(src)) {
            const m = src.match(/^([一-龯ぁ-んァ-ンー]{1,6})(?:様|さま)\s*ですよね([?？]?)/u);
            if (m && !isProtectedSamaStem(m[1])) {
                const q = m[2] || (/[?？]/.test(src) ? '？' : '');
                const want = `${m[1]}大人对吧${q || '？'}`;
                // Repair leftover 様对吧 / bare JA / under-localized
                if (/様|さま/.test(cur) || /ですよね/.test(cur) || cur === `${m[1]}大人` || !cur) {
                    if (/様对吧|さま对吧|様ですよね|さまですよね/.test(cur)
                        || /ですよね/.test(cur)
                        || /^[\u4e00-\u9fff]{1,4}(?:様|さま|大人)?[。．.!！?？\s]*$/u.test(cur.trim())) {
                        cur = want;
                    } else if (/様|さま/.test(cur)) {
                        cur = cur.replace(/([一-龯ぁ-んァ-ンー]{1,6})(?:様|さま)/g, '$1大人');
                        if (!/对吧/.test(cur) && /ですよね/.test(src)) {
                            cur = cur.replace(/[。．.!！?？\s]*$/u, '') + `对吧${q || '？'}`;
                        }
                    }
                }
            }
        }

        if (cur === before) return { text: cur, changed: false };
        // Honorific-only swap on a still-Japanese clause → revert (spoken/sanitize fill instead)
        {
            const afterJa = (cur.match(/[\u3040-\u30ff]/g) || []).length;
            const afterZh = (cur.match(/[\u4e00-\u9fff]/g) || []).length;
            if (!shortVocative && afterJa >= 3 && afterZh <= 3) {
                return { text: before, changed: false };
            }
        }
        return { text: cur, changed: true, flag: 'sama_honorific' };
    }

    /**
     * After soft-double collapse, restore JA vocative redup if it was flattened.
     * @param {string} text
     * @param {string} [sourceText]
     * @returns {{ text: string, changed: boolean }}
     */
    function restoreSamaVocativeRedupAfterCollapse(text, sourceText = '') {
        const redup = matchJaSamaVocativeRedup(sourceText);
        if (!redup) return { text: String(text || ''), changed: false };
        const cur = String(text || '');
        const esc = escapeRegExp(redup.stem);
        const single = cur.match(new RegExp(`^${esc}(?:大人|様|さま)([。．.!！?？…\\s]*)$`, 'u'));
        if (!single) return { text: cur, changed: false };
        // Already doubled?
        if (new RegExp(`${esc}大人[、,，]\\s*${esc}大人`).test(cur)) {
            return { text: cur, changed: false };
        }
        const next = `${redup.stem}大人、${redup.stem}大人${single[1] || redup.punct || ''}`;
        return { text: next, changed: next !== cur };
    }

    return {
        repairSamaHonorificZh,
        restoreSamaVocativeRedupAfterCollapse,
        matchJaSamaVocativeRedup,
        glossSamaToken,
        isProtectedSamaStem,
    };
}));
