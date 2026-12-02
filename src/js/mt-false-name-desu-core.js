/**
 * Guard false「Nameです → 我是…」intros and common-noun です glosses.
 * Cue-shape only — 動画です / 内緒です / ハタチです must never become cast intros.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtFalseNameDesu = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtFalseNameDesuFactory() {
    let jaNames = null;
    try {
        jaNames = (typeof module !== 'undefined' && module.exports)
            ? require('./ja-person-names-core')
            : (global && global.TransubJaPersonNames);
    } catch (_) {
        jaNames = null;
    }

    /**
     * Common nouns / status words before です — never「我是…」.
     * Values are ZH glosses (with 是/保密 where natural).
     */
    const NOUN_DESU_GLOSS = Object.freeze({
        動画: '是视频',
        映像: '是影像',
        写真: '是照片',
        画像: '是图片',
        内緒: '保密',
        秘密: '是秘密',
        本気: '是认真的',
        冗談: '是开玩笑',
        嘘: '是骗人的',
        本当: '是真的',
        初: '是第一次',
        初めて: '是第一次',
        初め: '是第一次',
        ハタチ: '二十岁',
        はたち: '二十岁',
        二十歳: '二十岁',
        二十才: '二十岁',
        三十歳: '三十岁',
        三十才: '三十岁',
        予定: '有安排',
        仕事: '是工作',
        休憩: '休息一下',
        大丈夫: '没事',
        普通: '很普通',
        特別: '很特别',
        最高: '最棒了',
        最低: '太差劲了',
        上手: '很棒',
        下手: '不太行',
        人気: '很受欢迎',
        大人気: '非常受欢迎',
        いたずら: '是恶作剧',
        バッチリ: '完美',
        匂い: '是味道',
        におい: '是味道',
        結婚: '是结婚',
        離婚: '是离婚',
        日本人: '我是日本人',
        外国人: '我是外国人',
        // Weekday / adjective / ack — never「我是金曜日 / 我是綺麗 / 我是了解」
        月曜日: '星期一',
        火曜日: '星期二',
        水曜日: '星期三',
        木曜日: '星期四',
        金曜日: '星期五',
        土曜日: '星期六',
        日曜日: '星期天',
        綺麗: '好漂亮',
        きれい: '好漂亮',
        キレイ: '好漂亮',
        了解: '了解了',
        確認: '确认了',
        承知: '知道了',
        納得: '明白了',
        完了: '完成了',
        終了: '结束了',
        開始: '开始了',
        準備: '准备好了',
        到着: '到了',
        出発: '出发了',
        // Object / fortune / register — never「我是名刺 / 我是宇宙 / 我是大凶」
        名刺: '是名片',
        宇宙: '是宇宙',
        大凶: '大凶',
        大凶中: '大凶',
        大吉: '大吉',
        中吉: '中吉',
        小吉: '小吉',
        吉: '吉',
        凶: '凶',
        和紙: '是和纸',
        和紙用: '是和纸用的',
        和支用: '是和纸用的', // ASR 和紙→和支
        専用: '是专用的',
        業務用: '是业务用的',
        家庭用: '是家用的',
        // Register insult — never phonetic「我是比奇奇」
        ビッチ: '是个坏女人',
        びっち: '是个坏女人',
    });

    /** Stems that must never take the cast-intro「我是…」template (even without gloss). */
    const DENY_NAME_DESU = new RegExp(
        `^(?:${[
            ...Object.keys(NOUN_DESU_GLOSS).filter((k) => k !== '日本人' && k !== '外国人'),
            'ダメ', 'だめ', '無理', '嫌', 'いや', '元気', '幸せ', '幸福', '変態', '努力', '暴力',
            '犯罪', '生活', '業務', '調査', '証拠', '不倫', '会社', '本日', '今日', '明日', '昨日',
            '全部', '部分', '以上', '以下', '以外', '以内', '自分', '私', '僕', '俺', 'あたし',
            '先生', '所長', '部長', '課長', '社長', '花芽以外', '素敵', 'ステキ', '素晴', '面倒',
            '簡単', '複雑', '大切', '大事', '必要', '不要', '可能', '危険', '安全', '静か',
            '忙しい', '暇', '自由', '不幸', '常識', '非常識', '少ない', '多い', '長い', '短い',
            '気まずい', 'ぬるぬる', 'どろどろ', 'ぐちゃぐちゃ', 'しょっぱく', '手無し',
            'どう', 'だれ', 'なに', 'なん', 'どこ', 'いつ', 'どれ', 'そう', 'こう', 'ああ',
            'そんな', 'こんな', 'あんな', 'だっけえ', 'だっけ', 'よかった', 'うれしい', '嬉しい',
            '悲しい', '寂しい', '恥ずかしい', 'はずかしい', '有名', '好評', '不評', '絶賛',
            '話題', '注目', '評判', '大成功', '大失敗', 'なんない', 'そうなん', 'オッケー',
            'オーケー', 'ヤバイ', 'メンドウ', 'ヘンタイ', 'スケベ', 'エッチ', 'ヌルヌル',
            'グチャ', 'ピタピタ', 'スケスケ', '当たり前', '激しい', '柔らかい', '硬い', '固い',
            '覚悟', '定石', '寿司', '場所', '時間', '意味', '内容', '関係', '問題', '相手',
            '彼女', '彼氏', '電話', '連絡', '正解',
            'ビッチ', 'びっち', 'スケベ', 'エロ', 'エロい',
        ].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`,
        'u',
    );

    function stripDesuCue(text) {
        return String(text || '')
            .trim()
            .replace(/[。．.!！?？…\s]+$/u, '')
            .replace(/です(?:よ|ね)?$/u, '');
    }

    /**
     * @param {string} stem
     * @returns {string|null}
     */
    function glossNounDesuStem(stem) {
        const s = String(stem || '').trim();
        if (!s) return null;
        if (NOUN_DESU_GLOSS[s]) return NOUN_DESU_GLOSS[s];
        return null;
    }

    function isDeniedNameDesuStem(stem) {
        const s = String(stem || '').trim();
        if (!s) return true;
        if (NOUN_DESU_GLOSS[s] && s !== '日本人' && s !== '外国人') return true;
        if (DENY_NAME_DESU.test(s)) return true;
        if (/(?:ない|なん|だら|たら)$/u.test(s)) return true;
        if (/^(?:そう|こう|ああ|どう|なん|なに|いたず)/u.test(s)) return true;
        return false;
    }

    /**
     * Fill short「Xです」when X is a common noun / age / nationality — not a cast name.
     * @param {string} noPunct
     * @returns {string|null}
     */
    function fillNounDesuZh(noPunct) {
        const raw = String(noPunct || '').trim();
        const m = raw.match(/^(.+?)です(?:よ|ね)?$/u);
        if (!m) return null;
        return glossNounDesuStem(m[1]);
    }

    /**
     * Build cast self-intro「我是…」only for plausible person stems; localize kana.
     * @param {string} stem
     * @returns {string|null}
     */
    function fillCastNameDesuZh(stem) {
        const s = String(stem || '').trim();
        if (!s || isDeniedNameDesuStem(s)) return null;
        const noun = glossNounDesuStem(s);
        if (noun) return noun;

        // Nationality / role already glossed above; remaining kanji 2–3 may be names
        if (/^[一-龯]{2,3}$/u.test(s)) {
            return `我是${s}`;
        }
        if (/^[ぁ-ん]{3,4}$/u.test(s)) {
            // Short hira given name — keep only if lexicon says so
            const zh = jaNames?.resolveCanonicalZhPersonName?.(s, { allowPhonetic: false });
            if (zh && zh !== s && !/[ぁ-んァ-ン]/.test(zh)) return `我是${zh}`;
            return null;
        }
        // Reject age / AV acronyms before any phonetic intro
        if (/^(?:ハタチ|はたち|エブイ|エーブイ|エイブイ|エヴイ|AV)$/u.test(s)) return null;

        // ナツメ小鳥 — kata given + kanji surname/stem: lexicon-localize kata, keep kanji
        {
            const mixed = s.match(/^([ァ-ヴー]{2,8})([一-龯]{1,4})$/u);
            if (mixed) {
                const kataZh = jaNames?.resolveCanonicalZhPersonName?.(mixed[1], { allowPhonetic: false });
                if (kataZh && kataZh !== mixed[1] && !/[ぁ-んァ-ン]/.test(kataZh)) {
                    return `我是${kataZh}${mixed[2]}`;
                }
                return null;
            }
        }

        if (/^[ァ-ヴーA-Za-z]{2,8}$/u.test(s)) {
            const lex = jaNames?.resolveCanonicalZhPersonName?.(s, { allowPhonetic: false });
            if (lex && lex !== s && !/[ぁ-んァ-ン]/.test(lex)) return `我是${lex}`;
            // Unknown kata: no mora phonetic intro
            return null;
        }
        return null;
    }

    /**
     * Repair ZH that already shipped as false「我是動画 / 我是内绪 / 我是ハタチ」.
     * @param {string} text
     * @param {string} sourceText
     * @returns {{ text: string, changed: boolean, flag?: string }}
     */
    function repairFalseNameDesuZh(text, sourceText = '') {
        let cur = String(text || '');
        const src = String(sourceText || '').trim();
        if (!cur) return { text: cur, changed: false };
        const before = cur;
        const bareSrc = src.replace(/[。．.!！?？…\s]+$/u, '');
        const stem = stripDesuCue(bareSrc);
        const srcHasQ = /[?？]/.test(src);

        const nounGloss = glossNounDesuStem(stem) || fillNounDesuZh(bareSrc);
        // Only repair false「我是…」/ JA residue — do not upgrade bare「日本人」→「我是日本人」
        if (
            nounGloss
            && (
                /^我是/.test(cur)
                || cur === `我是${stem}`
                || (stem && /^我是/.test(cur) && cur.includes(stem))
                || (/[ぁ-んァ-ン]/.test(cur) && stem && cur.includes(stem))
            )
        ) {
            // Keep question form for bare「動画?」
            if (srcHasQ && /^(?:動画|映像)$/u.test(stem) && !/です/.test(bareSrc)) {
                cur = /映像/.test(stem) ? '影像？' : '视频？';
            } else {
                cur = nounGloss;
            }
        }

        // 我是内绪 / 我是内緒 (MT simplified 緒→绪)
        if (/内緒|ないしょ/.test(bareSrc) && (/我是内绪|我是内緒|我是秘密/.test(cur) || /^内绪/.test(cur))) {
            cur = /だよ|だね/.test(bareSrc) ? '保密哦' : '保密';
        }
        if (/^(?:動画|映像)$/u.test(stem) && /^我是(?:動画|动画|映像)/u.test(before)) {
            cur = /映像/.test(stem)
                ? (srcHasQ && !/です/.test(bareSrc) ? '影像？' : '是影像')
                : (srcHasQ && !/です/.test(bareSrc) ? '视频？' : '是视频');
        }
        if (/ハタチ|はたち|二十歳|二十才/.test(bareSrc) && (/^我是/.test(cur) || /ハタチ|哈塔/.test(cur))) {
            cur = '二十岁';
        }

        // Leftover「我是」+ JA kana/kanji residue with no person evidence
        if (/^我是/.test(cur) && stem && isDeniedNameDesuStem(stem)) {
            const g = glossNounDesuStem(stem);
            if (g) cur = g;
        }
        if (/^我是[ぁ-んァ-ン一-龯]{1,8}$/u.test(cur.trim()) && stem) {
            const cast = fillCastNameDesuZh(stem);
            if (cast) cur = cast;
            else if (isDeniedNameDesuStem(stem) || /[ぁ-んァ-ン]/.test(cur)) {
                const g = glossNounDesuStem(stem);
                cur = g || cur.replace(/^我是/u, '');
            }
        }

        if (cur === before) return { text: cur, changed: false };
        return { text: cur, changed: true, flag: 'false_name_desu' };
    }

    /**
     * Soft-AV ASR / MT: エブイ / エヴ → AV (not phonetic 艾布伊).
     * Only when JA evidence is AV-shaped — do not rewrite unrelated cues.
     * @param {string} text
     * @param {string} [sourceText]
     * @returns {{ text: string, changed: boolean, flag?: string }}
     */
    function repairAvAcronymZh(text, sourceText = '') {
        let cur = String(text || '');
        const src = String(sourceText || '');
        if (!cur) return { text: cur, changed: false };
        const before = cur;
        const bareSrc = src.replace(/[。．.!！?？…\s]+$/u, '').trim();
        const jaAv = /(?:エ[ー～〜]?[ブヴ][イー]?|エーブイ|エイブイ|エヴ|AV)/u.test(src);
        if (!jaAv) return { text: cur, changed: false };

        // 〜には見ない (after ASR may already be AVには見ない)
        if (/(?:エ[ー～〜]?[ブヴ][イー]?|エヴ|AV)には見ない/u.test(bareSrc)) {
            cur = 'AV上不看';
        } else if (/^(?:エ[ー～〜]?[ブヴ][イー]?|エーブイ|エイブイ|エヴ|AV)$/u.test(bareSrc)) {
            cur = /[?？]/.test(src) || /[?？]/.test(before) ? 'AV？' : 'AV';
        } else if (/艾布伊|艾弗伊|诶布伊|エ[ー～〜]?[ブヴ][イー]?/.test(cur)) {
            cur = cur
                .replace(/艾布伊|艾弗伊|诶布伊/g, 'AV')
                .replace(/エ[ー～〜]?[ブヴ][イー]?/g, 'AV');
        }

        if (cur === before) return { text: cur, changed: false };
        return { text: cur, changed: true, flag: 'av_acronym' };
    }

    function textLenish(s) {
        return Array.from(String(s || '')).length;
    }

    return {
        NOUN_DESU_GLOSS,
        DENY_NAME_DESU,
        glossNounDesuStem,
        isDeniedNameDesuStem,
        fillNounDesuZh,
        fillCastNameDesuZh,
        repairFalseNameDesuZh,
        repairAvAcronymZh,
    };
}));
