/**
 * Recover dropped 好き/すき gloss that leaves 我/你 mashed (reads as pronoun chaos).
 * Cue-shape rules only — no title gates.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtSukiGloss = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtSukiGlossFactory() {
    function textLen(s) {
        return [...String(s || '').replace(/\s+/g, '')].length;
    }

    function hasSukiJa(src) {
        return /好き|すき|だいすき|大好き/.test(String(src || ''));
    }

    function hasSukiZh(zh) {
        return /喜欢|愛你|爱你|中意|喜爱/.test(String(zh || ''));
    }

    /** Manner / free-will 好き — not romantic gloss. */
    function isMannerSukiJa(src) {
        const s = String(src || '');
        if (/好きなように|好き勝手|好き放題/.test(s)) {
            return !/のことが好き|のこと好き|が好き|大好き|すきすぎ|好きだ[よもん]/.test(s);
        }
        return false;
    }

    /**
     * @param {string} text
     * @param {string} [sourceText]
     * @returns {{ text: string, changed: boolean, flag?: string }}
     */
    function repairSukiGlossCollapse(text, sourceText = '') {
        const src = String(sourceText || '');
        let cur = String(text || '');
        if (!cur || !hasSukiJa(src) || isMannerSukiJa(src)) {
            return { text: cur, changed: false };
        }
        if (hasSukiZh(cur)) {
            return { text: cur, changed: false };
        }

        const before = cur;
        const bare = cur.replace(/[。．.!！?？…\s]+$/u, '').trim();
        const dai = /大好き|だいすき/.test(src);

        // Whole-cue pronoun mash left after 好き drop
        if (/^(?:我你|你我)[啊呀吧呢哦喔]?$/u.test(bare)) {
            cur = dai ? '最喜欢你' : '我喜欢你';
        } else if (/^(?:最你)$/u.test(bare)) {
            cur = '最喜欢你';
        } else if (/^(?:我超的啦|超的啦)$/u.test(bare)) {
            cur = dai ? '最喜欢啦' : '超喜欢的啦';
        } else {
            cur = cur
                .replace(/太你了/g, '太喜欢你了')
                .replace(/最你/g, '最喜欢你')
                .replace(/超你的/g, '超喜欢你的')
                .replace(/绝对更你/g, '绝对更喜欢你')
                .replace(/只会让我更你/g, '只会让我更喜欢你')
                .replace(/更你/g, '更喜欢你')
                .replace(/当然是因为我你/g, '当然是因为我喜欢你')
                .replace(/因为我你/g, '因为我喜欢你')
                .replace(/我一直都你/g, '我一直都喜欢你')
                .replace(/一直都你/g, '一直都喜欢你')
                .replace(/我超你/g, '我超喜欢你')
                .replace(/我超的/g, '我超喜欢的')
                .replace(/超的啦/g, '超喜欢的啦')
                .replace(/因为我他啊/g, '因为我喜欢他啊')
                .replace(/因为我她啊/g, '因为我喜欢她啊')
                .replace(/也她吧/g, '也喜欢她吧')
                .replace(/也他吧/g, '也喜欢他吧')
                .replace(/一边不停地说我(?!喜欢)/g, '一边不停地说喜欢');

            // Short mash leftovers: 我你 / 因为我你啊
            if (textLen(cur) <= 14 || /我你|你我/.test(cur)) {
                cur = cur.replace(/我你/g, '我喜欢你');
                // 你我 only when JA is addressee-like object (君/あなた) — speaker likes you
                if (/(?:君|キミ|あなた|あんた|お前|おまえ)の?こと/.test(src) || /好きだよ|好きなの/.test(src)) {
                    cur = cur.replace(/你我/g, '我喜欢你');
                }
            }
        }

        // 「好きだって言ってた」→「说过…的」dropped 喜欢
        if (/好き(?:だ)?って言/.test(src) && /说过/.test(cur) && !/喜欢/.test(cur)) {
            cur = cur.replace(/说过(?!喜欢)([^，。！？\s]{1,16}?)的/g, '说过喜欢$1的');
        }

        if (cur === before) return { text: cur, changed: false };
        return { text: cur, changed: true, flag: 'suki_gloss' };
    }

    return {
        repairSukiGlossCollapse,
        hasSukiJa,
        hasSukiZh,
        isMannerSukiJa,
    };
}));
