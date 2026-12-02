/**
 * Delivery underfill QC (post viewing-punct).
 * Catches residual defects that ellipsis-only gates miss:
 * - bare「哈」over lexical JA
 * - single-char「舔」over object / reduplicated 舐め
 * - JA / [object Object] leaked into ZH
 * - visible「…」still on recover-class JA
 *
 * Pure cue-list API; Electron handoff does read/write.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubDeliveryUnderfillQc = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function deliveryUnderfillQcFactory() {
    function loadSanitize() {
        try {
            return (typeof module !== 'undefined' && module.exports)
                ? require('./mt-sanitize-core')
                : (global && global.TransubMtSanitize);
        } catch (_) {
            return null;
        }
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

    function loadDual() {
        try {
            return (typeof module !== 'undefined' && module.exports)
                ? require('./dual-subtitle-core')
                : (global && global.TransubDualSubtitle);
        } catch (_) {
            return null;
        }
    }

    function isVisibleEllipsisZh(text) {
        const t = String(text || '').trim();
        return /^(?:\.\.\.|……|…)+$/.test(t);
    }

    function isJaLeakZh(text) {
        const t = String(text || '').trim();
        if (!t) return false;
        if (/\[object Object\]/i.test(t)) return true;
        // Orphan「酱」after nick-stem wipe (グマちゃん → 酱) — always a defect.
        if (/^酱+$/u.test(t)) return true;
        // Intentional cast nickname cards (スミ酱 / グマ酱 / カキ桑) — not gate defects.
        // Keep bare hiragana (しり / みか) as leaks so underfill can recover/blank
        // unless paired JA proves a Nameさん/ちゃん card (see isIntentionalNameCardZh).
        // Bare kata without 桑 still counts as leak when JA was Nameさん (repaired via sanitize).
        // ちゃん nick cards may keep kana (グマ酱). Pure kata+桑 is a leak
        // (セブサツキ桑) — sanitize / formatVocativeSanZh phonetizes to 塞布萨兹基桑.
        if (/^[ぁ-んァ-ヴーA-Za-zー]{1,10}酱$/u.test(t)) return false;
        if (/^[A-Za-z][A-Za-z0-9'’\-]{1,11}桑$/u.test(t)) return false;
        if (/^[ァ-ヴー]{2,12}桑$/u.test(t)) return true;
        // Pure kata cast tags without honorific (シラタツ) — OK; Nameさん peels use 桑 above.
        if (/^[ァ-ヴーA-Za-z]{2,12}$/u.test(t)) return false;
        // Hiragana/katakana in ZH delivery (ASR/MT echo) — not CJK punctuation alone.
        return /[\u3040-\u309f\u30a0-\u30ff]/.test(t);
    }

    /**
     * ZH is the cast-name card peeled from JA Nameさん / Nameちゃん / Nameくん.
     * Not a defect when the stem matches (みか ← みかさん); body truncs (しり ← おしりです) stay leaks.
     */
    function isIntentionalNameCardZh(zhText, jaText) {
        const zh = String(zhText || '').trim();
        const ja = String(jaText || '').trim()
            .replace(/[。．.!！?？…\s]+$/g, '')
            .replace(/^[…・.\s]+/, '');
        if (!zh || !ja) return false;
        // Predicate / kinship mash must never count as a cast card.
        if (/(?:ダメ|だめ|だよ|です|いや)/u.test(zh) || /の赤|赤酱|赤酱/.test(zh)) return false;
        const bareJa = ja.replace(/^([ぁ-んァ-ン])[、,，]\s*/u, '');
        // Nameです intro →「我是Name」(hira/kata/kanji / lexicon ZH); keep as intentional card.
        {
            const desu = bareJa.match(/^([一-龥ぁ-んァ-ンーA-Za-z]{2,8})です$/u);
            if (desu) {
                const stem = desu[1];
                if (
                    !/(?:だよ|です|だね|だめ|ダメ|いや|の|普通|秘密|生活)/u.test(stem)
                    && !/^(?:お兄|おにい|お姉|おねえ|兄|姉|おか|お母|お父|おじ|おば|赤|赤ちゃん|せんぱい|先輩)$/u.test(stem)
                ) {
                    if (zh === `我是${stem}` || zh === stem || zh === `${stem}桑`) return true;
                    try {
                        const jaNames = require('./ja-person-names-core');
                        const canon = jaNames.resolveCanonicalZhPersonName?.(stem, { allowPhonetic: false });
                        if (canon && !/[ぁ-んァ-ン]/.test(canon) && (zh === `我是${canon}` || zh === canon)) {
                            return true;
                        }
                    } catch { /* optional */ }
                }
            }
        }
        const m = bareJa.match(/^([一-龥ぁ-んァ-ンーA-Za-z]{2,8})(?:さん|ちゃん|くん|君)$/u);
        if (!m) return false;
        const stem = m[1];
        if (/(?:だよ|です|だね|だめ|ダメ|いや|の)/u.test(stem)) return false;
        if (/^(?:お兄|おにい|お姉|おねえ|兄|姉|おか|お母|お父|おじ|おば|赤|赤ちゃん|せんぱい|先輩)$/u.test(stem)) {
            return false;
        }
        // Bare kata Nameさん must become localized card — bare stem alone is still a leak.
        if (zh === stem) {
            if (/さん$/u.test(bareJa) && /^[ァ-ヴーA-Za-z]/u.test(stem)) return false;
            return true;
        }
        if (zh === `${stem}酱` && /ちゃん$/u.test(bareJa)) return true;
        // Lexicon / phonetic Nameさん card (トミーさん → 汤米桑 / ルカさん → 露卡桑).
        if (/さん$/u.test(bareJa) && /^[ァ-ヴーA-Za-z]/.test(stem)) {
            try {
                const jaNames = require('./ja-person-names-core');
                const card = jaNames.formatVocativeSanZh?.(stem, { honorific: 'さん' });
                if (card && zh === card) return true;
                // Leftover kana+桑 is NOT intentional when a localized card exists
                if (card && !/[ぁ-んァ-ン]/.test(card) && zh === `${stem}桑`) return false;
            } catch { /* optional */ }
            if (zh === `${stem}桑`) return true;
        }
        return false;
    }

    function tryRecoverJaLeakText(jaText, options = {}, sanitize = null) {
        const san = sanitize || loadSanitize();
        const ja = String(jaText || '').trim();
        if (!ja) return '';
        if (typeof san?.sanitizeMtCueText === 'function') {
            const hit = san.sanitizeMtCueText('…', ja, {
                avSoft: true,
                smartTranslateFaithfulTone: true,
                ...options,
            });
            const next = String(hit?.text || '').trim();
            if (next && !isVisibleEllipsisZh(next) && !isJaLeakZh(next)) return next;
            // Spoken / Nameさん may intentionally keep a short kana card.
            if (next && isIntentionalNameCardZh(next, ja)) return next;
        }
        try {
            const spoken = require('./mt-spoken-short-fill-zh-core');
            const hit = spoken.fillSpokenShortJaZh?.(ja);
            const next = String(hit || '').trim();
            if (next && !isVisibleEllipsisZh(next) && (!isJaLeakZh(next) || isIntentionalNameCardZh(next, ja))) {
                return next;
            }
        } catch { /* optional */ }
        try {
            const policy = loadEllipsisPolicy();
            const det = policy?.deterministicEllipsisFill?.(ja, options);
            const next = String(det || '').trim();
            if (next && !isVisibleEllipsisZh(next) && !isJaLeakZh(next)) return next;
        } catch { /* optional */ }
        if (san?.remapJaPreferLexical) {
            const remapped = String(san.remapJaPreferLexical(ja) || '').trim();
            if (remapped && !isVisibleEllipsisZh(remapped) && !isJaLeakZh(remapped)) return remapped;
        }
        return '';
    }

    function resolveJaTextForZhCue(zhCue, jaCues, dual, overlapIndex) {
        const list = Array.isArray(jaCues) ? jaCues : [];
        if (!list.length || !zhCue) return '';
        const startMs = Number(zhCue.startMs);
        if (Number.isFinite(startMs)) {
            const byStart = list.find((j) => Number(j?.startMs) === startMs);
            if (byStart) return String(byStart.text || '');
        }
        if (dual?.findBestOverlapCue) {
            const endMs = zhCue.endMs != null
                ? Number(zhCue.endMs)
                : startMs + 2000;
            const hit = dual.findBestOverlapCue(list, startMs || 0, endMs, {
                index: overlapIndex,
                maxStartGapMs: 2500,
            });
            if (hit?.cue && hit.match !== 'none') {
                return String(hit.cue.text || '');
            }
        }
        const idx = Number(zhCue.index);
        if (Number.isInteger(idx) && idx >= 0 && idx < list.length) {
            return String(list[idx]?.text || '');
        }
        return '';
    }

    /**
     * @returns {{ kind: string, severity: 'repair'|'gate' }|null}
     */
    function classifyDeliveryUnderfill(zhText, jaText, sanitize = null, ellipsisPolicy = null, options = {}) {
        const zh = String(zhText || '').trim();
        const ja = String(jaText || '').trim();
        const san = sanitize || loadSanitize();
        const policy = ellipsisPolicy || loadEllipsisPolicy();
        const opts = options && typeof options === 'object' ? options : {};

        // Bare kata Nameさん peel (メイツミ ← メイツミさん) — repair to Name桑.
        if (
            /^[ァ-ヴーA-Za-z]{2,12}$/u.test(zh)
            && ja
            && new RegExp(`^${zh.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}さん`, 'u').test(
                ja.replace(/[。．.!！?？…\s]+$/g, ''),
            )
        ) {
            return { kind: 'ja_leak', severity: 'repair' };
        }
        if (isJaLeakZh(zh) && !isIntentionalNameCardZh(zh, ja)) {
            return { kind: 'ja_leak', severity: 'repair' };
        }
        if (san?.isBareHaBreathZh?.(zh)) {
            // Pure moan「哈…」is OK; bare「哈」or breath gloss over lexical JA is not.
            const stripped = san.stripJaBreathMoans?.(ja) || ja;
            const lexical = !!(
                san.jaCueHasLexicalResidue?.(ja)
                || (stripped && stripped !== ja && String(stripped).replace(/\s+/g, '').length >= 2)
                || (policy && ja && !policy.isPureMoanOrSfxJa?.(ja)
                    && String(ja).replace(/[\s　]+/g, '').length >= 2)
            );
            if (lexical || zh === '哈' || /^哈+$/u.test(zh)) {
                // Bare「哈」never ships;「哈…」only OK when JA is pure moan.
                if (/^哈+$/u.test(zh) || lexical) {
                    return { kind: 'bare_ha', severity: 'repair' };
                }
            }
        }
        if (san?.isUnderTranslatedLickZh?.(zh, ja)) {
            return { kind: 'under_lick', severity: 'repair' };
        }
        // Thin vocative / filler stub on lexical JA (SNOS-299 vocative-stub collapse).
        // Blank-retry used to classify these as det_only → never LLM-retried.
        // Also catch long-duration filler stubs (NIMA-085:「嗯」stretched over lexical JA).
        const durMs = Number(opts.durationMs);
        const longFillerStub = Number.isFinite(durMs) && durMs >= 2500
            && san.isFillerOnlyZh?.(zh)
            && ja
            && (
                san.jaCueHasLexicalResidue?.(ja)
                || String(ja).replace(/[\s　]+/g, '').length >= 6
            );
        if (
            zh
            && ja
            && !isVisibleEllipsisZh(zh)
            && (
                longFillerStub
                || san.looksLikeFillerGlossMisattach?.(zh, ja)
                || san.looksLikeStockGlossMisattach?.(zh, ja)
                || (
                    san.isFillerOnlyZh?.(zh)
                    && san.jaCueHasLexicalResidue?.(ja)
                    && String(ja).replace(/[\s　]+/g, '').length >= 4
                )
            )
        ) {
            return { kind: 'vocative_stub', severity: 'repair' };
        }
        if (isVisibleEllipsisZh(zh) && ja) {
            if (policy?.planEllipsisSlotAction) {
                const plan = policy.planEllipsisSlotAction(ja, zh, {});
                if (plan?.action === 'recover') {
                    return { kind: 'ellipsis_recover', severity: 'gate' };
                }
            } else if (san?.jaCueHasLexicalResidue?.(ja)) {
                return { kind: 'ellipsis_recover', severity: 'gate' };
            }
        }
        return null;
    }

    function tryRepairCueText(zhText, jaText, options = {}, sanitize = null) {
        const san = sanitize || loadSanitize();
        const cur = String(zhText || '').trim();
        const ja = String(jaText || '').trim();
        if (!san || !ja) return { text: cur, changed: false };

        if (isIntentionalNameCardZh(cur, ja)) {
            return { text: cur, changed: false };
        }
        // Bare kata Nameさん → lexicon/phonetic + 桑 (ルカさん → 露卡桑).
        {
            const bareJa = ja.replace(/[。．.!！?？…\s]+$/g, '');
            const sanM = bareJa.match(/^([ァ-ヴーA-Za-z]{2,12})さん$/u);
            if (sanM && (cur === sanM[1] || cur === `${sanM[1]}桑` || /^[ァ-ヴーA-Za-z]{2,12}桑$/u.test(cur))) {
                let card = '';
                try {
                    const jaNames = require('./ja-person-names-core');
                    card = String(jaNames.formatVocativeSanZh?.(sanM[1], { honorific: 'さん' }) || '').trim();
                } catch { /* optional */ }
                const recovered = tryRecoverJaLeakText(ja, options, san) || card || `${sanM[1]}桑`;
                if (recovered && recovered !== cur) {
                    return { text: recovered, changed: true };
                }
            }
        }
        if (isJaLeakZh(cur)) {
            // Prefer lexical / spoken recover; fall back to … for blank-retry / prune.
            const recovered = tryRecoverJaLeakText(ja, options, san);
            if (recovered && recovered !== cur) {
                return { text: recovered, changed: true };
            }
            if (recovered && recovered === cur) {
                return { text: cur, changed: false };
            }
            return { text: '…', changed: cur !== '…' };
        }

        if (typeof san.sanitizeMtCueText === 'function') {
            const hit = san.sanitizeMtCueText(cur, ja, {
                avSoft: true,
                smartTranslateFaithfulTone: true,
                ...options,
            });
            const next = String(hit?.text || '').trim();
            if (next && next !== cur && !isJaLeakZh(next)) {
                const still = classifyDeliveryUnderfill(next, ja, san);
                if (!still || still.kind === 'ellipsis_recover') {
                    return { text: next, changed: true };
                }
            }
        }

        if (san.isBareHaBreathZh?.(cur) && san.recoverBareHaBreathZh) {
            const ha = san.recoverBareHaBreathZh(cur, ja, options);
            if (ha?.changed && ha.text) {
                return { text: String(ha.text), changed: true };
            }
        }
        if (san.isUnderTranslatedLickZh?.(cur, ja) && san.recoverFillerZhFromLexicalJa) {
            const lick = san.recoverFillerZhFromLexicalJa('…', ja);
            if (lick?.changed && lick.text && !san.isUnderTranslatedLickZh(lick.text, ja)) {
                return { text: String(lick.text), changed: true };
            }
        }

        // Vocative / filler stub on lexical JA — force blank-then-recover when sanitize kept「嗯」
        if (
            san.isFillerOnlyZh?.(cur)
            && san.jaCueHasLexicalResidue?.(ja)
            && String(ja).replace(/[\s　]+/g, '').length >= 4
        ) {
            if (typeof san.sanitizeMtCueText === 'function') {
                const hit = san.sanitizeMtCueText('…', ja, {
                    avSoft: true,
                    smartTranslateFaithfulTone: true,
                    ...options,
                });
                const next = String(hit?.text || '').trim();
                if (next && next !== cur && !san.isFillerOnlyZh?.(next) && !isJaLeakZh(next)) {
                    return { text: next, changed: true };
                }
            }
            try {
                const policy = loadEllipsisPolicy();
                const det = policy?.deterministicEllipsisFill?.(ja, options);
                if (det && !isVisibleEllipsisZh(det) && !san.isFillerOnlyZh?.(det)) {
                    return { text: String(det), changed: true };
                }
            } catch { /* optional */ }
            if (san.remapJaPreferLexical) {
                const remapped = san.remapJaPreferLexical(ja);
                if (remapped && !san.isFillerOnlyZh?.(remapped) && !isVisibleEllipsisZh(remapped)) {
                    return { text: String(remapped), changed: true };
                }
            }
            // Last resort: blank for LLM retry rather than ship long「嗯」
            if (cur !== '…') return { text: '…', changed: true };
        }

        return { text: cur, changed: false };
    }

    function emptyStats() {
        return {
            bareHa: 0,
            underLick: 0,
            jaLeak: 0,
            ellipsisRecover: 0,
            repaired: 0,
            totalLeft: 0,
        };
    }

    /**
     * Repair underfill defects on aligned ZH cues; recount what remains.
     * @returns {{ cues: object[], stats: object, changed: boolean }}
     */
    function repairDeliveryUnderfillCues(zhCues, jaCues, options = {}) {
        const zhList = Array.isArray(zhCues) ? zhCues.map((c) => ({ ...c })) : [];
        const jaList = Array.isArray(jaCues) ? jaCues : [];
        const san = loadSanitize();
        const policy = loadEllipsisPolicy();
        const dual = loadDual();
        const overlapIndex = dual?.buildOverlapIndex?.(jaList) || null;
        const stats = emptyStats();
        let changed = false;

        for (let i = 0; i < zhList.length; i += 1) {
            const z = zhList[i];
            const jaText = resolveJaTextForZhCue(z, jaList, dual, overlapIndex);
            const before = String(z?.text || '');
            const startMs = Number(z?.startMs);
            const endMs = z?.endMs != null ? Number(z.endMs) : startMs;
            const durationMs = Number.isFinite(startMs) && Number.isFinite(endMs)
                ? Math.max(0, endMs - startMs)
                : 0;
            let defect = classifyDeliveryUnderfill(before, jaText, san, policy, { durationMs });
            if (!defect) continue;

            const fixed = tryRepairCueText(before, jaText, options, san);
            if (fixed.changed) {
                zhList[i] = { ...z, text: fixed.text };
                stats.repaired += 1;
                changed = true;
                defect = classifyDeliveryUnderfill(fixed.text, jaText, san, policy, { durationMs });
            }
            if (!defect) continue;
            if (defect.kind === 'bare_ha') stats.bareHa += 1;
            else if (defect.kind === 'under_lick') stats.underLick += 1;
            else if (defect.kind === 'ja_leak') stats.jaLeak += 1;
            else if (defect.kind === 'ellipsis_recover') stats.ellipsisRecover += 1;
        }

        // Optional: also fill remaining … via sanitize fillBlank (short lexical).
        if (san?.fillBlankZhSlotsFromJa && options.skipFillBlank !== true) {
            const filled = san.fillBlankZhSlotsFromJa(zhList, jaList, options);
            if (filled?.filled > 0 && Array.isArray(filled.cues)) {
                for (let i = 0; i < zhList.length; i += 1) {
                    zhList[i] = filled.cues[i] || zhList[i];
                }
                stats.repaired += Number(filled.filled) || 0;
                changed = true;
            }
        }

        // Recount after fillBlank (may have cleared some ellipsis / underfills).
        const left = emptyStats();
        left.repaired = stats.repaired;
        for (let i = 0; i < zhList.length; i += 1) {
            const jaText = resolveJaTextForZhCue(zhList[i], jaList, dual, overlapIndex);
            const defect = classifyDeliveryUnderfill(zhList[i]?.text, jaText, san, policy);
            if (!defect) continue;
            if (defect.kind === 'bare_ha') left.bareHa += 1;
            else if (defect.kind === 'under_lick') left.underLick += 1;
            else if (defect.kind === 'ja_leak') left.jaLeak += 1;
            else if (defect.kind === 'ellipsis_recover') left.ellipsisRecover += 1;
        }
        left.totalLeft = left.bareHa + left.underLick + left.jaLeak + left.ellipsisRecover;
        return { cues: zhList, stats: left, changed };
    }

    /**
     * Count remaining delivery defects (no mutation).
     */
    function countDeliveryUnderfill(zhCues, jaCues) {
        const zhList = Array.isArray(zhCues) ? zhCues : [];
        const jaList = Array.isArray(jaCues) ? jaCues : [];
        const san = loadSanitize();
        const policy = loadEllipsisPolicy();
        const dual = loadDual();
        const overlapIndex = dual?.buildOverlapIndex?.(jaList) || null;
        const stats = emptyStats();
        for (const z of zhList) {
            const jaText = resolveJaTextForZhCue(z, jaList, dual, overlapIndex);
            const defect = classifyDeliveryUnderfill(z?.text, jaText, san, policy);
            if (!defect) continue;
            if (defect.kind === 'bare_ha') stats.bareHa += 1;
            else if (defect.kind === 'under_lick') stats.underLick += 1;
            else if (defect.kind === 'ja_leak') stats.jaLeak += 1;
            else if (defect.kind === 'ellipsis_recover') stats.ellipsisRecover += 1;
        }
        stats.totalLeft = stats.bareHa + stats.underLick + stats.jaLeak + stats.ellipsisRecover;
        return stats;
    }

    function summarizeUnderfillStats(stats = {}) {
        const s = stats && typeof stats === 'object' ? stats : {};
        const bits = [];
        if (s.repaired > 0) bits.push(`已修 ${s.repaired}`);
        if (s.bareHa > 0) bits.push(`裸哈 ${s.bareHa}`);
        if (s.underLick > 0) bits.push(`欠译舔 ${s.underLick}`);
        if (s.jaLeak > 0) bits.push(`日文泄漏 ${s.jaLeak}`);
        if (s.ellipsisRecover > 0) bits.push(`实义省略号 ${s.ellipsisRecover}`);
        if (!bits.length) return '欠译护栏通过';
        return `欠译护栏 · ${bits.join(' · ')}`;
    }

    return {
        isVisibleEllipsisZh,
        isJaLeakZh,
        isIntentionalNameCardZh,
        tryRecoverJaLeakText,
        classifyDeliveryUnderfill,
        tryRepairCueText,
        repairDeliveryUnderfillCues,
        countDeliveryUnderfill,
        summarizeUnderfillStats,
    };
}));
