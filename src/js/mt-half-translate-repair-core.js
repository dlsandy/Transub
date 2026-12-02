/**
 * Repair half-translated / discourse-stub ZH cues (JUR-924-class).
 * Cue shapes only: bare「那就」on じゃあ+predicate, kinship trunc, もう入れちゃ nick peel.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtHalfTranslateRepair = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtHalfTranslateRepairFactory() {
    function textLen(s) {
        return Array.from(String(s || '')).length;
    }

    function stripPunct(s) {
        return String(s || '')
            .trim()
            .replace(/[。．.!！?？…\s]+$/u, '')
            .replace(/^[…·.\s]+/u, '');
    }

    /**
     * JA after stripping leading じゃあ / それじゃあ discourse opener.
     * @param {string} sourceText
     * @returns {string}
     */
    function jaAfterJaDiscourse(sourceText) {
        return String(sourceText || '')
            .trim()
            .replace(/^(?:それ)?じゃあ[ぁあ]?[、,，\s]*/u, '')
            .replace(/^じゃ[ぁあ]?[、,，\s]*/u, '')
            .replace(/^(?:それでは|それじゃ)[、,，\s]*/u, '');
    }

    /**
     * Bare「那就」is OK only when JA is essentially just じゃあ.
     * @param {string} zh
     * @param {string} sourceText
     * @returns {boolean}
     */
    function isBareJaaStubZh(zh, sourceText) {
        const bare = stripPunct(zh);
        if (bare !== '那就' && bare !== '那么') return false;
        const src = String(sourceText || '').trim();
        if (!/(?:じゃあ|それじゃ|それでは|^じゃ[、,，\s])/u.test(src)) return false;
        if (/^(?:じゃあ|じゃ|それでは|それじゃ)[ぁあ]?[。．.!！?？…ー〜～っッ\s]*$/u.test(src)) {
            return false;
        }
        const after = jaAfterJaDiscourse(src).replace(/[。．.!！?？…\s]+$/u, '');
        return textLen(after) >= 2;
    }

    /**
     * Body gloss for text after じゃあ/じゃ (without leading「那」).
     * High-frequency film cue shapes — reusable across titles.
     * @param {string} after
     * @param {string} [srcFull]
     * @returns {string|null}
     */
    function glossJaaAfterBody(after, srcFull = '') {
        const a = stripPunct(after);
        if (!a || textLen(a) < 2 || textLen(a) > 14) return null;
        const q = /[?？]/.test(String(srcFull || '')) || /[?？]$/.test(a);

        /** @type {Record<string, string>} */
        const exact = {
            // start / go
            始めよう: '开始吧', 始めよっか: '开始吧', 始めようか: '开始吧',
            始めます: '开始了', 始めるね: '开始了', 始めるよ: '开始了', 始める: '开始',
            行くよ: '走了', 行くね: '走啦', 行こう: '走吧', 行こっか: '走吧', 行こうか: '走吧',
            行きます: '开始了',
            // leave / stop
            帰るよ: '回去了', 帰るね: '回去了', 帰ろう: '回去吧', 帰ろっか: '回去吧',
            帰りましょう: '回去吧', もう帰り: '回去了',
            やめよっか: '停吧', やめよう: '停吧', やめようか: '停吧', やめるよ: '要停了',
            やめた: '算了', やめる: '停',
            // eat / drink
            食べよっか: '吃吧', 食べよう: '吃吧', 食べようか: '吃吧',
            飲むよ: '喝了', 飲もう: '喝吧', 飲もうか: '喝吧',
            // look / touch / show
            見せて: '给我看看', 見て: '看看', 触って: '摸摸', して: '做吧',
            動いて: '动起来', 奥まで: '到里面',
            こっち: '这边', こっち来て: '到这边来', こっち見て: '看这边',
            おいで: '过来', 座って: '坐下', 立って: '站起来', 立ってて: '站好',
            目閉じて: '闭上眼睛',
            // insert / release / climax soft
            入れるよ: '要进去了', 入れるね: '要进去了', 入れて: '进来',
            出そう: '要出来了', 出すよ: '要出来了',
            イこう: '要去了', イくよ: '要去了', イくね: '要去了', イキめろ: '高潮吧',
            // soft invite
            しよっか: '做吧', しよう: '做吧', しようか: '做吧', しよ: '做吧',
            キス: '接吻', ハグ: '抱抱', 愛して: '爱我', 好き: '喜欢',
            // bath / clothes
            お風呂: '洗澡', シャワー: '冲个澡', 着替え: '换衣服',
            脱いで: '脱掉', 脱ごう: '脱掉吧',
            // prep / continue / end
            準備: '准备', 準備して: '准备好', 用意: '准备好',
            開けて: '打开', 閉めて: '关上',
            続き: '继续', 続けて: '继续', ラスト: '最后', 本番: '正式开始',
            終わり: '结束了', 終わりね: '结束了', 以上: '就这些',
            これで: '就这样', 今日はこれで: '今天就这样',
            もう一回: '再来一次', もう一度: '再来一次',
            // talk / cheer
            聞くわ: '听听', 聞くね: '听听', 話すね: '说说', 教えるね: '教你',
            頑張る: '加油', 頑張ろう: '加油吧', 頑張れ: '加油', ファイト: '加油',
            リラックス: '放松',
            // farewell / turn-taking
            またね: '再见', 後で: '待会见', 後でね: '待会见', また後で: '待会见',
            また明日: '明天见', 失礼: '先走了', お先に: '我先走了', 先に: '先…',
            よろしく: '请多指教', お願い: '拜托了', お願いします: '拜托了',
            ごめん: '抱歉', 大丈夫: '没事', いいよ: '可以哦', いいね: '好啊',
            オッケー: '好', OK: '好',
            少し: '稍微…', ちょっと待って: '等一下', 待って: '等一下', 待ってて: '等一下',
            // pronouns unfinished
            俺が: '我来…', 私が: '我来…', 僕が: '我来…', 君が: '你来…', あなたが: '你来…',
        };
        if (Object.prototype.hasOwnProperty.call(exact, a)) {
            const body = exact[a];
            return q && !/[？?]$/.test(body) ? `${body}？` : body;
        }

        // Volitional / soft-invite family: Vよっか / Vようか / Vよう
        {
            const vol = a.match(/^(.{1,6}?)(?:よ[うっう]?か|ようか|よう)$/u);
            if (vol) {
                const stem = vol[1];
                const stemZh = {
                    寝: '睡觉', 始め: '开始', やめ: '停', 食べ: '吃', 飲: '喝',
                    し: '做', 行: '走', 帰: '回去', 脱: '脱掉', 入: '进去',
                }[stem];
                if (stemZh) return q ? `${stemZh}吧？` : `${stemZh}吧`;
            }
        }
        // Te-form request: Vて / Vてて
        {
            const te = a.match(/^(.{1,6}?)てて?$/u);
            if (te) {
                const stem = te[1];
                const stemZh = {
                    見: '看看', 見せ: '给我看看', 触っ: '摸摸', 座っ: '坐下',
                    立っ: '站起来', 動い: '动起来', 脱い: '脱掉', 入れ: '进来',
                    待っ: '等一下', 来: '过来', し: '做', キスし: '亲一下',
                    閉じ: '闭上', 開け: '打开', 閉め: '关上', 続け: '继续',
                    準備し: '准备好',
                }[stem];
                if (stemZh) return stemZh;
            }
        }
        // Declarative soft: Vよ / Vね / Vます
        {
            const dec = a.match(/^(.{1,6}?)(?:ます|るよ|るね|る|よ|ね)$/u);
            if (dec) {
                const stem = dec[1].replace(/る$/u, '');
                const stemZh = {
                    始め: '开始了', 行く: '走了', 行: '走了', 帰る: '回去了', 帰: '回去了',
                    入れる: '要进去了', 入れ: '要进去了', 出す: '要出来了', 出: '要出来了',
                    飲む: '喝了', 飲: '喝了', やめる: '要停了', やめ: '要停了',
                    イく: '要去了', イ: '要去了',
                }[stem] || {
                    始め: '开始了', 行: '走了', 帰: '回去了', 入れ: '要进去了',
                    出: '要出来了', 飲: '喝了', やめ: '要停了', イ: '要去了',
                }[dec[1]];
                if (stemZh) return stemZh;
            }
        }
        return null;
    }

    /**
     * @param {string} after
     * @param {string} [srcFull]
     * @returns {string|null}
     */
    function resolveJaaAfterPredicateZh(after, srcFull = '') {
        const body = glossJaaAfterBody(after, srcFull);
        if (!body) return null;
        if (/^那/.test(body)) return body;
        return `那${body}`;
    }

    /**
     * Deterministic fills for じゃあ+predicate stubs (and close cousins).
     * @param {string} sourceText
     * @returns {string|null}
     */
    function fillJaDiscoursePredicateZh(sourceText) {
        const s = String(sourceText || '').trim();
        const noPunct = stripPunct(s);
        if (!noPunct) return null;

        // Farewells — never bare「那就」
        if (/^じゃあね[ー〜～っッ]*$/u.test(noPunct) || /^じゃね[ー〜～っッ]*$/u.test(noPunct)) {
            return '再见啦';
        }
        // じゃまた / じゃあまた — farewell, not bare「那就」
        if (/^(?:それ)?じゃ[ぁあ]?また$/u.test(noPunct) || /^またね$/u.test(noPunct)) {
            return '再见啦';
        }
        if (/^(?:それ)?じゃ[ぁあ]?また後でね$/u.test(noPunct) || /^じゃあまた後でね$/u.test(noPunct)) {
            return '待会见';
        }
        if (/^(?:それ)?じゃ[ぁあ]?また後で$/u.test(noPunct) || /^じゃあまた後で$/u.test(noPunct)) {
            return '待会见';
        }
        if (/^じゃあまたね$/u.test(noPunct)) return '再见啦';
        if (/^じゃあまた明日$/u.test(noPunct)) return '明天见';
        if (/^じゃあ行きますよ$/u.test(noPunct) || /^じゃ行きますよ$/u.test(noPunct)) {
            return '那我开始了';
        }
        if (/^じゃあ[、,，]?\s*行きますよ$/u.test(noPunct)) return '那我开始了';
        if (/^じゃあ[、,，]?\s*頑張ってね$/u.test(noPunct)) return '那加油哦';
        if (/^じゃあ[、,，]?\s*やめる(?:か)?[？?]?$/u.test(noPunct)) {
            return /[?？]/.test(s) || /か/.test(noPunct) ? '那要停吗？' : '那要停吗';
        }
        // ASR ひびるよ ← 行ってくるよ / 行ってくる
        if (/^じゃあ[、,，]?\s*(?:ひびる|行ってくる|行ってく)よ$/u.test(noPunct)) {
            return '那我去了';
        }
        if (/^じゃあ[、,，]?\s*もう帰り$/u.test(noPunct)) return '那我回去了';
        if (/^じゃあ[、,，]?\s*立って$/u.test(noPunct)) return '那站起来';
        if (/^じゃあ[、,，]?\s*さっそく$/u.test(noPunct)) return '那就马上';
        if (/^じゃあ[、,，]?\s*こうでっか$/u.test(noPunct)) return '那就这样吧';
        if (/^じゃあ[、,，]?\s*サインね$/u.test(noPunct)) return '那就签名吧';
        if (/^じゃあ[、,，]?\s*吸うの[？?]?$/u.test(noPunct)) {
            return /[?？]/.test(s) || /の/.test(noPunct) ? '那要吸吗？' : '那要吸吗';
        }
        if (/^じゃあ[、,，]?\s*入れる[？?]?$/u.test(noPunct)) {
            return /[?？]/.test(s) ? '那要进去吗？' : '那要进去吗';
        }
        if (/^じゃあ[、,，]?\s*どっち$/u.test(noPunct)) return '那选哪个';
        if (/^じゃあ[、,，]?\s*次$/u.test(noPunct)) return '那下一个';
        if (/^じゃあ[、,，]?\s*これ(?:を)?$/u.test(noPunct)) return '那就这个';
        if (/^じゃあ[、,，]?\s*あの$/u.test(noPunct)) return '那就…那个';
        // Bare「那就」on じゃあ次 — also accept without space after じゃあ
        if (/^じゃあ次$/u.test(noPunct)) return '那下一个';
        if (/^じゃあ[、,，]?\s*飲みでも行くか[？?]?$/u.test(noPunct)) {
            return /[?？]/.test(s) ? '那我们去喝酒吧？' : '那我们去喝酒吧';
        }
        if (/^じゃあ[、,，]?\s*俺も行こっか[？?]?$/u.test(noPunct)) {
            return /[?？]/.test(s) ? '那我也去吧？' : '那我也去吧';
        }
        if (/^じゃあ[、,，]?\s*寝るね$/u.test(noPunct) || /^じゃあ寝るね$/u.test(noPunct)) {
            return '那我睡了';
        }
        // じゃあ寝よっか / 寝ようか / 寝るか — soft invite to sleep (not bare「那就」)
        if (
            /^じゃあ[、,，]?\s*寝(?:よ[うっう]?か|ようか|るか|よう|るよ|る)$/u.test(noPunct)
            || /^じゃあ寝(?:よ[うっう]?か|ようか|るか|よう|るよ|る)$/u.test(noPunct)
        ) {
            if (/ね$/.test(noPunct)) return '那我睡了';
            if (/よ[うっう]?か|ようか|るか/.test(noPunct)) {
                return /[?？]/.test(s) ? '那睡觉吧？' : '那睡觉吧';
            }
            return '那睡吧';
        }
        if (/^じゃあ[、,，]?\s*私$/u.test(noPunct) || /^じゃあ私$/u.test(noPunct)) {
            return '那我…';
        }
        if (/^じゃあ[、,，]?\s*俺$/u.test(noPunct) || /^じゃあ俺$/u.test(noPunct)) {
            return '那我…';
        }
        if (/^じゃあ[、,，…·.]*そろそろ$/u.test(noPunct) || /^じゃあ…そろそろ$/u.test(noPunct)) {
            return '那就差不多了';
        }
        if (/^じゃあ[、,，]?\s*今日は$/u.test(noPunct) || /^じゃあ今日は$/u.test(noPunct)) {
            return '那今天…';
        }
        if (/^じゃあ[、,，]?\s*激しい$/u.test(noPunct)) return '那就激烈点';
        if (/^じゃあ[、,，]?\s*この後$/u.test(noPunct)) return '那之后…';
        if (/^じゃあ[、,，]?\s*乳首$/u.test(noPunct) || /^じゃあ乳首$/u.test(noPunct)) {
            return '那就胸部';
        }
        if (/^じゃあ[、,，]?\s*セックス$/u.test(noPunct) || /^じゃあセックス$/u.test(noPunct)) {
            return '那就做吧';
        }
        if (/^じゃあ[、,，]?\s*開発すれば$/u.test(noPunct) || /^じゃあ開発すれば$/u.test(noPunct)) {
            return '那就开发吧';
        }
        if (/^じゃあ[、,，]?\s*第二弾$/u.test(noPunct)) return '那第二弹';
        if (/^じゃあ[、,，]?\s*いいですよ$/u.test(noPunct) || /^じゃあいいですよ$/u.test(noPunct)) {
            return '那好吧';
        }
        if (/^じゃあ[、,，]?\s*いいです$/u.test(noPunct) || /^じゃあいいです$/u.test(noPunct)) {
            return '那好吧';
        }
        if (/^じゃあ[、,，]?\s*今日は一日$/u.test(noPunct) || /^じゃあ今日は一日$/u.test(noPunct)) {
            return '那今天一天…';
        }
        if (/^じゃあ[、,，]?\s*待とう$/u.test(noPunct)) return '那就等吧';
        if (/^じゃあ[、,，]?\s*また出$/u.test(noPunct) || /^じゃあまた出$/u.test(noPunct)) {
            return '那又要出来了';
        }
        if (/^じゃあ[、,，]?\s*イキめろ$/u.test(noPunct) || /^じゃあイキめろ$/u.test(noPunct)) {
            return '那就高潮吧';
        }
        if (/^じゃあ[、,，]?\s*このまま$/u.test(noPunct) || /^じゃあこのまま$/u.test(noPunct)) {
            return '那就这样';
        }
        if (/^行ってらっしゃい[。．.!！]?$/u.test(noPunct)) return '慢走';
        // ASR りがと ← ありがとう before kinship
        if (/^(?:りがと|ありがと|ありがとう)(?:ね)?[、,，]?\s*(?:お兄|おにい|兄)ちゃん$/u.test(noPunct)) {
            return '谢谢哥哥';
        }
        if (/^(?:りがと|ありがと|ありがとう)(?:ね)?[、,，]?\s*(?:お姉|おねえ|姉)ちゃん$/u.test(noPunct)) {
            return '谢谢姐姐';
        }
        // Stutter だ、め… → だめ
        if (/^だ[、,，]\s*め[ー〜～っッ…·.]*$/u.test(noPunct) || /^だめ[ー〜～っッ…·.]*$/u.test(noPunct)) {
            return '不行';
        }
        if (/^ねえ[、,，]?\s*こっちょ[ー〜～っッ…·.]*$/u.test(noPunct)) return '喂，这边';
        if (/^ねえ[、,，]?\s*こっち$/u.test(noPunct)) return '喂，这边';
        // Travel どこいった — never climax「射了」(non-soft + soft both)
        if (
            /どこいった|どこ行った|どこにいった|どこに行った/.test(noPunct)
            && !/イッちゃう|イっちゃう|いっちゃう|イキ|イク/.test(noPunct)
            && textLen(noPunct) <= 16
        ) {
            if (/んだよ|んだ/.test(noPunct)) return '跑哪儿去了啊';
            return /[?？]/.test(s) ? '去哪了？' : '去哪了';
        }
        if (/^お母様[、,，]?\s*お腹$/u.test(noPunct) || /^お母さま[、,，]?\s*お腹$/u.test(noPunct)) {
            return '母亲大人，肚子';
        }
        if (/^いらっしゃい[、,，]?\s*(?:いって|行って)きます$/u.test(noPunct)) {
            return '欢迎，我出门了';
        }
        if (/^(?:いって|行って)きます$/u.test(noPunct)) return '我出门了';
        if (/^いらっしゃい$/u.test(noPunct)) return '欢迎';
        if (/^挿れていいですよ$/u.test(noPunct) || /^入れていいですよ$/u.test(noPunct)) {
            return '可以插进来哦';
        }
        if (/^すみません[、,，]?\s*僕はちょっと$/u.test(noPunct)) return '不好意思，我有点事';
        if (/^そうだけどさ$/u.test(noPunct)) return '话是这么说啦';
        if (/^(?:か[ー〜～]+|かあ|母)ちゃん$/u.test(noPunct)) return '妈妈';
        // ASR 先輩ちゃん → せんぷちゃん
        if (/^(?:せんぷ|先輩|せんぱい)ちゃん$/u.test(noPunct)) return '前辈';
        if (/^もう入れちゃ[うっウッー〜～]*$/u.test(noPunct)) return '已经要进去了';
        // Bare 出ちゃ climax euphemism — not はみ出ちゃ peep-out
        if (
            /^(?:また)?出ちゃ[うっウッー〜～]*$/u.test(noPunct)
            && !/はみ出|はみられ/.test(noPunct)
        ) {
            return /^また/.test(noPunct) ? '又要出来了' : '要出来了';
        }
        if (/^触っちゃダメ$/u.test(noPunct) || /^触っちゃだめ$/u.test(noPunct)) return '不能碰';
        if (/^ねえ[、,，]?\s*(?:違う){2,}$/u.test(noPunct)) return '喂，不是不是';
        if (/^気持ちは好きです$/u.test(noPunct)) return '心里是喜欢的';
        if (/^だって気持ちいいから[…·.]*$/u.test(noPunct)) return '因为好舒服嘛…';
        if (/^気持ちよくて[…·.、，,]*だめ$/u.test(noPunct)) return '好舒服…不行了';
        if (/^気持ちいいだめ[…·.]*$/u.test(noPunct)) return '好舒服，不行了';
        if (/^だめ[、,，]?\s*気持ちいいぞ$/u.test(noPunct)) return '不行，好舒服啊';
        if (/^だって気持ちよくて$/u.test(noPunct)) return '因为好舒服';
        if (/^痛くない気持ち[…·.]*$/u.test(noPunct)) return '不痛，好舒服…';
        if (/^でも気持ちいいでしょ[？?]?$/u.test(noPunct)) {
            return /[?？]/.test(s) ? '但是很舒服吧？' : '但是很舒服吧';
        }
        if (/^気持ちいい顔してる$/u.test(noPunct)) return '一脸舒服的样子';
        if (/^気持ちいいな[、,，]?\s*その/.test(noPunct)) return '那个好舒服啊';
        if (/^お尻気持ちいい$/u.test(noPunct)) return '屁股好舒服';
        if (/^これ気持ちいいな$/u.test(noPunct)) return '这个好舒服啊';
        if (/^さらに気持ちよくなるよ$/u.test(noPunct)) return '还会更舒服哦';
        if (/^気持ちいいでしょう$/u.test(noPunct)) return '很舒服吧';
        if (/^気持ちよさそう(?:すね|ですね|ね)?$/u.test(noPunct) || /^気持ち良さそう(?:すね|ですね|ね)?$/u.test(noPunct)) {
            return '看起来好舒服';
        }
        if (/^気持ちよくなれるようにオイル$/u.test(noPunct)) return '为了让你舒服，用精油';
        if (/^わかるけどわかるけど$/u.test(noPunct)) return '我明白我明白';
        // Self-intro with leftover kata name: 我叫イナバール
        {
            const intro = noPunct.match(
                /^(?:すみません)?(?:はじめまして)?([ァ-ヴー]{2,12})と申します$/u,
            );
            if (intro) {
                try {
                    const jaNames = require('./ja-person-names-core');
                    const zh = jaNames.resolveCanonicalZhPersonName?.(intro[1], { allowPhonetic: false });
                    if (zh && zh !== intro[1] && !/[ぁ-んァ-ン]/.test(zh)) return `我叫${zh}`;
                } catch { /* optional */ }
            }
        }

        // Shared after-じゃあ predicate table / pattern families
        if (
            /^(?:それ)?じゃあ/.test(noPunct)
            || /^じゃ[ぁあ]?[、,，\s]/.test(noPunct)
            || /^んじゃ/.test(noPunct)
        ) {
            const after = jaAfterJaDiscourse(noPunct).replace(/[。．.!！?？…\s]+$/u, '');
            const gloss = resolveJaaAfterPredicateZh(after, s);
            if (gloss) return gloss;
        }
        return null;
    }

    /**
     * @param {string} text
     * @param {string} sourceText
     * @returns {{ text: string, changed: boolean, flag?: string }}
     */
    function repairHalfTranslatedZh(text, sourceText = '') {
        let cur = String(text || '').trim();
        const src = String(sourceText || '').trim();
        if (!cur || !src) return { text: cur, changed: false };
        const before = cur;

        const det = fillJaDiscoursePredicateZh(src);
        if (det) {
            const bare = stripPunct(cur);
            // Known det-fill shapes always win over bare「那就」/「好舒服」even when
            // JA after-opener is a single mora (じゃあ次).
            const needs = isBareJaaStubZh(cur, src)
                || bare === '那就'
                || bare === '那么'
                || /[ぁ-んァ-ン]/.test(cur)
                || /こっちょ|お腹|りがと/.test(cur)
                || /射了|要射|跑哪/.test(cur)
                || /酱$/.test(bare)
                || bare === '不行'
                || /母亲大人.*腹/.test(bare)
                || bare === '好舒服'
                || bare === '心情'
                || bare === '去吧'
                || bare === '不过'
                || bare === '是啊 不过'
                || bare === '不好意思 我有点'
                || /^もう入れ/.test(cur)
                || /出酱/.test(cur)
                || cur === 'かー酱'
                || /せんぷ酱/.test(cur)
                || /^我叫[ァ-ヴー]/.test(cur)
                || /^喂.*违/.test(bare)
                || (bare === '上挺的' && /気持ちは好き/.test(src))
                || (bare === '我明白' && /わかるけどわかるけど/.test(src));
            if (needs || isBareJaaStubZh(cur, src)) {
                cur = det;
            }
        }

        // かー酱 / もう入れ酱 / また出酱 / せんぷ酱
        if (/^(?:か[ー〜～]*|かあ)酱$/u.test(stripPunct(cur)) && /ちゃん/.test(src)) {
            cur = '妈妈';
        }
        if (/せんぷ酱|先輩酱/.test(cur) && /ちゃん/.test(src)) cur = '前辈';
        if (/入れ酱/.test(cur) && /入れちゃ/.test(src)) {
            cur = /もう/.test(src) ? '已经要进去了' : '进去了';
        }
        // Bare 出酱 / また出酱 from 出ちゃ trunc — never はみ出酱 peep-out
        if (
            /(?:^|また)出酱/.test(stripPunct(cur))
            && /出ちゃ/.test(src)
            && !/はみ出|はみられ/.test(src)
            && !/はみ出酱|はみられ酱/.test(cur)
        ) {
            cur = /また/.test(src) ? '又要出来了' : '要出来了';
        }
        // 冷めちゃ →「冷酱」false nick
        if (/冷酱/.test(cur) && /冷めちゃ/.test(src)) cur = '凉了';
        // 「都的呢」half-stub (手脚都的呢) — adjective dropped vs 冷えてますね
        // Bare 先が冷え must not invent 手脚 either
        {
            const coldGloss = glossSakiHieteCueZh(src);
            const bareCur = stripPunct(cur);
            const brokenDouDe = /都的(?:呢|啊|呀|吧|哦|喔)?$/u.test(bareCur);
            const unjustifiedHands = /手脚|手足/.test(cur)
                && /先(?:っぽ)?が冷えて/.test(src)
                && !/手先|手足|手脚|足先/.test(src);
            if (coldGloss && (brokenDouDe || unjustifiedHands)) {
                cur = coldGloss;
            } else if (brokenDouDe) {
                try {
                    const spoken = require('./mt-spoken-short-fill-zh-core');
                    const hit = spoken.fillSpokenShortJaZh?.(src);
                    if (hit && !/都的/.test(hit)) cur = hit;
                } catch { /* optional */ }
            }
        }
        // Kinship ちゃん leftover as「…酱」(おじ酱 / おば酱 / 爷爷酱)
        if (
            /^(?:おじい|爺|爷爷)酱$/u.test(stripPunct(cur))
            && /おじいちゃん|お爺ちゃん/.test(src)
        ) {
            cur = '爷爷';
        }
        if (
            /^(?:おじ|伯父|叔父|大叔|叔叔)酱$/u.test(stripPunct(cur))
            && /おじちゃん|おじさん|伯父ちゃん|叔父ちゃん/.test(src)
        ) {
            cur = '大叔';
        }
        if (
            /^(?:おば|叔母|伯母|阿姨)酱$/u.test(stripPunct(cur))
            && /おばちゃん|おばさん|叔母ちゃん|伯母ちゃん/.test(src)
        ) {
            cur = '阿姨';
        }
        if (/^姉酱$/u.test(stripPunct(cur)) && /姉ちゃん|お姉ちゃん/.test(src)) cur = '姐姐';
        if (/^(?:兄|兄ちゃん)酱$/u.test(stripPunct(cur)) && /兄ちゃん|お兄ちゃん/.test(src)) {
            cur = '哥哥';
        }
        // Orphan「酱的…」after ちゃん peel dropped kinship
        if (/^酱的/.test(stripPunct(cur)) && /(?:お兄ちゃん|兄ちゃん|お姉さん|お姉ちゃん)/.test(src)) {
            const kin = /お姉/.test(src) ? '姐姐' : '哥哥';
            cur = cur.replace(/^酱的/u, `${kin}的`);
        }
        // Viewing soft「那就」→「那…」on lone じゃあ…
        {
            try {
                const polish = require('./mt-zh-viewing-polish-core');
                if (
                    (stripPunct(cur) === '那就' || stripPunct(cur) === '那么')
                    && polish.isLoneJaaCue?.(src)
                ) {
                    cur = /[…]/.test(src) ? '那…' : '那';
                }
            } catch { /* optional */ }
        }
        // 坊っちゃん leftover as「坊酱 / 坊っ酱」— lexical young master
        if (
            /(?:坊っ?|ぼっ|坊)酱/.test(cur)
            && /(?:お)?(?:坊っ?|ぼっ)ちゃん/.test(src)
        ) {
            cur = cur.replace(/(?:お)?(?:坊っ?|ぼっ|坊)酱/g, '少爷');
        }
        // Leftover hiragana/katakana Name酱/桑 → lexicon / phonetic
        // (みりこ酱 → 美莉子酱 / セブサツキ桑 → 塞布萨兹基桑).
        // Never localize adult act stems (フェラちゃん ≠ 芙艾拉酱).
        {
            const adultStem = /^(?:フェラ|ふぇら|まんこ|マンコ|ちんぽ|チンポ|ちんちん|チンチン|おちん)/u;
            try {
                const jaNames = require('./ja-person-names-core');
                cur = String(cur || '').replace(
                    /([ぁ-んァ-ヴー]{2,12})(酱|桑)/gu,
                    (full, stem, honZh) => {
                        if (adultStem.test(stem) || !src.includes(stem)) return full;
                        const nickCue = new RegExp(`${stem}(?:っ)?ちゃん`).test(src)
                            || new RegExp(`${stem}ちゃ(?:[うっウッー〜～…·.]*)?$`).test(src)
                            || new RegExp(`${stem}(?:さん|くん|君)`).test(src);
                        if (!nickCue) return full;
                        const honor = honZh === '桑'
                            ? 'さん'
                            : (src.includes(`${stem}くん`) || src.includes(`${stem}君`)
                                ? 'くん'
                                : (src.includes(`${stem}さん`) ? 'さん' : 'ちゃん'));
                        const zh = jaNames.formatVocativeSanZh?.(stem, { honorific: honor });
                        return (zh && zh !== full) ? zh : full;
                    },
                );
            } catch { /* optional */ }
        }
        // Bare leftover kana name card (みさと ← みさとさん) → lexicon + honorific
        {
            const bare = stripPunct(cur);
            if (
                /^[ぁ-んァ-ヴー]{2,8}$/u.test(bare)
                && (src.includes(`${bare}さん`) || src.includes(`${bare}ちゃん`) || src.includes(`${bare}くん`))
            ) {
                try {
                    const jaNames = require('./ja-person-names-core');
                    const honor = src.includes(`${bare}ちゃん`)
                        ? 'ちゃん'
                        : (src.includes(`${bare}くん`) ? 'くん' : 'さん');
                    const zh = jaNames.formatVocativeSanZh?.(bare, { honorific: honor });
                    if (zh) cur = zh;
                } catch { /* optional */ }
            }
        }
        // 喂，こっちょ / 母亲大人、お腹 leftovers
        if (/こっちょ/.test(cur) && /こっちょ|こっち/.test(src)) {
            cur = cur.replace(/こっちょ/g, '这边');
        }
        if (/お腹/.test(cur) && /お腹/.test(src)) {
            cur = cur.replace(/お腹/g, '肚子');
        }
        if (/母亲大人\s*腹$/.test(stripPunct(cur)) && /お腹|腹/.test(src)) {
            cur = '母亲大人，肚子';
        }
        if (/りがと/.test(cur) && /りがと|ありがと|ありがとう/.test(src) && /兄/.test(src)) {
            cur = '谢谢哥哥';
        }
        // MT climax invent on travel どこいった → 跑哪儿射了 / 要射了
        if (
            /どこいった|どこ行った|どこにいった|どこに行った/.test(src)
            && !/イッちゃう|イっちゃう|いっちゃう|イキ|イク/.test(src)
            && (/射了|要射/.test(cur) || /跑哪.*射|哪儿射|哪里射/.test(cur))
        ) {
            cur = /んだよ|んだ/.test(src) ? '跑哪儿去了啊' : (/[?？]/.test(src) ? '去哪了？' : '去哪了');
        }
        if (/^我叫([ァ-ヴー]{2,12})$/u.test(stripPunct(cur))) {
            const m = stripPunct(cur).match(/^我叫([ァ-ヴー]{2,12})$/u);
            if (m) {
                try {
                    const jaNames = require('./ja-person-names-core');
                    const zh = jaNames.resolveCanonicalZhPersonName?.(m[1], { allowPhonetic: false });
                    if (zh && zh !== m[1] && !/[ぁ-んァ-ン]/.test(zh)) cur = `我叫${zh}`;
                } catch { /* optional */ }
            }
        }
        if (isBareJaaStubZh(cur, src) && det) cur = det;
        if (isBareJaaStubZh(before, src) && !det) {
            // Prefer spoken short-fill before blanking for retry
            try {
                const spoken = require('./mt-spoken-short-fill-zh-core');
                const hit = spoken.fillSpokenShortJaZh?.(src);
                if (hit && stripPunct(hit) !== '那就' && stripPunct(hit) !== '那么') {
                    cur = hit;
                } else {
                    cur = '…';
                }
            } catch {
                cur = '…';
            }
        }

        if (cur === before) return { text: cur, changed: false };
        return { text: cur, changed: true, flag: 'half_translate' };
    }

    /**
     * 先が/手先が/手足が冷えて… — tip/extremity cooled (not half「手脚都的呢」).
     * @param {string} sourceText
     * @returns {string|null}
     */
    function glossSakiHieteCueZh(sourceText) {
        const src = String(sourceText || '').trim();
        if (!src || !/冷えて/.test(src)) return null;
        const soft = /ね/.test(src);
        if (/手先が冷えて/.test(src) && textLen(src) <= 16) {
            return '手都凉了';
        }
        if (/手足が冷えて/.test(src) && textLen(src) <= 16) {
            return '手脚都凉了';
        }
        if (/先(?:っぽ)?が冷えて/.test(src) && textLen(src) <= 16) {
            return soft ? '都凉了呢' : '都凉了';
        }
        if (/^冷えて(?:い)?(?:ます|る)(?:ね|よ|な)?[。．.!！?？…\s]*$/u.test(src) && textLen(src) <= 10) {
            return soft ? '凉了呢' : '凉了';
        }
        return null;
    }

    /**
     * Broken「…都的呢」— Hy-MT dropped the adjective between 都 and 的.
     * @param {string} zh
     * @returns {boolean}
     */
    function looksLikeBrokenDouDeZh(zh) {
        const bare = stripPunct(zh);
        return /都的(?:呢|啊|呀|吧|哦|喔)?$/u.test(bare);
    }

    /**
     * Stock「那就」misattach: true when ZH is bare 那就 but JA has a real predicate.
     * @param {string} zh
     * @param {string} sourceText
     * @returns {boolean}
     */
    function looksLikeJaaStubMisattach(zh, sourceText) {
        return isBareJaaStubZh(zh, sourceText);
    }

    /**
     * 好舒服 stock on longer 気持ち…だめ / だって… lines.
     * @param {string} zh
     * @param {string} sourceText
     * @returns {boolean}
     */
    function looksLikeKimochiUnderfill(zh, sourceText) {
        const bare = stripPunct(zh);
        const src = String(sourceText || '');
        if (bare !== '好舒服' && bare !== '好厉害' && bare !== '不行') return false;
        if (/触っちゃダメ|触っちゃだめ/.test(src) && bare === '不行') return true;
        if (!/気持ち|きもち|気持/.test(src)) return false;
        if (textLen(src) < 8) return false;
        // Require extra predicate beyond bare 気持ちいい — do not blank plain feel-good glosses
        return /だめ|ダメ|だって|から|顔|でしょ|ですか|すぎ|痛くない|やめる|わかるけど|お尻|オイル|さらに|その|ここ|ぞ|でしょう|なれる|してもら/.test(src);
    }

    return {
        isBareJaaStubZh,
        jaAfterJaDiscourse,
        glossJaaAfterBody,
        resolveJaaAfterPredicateZh,
        fillJaDiscoursePredicateZh,
        repairHalfTranslatedZh,
        glossSakiHieteCueZh,
        looksLikeBrokenDouDeZh,
        looksLikeJaaStubMisattach,
        looksLikeKimochiUnderfill,
    };
}));
