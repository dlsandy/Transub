/**
 * Katakana / hiragana cast-name stem → phonetic ZH (fansub-style).
 * Used when lexicon / actor glossary has no surface — avoid shipping bare「カキ桑」.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubJaKanaZhPhonetic = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function jaKanaZhPhoneticFactory() {
    const HIRA = 'ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろゎわゐゑをんゔ';
    const KATA = 'ァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロヮワヰヱヲンヴ';

    /** Mora → common Mandarin fansub syllable (not a linguistic transliterator). */
    const MORA_ZH = Object.freeze({
        あ: '阿', い: '伊', う: '乌', え: '艾', お: '欧',
        か: '卡', き: '基', く: '库', け: '凯', こ: '科',
        が: '加', ぎ: '吉', ぐ: '古', げ: '盖', ご: '戈',
        さ: '萨', し: '希', す: '斯', せ: '塞', そ: '索',
        ざ: '扎', じ: '吉', ず: '兹', ぜ: '泽', ぞ: '佐',
        た: '塔', ち: '奇', つ: '兹', て: '特', と: '托',
        だ: '达', ぢ: '吉', づ: '兹', で: '德', ど: '多',
        な: '娜', に: '妮', ぬ: '努', ね: '奈', の: '乃',
        は: '哈', ひ: '希', ふ: '芙', へ: '海', ほ: '霍',
        ば: '巴', び: '比', ぶ: '布', べ: '贝', ぼ: '波',
        ぱ: '帕', ぴ: '皮', ぷ: '普', ぺ: '佩', ぽ: '波',
        ま: '玛', み: '美', む: '姆', め: '梅', も: '茉',
        や: '雅', ゆ: '由', よ: '约',
        ら: '拉', り: '莉', る: '鲁', れ: '蕾', ろ: '罗',
        わ: '瓦', を: '沃', ん: '恩', ゔ: '武',
        ぁ: '阿', ぃ: '伊', ぅ: '乌', ぇ: '艾', ぉ: '欧',
        ゃ: '雅', ゅ: '由', ょ: '约', ゎ: '瓦',
    });

    const YOON_STEM = new Set(['き', 'し', 'ち', 'に', 'ひ', 'み', 'り', 'ぎ', 'じ', 'び', 'ぴ']);
    const YOON_ZH = Object.freeze({
        きゃ: '恰', きゅ: '丘', きょ: '乔',
        しゃ: '夏', しゅ: '修', しょ: '肖',
        ちゃ: '恰', ちゅ: '丘', ちょ: '乔',
        にゃ: '妮雅', にゅ: '纽', にょ: '妮欧',
        ひゃ: '夏', ひゅ: '休', ひょ: '乔',
        みゃ: '米雅', みゅ: '缪', みょ: '苗',
        りゃ: '莉雅', りゅ: '琉', りょ: '廖',
        ぎゃ: '伽', ぎゅ: '丘', ぎょ: '乔',
        じゃ: '贾', じゅ: '朱', じょ: '乔',
        びゃ: '比雅', びゅ: '彪', びょ: '彪',
        ぴゃ: '皮雅', ぴゅ: '皮尤', ぴょ: '皮欧',
    });

    function kataToHira(ch) {
        const i = KATA.indexOf(ch);
        return i >= 0 ? HIRA[i] : ch;
    }

    function normalizeKanaStem(text) {
        return Array.from(String(text || '').trim())
            .map((ch) => (ch === 'ー' || ch === '-' ? 'ー' : kataToHira(ch)))
            .join('')
            .replace(/[っッ]/g, 'っ');
    }

    /**
     * @param {string} stem katakana / hiragana cast stem (no さん)
     * @returns {string} phonetic ZH, or '' if not pure kana / too short
     */
    function kanaStemToPhoneticZh(stem) {
        const raw = String(stem || '').trim();
        if (!raw) return '';
        if (/[一-龯\u4e00-\u9fff]/.test(raw)) return '';
        if (!/^[ぁ-んァ-ヴーA-Za-zー]+$/u.test(raw)) return '';
        // Latin nickname → keep as-is (caller may append 桑)
        if (/^[A-Za-z][A-Za-z0-9'’\-]{1,11}$/.test(raw)) return raw;

        const chars = Array.from(normalizeKanaStem(raw));
        if (chars.length < 2) return '';
        let out = '';
        for (let i = 0; i < chars.length; i += 1) {
            const c = chars[i];
            const next = chars[i + 1] || '';
            if (c === 'ー') {
                // Prolonged sound — skip (卡キー → 卡基)
                continue;
            }
            if (c === 'っ' && next) {
                // Sokuon: lightly double next onset syllable
                const yo = YOON_STEM.has(next) && (chars[i + 2] === 'ゃ' || chars[i + 2] === 'ゅ' || chars[i + 2] === 'ょ')
                    ? YOON_ZH[next + chars[i + 2]]
                    : '';
                const mora = yo || MORA_ZH[next] || '';
                if (mora) out += mora.charAt(0);
                continue;
            }
            if (YOON_STEM.has(c) && (next === 'ゃ' || next === 'ゅ' || next === 'ょ')) {
                const yo = YOON_ZH[c + next];
                if (yo) {
                    out += yo;
                    i += 1;
                    continue;
                }
            }
            const zh = MORA_ZH[c];
            if (!zh) {
                if (/[A-Za-z0-9]/.test(c)) {
                    out += c;
                    continue;
                }
                return '';
            }
            out += zh;
        }
        // Feminine given-name tail こ → 子 (みりこ → 美莉子), not generic mora「科」
        if (chars[chars.length - 1] === 'こ' && out.endsWith('科')) {
            out = `${out.slice(0, -1)}子`;
        }
        return out;
    }

    return {
        kanaStemToPhoneticZh,
        normalizeKanaStem,
        MORA_ZH,
    };
}));
