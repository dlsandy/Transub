/**
 * Viewing-grade ZH polish after MT sanitize half-fills.
 * Cue-shape only: strip translationese, invent「那边的」, bare「那就」,
 * kinship 酱 mash, orphan「酱的」, empty soft-dialogue bodies.
 * Never title-gated; never invent adult lexicon here.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtZhViewingPolish = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtZhViewingPolishFactory() {
    function textLen(s) {
        return Array.from(String(s || '')).length;
    }

    function stripPunct(s) {
        return String(s || '')
            .trim()
            .replace(/[。．.!！?？…\s]+$/u, '')
            .replace(/^[…·.\s]+/u, '');
    }

    function hasEllipsis(s) {
        return /[…・]/.test(String(s || ''));
    }

    /**
     * Lone じゃあ / んじゃ / え?じゃ discourse — prefer soft「那…」over stiff「那就」.
     * @param {string} sourceText
     * @returns {boolean}
     */
    function isLoneJaaCue(sourceText) {
        const src = String(sourceText || '').trim();
        if (!src) return false;
        return /^(?:あー[…·.\s]*)?(?:え[っッ]?[?？]?\s*)?(?:んじゃ|じゃあ|じゃ)[ぁあ]?[。．.!！?？…ー〜～っッ\s]*$/u.test(src);
    }

    /**
     * @param {string} text
     * @param {string} sourceText
     * @returns {{ text: string, changed: boolean, flags: string[] }}
     */
    function polishViewingZh(text, sourceText = '') {
        let cur = String(text || '');
        const src = String(sourceText || '').trim();
        const flags = [];
        const before = cur;

        // Soft-dialogue SFX/nick wipes may intentionally leave '' for prune —
        // only mint a blank-retry「…」when JA still looks like recoverable dialogue.
        if (!String(cur).trim() && src) {
            const det = fillViewingShortJaZh(src);
            if (det) {
                cur = det;
                flags.push('empty_recover_fill');
            } else if (
                textLen(src) >= 4
                && /(?:です|ます|ちゃん|さん|くん|よ|ね|か|の|は|が|を|に)/.test(src)
                && !/(?:ぺちゃ|ぐちゃ|もぐ|ちゅちゅ|ぱり|よすぎちゃ)/.test(src)
            ) {
                cur = '…';
                flags.push('empty_to_ellipsis');
            }
        }

        const bare = stripPunct(cur);

        // —— Bare「那就」on lone じゃあ… → soft「那…」——
        if (
            (bare === '那就' || bare === '那么')
            && isLoneJaaCue(src)
        ) {
            cur = hasEllipsis(src) || /…/.test(cur) ? '那…' : '那';
            flags.push('jaa_soft');
        }

        // —— そっちの… invent「那边的」——
        if (
            /那边的/.test(cur)
            && /そっち/.test(src)
            && !/方|お店|店/.test(src)
            && textLen(src) <= 12
        ) {
            cur = hasEllipsis(src) ? '那边…' : '那边';
            flags.push('socchi_invent');
        }

        // —— お店の方の許可…「店里那边的」invent from 方 ——
        if (
            /那边的/.test(cur)
            && /(?:お店|店).{0,6}方/.test(src)
            && /許可|许可/.test(src)
        ) {
            const q = /[?？]/.test(src);
            cur = q ? '店里许可拿到了吗？' : '店里许可拿到了';
            flags.push('mise_hou_invent');
        } else if (
            /那边的/.test(cur)
            && /(?:お店|店).{0,4}方/.test(src)
            && textLen(src) <= 20
        ) {
            cur = cur.replace(/那边的/g, '的').replace(/店里的的/g, '店里的').replace(/得到的许可/g, '得到许可');
            if (/那边的/.test(cur)) cur = cur.replace(/那边的/g, '');
            cur = cur.replace(/[ \t]{2,}/g, ' ').trim();
            flags.push('hou_invent_strip');
        }

        // —— 作为…谢意 written register on お礼 cues ——
        if (
            /作为/.test(cur)
            && /お礼|礼に|礼を/.test(src)
            && textLen(src) <= 28
            && textLen(cur) <= 36
        ) {
            if (/してくれて|やってくれて|手伝/.test(src) || /做过|帮忙|帮你/.test(cur)) {
                cur = /ちょっと|あの/.test(src) ? '那个，想谢谢你' : '想谢谢你';
            } else {
                cur = '想表达谢意';
            }
            flags.push('orei_as');
        } else if (
            /以此作为/.test(cur)
            && textLen(cur) <= 28
            && !/惩罚|奖励|证据/.test(cur)
        ) {
            cur = cur.replace(/我本想以此作为/g, '本来想拿这个当').replace(/以此作为/g, '就当');
            flags.push('yi_ci_zuowei');
        }

        // —— Short dialogue 似乎 → 好像 (not news/long) ——
        if (
            /似乎/.test(cur)
            && textLen(cur) <= 22
            && !/似乎是说|似乎表明/.test(cur)
        ) {
            cur = cur.replace(/似乎/g, '好像');
            flags.push('sihu_colloquial');
        }

        // —— Orphan「酱的…」after ちゃん peel (哥哥 dropped) ——
        if (
            /^酱的/.test(bare)
            && /(?:お兄ちゃん|兄ちゃん|お姉さん|お姉ちゃん)/.test(src)
        ) {
            const kin = /お姉/.test(src) ? '姐姐' : '哥哥';
            cur = cur.replace(/^酱的/u, `${kin}的`);
            flags.push('orphan_jiang_de');
        }

        // —— Kinship 兄酱 / お兄酱 with JA residue mash ——
        if (
            /(?:兄酱|お兄酱|姉酱|姐酱)/.test(cur)
            && /(?:お兄ちゃん|兄ちゃん|お姉ちゃん|姉ちゃん)/.test(src)
        ) {
            const kin = /お姉|姉ちゃん/.test(src) ? '姐姐' : '哥哥';
            let next = cur
                .replace(/お兄酱/g, kin)
                .replace(/兄酱/g, kin)
                .replace(/姉酱|姐酱/g, kin);
            // Leading/trailing pure kana islands (ASR scrap) → drop
            next = next
                .replace(/[ぁ-んァ-ンー]{2,}/gu, ' ')
                .replace(/[ \t]{2,}/g, ' ')
                .trim();
            if (!next || next === kin) {
                // Prefer full-cue spoken / hedge recover
                if (/もしかして/.test(src) && /お兄ちゃん|兄ちゃん/.test(src)) {
                    next = hasEllipsis(src) ? `难道是${kin}…` : `难道是${kin}`;
                } else if (/いいよ/.test(src) && /お兄ちゃん|兄ちゃん/.test(src)) {
                    next = `可以吗，${kin}`;
                } else {
                    next = hasEllipsis(src) ? `${kin}…` : kin;
                }
            }
            if (next !== cur) {
                cur = next;
                flags.push('kinship_jiang_mash');
            }
        }

        // —— Adj/SFX JA leftover before Name酱 (すごいメリ酱) ——
        if (
            /[ぁ-んァ-ン]/.test(cur)
            && /酱/.test(cur)
            && textLen(cur) <= 18
        ) {
            const m = cur.match(/^(?:[おーうあー]+)?\s*(すごい|すっごく|めっちゃ|超)\s*([ぁ-んァ-ヴー]{2,10})酱(.*)$/u);
            if (m) {
                let nameZh = `${m[2]}酱`;
                try {
                    const jaNames = require('./ja-person-names-core');
                    const localized = jaNames.formatVocativeSanZh?.(m[2], { honorific: 'ちゃん' });
                    if (localized) nameZh = localized;
                } catch { /* optional */ }
                const trail = String(m[3] || '').trim();
                cur = trail ? `好厉害，${nameZh}${trail}` : `好厉害，${nameZh}`;
                flags.push('sugoi_name_jiang');
            }
        }

        // —— Pure leftover kana+酱: lexicon only (no mora phonetic「こー→科」) ——
        if (
            /^[ぁ-んァ-ヴー]{2,12}酱$/u.test(bare)
            && src
        ) {
            const stem = bare.replace(/酱$/u, '');
            const nickInSrc = new RegExp(`${stem}(?:っ)?ちゃん`).test(src)
                || new RegExp(`${stem}ちゃ`).test(src);
            if (nickInSrc) {
                try {
                    const jaNames = require('./ja-person-names-core');
                    const canon = jaNames.resolveCanonicalZhPersonName?.(stem, { allowPhonetic: false });
                    if (canon && canon !== stem && !/[ぁ-んァ-ン]/.test(canon)) {
                        const zh = `${canon}酱`;
                        cur = hasEllipsis(src) && !/…/.test(zh) ? `${zh}…` : zh;
                        flags.push('kana_jiang_localize');
                    }
                } catch { /* optional */ }
            }
        }

        // —— もしかしてお兄ちゃん full cue still JA-leaking ——
        if (
            /[ぁ-んァ-ン]/.test(cur)
            && /もしかして/.test(src)
            && /(?:お兄ちゃん|兄ちゃん)/.test(src)
            && textLen(src) <= 16
        ) {
            const kin = '哥哥';
            cur = hasEllipsis(src) ? `难道是${kin}…` : `难道是${kin}`;
            flags.push('moshikashite_anii');
        }

        // —— 喂 + short refusal kana only (喂 い / 喂，いやっ); keep 喂，てんつー nick cards ——
        {
            const weiKana = cur.match(/^喂[，,\s]*([ぁ-んァ-ンーっッ]{1,12})[!！?？…·.\s]*$/u);
            if (weiKana) {
                const kana = weiKana[1];
                const isNick = textLen(kana) >= 3 && !/^(?:いや|やだ|やめ|い)[っッー〜～]*$/u.test(kana);
                if (!isNick && /いや|嫌|やだ|やめ|^い[!！]?$/.test(kana + (/いや/.test(src) ? 'いや' : ''))) {
                    cur = /ねえ|ねぇ|おい/.test(src) || /^喂/.test(cur) ? '喂，不要' : '不要';
                    flags.push('wei_iya');
                } else if (!isNick && /待っ/.test(src)) {
                    cur = '喂，等一下';
                    flags.push('wei_matte');
                } else if (!isNick && /^(?:い|いや|やだ)[っッー〜～]*$/u.test(kana)) {
                    cur = '喂，不要';
                    flags.push('wei_iya');
                }
                // else: nick card (てんつー / まこ) — leave for soft-dialogue localize
            }
        }

        // —— ASR mora stutter phonetic wall「呐 诺 伊基」← ね、の、のいき ——
        // Only single-char spaced ZH + JA has 、/comma mora stutter (never 一郎 嗯 哈).
        {
            const spaced = stripPunct(cur);
            const parts = spaced.split(/[\s·•]+/).filter(Boolean);
            const jaStutter = /(?:^|[、,，\s])[ぁ-んァ-ンー][、,，\s]+[ぁ-んァ-ンー]/.test(src)
                && !/ちゃん|さん|くん/.test(src);
            if (
                parts.length >= 3
                && parts.length <= 6
                && parts.every((p) => /^[\u4e00-\u9fff]$/u.test(p))
                && jaStutter
                && textLen(spaced) <= 10
            ) {
                cur = '…';
                flags.push('phonetic_wall');
            }
        }

        // —— あれー? misread as「雷？」——
        if (
            /^(?:雷|嘞)[？?]*$/u.test(bare)
            && /あれ[ー〜～っッ]*/.test(src)
            && textLen(src) <= 10
        ) {
            cur = /[?？]/.test(src) || /[?？]/.test(cur) ? '诶？' : '诶';
            flags.push('are_lei');
        }

        // —— だいじょ trunc →「大乔」cast invent ——
        if (
            /^(?:大乔|大喬)$/u.test(bare)
            && /だいじょ|大丈夫/.test(src)
        ) {
            cur = /[?？]/.test(src) ? '没事吧？' : '没事';
            flags.push('daijo_trunc');
        }

        // —— Empty/… + だいじょ trunc: recover 没事 (blank-recover may have wiped) ——
        if (
            (!String(cur).trim() || /^[…·.]+$/.test(String(cur).trim()))
            && /だいじょ|大丈夫/.test(src)
            && textLen(src) <= 16
            && !/[?？]/.test(src)
        ) {
            cur = '没事';
            flags.push('daijo_empty_recover');
        }

        // —— Bare「喂」/「…」on ねえ、待って… ——
        if (
            (
                /^(?:喂)$/u.test(stripPunct(cur))
                || /^(?:…+|⋯+)$/u.test(String(cur).trim())
                || !String(cur).trim()
            )
            && /ねえ|ねぇ/.test(src)
            && /待っ/.test(src)
            && textLen(src) <= 18
        ) {
            cur = '喂，等一下';
            flags.push('wei_matte');
        }

        const changed = cur !== before;
        return { text: cur, changed, flags };
    }

    /**
     * Deterministic short fills for viewing-grade discourse (spoken-path helper).
     * @param {string} sourceText
     * @returns {string|null}
     */
    function fillViewingShortJaZh(sourceText) {
        const s = String(sourceText || '').trim();
        if (!s) return null;
        const noPunct = s
            .replace(/[。．.!！?？…\s]+$/u, '')
            .replace(/^[…·.\s]+/u, '');

        if (/^そっちの?$/u.test(noPunct) || /^そっちの$/u.test(noPunct)) {
            return hasEllipsis(s) ? '那边…' : '那边';
        }
        if (/^そっち$/u.test(noPunct)) {
            return hasEllipsis(s) ? '那边…' : '那边';
        }
        if (/^お店の方の許可は取ってる$/u.test(noPunct)) {
            return /[?？]/.test(s) ? '店里许可拿到了吗？' : '店里许可拿到了';
        }
        if (/^ちょっと[、,，]?\s*あの[、,，]?\s*してくれてたお礼に$/u.test(noPunct)) {
            return '那个，想谢谢你';
        }
        if (/^お礼をしたいなと思って$/u.test(noPunct)) {
            return '想表达谢意';
        }
        if (/^もしかして(?:お兄ちゃん|兄ちゃん)$/u.test(noPunct)) {
            return hasEllipsis(s) ? '难道是哥哥…' : '难道是哥哥';
        }
        if (isLoneJaaCue(s)) {
            return hasEllipsis(s) ? '那…' : '那';
        }
        if (/^じゃああれ$/u.test(noPunct)) {
            return '那那个';
        }
        if (/^お兄ちゃんのも柔らかいよ$/u.test(noPunct)) {
            return '哥哥的也软哦';
        }
        // Only ねえ+いや — bare いや stays「不」via spoken STEM
        if (/^ねえ[、,，]?\s*いや[っッー〜～]*$/u.test(noPunct)) {
            return '喂，不要';
        }
        if (/^あ[、,，]?\s*あれ[ー〜～っッ]*$/u.test(noPunct) || /^あれ[ー〜～っッ]*$/u.test(noPunct)) {
            return /[?？]/.test(s) ? '诶？' : '诶';
        }
        if (/^(?:だいじょ[ー〜～っッ]*)+$/u.test(noPunct) || /^だいじょ[ー〜～んンっッ]*$/u.test(noPunct)) {
            return /[?？!]/.test(s) ? '没事！' : '没事';
        }
        if (/^服汚れちゃうから$/u.test(noPunct)) {
            return '衣服会脏的';
        }
        return null;
    }

    return {
        polishViewingZh,
        fillViewingShortJaZh,
        isLoneJaaCue,
    };
}));
