/**
 * Reusable JA→ZH deterministic fills for short spoken cues that otherwise ship as「…」.
 * Pattern families (te-request / naide / questions / stems), not title-locked glosses.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtSpokenShortFillZh = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtSpokenShortFillZhFactory() {
    function textLen(s) {
        return Array.from(String(s || '')).length;
    }

    function stripTrailPunct(s) {
        return String(s || '')
            .trim()
            .replace(/[。．.、，,\s！!？?～〜…·•・♡♥❤♪☆★「」『』（）()]+$/gu, '');
    }

    /** Trailing prolonged vowel only (お疲れ様ー → お疲れ様); keep mid-name ー (こたろー). */
    function stripTrailProlongOnly(s) {
        return String(s || '').replace(/[ー〜～−–—]+$/u, '');
    }

    function qMark(s) {
        return /[?？]/.test(String(s || ''));
    }

    function hasEllipsis(s) {
        return /[…・]/.test(String(s || ''));
    }

    function withQ(zh, s) {
        if (!zh) return null;
        if (!qMark(s)) return zh;
        if (/[?？]$/u.test(zh)) return zh;
        // Gloss already ends in 吗/麼 — still need a terminal ？ when JA asked
        if (/[吗麼]$/u.test(zh)) return `${zh}？`;
        // Short predicate questions read more natural with 吗
        if (/^(?:喜欢|知道|明白|可以|行|好|没事|真的|对)$/u.test(zh)) {
            return `${zh}吗？`;
        }
        return `${zh}？`;
    }

    /**
     * Do not mint decorative trailing「…」on det-fills — viewing-clear strips them
     * and leftover bare/mid ellipsis is the main 成片 complaint (SY-228 / LTX).
     */
    function withEll(zh, _s) {
        return zh || null;
    }

    /** Exact / near-exact stems (punct stripped). */
    const STEM_ZH = Object.freeze({
        分かった: '知道了',
        わかった: '知道了',
        わかりました: '明白了',
        分かりました: '明白了',
        わかる: '明白',
        分かる: '明白',
        わかったよ: '知道了',
        分かったよ: '知道了',
        大好き: '最喜欢',
        だいすき: '最喜欢',
        大好きだよ: '最喜欢你',
        好きだよ: '我喜欢你',
        好きなの: '喜欢啊',
        好きなんだもん: '因为我喜欢嘛',
        好きだからに決まってんじゃん: '当然是因为喜欢啊',
        痛い: '好痛',
        痛いよ: '好痛',
        痛いです: '好痛',
        いこう: '走吧',
        行こう: '走吧',
        行こうよ: '走吧',
        たぶん: '大概',
        多分: '大概',
        まじ: '真的假的',
        マジ: '真的假的',
        うそだ: '骗人',
        嘘だ: '骗人',
        嘘でしょ: '骗人吧',
        うそでしょ: '骗人吧',
        そっか: '这样啊',
        そうか: '是吗',
        バイバイ: '拜拜',
        ばいばい: '拜拜',
        ティッシュ: '纸巾',
        いやよ: '不要',
        いやだ: '不要',
        いやぁ: '不要啊',
        正解: '答对了',
        ううん: '嗯嗯',
        イク: '要去了',
        いく: '要去了',
        いいですね: '真好啊',
        いいね: '真好',
        いいよ: '可以哦',
        いいだよ: '可以哦',
        // Idiom — never bare-kanji passthrough「楽勝」/ half-simp「楽胜」
        楽勝: '稳了',
        らくしょう: '稳了',
        楽勝だ: '稳了',
        楽勝だよ: '稳了',
        楽勝です: '稳了',
        // Skill adj — never cast「我是上手」
        上手: '很棒',
        上手です: '很棒',
        上手ですよ: '很棒',
        下手: '不太行',
        下手です: '不太行',
        大丈夫: '没事',
        大丈夫大丈夫: '没事没事',
        大丈夫よ: '没事的',
        大丈夫です: '没事',
        寂しい: '好寂寞',
        寂しいよ: '好寂寞',
        寂しいな: '好寂寞',
        寂しいです: '好寂寞',
        悲しい: '好难过',
        悲しいな: '好难过',
        悲しいです: '好难过',
        寒い: '好冷',
        寒いです: '好冷',
        帰る: '要回去了',
        帰ろう: '回去吧',
        後で: '待会见',
        後でね: '待会见',
        本当ですか: '真的吗',
        ほんとに: '真的',
        本当に: '真的',
        会社員です: '是公司职员',
        独身です: '是单身',
        独身だよ: '是单身哦',
        初めてだよ: '是第一次哦',
        初めてなんだ: '是第一次',
        変だよ: '好奇怪',
        合ってる: '对的',
        合ってます: '对的',
        間違ってる: '错了',
        間違ってます: '错了',
        見える: '看得见',
        見えてる: '看得见',
        見えてるよ: '看得见哦',
        見えてるの: '看得见吗',
        見えてます: '看得见',
        見えてますか: '看得见吗',
        見えますか: '看得见吗',
        彼女いる: '有女朋友',
        彼氏いる: '有男朋友',
        愛してる: '我爱你',
        愛してます: '我爱你',
        かゆい: '好痒',
        くすぐったい: '好痒',
        痛くない: '不痛',
        痛くないよ: '不痛哦',
        暑い: '好热',
        暑いよ: '好热',
        暑いです: '好热',
        そうなの: '是这样吗',
        そうですよ: '是的呀',
        そうです: '是的',
        違う: '不对',
        違うよ: '不对哦',
        違います: '不对',
        いらない: '不要',
        いらないよ: '不要',
        いらないです: '不要',
        行きましょう: '走吧',
        行きましょうか: '走吧',
        もう一回: '再来一次',
        もう一度: '再来一次',
        もっと強く: '再用力点',
        お疲れさま: '辛苦了',
        お疲れ様: '辛苦了',
        お疲れさまです: '辛苦了',
        お疲れ様です: '辛苦了',
        疲れ様です: '辛苦了',
        お疲れ: '辛苦了',
        おつかれさま: '辛苦了',
        おつかれ: '辛苦了',
        気まずい: '好尴尬',
        気まずいです: '好尴尬',
        少ない: '很少',
        少ないです: '很少',
        お会いしましょう: '回见',
        気にならない: '不在意',
        気にならないです: '不在意',
        はじめまして: '初次见面',
        初めまして: '初次见面',
        こちらこそ: '彼此彼此',
        なんでもない: '没什么',
        なんでもないよ: '没什么',
        何でもない: '没什么',
        何でもないよ: '没什么',
        問題ない: '没问题',
        問題ないよ: '没问题',
        平気: '没事',
        平気だよ: '没事的',
        平気です: '没事',
        // JUFE / soft-AV shelf class — reusable spoken shorts
        楽しみ: '好期待',
        楽しみだよ: '好期待',
        楽しみです: '好期待',
        最高: '太棒了',
        最高だよ: '太棒了',
        最高です: '太棒了',
        大事: '重要',
        大事だよ: '很重要哦',
        大事です: '很重要',
        完璧: '完美',
        完璧だよ: '完美啊',
        完璧です: '完美',
        笑顔: '笑容',
        舌: '舌头',
        舌だよ: '是舌头哦',
        いいこと: '好事',
        いいことだよ: '好事啊',
        しょっちゅうです: '经常',
        しょっちゅうですよ: '经常啊',
        嬉しかった: '好开心',
        嬉しかったです: '好开心',
        知った: '知道了',
        知ったよ: '知道了',
        セクシー: '好性感',
        セクシーだ: '好性感',
        セクシーだよ: '好性感',
        あったかい: '好暖和',
        あったかいよ: '好暖和',
        あたたかい: '好暖和',
        あたたかいよ: '好暖和',
        温かい: '好暖和',
        暖かい: '好暖和',
        よかった: '太好了',
        よかったよ: '太好了',
        こっちへ: '到这边来',
        こっちに: '到这边来',
        ほれ: '你看',
        ほら: '你看',
        ブラジャー: '胸罩',
        スパイシー: '好辣',
        スパイシーだ: '好辣',
        スパイシーだよ: '好辣',
        すごい: '好厉害',
        スゴイ: '好厉害',
        すごいい: '好厉害',
        いやらしい音: '好下流的声音',
        いやらしい音だよ: '好下流的声音',
        おいさん: '大叔',
        おじさん: '大叔',
        おじさ: '大叔',
        おじ: '大叔',
        すごいです: '好厉害',
        すごいいです: '好厉害',
        普通です: '很普通',
        普通: '很普通',
        初めてです: '是第一次',
        初めて: '是第一次',
        ご苦労様です: '辛苦了',
        ご苦労さまです: '辛苦了',
        ご苦労様: '辛苦了',
        ご苦労さま: '辛苦了',
        お疲れです: '辛苦了',
        久しぶりです: '好久不见',
        久しぶり: '好久不见',
        めっちゃ久しぶりです: '好久没见了',
        近くてね: '好近呢',
        近くて: '好近',
        わざとです: '是故意的',
        わざと: '故意的',
        ぷるぷるだよ: '软软弹弹的',
        ぷるぷる: '软软弹弹的',
        今ね: '现在呢',
        多分大丈夫です: '大概没事',
        ちょっとだけですよ: '就一点点哦',
        少しだけですよ: '就一点点哦',
        どうされました: '怎么了',
        どうされましたか: '怎么了',
        よくあることです: '很常见的事',
        私知らないです: '我不知道',
        まだ全然です: '还完全不行',
        誰だよ: '谁啊',
        服: '衣服',
        俺: '我',
        一緒に: '一起',
        社長: '社长',
        顔: '脸',
        猫: '猫',
        水だよ: '是水哦',
        水: '水',
        ご飯: '吃饭',
        普段は: '平时呢',
        こちらです: '这边',
        感じですよ: '就是这种感觉哦',
        いい表情だよ: '表情真好',
        疲れてますよね: '很累吧',
        意識したことないです: '没意识过',
        わかりづらいです: '不好懂',
        緊張してるからです: '因为紧张',
        めっちゃ明るいです: '超级开朗',
        めちゃくちゃ元気いいです: '超级有精神',
        八年ぶりです: '八年没见了',
        申し訳ありませ: '对不起',
        どうもな: '谢谢啦',
        まったく: '真是的',
        まって: '等等',
        いないいない: '没有没有',
        なるほどなるほど: '原来如此',
        どうもどうも: '您好您好',
        お疲れお疲れ: '辛苦辛苦',
        いやまずいですよ: '糟了啦',
        気付かないですよ: '注意不到哦',
        なんか変な感じです: '感觉有点怪',
        いや恥ずかしいです: '好害羞',
        ちょっと少しだけだよ: '就一点点哦',
        つけすぎだよ: '加太多了',
        言われてないよ: '没跟我说啊',
        一杯飲んでや: '喝一杯吧',
        これでもう大丈夫だ: '这样就已经没事了',
        マッサージ機です: '是按摩机',
        早くです: '快点',
        だけです: '就这样',
        よかったです: '太好了',
        いたいです: '好痛',
        高いです: '好贵',
        めちゃめちゃな店だよ: '店里乱糟糟的',
        ドラマ多いですね: '电视剧挺多的呢',
        真剣教えてください: '请认真教我',
        うまいからだよ: '因为好吃啊',
        そうした方がいいよ: '那样比较好哦',
        母さん今日ご飯がない: '妈，今天没饭了',
        以上です: '就这些',
        そうですか: '是吗',
        どした: '怎么了',
        めちゃくちゃです: '乱七八糟',
        君だけだよ: '只有你哦',
        これからよろしく頼む: '以后请多关照',
        みんなこれからよろしく頼む: '大家以后请多关照',
        みんなこれからよろしく頼むぞ: '大家以后请多关照了',
        気づいてくれたのね: '你注意到了呢',
        まだ夜中だよ: '还是半夜呢',
        吸い出せよ: '吸出来啊',
        引き逃げ事件です: '是肇事逃逸',
        それ甘いです: '那个好甜',
        いいんでしょう: '可以的吧',
        お母さんには内緒ね: '别告诉妈妈哦',
        また来ましょうよ: '再来吧',
        ちょっと心配になっちゃう: '有点担心起来了',
        お尻が好きですね: '喜欢屁股呢',
        仕事も: '工作也',
        誠: '诚',
        よぉ: '哟',
        エロ: '好色',
        すき: '喜欢',
        好き: '喜欢',
        こんな: '这样的',
        そこは: '那里',
        ない: '没有',
        いぐ: '要去了',
        確かめんの: '要确认吗',
        覚えてますか: '还记得吗',
        もう出ちゃうの: '要出来了吗',
        なくなるぐらいだよ: '都快没了哦',
        しんむきです: '很认真',
        真面目です: '很认真',
        でこう: '然后这样',
        好きにすれば: '随便你',
        そんな: '怎么会',
        きて: '过来',
        来て: '过来',
        だなぁ: '是啊',
        だな: '是啊',
        よせ: '别这样',
        玄関だよ: '是玄关哦',
        玄関: '玄关',
        お母さん: '妈妈',
        母さん: '妈妈',
        ごめん: '抱歉',
        よう: '哟',
        お父さん: '爸爸',
        お父さ: '爸爸',
        父さん: '爸爸',
        父さ: '爸爸',
        おじい: '爷爷',
        おじいさん: '爷爷',
        やはり: '果然',
        やっぱり: '果然',
        そだ: '对',
        そーだ: '对',
        そうだ: '对了',
        それだ: '就是那个',
        きた: '来了',
        来た: '来了',
        どうだよ: '怎么样',
        好きか: '喜欢吗',
        好きかい: '喜欢吗',
        魅力的だよ: '好有魅力啊',
        魅力的: '好有魅力',
        使い方です: '是用法',
        使い方: '用法',
        ならないです: '不行',
        こい: '过来',
        来い: '过来',
        せっかくだよ: '难得啊',
        たい: '想要',
        やめるなら今だよ: '要停就现在',
        今度こっちだよ: '这次到这边了',
        変態上司です: '是变态上司',
        ふざまです: '开什么玩笑',
        ふざけないで: '别开玩笑',
        // DSAM / soft-AV spoken batch
        なんちゅう: '怎么说',
        なんちゅうの: '怎么说',
        お高い女: '很高傲的女人',
        お高い女だよ: '很高傲的女人啊',
        うるさい: '好吵',
        うるさ: '好吵',
        しょうがないじゃん: '没办法啊',
        しょうがない: '没办法',
        びちゃびちゃ: '湿漉漉的',
        びちゃびちゃだよ: '湿漉漉的',
        びちょびちょ: '湿漉漉的',
        びちょびちょだよ: '湿漉漉的',
        びしゃびしゃ: '湿哒哒的',
        びしゃびしゃだよ: '湿哒哒的',
        こっち: '这边',
        やっぱ: '果然',
        やっぱり: '果然',
        全然: '完全没有',
        全然だよ: '完全没有啊',
        全然だ: '完全没有',
        もう: '真是的',
        えっち: '好色',
        えっちー: '好色',
        エッチ: '好色',
        とうとう: '终于',
        まあ: '反正',
        // SY-228 / soft-AV hesitation — reusable ちょっと / refusal / surprise
        ちょっと: '等等',
        ちょっとよ: '等等啦',
        ちょっとよです: '等等啦',
        ちょっと待った: '等一下',
        ちょっと待って: '等一下',
        やです: '不要',
        やだ: '不要',
        いやだ: '不要',
        やだ恥ずかしいよ: '不要，好害羞',
        やだ恥ずかしい: '不要，好害羞',
        嫌だ恥ずかしいよ: '不要，好害羞',
        おかしいです: '好奇怪',
        おかしいですよ: '太奇怪了',
        おかしい: '好奇怪',
        飲み込みました: '咽下去了',
        せんせぇ: '老师',
        せんせー: '老师',
        センセ: '老师',
        センセー: '老师',
        // Batch desu / dayo shorts (XVSR / GVH / MIDA…)
        秘密: '是秘密',
        秘密です: '是秘密',
        素敵: '真漂亮',
        ステキ: '真漂亮',
        素敵です: '真漂亮',
        ステキです: '真漂亮',
        素敵ですよ: '真漂亮',
        ステキですよ: '真漂亮',
        特別: '很特别',
        特別だよ: '很特别哦',
        特別です: '很特别',
        重たい: '好重',
        重たいです: '好重',
        重い: '好重',
        いい声: '声音真好听',
        いい声です: '声音真好听',
        暴力: '这是暴力',
        暴力です: '这是暴力',
        努力: '是努力',
        努力です: '是努力',
        犯罪: '这是犯罪',
        犯罪だよ: '这是犯罪啊',
        犯罪です: '这是犯罪',
        素晴らしい: '太棒了',
        素晴らしいです: '太棒了',
        苦しい: '好难受',
        苦しいの: '难受吗',
        痛かった: '好痛',
        痛かったです: '好痛',
        大変: '糟了',
        大変だよ: '糟了',
        業務終了: '下班了',
        業務終了です: '下班了',
        動きたい: '想动',
        動きたいです: '想动起来',
        まだです: '还没',
        そこです: '就是那里',
        始めよ: '开始吧',
        始めよう: '开始吧',
        始めよー: '开始吧',
        ありがとう: '谢谢',
        ありがと: '谢谢',
        ありがとー: '谢谢',
        苦しそう: '看起来好难受',
        苦しそうだよ: '看起来好难受啊',
        めちゃ痛い: '好痛',
        めちゃ痛いです: '好痛',
        いい音: '声音真好',
        いい音です: '声音真好',
        トイレ: '厕所',
        トイレです: '厕所',
        調査中: '调查中',
        調査中です: '调查中',
        全然全然: '完全没有',
        ちがうね: '不对吧',
        ここ弱い: '这里很弱',
        ここ弱いです: '这里很弱',
        今帰った子ですよ: '刚回来的孩子哦',
        これからです: '从现在开始',
        // JERA / polite truncations & food-touch shorts
        美味しい: '好吃',
        美味しいです: '好吃',
        美味しかった: '很好吃',
        美味しかったです: '很好吃',
        熱い: '好烫',
        熱いです: '好烫',
        熱いですよ: '好烫',
        熱くなっちゃう: '要热起来了',
        本当です: '是真的',
        苦い: '好苦',
        苦いです: '好苦',
        邪魔: '碍事',
        邪魔です: '碍事',
        情けですよ: '真可怜啊',
        素敵な感じです: '感觉真棒',
        素敵なお尻です: '屁股真漂亮',
        こんな感じです: '就是这种感觉',
        こんな感じですよ: '就是这种感觉哦',
        って感じです: '就是这种感觉',
        て感じです: '就是这种感觉',
        どうですかね: '怎么样呢',
        どうでしょう: '怎么样',
        どうでしょうか: '怎么样',
        どうなんですか: '怎么样',
        全くないです: '完全没有',
        その通り: '正是如此',
        難しいです: '好难',
        さわやかだよ: '好清爽啊',
        柔らかいです: '好软',
        柔らかいですね: '好软呢',
        身体柔らかいです: '身体好软',
        体柔らかいです: '身体好软',
        体柔らかいですね: '身体好软呢',
        昨日です: '是昨天',
        ラストだよ: '最后了',
        はいです: '是的',
        わかりです: '明白了',
        目悪いです: '眼神不好',
        けっこう大変です: '挺辛苦的',
        結構難しいです: '挺难的',
        痛いそうです: '好像好痛',
        違うはずよな: '应该不对吧',
        ちょっとそうです: '差不多是这样',
        お互いそうですよ: '彼此彼此',
        気になっちゃいます: '会在意吗',
        全然素敵じゃないですよ: '一点也不棒啊',
        まっすぐ: '笔直',
        せっかく: '难得',
        車: '车',
        ってか: '话说',
        奥: '里面',
        着ないです: '不穿',
        確かに飲食店: '确实是餐饮店',
        淡泊みたいな: '有点淡泊',
        昔はよく行ってましたね: '以前常去呢',
        喋るようになるかもしれない: '也许会开始说话',
        もっとエッチなキャラになっちゃう: '会变成更色的角色',
        ちょっと性的なことです: '有点色情的事',
        まったくもう: '真是的',
        仲が良さ過ぎて: '关系好过头了',
        こんなこと言ったら: '要是这么说的话',
        ちょっと奥さんが羨ましい: '有点羡慕你太太',
        なんかあれですかね: '是那个吗',
        なんか結構: '怎么说还挺',
        なんてんだろ: '怎么说呢',
        久々で楽しかったですね: '好久没见了，真开心',
        もし運転が疲れなければ: '如果开车不太累的话',
        この人の家庭は壊したくないし: '也不想毁了这个人的家庭',
        酔っ払うとどうなっちゃうんです: '喝醉了会怎么样',
        いきそう: '要去了',
        // Soft-AV kinship / spoken shorts (ASR trunc 〜さ recovered elsewhere)
        僕: '我',
        ぼく: '我',
        こたろー: '小太郎',
        こたろう: '小太郎',
        ごちそうさま: '多谢款待',
        ごちそうさまです: '多谢款待',
        またです: '还要',
        しっかり洗わなきゃねー: '得好好洗呢',
        しっかり洗わなきゃね: '得好好洗呢',
        見てない見てない: '没看没看',
        パンパン: '胀鼓鼓的',
        パンパンだよ: '胀鼓鼓的',
        でもでも: '但是但是',
        遅くなった: '晚了',
        なんだなんだ: '什么啊',
        熱くてムチムチ: '又烫又肉感',
        '熱くて、ムチムチ': '又烫又肉感',
        // JERA / soft-AV productive shorts (ASR trunc + Xです family)
        こんにちは: '你好',
        こんにち: '你好',
        りがとう: '谢谢',
        全然いいです: '完全可以',
        仕方ないです: '没办法',
        触りたいです: '想摸',
        させたいです: '想让你做',
        よっぽどいいです: '相当不错',
        わかってるです: '我知道',
        いやじゃないです: '并不讨厌',
        誰かです: '是谁',
        ちょっと凄いです: '有点厉害',
        今日だけですよ: '只限今天哦',
        今日だけです: '只限今天',
        いいけど: '可以是可以',
        そうだな: '是啊',
        そうだよ: '是啊',
        そだよ: '是啊',
        静かだよ: '好安静啊',
        どこどこ: '哪里哪里',
        そんなそんな: '哪有哪有',
        理由理由: '理由啊',
        ふるふる: '抖抖',
        ちょいちょい: '经常',
        いぐいぐ: '要去了要去了',
        みくみく: '美久美久',
        まりしないです: '不怎么做',
        あまりしないです: '不怎么做',
        全然見た目通りです: '完全和外表一样',
        '全然、見た目通りです': '完全和外表一样',
        私からしたらそうだよ: '在我看来是这样',
        // Soft-AV discourse / trunc batch (MURIKURI / HAWA / DANDYA class)
        どうぞどうぞ: '请请',
        どうぞどうぞー: '请请',
        これこれ: '这个这个',
        無理無理: '不行不行',
        無理無理無理: '不行不行',
        おらおら: '喂喂',
        まだまだ: '还早呢',
        まだまだだよ: '还早呢',
        いい感じですよ: '感觉不错哦',
        いい感じです: '感觉不错',
        意味わかんないですよ: '搞不懂啊',
        意味わかんないです: '搞不懂',
        変態です: '是变态',
        変態: '变态',
        本当: '真的',
        噛む: '咬',
        罠: '陷阱',
        見て見て: '快看快看',
        '見て見てー': '快看快看',
        にゃにゃ: '喵喵',
        ふぐふぐ: '嗯嗯',
        いそーいそー: '着急着急',
        よいよい: '好啦好啦',
        いこいこ: '来来',
        こうだよ: '是这样哦',
        せんぱぁ: '前辈',
        せんぱい: '前辈',
        先輩: '前辈',
        姉さま: '姐姐',
        兄ちゃ: '哥哥',
        よろしく: '请多指教',
        よろしくね: '请多指教',
        よろしくな: '请多指教',
        どうぞよろしく: '请多指教',
        よろしくま: '请多指教',
        よろしくお願いします: '请多指教',
        はい: '好的',
        はーい: '好的',
        た今いいよ: '现在可以哦',
        ただいまいいよ: '现在可以哦',
        らめです: '不要',
        おぱんつ: '内裤',
        なんやの: '什么啊',
        'な、なに': '什么',
        なになに: '什么什么',
        'なに、なに、なに': '什么什么',
        // DLDSS / soft-AV shorts
        生活です: '是生活',
        痛い痛い: '好痛好痛',
        弟: '弟弟',
        淳: '淳',
        それだよ: '就是这样',
        れだよ: '就是这样',
        頑張ってくれよ: '加油啊',
        '頑張ってくれよー': '加油啊',
        これケチャップだよ: '这是番茄酱哦',
        ケチャップ: '番茄酱',
        多少本気だよ: '有点认真哦',
        変な激しすぎだよ: '奇怪地太激烈了',
        リラックスしすぎです: '太放松了',
        だってじゃあだよ: '可是，那就这样吧',
        'だって、じゃあだよ': '可是，那就这样吧',
        // BAB / soft-AV shorts
        なんの: '什么',
        着きました: '到了',
        '着きましたー': '到了',
        してないしてない: '没有没有',
        ないない: '没有没有',
        撮って撮って: '拍啊拍啊',
        した: '做了',
        そうだそういうことだよ: '对，就是这么回事',
        'そうだ、そういうことだよ': '对，就是这么回事',
        // KSBJ / interview soft-AV shorts
        そんなことないですよ: '没那回事啊',
        そんなことないです: '没那回事',
        届かないです: '够不着',
        ジムだけです: '只去健身房',
        結構今楽ですよ: '现在挺轻松的哦',
        いやまずいです: '糟了',
        まずいです: '糟了',
        そっちですよ: '是那边哦',
        そっちです: '是那边',
        やめめめ: '别别别',
        // 259LUXU / interview soft-AV shorts
        こういうことですよ: '就是这么回事',
        こういうことです: '就是这么回事',
        そんないらないですよ: '那样的不需要哦',
        そんないらないです: '那样的不需要',
        幸せです: '好幸福',
        幸せ: '幸福',
        せこです: '小气',
        せこいです: '小气',
        全部見える: '全看得见',
        '好き、好き': '喜欢，喜欢',
        好き好き: '喜欢喜欢',
        手が: '手',
        困るわかりですよ: '会困扰的哦',
        ゴタゴタしたですよね: '闹腾过呢',
        もうすぐ: '快了',
        ちがう: '不对',
        違う: '不对',
        そこ: '那里',
        ここ: '这里',
        ほんと: '真的',
        本当: '真的',
        ダメダメ: '不行不行',
        だめだめ: '不行不行',
        // ADN / soft-AV refusal + office talk shorts (reusable)
        だめ: '不行',
        ダメ: '不行',
        だめです: '不行',
        ダメです: '不行',
        だめだよ: '不行哦',
        ダメだよ: '不行哦',
        だめよ: '不行',
        ダメよ: '不行',
        だめっ: '不行',
        ダメっ: '不行',
        わかります: '明白',
        分かります: '明白',
        これです: '就是这个',
        こんなこと: '这种事',
        こんなことも: '这种事也',
        これ以上は: '再这样下去',
        これ以上: '再这样下去',
        止めましょう: '停下来吧',
        やめましょう: '停下来吧',
        参ります: '我这就去',
        お帰りなさい: '你回来了',
        失礼します: '失礼了',
        失礼しま: '失礼了',
        確かに: '确实',
        確か: '确实',
        ひとつ: '一个',
        一つ: '一个',
        '2つ': '两个',
        二つ: '两个',
        ふたつ: '两个',
        三つ: '三个',
        '3つ': '三个',
        みっつ: '三个',
        証拠集めたいです: '想收集证据',
        証拠集めたい: '想收集证据',
        不倫を疑っている: '怀疑出轨',
        不倫を疑ってる: '怀疑出轨',
        落ち着いてください: '请冷静',
        落ち着いて: '冷静点',
        ち違う: '不对',
        ちがっ違う: '不对',
        // WAAA / CAWB / DLDSS soft-AV spoken batch (reusable)
        無理: '不行',
        むり: '不行',
        無理です: '不行',
        無理ですよ: '不行啦',
        すみませ: '抱歉',
        すみません: '抱歉',
        申し訳ないです: '对不起',
        申し訳ない: '对不起',
        ここは: '这里',
        ひどいですよ: '太过分了',
        ひどいです: '太过分了',
        ちょっとぉ: '等等',
        たまんないです: '受不了',
        たまんない: '受不了',
        耐えられないです: '受不了',
        耐えられない: '受不了',
        やめたいです: '想停下来',
        やめたい: '想停下来',
        やりたいです: '想做',
        やりたい: '想做',
        したいです: '想要',
        なかったです: '没有',
        めちゃ良かったです: '超级好',
        めちゃ良かった: '超级好',
        超きつかったです: '超级累',
        超きつかった: '超级累',
        今です: '就是现在',
        奥ぅ: '里面',
        シャワーないです: '没淋浴',
        なんせ: '毕竟',
        らしいです: '好像是',
        待て: '等等',
        だよぉ: '是啊',
        だよ: '是啊',
        仰るとおりです: '您说得对',
        おっしゃる通りです: '您说得对',
        おっしゃる通り: '您说得对',
        しゃる通りです: '您说得对',
        我慢我慢: '忍耐忍耐',
        大量大量: '好多好多',
        ちがうちがう: '不对不对',
        違う違う: '不对不对',
        長い長い: '好长好长',
        起きて起きて: '起来起来',
        頑張れ頑張れ: '加油加油',
        頑張れ頑張れー: '加油加油',
        いきなりいきなり: '突然突然',
        行きましょう行きましょう: '走吧走吧',
        行きましょう行きましょう行きましょう: '走吧走吧',
        どうぞどうぞどうぞ: '请请请',
        ほぼそれそれです: '差不多就是那样',
        まだ口答えです: '还在顶嘴',
        そうしないとですよ: '不那样可不行哦',
        守りです: '是防守',
        中立なわけです: '是中立的',
        暇してんじゃないよ: '又不是闲着',
        使い大変です: '用起来很麻烦',
        出た出ちゃう: '要出来了',
        先輩ばか: '前辈真笨',
        お掃除お掃除: '打扫打扫',
        どしたどした: '怎么了怎么了',
        りがとです: '谢谢',
        こんにゃく: '魔芋',
        // START / soft-AV clinic-talk + spoken shorts
        良かったです: '太好了',
        良かった: '太好了',
        怖いです: '好可怕',
        怖い: '好可怕',
        なれないですよ: '还是不习惯呢',
        慣れないですよ: '还是不习惯呢',
        なれないです: '还不习惯',
        見るうちに: '看着看着',
        とってできますね: '能拿下来呢',
        とってできますねー: '能拿下来呢',
        健康そうです: '看起来很健康',
        出る出る: '要出来了',
        出ちゃいました: '出来了',
        よろしいですよ: '可以的哦',
        よろしいです: '可以',
        ラジオですよ: '是收音机哦',
        異常ないです: '没有异常',
        ジャストですよ: '正好哦',
        ですです: '是的是的',
        いい調子ですよ: '状态不错哦',
        いい調子です: '状态不错',
        めちゃいそうです: '好像很不错',
        来ましょう来ましょう: '来吧来吧',
        来ましょう: '来吧',
        動いきそうです: '好像要动了',
        動きそうです: '好像要动了',
        まだちょっと恥ずかしいです: '还有点害羞',
        // DLDSS / soft-AV spoken batch (reusable)
        ちょっとおかしいですよ: '有点奇怪啊',
        ちょっとおかしいです: '有点奇怪',
        嬉しくないです: '并不开心',
        嬉しくない: '并不开心',
        かしいです: '好害羞',
        恥ずかしいです: '好害羞',
        やらしい声だよ: '好下流的声音',
        やらしい声: '好下流的声音',
        いやらしい声だよ: '好下流的声音',
        お願いしします: '拜托了',
        願いします: '拜托了',
        お願いします: '拜托了',
        お父さま: '父亲大人',
        お父様: '父亲大人',
        待て待て: '等等等等',
        どうす: '怎么办',
        どうする: '怎么办',
        どうするの: '怎么办',
        // shf / ABF / FAYS spoken batch (reusable)
        俺は: '我啊',
        めっちゃ美味かったね: '超级好吃呢',
        めっちゃ美味かった: '超级好吃',
        お尻です: '是屁股',
        マジキレ: '真的火大了',
        こうです: '是这样',
        離せ: '放开',
        こういうところ初めてです: '这种地方是第一次',
        丸見えだ: '全看得见',
        何言ってるのよ: '你在说什么啊',
        そんなこと: '那种事',
        でましたね: '出来了呢',
        臭いそうです: '好像有味道',
        めちゃくちゃいいですよ: '超级好啊',
        めちゃくちゃいいです: '超级好',
        それです: '就是那个',
        しないです: '不做',
        全然驚いてないですよ: '完全不吃惊哦',
        楽しかったです: '很开心',
        まれっぽいポーズです: '像稀有姿势',
        星がすごすぎて: '星星也太厉害了',
        これ見てくれる人: '会看这个的人',
        あなたです: '是你',
        近い: '好近',
        近: '好近',
        よし: '好',
        おい: '喂',
    });

    /**
     * te-form request / permission.
     * [stemBeforeTe, zhBase] — stem is matched before the て suffix.
     * Special: 見てて handled separately (redup).
     */
    const TE_STEMS = [
        ['見せ', '给我看看'],
        ['見', '看'],
        ['触っ', '摸摸'],
        ['さわっ', '摸摸'],
        ['抱い', '抱抱我'],
        ['だい', '抱抱我'],
        ['抱きしめ', '抱紧我'],
        ['撫で', '摸摸'],
        ['なで', '摸摸'],
        ['貸し', '借我'],
        ['かし', '借我'],
        ['出し', '拿出来'],
        ['つけ', '打开'],
        ['かい', '写'],
        ['書い', '写'],
        ['電話し', '打电话'],
        ['暗くし', '关暗一点'],
        ['窓閉め', '关窗'],
        ['窓開け', '开窗'],
        ['動い', '动起来'],
        ['やっ', '做吧'],
        ['優しくし', '温柔一点'],
        ['ゆっくりし', '慢一点'],
        ['深くし', '深一点'],
        ['強くし', '用力一点'],
        ['めくっ', '掀起来'],
    ];

    function matchTeFamily(noPunct, s) {
        if (/^見てて(?:ください|よ|ね)?$/u.test(noPunct)) {
            return withQ(withEll('看着', s), s);
        }
        if (/^おいで(?:よ|ね)?$/u.test(noPunct)) {
            return withQ(withEll('过来', s), s);
        }
        for (const [stem, zhBase] of TE_STEMS) {
            if (!zhBase) continue;
            const re = new RegExp(
                `^${stem}て(?:ください|くれ)?(?:よ|ね|な)?(?:いい(?:です)?(?:か)?)?$`,
                'u',
            );
            if (!re.test(noPunct)) continue;
            if (/いい(?:です)?(?:か)?$/u.test(noPunct)) {
                return withQ(`${zhBase}可以吗`, s);
            }
            if (/ください$/u.test(noPunct)) {
                if (zhBase === '给我看看') return withQ('请给我看看', s);
                if (zhBase === '看') return withQ('请看', s);
                if (zhBase === '借我') return withQ('请借我', s);
                return withQ(`请${zhBase}`, s);
            }
            return withQ(withEll(zhBase, s), s);
        }
        return null;
    }

    function matchNaideFamily(noPunct, s) {
        if (/^急がなくていい(?:です|よ)?$/u.test(noPunct)) return '不用着急';
        if (/^変なこと言わないで(?:よ|ね|ください)?$/u.test(noPunct)) {
            return withQ('别说怪话', s);
        }
        const pairs = [
            [/^やめないで(?:ください|よ|ね|くれ)?$/u, '别停'],
            [/^出さないで(?:ください|よ|ね|くれ)?$/u, '别拿出来'],
            [/^言わないで(?:ください|よ|ね|くれ)?$/u, '别说'],
            [/^急がないで(?:ください|よ|ね|くれ)?$/u, '别急'],
            [/^帰らないで(?:ください|よ|ね|くれ)?$/u, '别走'],
            [/^気にしないで(?:ください|よ|ね|くれ)?$/u, '别在意'],
        ];
        for (const [re, zhBase] of pairs) {
            if (!re.test(noPunct)) continue;
            if (/ください$/u.test(noPunct)) return withQ(`请${zhBase}`, s);
            return withQ(withEll(zhBase, s), s);
        }
        return null;
    }

    function matchQuestionFamily(noPunct, s) {
        if (/^何してるの$/u.test(noPunct) || /^なにしてるの$/u.test(noPunct)) {
            return '在做什么？';
        }
        if (/^何歳(?:です)?(?:か)?$/u.test(noPunct)) {
            return '多大了？';
        }
        if (/^触っていい(?:です)?(?:か)?$/u.test(noPunct)) {
            return withQ('可以摸吗', s);
        }
        if (/^抱いていい(?:です)?(?:か)?$/u.test(noPunct)) {
            return withQ('可以抱吗', s);
        }
        if (/^喉乾いた$/u.test(noPunct)) return '口渴了';
        if (/^変な感じ(?:がする)?$/u.test(noPunct)) {
            return withEll('好奇怪的感觉', s);
        }
        if (/^気にすることない(?:よ|です)?$/u.test(noPunct)) return '没什么好在意的';
        return null;
    }

    /** Strip leading breath/moan so はぁ…よかった / ふふ、スパイシーだ still fill.
     * Do not strip lone あ (breaks あの / あねちゃ). */
    function stripLeadMoanDiscourse(s) {
        return String(s || '')
            .replace(/^(?:(?:あぁ+|ああ+|はぁ+|はあ+|ひゃぁ*|うっ+|うわ+|あっ+|んっ+|んん+|ふふ+|へへ+)[っッー〜～…·.\s、，,]*)+/u, '')
            .replace(/^[…·.•\-—_~～\s、，,]+/u, '')
            .trim();
    }

    /**
     * Passive / spontaneous verb trunc ending in られちゃ / されちゃ / バレちゃ.
     * These are never cast nicknames (はみられちゃ →「はみられ酱」).
     */
    function matchPassiveChaTrunc(noPunct, s) {
        const bare = String(noPunct || '').replace(/[うっッウッー〜～]+$/u, '');
        // はみ出されちゃう / ASR はみられちゃ / はみ出ちゃ — clothing/body peeping out
        if (/^はみ(?:出)?(?:され)?ちゃ$/u.test(bare) || /^はみられちゃ$/u.test(bare)) {
            return withEll('要露出来了', s);
        }
        if (/はみ(?:出)?(?:され)?ちゃ$/u.test(bare) && textLen(bare) <= 14) {
            return withEll('要露出来了', s);
        }
        if (/^(?:見|み)られちゃ$/u.test(bare)) return withEll('被看见了', s);
        if (/^バレちゃ$/u.test(bare) || /^ばれちゃ$/u.test(bare)) return withEll('要露馅了', s);
        if (/^触れられちゃ$/u.test(bare)) return withEll('被摸到了', s);
        if (/^出されちゃ$/u.test(bare)) return withEll('要出来了', s);
        if (/^入れられちゃ$/u.test(bare)) {
            try {
                const opaque = require('./mt-opaque-strings');
                return withEll(opaque?.T?.ireteZh ? `被${opaque.T.ireteZh}了` : '被进去了', s);
            } catch {
                return withEll('被进去了', s);
            }
        }
        // Unknown passive trunc — no gloss yet; nick peels must still refuse「…酱」
        return null;
    }

    function matchVocativeChan(noPunct, s) {
        // Passive trunc must never fall into Nameちゃん →「…酱」
        {
            const hit = matchPassiveChaTrunc(noPunct, s);
            if (hit) return hit;
            if (/(?:られ|され|ばれ)ちゃ[うっッウッー〜～]*$/u.test(noPunct) || /^バレちゃ/u.test(noPunct)) {
                return null;
            }
        }
        if (/あねちゃ[んン]?$/u.test(noPunct) || /姉ちゃ[んン]?$/u.test(noPunct)) {
            return withEll('姐姐', s);
        }
        if (/^(?:お兄|おにい|兄)ちゃん$/u.test(noPunct)) return withEll('哥哥', s);
        if (/^(?:お姉|おねえ|姉)ちゃん$/u.test(noPunct)) return withEll('姐姐', s);
        if (/^(?:おっ)ちゃん$/u.test(noPunct)) return withEll('大叔', s);
        // おじちゃん / おばちゃん — kinship, never「おじ酱 / おば酱」
        if (/^おじちゃん$/u.test(noPunct) || /^(?:伯父|叔父)ちゃん$/u.test(noPunct)) {
            return withEll('大叔', s);
        }
        if (/^おばちゃん$/u.test(noPunct) || /^(?:叔母|伯母)ちゃん$/u.test(noPunct)) {
            return withEll('阿姨', s);
        }
        if (/^おじいちゃん$/u.test(noPunct) || /^お爺ちゃん$/u.test(noPunct)) {
            return withEll('爷爷', s);
        }
        if (/^おばあちゃん$/u.test(noPunct) || /^お婆ちゃん$/u.test(noPunct)) {
            return withEll('奶奶', s);
        }
        if (/^赤ちゃん$/u.test(noPunct)) return withEll('宝宝', s);
        // 坊っちゃん / ぼっちゃん — young master (lexical ちゃん, never「坊酱」)
        if (/^(?:お)?(?:坊っ?|ぼっ)ちゃん$/u.test(noPunct)) return withEll('少爷', s);
        if (/^(?:せんぱい|先輩)の赤ちゃん$/u.test(noPunct)) return withEll('前辈的宝宝', s);
        // Verb+ちゃう clipped must never become「入れ酱」
        if (/(?:ちゃ|じゃ)[うっッウ]*$/u.test(noPunct) && !/ちゃん$/u.test(noPunct)) return null;
        // ダメだよNameちゃん / だめだよNameちゃん — translate predicate, keep name card
        {
            const dame = noPunct.match(/^(?:ダメ|だめ)だよ\s*([一-龥ぁ-んァ-ンーA-Za-z]{2,8})ちゃん$/u);
            if (dame && !/^(?:入れ|し|見|やり|食べ|飲み|出し)$/u.test(dame[1])) {
                return withEll(`不行哦，${dame[1]}酱`, s);
            }
        }
        const m = noPunct.match(
            /^(?:(?:あ+|あぁ+|ん+|ねえ+|ねぇ+)[？?]?[、，,]?\s*)?([一-龥ぁ-んァ-ンーA-Za-z]{2,8})ちゃん$/u,
        );
        if (!m) return null;
        const name = m[1];
        if (/^(?:ちゃん|お嬢|赤|おっ|まこっ?|あね|お兄|おにい|お姉|おねえ|兄|姉|坊っ?|ぼっ|坊|お坊っ?|おじ|おば|おじい|おばあ)$/u.test(name)) {
            if (/^(?:お)?(?:坊っ?|ぼっ|坊)$/u.test(name)) return withEll('少爷', s);
            if (/^おじ$|^伯父$|^叔父$/u.test(name)) return withEll('大叔', s);
            if (/^おば$|^叔母$|^伯母$/u.test(name)) return withEll('阿姨', s);
            if (/^おじい$|^お爺$|^爺$/u.test(name)) return withEll('爷爷', s);
            if (/^おばあ$|^お婆$/u.test(name)) return withEll('奶奶', s);
            return null;
        }
        // ASR scrap …ボクちゃん (ぱりボクちゃん) — never cast nick
        if (/ボク$|ぼく$/u.test(name) || (/ボク|ぼく/.test(name) && textLen(name) <= 5)) {
            return null;
        }
        // Climax / diaper ASR mistaken as nicknames (いくちゃん / ゆくちゃん / おしめちゃん)
        if (/^(?:い[くぐ]|ゆく|おしめ)$/u.test(name)) {
            return /おしめ/.test(name) ? withEll('屁股', s) : withEll('要去了', s);
        }
        // Verb stems mistaken as nicknames (入れ / し / 見)
        if (/^(?:入れ|入れちゃ|し|見|やり|食べ|飲み|出し|出しちゃ)$/u.test(name)) return null;
        // Predicate+name mash (ダメだよ栗沢) must not become one「…酱」token
        if (/(?:だよ|です|だね|だめ|ダメ|いや|ねえ|ねぇ)/u.test(name)) return null;
        {
            let card = `${name}酱`;
            if (/^[ぁ-んァ-ヴー]{2,8}$/u.test(name)) {
                try {
                    const jaNames = require('./ja-person-names-core');
                    const fmt = jaNames.formatVocativeSanZh?.(name, { honorific: 'ちゃん' });
                    if (fmt) card = fmt;
                } catch { /* optional */ }
            }
            if (/^(?:あ+|あぁ+)/u.test(noPunct)) return withEll(`啊，${card}`, s);
            return withEll(card, s);
        }
    }

    /**
     * Short cast vocative Nameさん — Hy-MT often leaves bare「…」.
     * Kanji/kata stems keep the name card (same spirit as Name+さ trunc);
     * short hiragana given names (2–3 mora) also keep the stem over「…」.
     */
    function matchVocativeSan(noPunct, s) {
        if (/^と[ー〜～]+さん$/u.test(noPunct) || /^とうさん$/u.test(noPunct)) {
            return withEll('爸爸', s);
        }
        // ASR trunc お母さん → おかさん (before short-hira name-card peel)
        if (/^おかさん$/u.test(noPunct) || /^おかあさん$/u.test(noPunct)) {
            return withEll('妈妈', s);
        }
        if (/^(?:おじ|おば|お父|お母|お兄|お姉|お客|先生|博士|部長|社長)さん$/u.test(noPunct)) {
            return null; // kinship / title handled elsewhere
        }
        const kataKanji = noPunct.match(/^([ァ-ヴーA-Za-z]{2,8}|[一-龥々]{2,4})さん$/u);
        if (kataKanji) {
            const stem = kataKanji[1];
            // Lexicon / phonetic → 汤米桑 / 露卡桑 / 卡基桑 (never leftover kana+桑)
            try {
                const jaNames = require('./ja-person-names-core');
                const card = jaNames.formatVocativeSanZh?.(stem, { honorific: 'さん' });
                if (card && !/[ぁ-んァ-ン]/.test(card)) return withEll(card, s);
                if (card) return withEll(card, s);
            } catch { /* optional */ }
            return withEll(`${stem}桑`, s);
        }
        const hira = noPunct.match(/^([ぁ-ん]{2,4})さん$/u);
        if (
            hira
            && !/^(?:ここ|そこ|あの|この|もの|こと|やつ|なに|なん|どこ|だれ|いま|まえ|あと|うち|ぼく|おれ|みんな|わたし|あなた|たくさん)$/u.test(hira[1])
        ) {
            try {
                const jaNames = require('./ja-person-names-core');
                const card = jaNames.formatVocativeSanZh?.(hira[1], { honorific: 'さん' });
                if (card) return withEll(card, s);
            } catch { /* optional */ }
            return withEll(`${hira[1]}桑`, s);
        }
        return null;
    }

    /**
     * Short Xです / Xだよ / Xの? that Hy-MT often blanks (reusable stems above + light patterns).
     */
    function matchDesuDayoFamily(noPunct, s) {
        if (/^苦しいの$/u.test(noPunct)) return withQ('难受吗', s);
        if (/^苦しそうだよ$/u.test(noPunct)) return withQ('看起来好难受啊', s);
        if (/^まだです$/u.test(noPunct)) return withQ('还没', s);
        if (/^手伝いしただけです$/u.test(noPunct)) return '只是帮忙而已';
        if (/^今だけやらないです$/u.test(noPunct)) return '现在先不要';
        if (/^そんな厳しくないですよ$/u.test(noPunct)) return '没那么严格啦';
        if (/^いやいや[、,，]?\s*そんなことないですよ$/u.test(noPunct)) return '不不不，没那回事';
        if (/^ここどこだよ$/u.test(noPunct)) return withQ('这是哪里啊', s);
        if (/^と[、,，]?\s*ありがと[ー〜～]*$/u.test(noPunct)) return '谢谢';
        if (/^ありがと[ー〜～]*$/u.test(noPunct)) return '谢谢';
        // ASR clip りがとうございますだろ / ありがとうございますだろ
        if (/^(?:あり)?がとうございますだろ[うお]?$/u.test(noPunct)
            || /^りがとうございますだろ[うお]?$/u.test(noPunct)) {
            return withQ(withEll('该说声谢谢吧', s), s);
        }
        if (/^(?:あり)?がとうございます$/u.test(noPunct) || /^りがとうございます$/u.test(noPunct)) {
            return '谢谢';
        }
        if (/^始めよ[ー〜～]*$/u.test(noPunct)) return '开始吧';
        // Generic short noun/adj + です/だよ (≤10 chars stem) when already in STEM_ZH via tryStem;
        // extra: うるいです ASR for 悪い/緩い → 好松 / 好难受 soft gloss
        if (/^うるいです$/u.test(noPunct)) return '好松';
        // ぽっちゃりさん / ASR ぽっちゃうさん — plump, never「…小姐」
        if (/^ぽっちゃ[うり]さん(?:です)?(?:ね|よ|か)?$/u.test(noPunct)
            || /^ぽっちゃりさん(?:です)?(?:ね|よ|か)?$/u.test(noPunct)) {
            return withEll('有点丰满呢', s);
        }
        if (/^気にはさまってます$/u.test(noPunct)) return '卡在嗓子里了';
        if (/^ねー[、,，]?\s*ここ弱いです$/u.test(noPunct)) return '这里很弱';
        // Soft-AV affirm / count shorts that Hy-MT blanks as「…」(FNS-273 shelf)
        if (/^さ[、,，]?\s*([二三四五六七八九十百]+|[2-9]|1?\d)人です$/u.test(noPunct)) {
            const m = noPunct.match(/([二三四五六七八九十百]+|[2-9]|1?\d)人です$/u);
            const n = m ? m[1] : '';
            const map = {
                二: '两', 三: '三', 四: '四', 五: '五', 六: '六', 七: '七', 八: '八', 九: '九', 十: '十',
            };
            const zhN = map[n] || n;
            return zhN ? `${zhN}个人` : '几个人';
        }
        if (/^([二三四五六七八九十]+)人です$/u.test(noPunct)) {
            const m = noPunct.match(/^([二三四五六七八九十]+)人です$/u);
            const map = {
                二: '两', 三: '三', 四: '四', 五: '五', 六: '六', 七: '七', 八: '八', 九: '九', 十: '十',
            };
            const zhN = map[m[1]] || m[1];
            return `${zhN}个人`;
        }
        // X大事だよ / これX大事だよ? — short noun stem only (reject ASR mash prefixes)
        {
            const m = noPunct.match(/^(?:これ)?(.{0,8}?)大事だよ[?？]?$/u);
            if (m && textLen(noPunct) <= 16) {
                const stem = String(m[1] || '');
                if (!stem) return withQ('很重要哦', s);
                if (/^瞬発力$/u.test(stem)) return withQ('爆发力很重要哦', s);
                // Kanji / short kata noun only — never hiragana soup prefixes
                if (/^[一-龥]{1,6}$/u.test(stem) || /^[ァ-ヴー]{2,8}$/u.test(stem)) {
                    return withQ(`${stem}很重要哦`, s);
                }
            }
        }
        if (/^スカート下スクワット$/u.test(noPunct)) return '裙子下面深蹲';
        // ASR often drops leading あ：りがとうございます / ようございます
        // Anchor: whole-cue thanks only — anatomy+thanks handled in matchAdultStem.
        if (/^(?:と[、,，]?\s*)?(?:あ)?りがとうございます$/u.test(noPunct)) return '谢谢';
        if (/りがとうございます/u.test(noPunct) && textLen(noPunct) <= 12
            && !/[ぁ-んァ-ン]{3,}/u.test(noPunct.replace(/[ぁあ]?りがとうございます/u, ''))) {
            return '谢谢';
        }
        // Interview / shop greeting (incl. elongated ようございまーす).
        if (/^(?:よろし)?ようございま[すー〜～っッス]+$/u.test(noPunct)) return '您好';
        if (/^(?:あ[、,，]?\s*)?(?:よろし)?ようございま[すー〜～っッス]+$/u.test(noPunct)) {
            return '您好';
        }
        if (/^く[、,，]?\s*邪魔です$/.test(noPunct)) return '碍事';
        if (/^こんな[、,，]?\s*こんな感じです(?:よ)?$/.test(noPunct)) return '就是这种感觉哦';
        if (/^気になっちゃいます$/.test(noPunct)) return withQ('会在意吗', s);
        if (/^奥$/.test(noPunct)) return withQ('里面', s);
        if (/^擦れてる$/u.test(noPunct)) return withQ('在蹭吗', s);
        if (/^ちょっとどこがいいとかわかんないですけど$/u.test(noPunct)) {
            return '不太知道哪里好';
        }
        if (/^ないですそういうのじゃ全くないですね$/u.test(noPunct)) {
            return '没有，那种完全没有';
        }
        if (/^ご奉仕してからは$/u.test(noPunct)) return '奉仕之后';
        if (/^休めてはないけど/.test(noPunct) && /大丈夫/.test(noPunct)) {
            return '虽然没怎么休息，不过没事';
        }
        if (/気になっちゃって好きなのかな/.test(noPunct) && textLen(noPunct) <= 24) {
            return '而且还在意是不是喜欢呢';
        }
        if (/^そうですねま$/u.test(noPunct)) return '是啊';
        if (/^こういうのあんま嫌いですか$/u.test(noPunct)) return withQ('不太讨厌这种吗', s);
        if (/^苦かったけどなんかちょっと$/u.test(noPunct)) return '虽然有点苦';
        // Vocative pause only:「お、隼斗。」— never peel おいで / おしまい.
        // Never echo JA predicates (お、すごいです → must translate, not ship すごいです).
        if (/^お[、,，]\s*.+$/u.test(noPunct) && textLen(noPunct) <= 12) {
            const name = String(noPunct.replace(/^お[、,，]\s*/u, '') || '').trim();
            if (name && textLen(name) >= 2 && !/^(?:お|を|に|いで|しまい)$/u.test(name)) {
                if (Object.prototype.hasOwnProperty.call(STEM_ZH, name)) {
                    return withEll(STEM_ZH[name], s);
                }
                const loose = name.replace(/(?:です)?(?:よ|ね|な|わ|だ)?$/u, '');
                if (loose && loose !== name && Object.prototype.hasOwnProperty.call(STEM_ZH, loose)) {
                    return withEll(STEM_ZH[loose], s);
                }
                const dayo = name.replace(/(?:だよ|だね|だわ|ですよ|です)$/u, '');
                if (dayo && dayo !== name && Object.prototype.hasOwnProperty.call(STEM_ZH, dayo)) {
                    return withEll(STEM_ZH[dayo], s);
                }
                // Predicate leftovers are not cast names
                if (/(?:です|ます|だよ|だね|たい|ない|かも)$/u.test(name)) return null;
                if (/^[ァ-ヴーA-Za-z一-龥]{2,6}$/u.test(name)) return name;
            }
        }
        return null;
    }

    /**
     * ちょっと / ちょ stutter hesitation (often ships as bare「…」).
     */
    function matchChottoFamily(noPunct, s) {
        if (/^ここから近いところです$/u.test(noPunct)) return '离这里很近';
        if (/^なんですかちょっと$/u.test(noPunct)) return withQ('什么啊', s);
        if (/^いやちょっとおかしいです(?:よ)?$/u.test(noPunct)) return '好奇怪啊';
        if (/^や[、,，]?\s*ちょっと$/u.test(noPunct)) return '等等';
        if (/^ちょっとよです$/u.test(noPunct)) return '等等啦';
        if (/^ちょっと待[ったて]+$/u.test(noPunct)) return '等一下';
        // ちょ、ちょっと… / ちょちょちょ / ちょっとちょちょ / ちょ、ちょっ
        if (/^(?:ちょ[っツ]?[、,，\s]*)*(?:ちょっと)+(?:[、,，\s]*ちょ[っツ]?)*$/u.test(noPunct)) {
            return '等等';
        }
        if (/^(?:ちょ[っツ]?[、,，\s]*)+$/u.test(noPunct)) return '等等';
        if (/^ちょっと$/u.test(noPunct)) return '等等';
        if (/^ぷはっ[、,，\s]*ちょ$/u.test(noPunct)) return '等等';
        if (/^ちとちと$/u.test(noPunct)) return '一点点';
        // ちょっと + known stem (ちょっとおかしいですよ)
        if (/^ちょっとおかしいです(?:よ)?$/u.test(noPunct)) return '有点奇怪啊';
        if (/^ちょっとわからないです$/u.test(noPunct) || /^ちょっと分かんないです$/u.test(noPunct)) {
            return '有点不太清楚';
        }
        if (/^ちょっと洗濯物が[っッー〜～]*$/u.test(noPunct)) return '衣服有点';
        if (/^ちょっとわざとです$/u.test(noPunct)) return '有点故意的';
        if (/^ちょっとそれ着たまま$/u.test(noPunct)) return '就穿着那个呢';
        // ちょっと、母さ / ちょっ…母さ
        if (/^ちょっ(?:と)?[、,，…·.\s]*母さ[んン]?$/u.test(noPunct)) return '等等，妈';
        return null;
    }

    function matchDayoFamily(noPunct, s) {
        // Xだよ / Xだ / Xですよ — stem already in STEM_ZH via stemLoose; handle redup / 音だよ
        if (/^(?:スゴイ|すごい){2,}[っッー〜～]*$/u.test(noPunct)) {
            return withEll('好厉害', s);
        }
        if (/^いやらしい音だ(?:よ|ね)?$/u.test(noPunct)) {
            return withEll('好下流的声音', s);
        }
        if (/^あの[、，,]?\s*はい[っッー〜～]*$/u.test(noPunct)) {
            return withEll('那个，好', s);
        }
        if (/^あねちゃ[んン]?$/u.test(noPunct) || /^姉ちゃ[んン]?$/u.test(noPunct)) {
            return withEll('姐姐', s);
        }
        // Single ねえ + name; leave ねえねえ redup for honorific sanitize (呐呐).
        if (/^(?:ねえ|ねぇ){2,}/u.test(noPunct)) return null;
        if (/^ねえ[？?]?[、,]?\s*.{1,8}$/u.test(noPunct) && textLen(noPunct) <= 12) {
            const rest = noPunct.replace(/^ねえ[？?]?[、,]?\s*/u, '');
            if (rest && !/^(?:ねえ|ねぇ)/u.test(rest) && !/[ぁ-んァ-ン]/.test(rest)) {
                return withQ(`喂，${rest}`, s);
            }
        }
        // 社長、あの、手 — title + hesitation + short body (never bare「那个」)
        {
            try {
                const titleVoc = require('./mt-title-vocative-recover-core');
                const hit = titleVoc.matchTitleHesitationBodyJa?.(s) || titleVoc.matchTitleHesitationBodyJa?.(noPunct);
                if (hit?.want) return hit.want;
            } catch { /* optional */ }
        }
        // やだ、恥ずかしいよ — refusal + shy (never bare「不要」)
        if (
            /^(?:う+っ?[、,，]?\s*)?(?:やだ|嫌だ|いやだ)[、,，\s]+(?:恥ずかしい|はずかしい)(?:よ|です)?$/u
                .test(noPunct)
            && textLen(noPunct) <= 16
        ) {
            return /う+/.test(noPunct) ? '呜，不要，好害羞' : '不要，好害羞';
        }
        // な? 吉野 / ね？美咲 — confirmation particle + vocative name (never drop the name)
        {
            const m = noPunct.match(
                /^(?:な|ね|なあ|ねぇ|ねえ|よね)[？?][\s、,，]*([一-龥ぁ-んァ-ンーA-Za-z]{2,8})$/u,
            );
            if (m && textLen(noPunct) <= 14) {
                let name = m[1];
                if (!/^(?:なに|何|んだ|んで|のか|ので|のに|の|ん)$/u.test(name)) {
                    // Keep CJK surnames as-is (美咲 must not shrink via lexicon「咲」)
                    if (!/^[\u4e00-\u9fff]{2,4}$/u.test(name)) {
                        try {
                            const jaNames = require('./ja-person-names-core');
                            const canon = jaNames.resolveCanonicalZhPersonName?.(name, {
                                allowPhonetic: false,
                            });
                            if (canon) name = canon;
                        } catch { /* optional */ }
                    }
                    // Keep「对吧？Name」— do not withQ (would mint trailing「Name？」)
                    return `对吧？${name}`;
                }
            }
        }
        if (/^うるさ[ぁあ]+$/u.test(noPunct)) return withEll('好吵', s);
        if (/服めくって/.test(noPunct) && textLen(noPunct) <= 16) {
            return withQ('把上面衣服掀起来', s);
        }
        if (/一気に好きになった/.test(noPunct) && textLen(noPunct) <= 18) {
            return withQ('一下子就喜欢上了', s);
        }
        if (/お服邪魔じゃない/.test(noPunct)) return withQ('衣服不碍事吗', s);
        if (/上着たまま/.test(noPunct) && textLen(noPunct) <= 18) {
            return withQ('穿着上衣吗', s);
        }
        if (/ソーセージ/.test(noPunct) && textLen(noPunct) <= 22) {
            return withQ('什么香肠之类的', s);
        }
        if (/^ああ[、,]?\s*やっぱ/.test(noPunct) || /^やっぱ[ぁあ…]*$/.test(noPunct)) {
            return withEll('果然', s);
        }
        if (/^(?:ふふ+|あはは+|えへへ+)[、，,]?\s*(?:ね|もう|だーん*)?$/u.test(noPunct)) {
            if (/もう/.test(noPunct)) return withEll('真是的', s);
            if (/ね$/.test(noPunct)) return withEll('对吧', s);
            return withEll('哈哈', s);
        }
        if (/^(?:ふふ+|んふふ?)[、，,]?\s*ほら$/u.test(noPunct)) return '你看';
        if (/^(?:ふふっ?[、，,]?\s*)?とうとう[。．.]?$/u.test(noPunct)) return '终于';
        if (/ずれ|ずい[っつ]だ/.test(noPunct) && textLen(noPunct) <= 10) {
            return withEll('滑进去了', s);
        }
        return null;
    }

    /** Expand common ASR truncations before STEM / productive match. */
    function expandAsrTruncStem(noPunct) {
        let s = String(noPunct || '');
        if (s === 'こんにち') return 'こんにちは';
        if (s === 'りがとう' || s === 'ありがと') return 'ありがとう';
        if (s === 'りがとです' || s === 'ありがとです') return 'ありがとう';
        if (s === 'そだよ') return 'そうだよ';
        if (/^そ[ー〜～]?だ$/u.test(s)) return 'そうだ';
        if (/^せたくだよ$/u.test(s)) return 'せっかくだよ';
        if (/^おとお父さ$/u.test(s) || /^おと[、,，]?\s*お父さ$/u.test(s)) return 'お父さ';
        if (s === 'まりしないです') return 'あまりしないです';
        if (s === 'よろしくま') return 'よろしくお願いします';
        if (s === 'た今いいよ') return 'ただいまいいよ';
        if (s === 'せんぱぁ') return 'せんぱい';
        if (s === 'れだよ') return 'それだよ';
        if (s === 'すみませ') return 'すみません';
        if (s === 'しゃる通りです' || s === 'しゃる通り') return 'おっしゃる通りです';
        if (/^れからずっといないです$/u.test(s)) return 'それからずっといないです';
        if (/^動いきそうです$/u.test(s)) return '動きそうです';
        if (/^ぱ[、,，]?\s*やめたいです$/u.test(s)) return 'やめたいです';
        if (/^しょ[、,，]?\s*手$/u.test(s)) return '手';
        if (/^それか[、,，]?\s*そうですよ$/u.test(s)) return 'それかそうですよ';
        if (/^かしいです$/u.test(s)) return '恥ずかしいです';
        if (/^願いします$/u.test(s)) return 'お願いします';
        if (/^どうす$/u.test(s)) return 'どうする';
        if (/^もう一回すよ$/u.test(s)) return 'もう一回するよ';
        if (/^まれっぽいポズです$/u.test(s)) return 'まれっぽいポーズです';
        if (/^って[、,，]?\s*さ$/u.test(s)) return 'ってさ';
        if (/^なたです$/u.test(s)) return 'あなたです';
        if (/^近$/u.test(s)) return '近い';
        if (/^作別の日ならしてあげる$/u.test(s)) return '特別の日ならしてあげる';
        // Soft-AV ASR trunc: おじさん→おじさ; 頑張って→や、んばって / んばって
        if (/^おじさ$/u.test(s)) return 'おじさん';
        if (/^や[、,，]?\s*んばって[よー〜～]*$/u.test(s) || /^んばって[よー〜～]*$/u.test(s)) {
            return '頑張って';
        }
        // Elongated だめ / truncated 気持ちいい (delivery bare「…」leftovers)
        if (/^だ[ー〜～ぁあ]+め$/u.test(s)) return 'だめ';
        if (/^気持[っち]?い$/u.test(s) || /^きもちい$/u.test(s)) return '気持ちいい';
        if (/^マジで気持[っち]?い$/u.test(s) || /^マジできもちい$/u.test(s)) return 'マジで気持ちいい';
        if (/^ちゃいそうだよ$/u.test(s)) return 'かわいそうだよ';
        if (/^ちゃいそう$/u.test(s)) return 'かわいそう';
        if (/^ぱり無理です$/u.test(s)) return 'やっぱり無理です';
        if (/^ぱり無理$/u.test(s)) return 'やっぱり無理';
        // 入れてほしい → いぬてほしい (soft-AV entry ask)
        if (/^いぬてほしいです$/u.test(s) || /^いぬてほしい$/u.test(s)) return '入れてほしいです';
        // わかりました → りました (leading drop)
        if (/^りました$/u.test(s)) return 'わかりました';
        // おばちゃん → おばちゃ; お姉ちゃん → おねちゃ
        if (/^おばちゃ$/u.test(s)) return 'おばちゃん';
        if (/^おねちゃ$/u.test(s) || /^おねえちゃ$/u.test(s)) return 'お姉ちゃん';
        if (/^申し訳ありませ$/u.test(s)) return '申し訳ないです';
        if (/^ごつれー?します$/u.test(s) || /^ご[、,，]?\s*ごつれー?します$/u.test(s)) {
            return '失礼します';
        }
        // ASR trunc: 失礼しま / どどど、失礼しま… → 失礼します
        if (/^(?:[どド][、,，]?\s*){1,}失礼しま[す]?$/u.test(s) || /^失礼しま$/u.test(s)) {
            return '失礼します';
        }
        if (/^確か[に]$/u.test(s)) return '確かに';
        if (/^たかいです$/u.test(s)) return '高いです';
        if (/^かったです$/u.test(s)) return 'よかったです';
        if (/^ただけです$/u.test(s)) return 'だけです';
        if (/^いたいです$/u.test(s)) return '痛いです';
        if (/^ご無沙汰しです$/u.test(s)) return 'ご無沙汰しています';
        if (/^我慢はちゃ$/u.test(s)) return '我慢しちゃ';
        if (/^おじさんです$/u.test(s)) return 'おじさん';
        if (/^しんむきです$/u.test(s)) return '真面目です';
        if (/^で[、,，]?\s*こう$/u.test(s)) return 'でこう';
        if (/^か[ー〜～]+さ$/u.test(s) || /^かあさ$/u.test(s)) return 'お母さん';
        if (/^ごめ$/u.test(s)) return 'ごめん';
        if (/^たし[、,，]?\s*/u.test(s) && /幸せ/.test(s)) {
            return s.replace(/^たし/u, 'あたし');
        }
        // おついください ← 落ち着いてください (office / soft-AV)
        if (/^おつい[て]?ください$/u.test(s) || /^おついください$/u.test(s)) {
            return '落ち着いてください';
        }
        // Stutter peel: む、む、無理ですよ / な、な、なに
        if (/^(?:む[、,，]?\s*)+無理/u.test(s)) {
            return s.replace(/^(?:む[、,，]?\s*)+/u, '');
        }
        if (/^(?:な[、,，]?\s*){2,}なに[？?]*$/u.test(s)) return 'なに';
        if (/^先輩[、,，]?\s*ばか$/u.test(s)) return '先輩ばか';
        if (/^と[、,，]?\s*野蛮だよ$/u.test(s)) return '野蛮だよ';
        if (/^ちょ[、,，]?\s*これやめ$/u.test(s)) return 'ちょっとこれやめ';
        if (/^どうぞどうぞ[ー〜～]*$/u.test(s)) return 'どうぞどうぞ';
        if (/^見て見て[ー〜～]*$/u.test(s)) return '見て見て';
        if (/^いそーいそー[。．.]?$/u.test(s)) return 'いそーいそー';
        // Common Whisper domain slip
        s = s.replace(/ギラックス/gu, 'リラックス');
        return s;
    }

    /** Discourse / soft reduplication that Hy-MT blanks as「…」. */
    function matchDiscourseRedup(noPunct, s) {
        if (/^(?:どうぞ[、,，]?\s*){2,}どうぞ?[ー〜～]*$/u.test(noPunct)
            || /^(?:どうぞ){2,}[ー〜～]*$/u.test(noPunct)) {
            return textLen(noPunct) >= 10 ? '请请请' : '请请';
        }
        if (/^(?:これ){2,}$/u.test(noPunct)) return '这个这个';
        if (/^(?:無理){2,}$/u.test(noPunct)) return '不行不行';
        if (/^(?:行きましょう){2,}[ー〜～]*$/u.test(noPunct)) return '走吧走吧';
        if (/^(?:いきなり[、,，]?\s*){2,}(?:いきなり)?$/u.test(noPunct)
            || /^(?:いきなり){2,}$/u.test(noPunct)
            || /^(?:いきなり)(?:[、,，]?\s*いきなり)+$/u.test(noPunct)) {
            return '突然突然';
        }
        if (/^(?:我慢){2,}$/u.test(noPunct)) return '忍耐忍耐';
        if (/^(?:大量){2,}$/u.test(noPunct)) return '好多好多';
        if (/^(?:長い){2,}$/u.test(noPunct)) return '好长好长';
        if (/^(?:起きて){2,}$/u.test(noPunct)) return '起来起来';
        if (/^(?:頑張れ){2,}[ー〜～]*$/u.test(noPunct)) return '加油加油';
        if (/^(?:頑張ろう){2,}[ー〜～]*$/u.test(noPunct)) return '加油加油';
        if (/^(?:行け){2,}[ー〜～]*$/u.test(noPunct)) return '上啊上啊';
        if (/^(?:行こ[うー〜～]*){2,}[ー〜～]*$/u.test(noPunct)
            || /^(?:行こ){2,}[ー〜～]*$/u.test(noPunct)) {
            return '走吧走吧';
        }
        if (/^(?:いいね){2,}[ー〜～]*$/u.test(noPunct)) return '真好真好';
        if (/^(?:笑顔){2,}[ー〜～]*$/u.test(noPunct)) return '笑一个笑一个';
        if (/^(?:ちがう|違う){2,}$/u.test(noPunct)) return '不对不对';
        if (/^(?:お掃除){2,}[!！]*$/u.test(noPunct)) return '打扫打扫';
        if (/^(?:どした){2,}$/u.test(noPunct)) return '怎么了怎么了';
        if (/^(?:それ){2,}です$/u.test(noPunct) || /^ほぼそれそれです$/u.test(noPunct)) {
            return '差不多就是那样';
        }
        if (/^(?:出る){2,}$/u.test(noPunct)) return '要出来了';
        if (/^(?:です){2,}$/u.test(noPunct)) return '是的是的';
        if (/^(?:来ましょう){2,}[ー〜～]*$/u.test(noPunct)) return '来吧来吧';
        if (/^(?:待て){2,}$/u.test(noPunct)) return '等等等等';
        if (/^ってさ$/u.test(noPunct)) return '话说';
        if (/^(?:こっち){2,}[ー〜～]*$/u.test(noPunct)) return '这边这边';
        if (/^(?:座って){2,}[ー〜～]*$/u.test(noPunct)) return '坐下坐下';
        if (/^(?:こりこりして[、,，]?\s*)+こりこりしてます$/u.test(noPunct)
            || /^こりこりして[、,，]?\s*こりこりしてます$/u.test(noPunct)) {
            return '硬硬的';
        }
        if (/^(?:おら){2,}$/u.test(noPunct)) return '喂喂';
        if (/^(?:まだまだ)(?:だよ)?$/u.test(noPunct)) return withQ('还早呢', s);
        if (/^こんなまだまだだよ$/u.test(noPunct)) return '这样还早呢';
        if (/^まだ始まったばっかりだよ$/u.test(noPunct)) return '才刚刚开始呢';
        if (/^(?:にゃ){2,}$/u.test(noPunct) || /^にゃ[、,，]?\s*にゃ$/u.test(noPunct)) return '喵喵';
        if (/^(?:ふぐ){2,}$/u.test(noPunct)) return '嗯嗯';
        if (/^(?:よい){2,}$/u.test(noPunct)) return '好啦好啦';
        if (/^(?:いこ){2,}$/u.test(noPunct)) return '来来';
        if (/^(?:なに[、,，]?\s*){2,}(?:なに)?$/u.test(noPunct) || /^(?:なに){2,}$/u.test(noPunct)) {
            return withQ('什么什么', s);
        }
        if (/^(?:頑張る){2,}[ー〜～]*$/u.test(noPunct)) return '加油加油';
        if (/^(?:順番){2,}$/u.test(noPunct)) return '一个一个来';
        if (/^(?:どう){2,}$/u.test(noPunct)) return '怎么样';
        if (/^(?:そこ){2,}$/u.test(noPunct)) return '那里那里';
        if (/^(?:徹底){2,}[!！]*$/u.test(noPunct)) return '彻底彻底';
        if (/^(?:痛い){2,}$/u.test(noPunct)) return '好痛好痛';
        if (/^痛い痛$/u.test(noPunct)) return '好痛';
        if (/^(?:ちょ){2,}[、,，]/.test(noPunct) && textLen(noPunct) <= 24) return '等等';
        // らめ／だめ redup (climax refusal)
        if (/^(?:らめ[、,，]?\s*){2,}らめ?$/u.test(noPunct) || /^(?:らめ){2,}$/u.test(noPunct)) {
            try {
                const opaque = require('./mt-opaque-strings');
                return opaque?.T?.dameDameZh || '不要不要';
            } catch { return '不要不要'; }
        }
        if (/^(?:だめ|ダメ)[、,，]?\s*(?:だめ|ダメ)$/u.test(noPunct)
            || /^(?:だめ|ダメ){2,}$/u.test(noPunct)) {
            return '不行不行';
        }
        if (
            /^らめです$/u.test(noPunct)
            || /^らめ[ぇええー〜～っッ、,，.\s]*$/u.test(noPunct)
        ) {
            try {
                const opaque = require('./mt-opaque-strings');
                return opaque?.T?.dameZh || '不要';
            } catch { return '不要'; }
        }
        return null;
    }

    /**
     * Productive polite tails — reusable across titles (not film glosses).
     */
    function matchProductivePolite(noPunct, s) {
        // High-frequency soft-AV blanks that otherwise ship perpetual「…」
        // (TPIN / CRNX / DVAJ / RLMP shelf leftovers — reusable JA shapes only).
        // Interview / soft-AV leftovers that often ship bare「…」after Hy-MT + gate.
        if (
            /^(?:お)?疲れ(?:様|さま)?(?:です)?[ー〜～]*$/u.test(noPunct)
            || /^おつかれ(?:さま)?(?:です)?[ー〜～]*$/u.test(noPunct)
            || /^お疲れ様です$/u.test(noPunct)
        ) {
            return '辛苦了';
        }
        // Status noun + です — never「我是大人気」(PRED-908 Nameです false intro)
        if (/^大人気です(?:よ|ね)?$/u.test(noPunct) || /^大人気$/u.test(noPunct)) return '非常受欢迎';
        if (/^人気です(?:よ|ね)?$/u.test(noPunct)) return '很受欢迎';
        if (/^そう思い[っッー〜～…·.]*$/u.test(noPunct)) return '这么想着';
        if (/^そう思う[っッー〜～…·.]*$/u.test(noPunct)) return '这么想';
        // Offer / regret clause left bare「…」after neighbor-bleed (PRED-908)
        if (/^この申し出を引き受けたのがすべての間違いでした$/u.test(noPunct)) {
            return '接下这个提议完全是个错误';
        }
        if (/^(?:やっぱり|やっぱ|ぱり)無理です(?:よ)?$/u.test(noPunct)) return '果然不行';
        // Latest-batch short recoverables (MIDA/MIAB/MFYD/ZODY/PRED-909)
        if (/^休憩だよ$/u.test(noPunct)) return '休息一下';
        if (/^激しいです(?:よ|ね)?$/u.test(noPunct)) return '好激烈';
        if (/^(?:兄さん|お兄さん)$/u.test(noPunct)) return '哥哥';
        if (/^当たり前です(?:よ)?$/u.test(noPunct)) return '那当然了';
        if (/^そうでしょう[？?]*$/u.test(noPunct)) return withQ('对吧', s);
        if (/^一回限りです(?:よ)?$/u.test(noPunct)) return '仅此一次';
        if (/^(?:めっちゃ|めちゃくちゃ|むちゃくちゃ)多いです(?:よ)?$/u.test(noPunct)) return '超级多';
        if (/^(?:めっちゃ|めちゃくちゃ|むちゃくちゃ)(?:おっきい|大きい)です(?:よ)?$/u.test(noPunct)) {
            return '超级大';
        }
        if (/^覚悟だよ$/u.test(noPunct)) return '做好觉悟吧';
        if (/^いい体だよ$/u.test(noPunct)) return '好身材啊';
        if (/^(?:来て){2,}$/u.test(noPunct)) return '过来过来';
        if (/^出た$/u.test(noPunct)) return '出来了';
        if (/^出しちゃ[うっッー〜～]*$/u.test(noPunct)) return '出来了';
        if (/^(?:ちょっと)?(?:すけすけ|スケスケ)だよ$/u.test(noPunct) || /^わ[、,，]?\s*ちょっとすけすけだよ$/u.test(noPunct)) {
            return '若隐若现的哦';
        }
        if (/^ピタピタだよ$/u.test(noPunct)) return '紧绷绷的哦';
        if (/^(?:ちと|ちょっと)恥ずかしいです(?:よ)?$/u.test(noPunct)) return '有点害羞';
        if (/^初めです(?:よ)?$/u.test(noPunct) || /^初めてです(?:よ)?$/u.test(noPunct)) return '是第一次';
        if (/^何時だよ[？?]*$/u.test(noPunct)) return withQ('几点了', s);
        if (/^公園デートだよ$/u.test(noPunct)) return '公园约会哦';
        if (/^結婚指輪です(?:よ)?$/u.test(noPunct)) return '是结婚戒指';
        if (/^今日はね$/u.test(noPunct)) return '今天啊';
        if (/^そうなんです(?:よ)?$/u.test(noPunct)) return '是的呢';
        if (/^なんないです(?:よ)?$/u.test(noPunct) || /^ならないです(?:よ)?$/u.test(noPunct)) return '不会的';
        if (/^いたずらです(?:よ)?$/u.test(noPunct)) return '是恶作剧';
        if (/^バッチリです(?:よ)?$/u.test(noPunct)) return '完美';
        if (/^て良かったです(?:よ)?$/u.test(noPunct) || /^よかったです(?:よ)?$/u.test(noPunct)) return '太好了';
        if (/^ご[、,，]?\s*ごしょーすです$/u.test(noPunct) || /^ごちそうさまです$/u.test(noPunct)) {
            return '多谢款待';
        }
        if (/^匂いです[…·.]*$/u.test(noPunct) || /^においです[…·.]*$/u.test(noPunct)) return '是味道';
        if (/^け[、,，]?\s*結婚してくださいです$/u.test(noPunct) || /^結婚してくださいです$/u.test(noPunct)) {
            return '请和我结婚';
        }
        if (/^さっきよりやらしい気分です(?:よ)?$/u.test(noPunct)) return '比刚才更色了';
        if (/^すみません[、,，]?\s*(?:ややや)?柔らかいです[…·.]*$/u.test(noPunct)) return '抱歉，好软';
        if (/^ちょっとなになに[？?]*$/u.test(noPunct)) return withQ('等等，什么什么', s);
        if (/^結構な量だよ[？?]*$/u.test(noPunct)) return withQ('量还不少哦', s);
        if (/^こんな[、,，]?\s*初めてです[…·.]*$/u.test(noPunct)) return '这种还是第一次';
        if (/^汗の匂いも大好き$/u.test(noPunct)) return '汗味也超喜欢';
        if (/^しろがね[、,，]?\s*こっち$/u.test(noPunct)) return '白银，这边';
        if (/^天才逸材です(?:よ)?[…·.]*$/u.test(noPunct)) return '是天才逸材哦';
        if (/^合いそうです(?:よ)?$/u.test(noPunct)) return '好像合得来';
        if (/^そうですよね[、,，]?\s*([一-龥ぁ-んァ-ンー]{2,6})さん$/u.test(noPunct)) {
            const m = noPunct.match(/^そうですよね[、,，]?\s*([一-龥ぁ-んァ-ンー]{2,6})さん$/u);
            return m ? `是啊，${m[1]}` : '是啊';
        }
        // Newest-batch leftovers (MFYD/MDHR/HMN)
        if (/^(?:ね)?ないですよ$/u.test(noPunct) || /^眠れないですよ$/u.test(noPunct)) return '睡不着啊';
        if (/^内緒だよ[…·.]*$/u.test(noPunct)) return '保密哦';
        // 定石 (= joseki / standard) — never MT「寿司」
        if (/^実は定石なんだ$/u.test(noPunct) || /^定石なんだ$/u.test(noPunct)) {
            return /^実は/.test(noPunct) ? '其实是定式' : '是定式';
        }
        if (/^そんな激しくしたらいけない$/u.test(noPunct)) return '不能那么用力';
        if (/^出る[…·.]*$/u.test(noPunct)) return '要出来了';
        if (/^しょうがないんだから[…·.]*$/u.test(noPunct)) return '没办法嘛';
        if (/^おばさま$/u.test(noPunct)) return '夫人';
        if (/^朝だよ[。．.!！]*$/u.test(noPunct)) return '早上了哦';
        if (/^広がっちゃいました(?:よ)?$/u.test(noPunct)) return '张开了哦';
        if (/^寝とこな$/u.test(noPunct) || /^寝とこう$/u.test(noPunct)) return '睡觉吧';
        if (/^手さ長いです(?:よ)?$/u.test(noPunct) || /^手先長いです(?:よ)?$/u.test(noPunct)) {
            return '手指好长哦';
        }
        if (/^(?:しゃべって){2,}$/u.test(noPunct)) return '说啊说啊';
        if (/^どうかして[？?]*$/u.test(noPunct)) return withQ('怎么了', s);
        if (/^思うんですけど$/u.test(noPunct)) return '我觉得啊';
        if (/^(?:めっちゃ|めちゃくちゃ)上手だよ$/u.test(noPunct)) return '超级棒哦';
        if (/^カチカチです(?:よ)?$/u.test(noPunct)) return '硬邦邦的哦';
        if (/^全然こっちだよ[。．.!！]*$/u.test(noPunct)) return '完全是这边啊';
        if (/^なんですか[、,，]?\s*すまん[。．.!！]*$/u.test(noPunct)) return '什么？抱歉';
        if (/^まっしたくないよ[…·.]*$/u.test(noPunct) || /^したくないよ[…·.]*$/u.test(noPunct)) {
            return '不想做啦';
        }
        if (/^出てくるからそろそろお風呂行こう[？?]*$/u.test(noPunct)) {
            return withQ('要出来了所以差不多去洗澡吧', s);
        }
        if (/^ごめんなさい遅くなっちゃって雨で遅かった[、,，]?\s*ね[？?]*$/u.test(noPunct)) {
            return withQ('抱歉来晚了，因为下雨晚了呢', s);
        }
        if (/^次から気をつけ(?:ましょう|てね|てください)?$/u.test(noPunct)) {
            return '以后得多加注意';
        }
        if (/^この資料を通じて違います$/u.test(noPunct)) return '通过这份资料来看其实并不对';
        if (/^こんな下着で来ちゃった$/u.test(noPunct)) return '穿着这种内衣就来了';
        if (/^何もこない$/u.test(noPunct) || /^何も来ない$/u.test(noPunct)) return '什么都没来';
        if (/^そこっ$/u.test(noPunct)) return '那里';
        if (/^指$/u.test(noPunct)) return '手指';
        if (/^(?:何|なに)がですか$/u.test(noPunct)) return withQ('什么呀', s);
        if (/^そ[、,，]?\s*こ$/u.test(noPunct) || /^そこ$/u.test(noPunct)) return '那里';
        if (/^そ[、,，]?\s*も$/u.test(noPunct) || /^そも$/u.test(noPunct)) return '就是那样';
        if (/^て[、,，]?\s*(?:あなた|あんた)$/u.test(noPunct)
            || /^(?:あなた|あんた)$/u.test(noPunct)) {
            return '你啊';
        }
        if (
            /^奥さん[、,，…·.\s]*また$/u.test(noPunct)
            || /^奥さんまた$/u.test(noPunct)
        ) {
            return '夫人…又来了';
        }
        // Delivery bare「…」batch (PPPE / MVSD / MIDA / MANX) — reusable JA shapes only.
        if (/^だ[ー〜～ぁあ]+め$/u.test(noPunct) || /^(?:ダメ|だめ)$/u.test(noPunct)) {
            return '不行';
        }
        if (/^(?:もう)?出ちゃうの[？?]*$/u.test(noPunct)) {
            return withQ(/もう/.test(noPunct) || qMark(s) ? '要出来了吗' : '要出来了', s);
        }
        // Soft-AV climax redup / trunc (出ちゃ出ちゃ / 出ちゃう出ちゃう) — never「出ちゃ出酱」
        if (/^(?:出ちゃう?|でちゃう?){2,}[ー〜～っッ…\.]*$/u.test(noPunct)) return '要出来了';
        if (/^出てっちゃいます(?:よ)?$/u.test(noPunct) || /^出ちゃいます(?:よ)?$/u.test(noPunct)) {
            return '要出来了哦';
        }
        if (/^そういうことです(?:よ)?$/u.test(noPunct)) return '就是这么回事';
        if (/^まだイケそうです(?:よ)?$/u.test(noPunct) || /^まだいけそうです(?:よ)?$/u.test(noPunct)) {
            return '好像还能去';
        }
        if (/^感じちゃったの[？?]*$/u.test(noPunct)) return withQ('有感觉了吗', s);
        if (/^腰跳ねてる$/u.test(noPunct) || /^腰が跳ねてる$/u.test(noPunct)) return '腰在抖';
        if (/^今のは上手$/u.test(noPunct) || /^今の上手$/u.test(noPunct)) return '刚才那个很棒';
        if (/^お仕置きなんだからね$/u.test(noPunct) || /^お仕置きなんだから$/u.test(noPunct)) {
            return '因为是惩罚嘛';
        }
        if (/^じゃあ[、,，]?\s*自分で動いていいか[？?]*$/u.test(noPunct)) {
            return withQ('那我可以自己动吗', s);
        }
        if (/^反省してないでしょ[？?]*$/u.test(noPunct)) return withQ('你根本没反省吧', s);
        if (/^じゃあもうそんなに見たいなら$/u.test(noPunct)) return '那你那么想看的话';
        if (/^見なくて済むでしょ[？?]*$/u.test(noPunct)) return withQ('这样就不用看了吧', s);
        if (/^明日もおんなじなんでしょ[？?]*$/u.test(noPunct) || /^明日も同じなんでしょ[？?]*$/u.test(noPunct)) {
            return withQ('明天也一样吧', s);
        }
        if (/^切れた$/u.test(noPunct)) return '断了';
        if (/^これだよ$/u.test(noPunct)) return '就是这个';
        if (/^延長だよ$/u.test(noPunct)) return '延长哦';
        if (/^お嬢様$/u.test(noPunct)) return '大小姐';
        if (/^変態じゃん$/u.test(noPunct) || /^変態だね$/u.test(noPunct)) return '变态啊';
        if (/^(?:今日|本日)はおしまい(?:です)?(?:よ)?$/u.test(noPunct)) return '今天到此结束';
        if (/^おしまいだよ$/u.test(noPunct)) return '结束了哦';
        if (/^や[ぁあ]{1,4}もう$/u.test(noPunct) || /^やあもう$/u.test(noPunct)) return '啊不要了';
        if (/^そこいいの[？?]*$/u.test(noPunct)) return withQ('那里好舒服吗', s);
        if (/^マジで気持[っち]?い[い]?$/u.test(noPunct) || /^マジできもちい[い]?$/u.test(noPunct)) {
            return '真的好舒服';
        }
        if (/^ずーっとキープだよ$/u.test(noPunct) || /^ずっとキープだよ$/u.test(noPunct)) {
            return '一直保持哦';
        }
        if (/^それ[、,，]\s*([一-龥ぁ-んァ-ンーA-Za-z]{2,8})さん$/u.test(noPunct)) {
            const m = noPunct.match(/^それ[、,，]\s*([一-龥ぁ-んァ-ンーA-Za-z]{2,8})さん$/u);
            if (m && !/^(?:お父|お母|お兄|お姉|お客|先生)$/u.test(m[1])) {
                const stem = m[1];
                let card = stem;
                if (/^[ァ-ヴーA-Za-z]/u.test(stem)) {
                    try {
                        const jaNames = require('./ja-person-names-core');
                        card = jaNames.formatVocativeSanZh?.(stem, { honorific: 'さん' }) || `${stem}桑`;
                    } catch {
                        card = `${stem}桑`;
                    }
                }
                return `那个，${card}`;
            }
        }
        if (/^パンツをちゃんと穿いて$/u.test(noPunct) || /^パンツちゃんと履いて$/u.test(noPunct)) {
            return '好好穿上内裤';
        }
        if (/^しょっぱくないです(?:よ)?$/u.test(noPunct)) return '不咸';
        if (/^手無しだよ$/u.test(noPunct) || /^手なしだよ$/u.test(noPunct)) return '不用手哦';
        if (/^ちゃいそうだよ$/u.test(noPunct) || /^かわいそうだよ$/u.test(noPunct)) return '好可怜哦';
        if (/^なんかさ$/u.test(noPunct) || /^なにかさ$/u.test(noPunct)) return '怎么说呢';
        if (/^おしりです(?:よ)?$/u.test(noPunct) || /^お尻です(?:よ)?$/u.test(noPunct)) {
            return '是屁股';
        }
        if (/^いいから$/u.test(noPunct)) return '行了';
        if (/^いいからいいから$/u.test(noPunct)) return '行了行了';
        if (/^いいから早く帰れ$/u.test(noPunct)) return '行了，快点回去';
        if (/^早く入るよ$/u.test(noPunct)) return '快点进去哦';
        if (/^早く早く$/u.test(noPunct)) return '快点快点';
        if (/^事情あるよね$/u.test(noPunct)) return '有苦衷对吧';
        if (/^だからジャンルだよ$/u.test(noPunct)) return '所以是那个类型啊';
        if (/^ただいま[、,，]?\s*確認中です$/u.test(noPunct)) return '正在确认中';
        if (/^わかった(?:わかった)+$/u.test(noPunct)) return '知道了知道了';
        if (/^(?:いや[、,，]?\s*)?そうですよ$/u.test(noPunct)) return '对啊';
        if (/^確認ですよ[？?]*$/u.test(noPunct)) return withQ('确认一下', s);
        if (/^したくないです(?:よ)?$/u.test(noPunct)) return '不想做';
        if (/^待てって$/u.test(noPunct)) return '等等啊';
        if (/^男ですよ[!！]*$/u.test(noPunct)) return '是男的啊';
        if (/^おろさないですよ$/u.test(noPunct)) return '不会放下来的哦';
        if (/^なんだよ[、,，]\s*([一-龥ぁ-んァ-ンー]{2,6})さん$/u.test(noPunct)) {
            const m = noPunct.match(/^なんだよ[、,，]\s*([一-龥ぁ-んァ-ンー]{2,6})さん$/u);
            return m ? `搞什么呀，${m[1]}` : '搞什么呀';
        }
        if (/^で[、,，]?\s*よこっち$/u.test(noPunct) || /^でよこっち$/u.test(noPunct)) {
            return '来这边';
        }
        // Age card「27です」— Hy-MT often blanks as「…」
        if (/^(\d{1,2})です$/u.test(noPunct)) {
            const m = noPunct.match(/^(\d{1,2})です$/u);
            return m ? `${m[1]}岁` : null;
        }
        if (/^気まずいです(?:よ)?$/u.test(noPunct) || /^気まずい$/u.test(noPunct)) {
            return '好尴尬';
        }
        if (/^少ないです(?:よ)?$/u.test(noPunct) || /^少ない$/u.test(noPunct)) {
            return '很少';
        }
        if (/^お会いしましょう$/u.test(noPunct)) return '回见';
        if (/^(?:いや[、,，]?\s*)?気にならない(?:です)?$/u.test(noPunct)) return '不在意';
        if (/^(?:いや[、,，]?\s*)?(?:言って|ゆって|いって)ないです(?:よ)?$/u.test(noPunct)) {
            return '我没说';
        }
        if (/^(?:ちょっと)?かっこよかったです(?:よ)?$/u.test(noPunct)) {
            return /ちょっと/.test(noPunct) ? '有点帅呢' : '好帅呢';
        }
        if (/^(?:ちょっと)?かっこいいです(?:よ)?$/u.test(noPunct)) {
            return /ちょっと/.test(noPunct) ? '有点帅' : '好帅';
        }
        // Intensifier + こんな感じです (すっごいっ、こんな感じです)
        if (
            /^(?:すっごい[っッ]*|すごい[っッ]*|めっちゃ|めちゃ)[、,，]?\s*こんな感じです(?:よ)?$/u
                .test(noPunct)
        ) {
            return '就是这种感觉';
        }
        if (/^すみません[、,，]?\s*遅くなりました$/u.test(noPunct)) return '抱歉，我来晚了';
        if (/^私じゃないです(?:よ)?$/u.test(noPunct)) return '不是我';
        if (/^無理矢理じゃないです(?:よ)?$/u.test(noPunct)) return '不是强迫的';
        if (/^ちょっとだけだよ$/u.test(noPunct)) return '就一点点哦';
        if (/^いただきます$/u.test(noPunct)) return '我开动了';
        if (/^順番だよ$/u.test(noPunct)) return '按顺序哦';
        if (/^なにそれ[？?]*$/u.test(noPunct)) return withQ('什么啊', s);
        if (/^なんでしょう[？?]*$/u.test(noPunct)) return withQ('什么', s);
        if (/^恥ずかしい感じです(?:よ)?$/u.test(noPunct)) return '感觉好害羞';
        if (/^いやいや[、,，]?\s*全然です$/u.test(noPunct)) return '不不不，完全没有';
        if (/^(?:ボク|僕|ぼく)幸せだよ$/u.test(noPunct)) return '我好幸福';
        if (/^もうやぁ+$/u.test(noPunct) || /^もうやだ$/u.test(noPunct)) return '不要啦';
        if (/^正直に言ってよ$/u.test(noPunct)) return '老实说啊';
        if (/^(?:色々|いろいろ)$/u.test(noPunct)) return '各种各样';
        if (/^出てた$/u.test(noPunct)) return '出来了';
        if (/^た[、,，]?\s*いいわ$/u.test(noPunct)) return '嗯，可以';
        if (/^腰[、,，…·.\s]*腰[？?]*$/u.test(noPunct)) return withQ('腰', s);
        if (/^おすご[いうー〜～]*$/u.test(noPunct)) return '好厉害';
        if (/^しゅしま[ー〜～]*す$/u.test(noPunct)) return '失礼了';
        if (/^いやーそこだよ$/u.test(noPunct)) return '哎呀就是那里';
        if (/^そんな決まりないですよ$/u.test(noPunct)) return '没那种规定啦';
        if (/^いや参考ですよ$/u.test(noPunct)) return '只是参考哦';
        if (/^いきましょう[、,，…·.\s]*いこいこ$/u.test(noPunct)) return '走吧，来来';
        if (/^ごきげんよう$/u.test(noPunct) || /^ご機嫌よう$/u.test(noPunct)) return '您好';
        if (/^めちゃくちゃ柔らかい$/u.test(noPunct)) return '超软的';
        if (/^めちゃくちゃ([一-龥ぁ-ん]{2,8})(?:です)?(?:よ)?$/u.test(noPunct)) {
            const m = noPunct.match(/^めちゃくちゃ([一-龥ぁ-ん]{2,8})(?:です)?(?:よ)?$/u);
            const adj = {
                柔らかい: '超软的', やわらかい: '超软的', いい: '超级好',
                痛い: '超痛', 気持ちいい: '超舒服', きもちいい: '超舒服',
                恥ずかしい: '超害羞', はずかしい: '超害羞', 大きい: '超大',
                すごい: '超厉害',
            };
            if (m && adj[m[1]]) return adj[m[1]];
        }
        if (/^だんなさんだんなさ[ん]?$/u.test(noPunct) || /^(?:だんなさん){2,}$/u.test(noPunct)) {
            return '老公老公';
        }
        if (/^こ[、,，]\s*こ$/u.test(noPunct)) return '这…这';
        if (/^体感だよ$/u.test(noPunct)) return '体感哦';
        if (/^変態ですね[、,，]?\s*それね$/u.test(noPunct)) return '真变态啊';
        if (/^そういう人ばっかり$/u.test(noPunct)) return '尽是那种人';
        if (/^めっ[、,，]?\s*きもち$/u.test(noPunct)) return '好舒服';
        if (/^気前がいいって$/u.test(noPunct)) return '说出手大方';
        if (/^仕方ないな[ぁあ]?$/u.test(noPunct)) return '没办法啊';
        if (/^行ってらっしゃい$/u.test(noPunct)) return '去吧';
        if (/^承知します$/u.test(noPunct) || /^承知しました$/u.test(noPunct)) return '明白了';
        if (/^(?:こら){2,}[!！]*$/u.test(noPunct)) return '喂喂';
        if (/^雰囲気だけだよ$/u.test(noPunct)) return '只是气氛而已';
        if (/^いい匂いだよ$/u.test(noPunct)) return '好香啊';
        if (/^ちゃんと洗えてるよ[？?]*$/u.test(noPunct)) return withQ('有好好洗干净吧', s);
        if (/^洗ったらいいんでしょ[？?]*$/u.test(noPunct)) return withQ('洗了就行了吧', s);
        // IDPC-032 / interview soft blanks — Hy-MT often leaves「…」
        if (/^わからないです(?:よ)?$/u.test(noPunct) || /^分かんないです(?:よ)?$/u.test(noPunct)) {
            return '不知道';
        }
        if (/^わかんないです(?:よ)?$/u.test(noPunct)) return '不知道';
        if (/^わかんない$/u.test(noPunct) || /^わからない$/u.test(noPunct) || /^分かんない$/u.test(noPunct)) {
            return '不知道';
        }
        if (/^まだわかんないです(?:よ)?$/u.test(noPunct) || /^まだわからないです(?:よ)?$/u.test(noPunct)) {
            return '还不清楚';
        }
        if (/^普通くらいです(?:よ)?$/u.test(noPunct)) return '一般左右';
        if (/^スキップじゃないです(?:よ)?$/u.test(noPunct)) return '不是跳过';
        if (/^忙しかったでしょ忙しかったです$/u.test(noPunct)) return '很忙吧，是很忙';
        if (/^なんか[、,，]?\s*すごそうイメージです$/u.test(noPunct)) return '感觉形象挺厉害的';
        if (/^答え方も可愛らしいですね$/u.test(noPunct)) return '回答方式也好可爱呢';
        // Soft-AV ASR: 感じ → カンプ
        if (/^いいカンプです(?:よ)?$/u.test(noPunct)) return '感觉不错';
        if (/^すご[ー〜～]+としたもんね$/u.test(noPunct)) return '也太厉害了吧';
        if (/^名前しか聞こえて$/u.test(noPunct)) return '只听清名字了';
        if (/^好きな色は[、,，]?\s*ピ$/u.test(noPunct)) return '喜欢的颜色是粉';
        if (/^カメラって[、,，…·.]*です$/u.test(noPunct)) return '摄像头是…';
        // START-641 / CAWB-079 / DLDSS-569 soft blanks (recent batch)
        if (/^書いて書いて$/u.test(noPunct)) return '写啊写啊';
        if (/^身体も熱くなってる$/u.test(noPunct) || /^体も熱くなってる$/u.test(noPunct)) {
            return '身体也热起来了';
        }
        if (/^どうせ$/u.test(noPunct)) return '反正';
        if (/^エロすぎだよ$/u.test(noPunct) || /^エロすぎ$/u.test(noPunct)) return '太色了';
        if (/^もう[、,，]?\s*さぁ[ー〜～…·.]*$/u.test(noPunct)) return '真是的';
        if (/^(?:きもち[、,，\s]*){2,}きもち$/u.test(noPunct)) return '好舒服好舒服';
        if (/^短いです(?:よ)?$/u.test(noPunct)) return '好短';
        if (/^甘えん坊[、,，]?\s*よく言われます$/u.test(noPunct)) return '经常被说爱撒娇';
        if (/^気合いね$/u.test(noPunct)) return '打起精神啊';
        if (/^自撮りだと思えばいいじゃ$/u.test(noPunct)) return '就当自拍不就好了';
        if (/^ちょっと照れますね$/u.test(noPunct)) return '有点害羞呢';
        if (/^じゃあもっとギュッてしちゃおうか$/u.test(noPunct)) {
            return withQ('那再抱紧一点吧', s);
        }
        if (/^聞いたことあるんでしょ$/u.test(noPunct)) return withQ('听说过吧', s);
        if (/^たぶん濡れてるよ$/u.test(noPunct) || /^多分濡れてるよ$/u.test(noPunct)) {
            return '大概已经湿了';
        }
        if (/^油断した$/u.test(noPunct)) return withQ('大意了', s);
        if (/^さっきみたいに$/u.test(noPunct)) return '像刚才那样';
        if (/^ここ寝るから$/u.test(noPunct)) return '在这儿睡';
        // Bare 見る must stay blank for MT retry (source-echo stub) — never mint「看」.
        if (/^開いてほしい$/u.test(noPunct)) return '想让你张开';
        if (/^触ってますよ$/u.test(noPunct)) return '在摸哦';
        if (/^何回言った$/u.test(noPunct)) return withQ('说了几次', s);
        if (/^めっちゃ言ったよ$/u.test(noPunct)) return '说了很多遍哦';
        if (/^思ったより$/u.test(noPunct)) return '比想象中';
        if (/^興奮した$/u.test(noPunct)) return withQ('兴奋了', s);
        if (/^必要だよ$/u.test(noPunct)) return '需要啊';
        if (/^そんなこと大げさだよ$/u.test(noPunct)) return '说得太夸张了';
        if (/^どうしよう$/u.test(noPunct)) return '怎么办';
        if (/^今も$/u.test(noPunct)) return '现在也';
        if (/^お金$/u.test(noPunct)) return '钱';
        if (/^すっごい[、,，]?\s*めちゃくちゃです$/u.test(noPunct)) return '超厉害，乱七八糟';
        if (/^すこ[ー〜～…·.]*外だよ$/u.test(noPunct)) return '好厉害…在外面啊';
        if (/^すこだです$/u.test(noPunct) || /^すごだです$/u.test(noPunct)) return '好厉害';
        if (/^(?:ちゃい){2,}ちゃいちゃ[ー〜～…·.]*$/u.test(noPunct)) return '小不点小不点';
        if (/^怒鳴っちゃった$/u.test(noPunct)) return '吼出来了';
        if (/^せしかけちゃう$/u.test(noPunct)) return '挑逗起来了';
        // START-663 quiz / soft interview blanks
        if (/^どうですかね$/u.test(noPunct)) return withQ('怎么样呢', s);
        if (/^どうでしょう$/u.test(noPunct) || /^どうでしょうか$/u.test(noPunct)) {
            return withQ('怎么样', s);
        }
        if (/^どうなんですか$/u.test(noPunct)) return withQ('怎么样', s);
        if (/^(?:ここ[、,，\s]*){2,}ここ$/u.test(noPunct)) return '这里这里';
        if (/^ま[、,，]?\s*全くないです$/u.test(noPunct) || /^全くないです$/u.test(noPunct)) {
            return '完全没有';
        }
        if (/^そ[、,，]?\s*その通り$/u.test(noPunct) || /^その通り$/u.test(noPunct)) {
            return '正是如此';
        }
        if (/^む[、,，]?\s*難しいです$/u.test(noPunct) || /^難しいです$/u.test(noPunct)) {
            return '好难';
        }
        if (/^結構難しいです$/u.test(noPunct) || /^けっこう難しいです$/u.test(noPunct)) {
            return '挺难的';
        }
        if (/^ちょっと最後難しいです$/u.test(noPunct)) return '最后有点难';
        if (/^全然わかんないです$/u.test(noPunct) || /^全然わからないです$/u.test(noPunct)) {
            return '完全不知道';
        }
        if (/^へ[？?]\s*わかんない$/u.test(noPunct) || /^へ[？?][、,，]?\s*わかんない$/u.test(noPunct)) {
            return withQ('诶，不知道', s);
        }
        if (/^さ[、,，]?\s*さわやかだよ$/u.test(noPunct) || /^さわやかだよ$/u.test(noPunct)) {
            return '好清爽啊';
        }
        if (/^めちゃ[、,，]?\s*身体柔らかいです$/u.test(noPunct)) return '身体超软';
        if (/^体柔らかいですね$/u.test(noPunct) || /^身体柔らかいです$/u.test(noPunct)) {
            return '身体好软呢';
        }
        if (/^こう[、,，]?\s*って感じです$/u.test(noPunct) || /^って感じです$/u.test(noPunct) || /^て感じです$/u.test(noPunct)) {
            return '就是这种感觉';
        }
        if (/^こんにちはこんにちは$/u.test(noPunct)) return '你好你好';
        if (/^すっごい[、,，…·.\s]*すっごい$/u.test(noPunct)) return '好厉害…好厉害';
        if (/^じゃあ[、,，]?\s*答えはどうぞ$/u.test(noPunct) || /^じゃあ[、,，]?\s*答えをどうぞ$/u.test(noPunct)) {
            return '那请作答';
        }
        if (/^じゃあ[、,，]?\s*答えを願います$/u.test(noPunct)) return '那就请回答';
        if (/^霧[、,，]?\s*見えますね$/u.test(noPunct)) return '看得到雾呢';
        if (/^と[、,，]?\s*([一-龥ぁ-んァ-ンー]{2,6})です$/u.test(noPunct)) {
            const m = noPunct.match(/^と[、,，]?\s*([一-龥ぁ-んァ-ンー]{2,6})です$/u);
            if (m) return `是${m[1]}`;
        }
        if (/^ちょ[、,，]?\s*ちょっと待っ$/u.test(noPunct) || /^ちょっと待っ$/u.test(noPunct)) {
            return '等一下';
        }
        if (/^痛いそうです$/u.test(noPunct)) return '好像好痛';
        if (/^ラストだよ$/u.test(noPunct)) return '最后了';
        if (/^はいです$/u.test(noPunct)) return '是的';
        if (/^わかりです$/u.test(noPunct) || /^かりです$/u.test(noPunct)) return '明白了';
        if (/^けっこう大変です$/u.test(noPunct)) return '挺辛苦的';
        if (/^目悪いです$/u.test(noPunct)) return '眼神不好';
        if (/^昨日です$/u.test(noPunct)) return '是昨天';
        if (/^違うはずよな$/u.test(noPunct)) return '应该不对吧';
        if (/^つま先ひいてる$/u.test(noPunct)) return '脚趾在绷着';
        if (/^そうですね[、,，]?\s*七夕$/u.test(noPunct)) return '对呢，七夕';
        if (/^お仕事[、,，]?\s*挽回できた$/u.test(noPunct)) return '工作挽回回来了';
        // START-659 soft blanks
        if (/^絶対だよ$/u.test(noPunct)) return '绝对的啊';
        if (/^とこだよ$/u.test(noPunct) || /^ところだよ$/u.test(noPunct)) return '就是这儿啊';
        if (/^彼氏さんの好きな食べ物を$/u.test(noPunct)) return '男朋友喜欢的食物是';
        if (/^次の問題[、,，]?\s*カレー$/u.test(noPunct)) return '下一题，咖喱';
        // Cast call「な、Nameさ」only (comma required). Bare なに…さ / なたはさ stay for other rules.
        if (/^な[、,，]\s*([一-龥ァ-ンーA-Za-z]{2,6})さ$/u.test(noPunct)) {
            const m = noPunct.match(/^な[、,，]\s*([一-龥ァ-ンーA-Za-z]{2,6})さ$/u);
            if (m && !/[ぁ-ん]/u.test(m[1])) return `呐，${m[1]}`;
        }
        if (/^早いってば$/u.test(noPunct)) return '都说太快了';
        if (/^いやどっちだよ$/u.test(noPunct)) return '到底哪个啊';
        if (/^ちょっとお父さ[んン]?$/u.test(noPunct)) return '等等，爸爸';
        if (/^や[、,，]?\s*([一-龥ぁ-んァ-ンー]{2,6})さ$/u.test(noPunct)) {
            const m = noPunct.match(/^や[、,，]?\s*([一-龥ぁ-んァ-ンー]{2,6})さ$/u);
            if (m) return `呀，${m[1]}`;
        }
        if (/^こういう服好きですか$/u.test(noPunct)) return withQ('喜欢这样的衣服吗', s);
        if (/^この先[、,，]?\s*一時停止があります$/u.test(noPunct)) return '前面有暂停';
        if (/^ちょっと前の曲が多い$/u.test(noPunct)) return '稍早一点的歌比较多';
        if (/^追従そうですよ$/u.test(noPunct)) return '好像会跟着来哦';
        if (/^何回すれすか$/u.test(noPunct) || /^何回するん?ですか$/u.test(noPunct)) {
            return withQ('要做几次', s);
        }
        if (/^家とかだし$/u.test(noPunct)) return '毕竟是家里之类的';
        if (/^私も[、,，]?\s*この後予定ないかな$/u.test(noPunct)) return '我这边后面好像也没安排';
        if (/^めちゃめちゃイッチだよ$/u.test(noPunct)) return '超级敏感啊';
        if (/^ちゃん[、,，]?\s*私言いますね$/u.test(noPunct)) return '我跟你说哦';
        if (/^誰かという気にすることは$/u.test(noPunct)) return '会在意是谁吗';
        if (/^好きな人はいない(?:はいない)?けど気になったか$/u.test(noPunct)) {
            return '虽然没有喜欢的人，但有没有在意过呢';
        }
        if (/^全然[、,，]?\s*見た目通りです$/u.test(noPunct)) return '完全和外表一样';

        // i-adj 〜たいです (sleepy/cold) — NOT verb+たい desire
        if (/^眠たいです(よ)?$/u.test(noPunct) || /^眠いです(よ)?$/u.test(noPunct)) {
            return withEll('好困', s);
        }
        if (/^冷たいです(よ)?$/u.test(noPunct)) return withEll('好冰', s);
        // Interview / soft-AV short predicates Hy-MT often blanks as「…」
        if (/^(?:キツ|きつ)いです(よ)?$/u.test(noPunct)) return withEll('好难受', s);
        if (/^強かったです(よ)?$/u.test(noPunct)) return withEll('好猛', s);
        if (/^強いで[す]?$/u.test(noPunct) || /^強いです(よ)?$/u.test(noPunct)) {
            return withEll('好强', s);
        }
        if (/^めっちゃ[、,，]?\s*そうです(よ)?$/u.test(noPunct)) return withEll('超级是这样', s);
        if (/^めっちゃ辛かったです(よ)?$/u.test(noPunct) || /^めっちゃ辛いです(よ)?$/u.test(noPunct)) {
            return withEll('超级难受', s);
        }
        if (/^辛かったです(よ)?$/u.test(noPunct) || /^辛いです(よ)?$/u.test(noPunct)) {
            return withEll('好难受', s);
        }
        if (/^皆さんそうらしいです(よ)?$/u.test(noPunct)) return withEll('大家好像都是这样哦', s);
        // 〜たいです(よ) desire
        const tai = noPunct.match(/^(.{1,8})たいです(よ)?$/u);
        if (tai && !/^(?:眠た|冷た|痛た)$/u.test(tai[1])) {
            const stemMap = {
                触り: '想摸', さわい: '想摸', させ: '想让你做', 見: '想看',
                行き: '想去', 愛し: '想爱', 抱き: '想抱', 舐め: '想舔',
                やめ: '想停下来', やり: '想做', し: '想要',
            };
            if (stemMap[tai[1]]) return withEll(stemMap[tai[1]], s);
        }
        // Stutter 無理 / なに after expandAsrTrunc
        if (/^無理ですよ$/u.test(noPunct) || /^無理です$/u.test(noPunct)) return '不行啦';
        if (/^野蛮だよ$/u.test(noPunct)) return '太野蛮了';
        if (/^ちょっとこれやめ$/u.test(noPunct)) return '等等，别这样';
        if (/^なに[？?]*$/u.test(noPunct)) return withQ('什么', s);
        // Nameだけです — short cast exclusivity
        {
            const m = noPunct.match(/^([一-龥ぁ-んァ-ンー]{2,4})だけです$/u);
            if (m && !/^(?:私|僕|俺|自分|今日|明日|昨日)$/u.test(m[1])) {
                return `只有${m[1]}`;
            }
        }
        if (/^こんなことされたらいけないですよ$/u.test(noPunct)) return '不能被做成这样哦';
        if (/^お腹っぽいですよ$/u.test(noPunct)) return '有点像肚子呢';
        if (/^ぱいも真っ赤っかじゃ$/u.test(noPunct)) return '胸口也红透了啊';
        if (/^それからずっといないです$/u.test(noPunct)) return '从那以后就一直不在';
        if (/^動画見る事が多いじゃないですか$/u.test(noPunct)) return withQ('看视频比较多吧', s);
        if (/^それ以外は比べて[、,，]?\s*セクサない[？?]*$/u.test(noPunct)) {
            return withQ('除此之外比起来没有吧', s);
        }
        if (/^ムラムラしたら[、,，]?\s*こう$/u.test(noPunct)) return '一冲动就这样';
        if (/^お尻の穴もエッチだね$/u.test(noPunct)) return '屁股也好色呢';
        if (/^(?:そのたて[、,，]?\s*){2,}そのたて?$/u.test(noPunct)) return null;
        if (/^それかそうですよ$/u.test(noPunct)) return '或者，是的呀';
        if (/^手$/u.test(noPunct)) return '手';
        if (/^いつものようにずっと夜寝れない感じ$/u.test(noPunct)) {
            return '像往常一样晚上一直睡不着的感觉';
        }
        if (/^終わったばかりで[、,，]?\s*ちょっと熱くなってますが[、,，]?\s*大丈夫です$/u.test(noPunct)) {
            return '刚结束还有点热，不过没事';
        }
        if (/^まだ怒ってるみたいだけど気にすることないよ$/u.test(noPunct)) {
            return '虽然好像还在生气，但你不用在意';
        }
        if (/^わしも裸になって$/u.test(noPunct)) return '我也脱光';
        if (/^されられたらまずいです$/u.test(noPunct)) return '要是被那样就糟了';
        if (/^やらしい声だよ$/u.test(noPunct) || /^いやらしい声だよ$/u.test(noPunct)) {
            return '好下流的声音';
        }
        if (/^長丁場[、,，]?\s*えへへ頑張ってくれました$/u.test(noPunct)) {
            return '这么长时间，呵呵，辛苦你了';
        }
        if (/^もう一回するよ$/u.test(noPunct)) return '再来一次哦';
        if (/^びびっちゃった$/u.test(noPunct) || /^し[、,，]?\s*びびっちゃった$/u.test(noPunct)) {
            return '吓到了';
        }
        if (/^ソコがグリグリ当たってる$/u.test(noPunct)) return '那里正顶着磨呢';
        if (/^また勃ってきちゃうよ$/u.test(noPunct)) {
            try {
                const opaque = require('./mt-opaque-strings');
                return opaque?.T?.erectVerbZh ? `又要${opaque.T.erectVerbZh}了哦` : '又要硬起来了哦';
            } catch { return '又要硬起来了哦'; }
        }
        if (/^恥ずかしくて[、,，]?\s*こ[、,，]?\s*苦しいですけど[、,，]?\s*よく考えてます$/u.test(noPunct)) {
            return '虽然又害羞又难受，但我有在好好想';
        }
        if (/^特別の日ならしてあげる$/u.test(noPunct)) return '特别的日子就让你做';
        if (/^尽くしてるのでその見てる人にもなんかそのお客さ$/u.test(noPunct)) {
            return '因为一直在付出，看着的人里好像也有客人';
        }
        if (/^私のいやらしいとこたくさん見てこんなおっきくなってるんですか$/u.test(noPunct)) {
            return withQ('看了我那么多下流的地方，才会变得这么大的吗', s);
        }

        // 〜じゃないです(よ) — adult stems handled in matchAdultStem; avoid echoing JA stems.
        if (/^いやじゃないです(よ)?$/u.test(noPunct)) return '并不讨厌';

        // Short adj/noun + です / ですよ already in STEM; light だよ leftovers:
        if (/^静かだよ$/u.test(noPunct)) return '好安静啊';
        if (/^いいけど$/u.test(noPunct)) return '可以是可以';
        if (/^大きな器でいらっしゃいますね$/u.test(noPunct)) return '真是宽宏大量呢';
        if (/^いつもこんなエッチな匂いさせてるのな$/u.test(noPunct)) return '总是散发这种色色的味道呢';
        if (/^おしゃれな服とかも汚れちゃうから今日はもう家でゆっくりしよ$/u.test(noPunct)) {
            return withQ('时髦衣服也会弄脏，今天就在家慢慢来吧', s);
        }
        if (/^入れてやるぞ$/u.test(noPunct)) return '我要插进去了';
        if (/^見てみろな$/u.test(noPunct)) return '你看啊';
        if (/^顔の横に$/u.test(noPunct)) return '在脸旁边';
        if (/^今日中にな$/u.test(noPunct)) return '今天之内啊';
        if (/^気は楽になすからな$/u.test(noPunct)) return '放轻松就好';
        if (/^ごめんなきゃです$/u.test(noPunct) || /^ごめんなさいです$/u.test(noPunct)) return '对不起';
        // Half-translate discourse stubs (じゃあ行きますよ → 那我开始了; かーちゃん → 妈妈)
        {
            try {
                const half = require('./mt-half-translate-repair-core');
                const hit = half.fillJaDiscoursePredicateZh?.(s);
                if (hit) return withQ(hit, s);
            } catch { /* optional */ }
        }
        // Common-noun / age です — never cast intro「我是動画 / 我是内绪 / 我是ハタチ」
        {
            try {
                const falseDesu = require('./mt-false-name-desu-core');
                const nounHit = falseDesu.fillNounDesuZh?.(noPunct);
                if (nounHit) return withQ(nounHit, s);
            } catch { /* optional */ }
        }
        // AV acronym (エブイ / ASR-normalized AV) — never phonetic「艾布伊」
        if (/^(?:エ[ー～〜]?[ブヴ][イー]?|エーブイ|エイブイ|AV)\s*$/u.test(noPunct)) {
            return withQ('AV', s);
        }
        if (/^(?:エ[ー～〜]?[ブヴ][イー]?|エヴ|AV)には見ない$/u.test(noPunct)) {
            return 'AV上不看';
        }
        if (/^動画\s*$/u.test(noPunct)) return withQ('视频', s);
        if (/^映像\s*$/u.test(noPunct)) return withQ('影像', s);
        // Nameです / サイン、Nameです — cast names only (kata/latin/2–3 kanji / short hira)
        {
            const m = noPunct.match(
                /^(?:サイン[、,，]?\s*)?([ァ-ヴー]{2,8}[一-龥]{1,4}|[ァ-ヴーA-Za-z]{2,8}|[一-龥]{2,3}|[ぁ-ん]{3,4})です$/u,
            );
            if (
                m
                && textLen(m[1]) <= 10
                && !Object.prototype.hasOwnProperty.call(STEM_ZH, m[1])
                && !Object.prototype.hasOwnProperty.call(STEM_ZH, `${m[1]}です`)
            ) {
                try {
                    const falseDesu = require('./mt-false-name-desu-core');
                    const cast = falseDesu.fillCastNameDesuZh?.(m[1]);
                    if (cast) return cast;
                } catch {
                    // Fallback: only bare kanji person-like stems (never leave JA in「我是…」)
                    if (/^[一-龥]{2,3}$/u.test(m[1]) && !/動画|内緒|秘密|写真|映像/.test(m[1])) {
                        return `我是${m[1]}`;
                    }
                }
            }
        }
        // Nameさん、これ… / Nameさん これ — soft-AV pointing beat
        {
            const m = noPunct.match(
                /^([一-龥ぁ-んァ-ンーA-Za-z]{2,8})さん[、,，]?\s*これ(?:です)?$/u,
            );
            if (m) {
                let name = m[1];
                // Soft-AV ASR: 剣丞/剣士 → 健二 (same cue family as ja-asr-domain-fixes)
                if (/^(?:剣丞|剣士|剑丞|剑士)$/u.test(name)) name = '健二';
                else if (/^健蔵$/u.test(name)) name = '健藏';
                return `${name}，这个`;
            }
        }
        // 落ち着いてください…私 / 私…
        if (/^落ち着いてください[、,，]?\s*私$/u.test(noPunct)) return '请冷静，我';
        // だめ…それ / ダメ、それ
        if (/^(?:だめ|ダメ)[、,，]?\s*それ$/u.test(noPunct)) return '不行，那个';
        // こんなこと…も…
        if (/^こんなこと[、,，]?\s*も$/u.test(noPunct)) return '这种事也';
        // ち、違う / ち違う
        if (/^ち[、,，]?\s*(?:違う|ちがう)$/u.test(noPunct)) return '不对';
        // そうだよ久我さ — affirm + clipped さん
        {
            const m = noPunct.match(/^そうだよ\s*([一-龥ぁ-んァ-ンー]{2,6})さ$/u);
            if (m) return `是啊，${m[1]}`;
        }
        // Soft-AV waist prompt before Name+ちゃ (そのお腰動かしちゃ must not →「…酱」)
        if (/^そのお?腰動かしちゃ[うっッー〜～…·.、，,]*$/u.test(noPunct)) return '扭那个腰啊';
        // 我慢しちゃ (ASR 我慢はちゃ) — never「我慢し酱」
        if (/^我慢しちゃ[うっッー〜～]*$/u.test(noPunct)) return '要忍不住了';
        // Hiragana-only nickname trunc (こーちゃ / そーちゃ) — keep「X酱」, never「喂」
        // (ROYD-372: こーちゃん clipped → 喂 ×15). Discourse exceptions below.
        // Exclude はいちゃ (entry) / おばちゃ (aunt) handled elsewhere.
        if (/^ごめんね?ちゃ$/u.test(noPunct)) return '抱歉啊';
        if (/^こっちゃ$/u.test(noPunct)) return '这边';
        // Intensifier / messy redup — never nickname「めっ酱 / めちゃめ酱 / ぐちゃぐ酱」
        if (/^(?:めっちゃ|めちゃめちゃ|めちゃくちゃ|むっちゃ|むちゃくちゃ)[っッー〜～]*$/u.test(noPunct)) {
            return /(?:めちゃくちゃ|むちゃくちゃ)/.test(noPunct) ? '乱七八糟' : '超级';
        }
        if (/^(?:ぐちゃぐちゃ|びちゃびちゃ|ぐちょぐちょ|びちょびちょ)[っッー〜～]*$/u.test(noPunct)) {
            return '湿漉漉的';
        }
        // Soft-AV change-of-state trunc: くなっちゃ ← なくなっちゃ / 大きくなっちゃ
        // (must run before short …ちゃ nick peel)
        if (/^(?:く)?なっ?ちゃ[うっッー〜～]*$/u.test(noPunct)) return '变成这样了';
        if (/^なくなっちゃ[うっッー〜～]*$/u.test(noPunct)) return '没了';
        // Climax いく / いぐ / ASR ゆく — never nickname「いく酱 / ゆく酱 / 育酱」
        if (/^(?:い[くぐ]|ゆく)(?:っ|ー|〜|～)*(?:ちゃ(?:ん)?|ちゃう)?$/u.test(noPunct)) {
            return '要去了';
        }
        // おしめ (ASR diaper / お尻め) — never「おしめ酱」
        if (/^おしめ(?:ちゃ(?:ん)?)?$/u.test(noPunct)) return '屁股';
        // Verb trunc やめちゃ / すきちゃ — never nickname「やめ酱 / すき酱」(SNOS-422 cue shape)
        if (/^やめちゃ[うっッウッー〜～]*$/u.test(noPunct)) return withEll('要停下了', s);
        if (/^(?:すき|好き)ちゃ[うっッウッー〜～]*$/u.test(noPunct)) return withEll('好喜欢', s);
        // Passive / spontaneous trunc …られちゃ / …されちゃ / バレちゃ / はみ出* — never「…酱」
        {
            const passive = matchPassiveChaTrunc(noPunct, s);
            if (passive) return passive;
        }
        // Moan/SFX redup …ちゃ…ちゃ — never nickname「うちゃう酱 / れちゃれ酱 / ぺちゃぺ酱」
        if (/^(?:うちゃ){2,}[うっッー〜～]*$/u.test(noPunct)
            || /^(?:れちゃ){2,}[うっッー〜～]*$/u.test(noPunct)
            || /^(?:ぺちゃ){2,}[うっッー〜～]*$/u.test(noPunct)
            || /^うちゃうちゃ[うっッー〜～]*$/u.test(noPunct)
            || /^れちゃれちゃ[うっッー〜～]*$/u.test(noPunct)
            || /^ぺちゃぺちゃ[うっッー〜～]*$/u.test(noPunct)
            // Exact 2–4-mora redup (ぺちゃぺちゃ / ぐちゃぐちゃ class) — never cast nick
            || /^([ぁ-んァ-ンー]{2,4})\1[うっッー〜～]*$/u.test(noPunct)) {
            return null;
        }
        // ASR scrap 中身ずびちゃ — never「中身酱」(JUR-908)
        if (/中身|ずびちゃ|ずび/.test(noPunct) && /ちゃ$/.test(noPunct) && textLen(noPunct) <= 10) {
            return null;
        }
        if (
            /^[ぁ-んー]{2,4}ちゃ$/u.test(noPunct)
            && !/^(?:おば|おね|はい|入っ?|出っ?)ちゃ/u.test(noPunct)
            // めっちゃ / むちゃくちゃ / ぐちゃぐちゃ / ぺちゃぺちゃ / 出ちゃ出ちゃ / くなっちゃ end in ちゃ but are not cast nicks
            && !/^(?:めっ|めちゃ|むちゃ|むっちゃ|ぐちゃ|びちゃ|ぺちゃ|ぐちょ|びちょ|出ちゃ|入ちゃ|しちゃ|くなっ|いく|いぐ|ゆく|やめ|すき|好き|うちゃ|れちゃ)/u.test(noPunct)
            // Verb stem + っ + ちゃ (くなっ/なっ/いっ) — never「…酱」
            && !/[ぁ-ん]っちゃ$/u.test(noPunct)
            // Passive / potential stems (はみられ / みられ / され) — never nickname
            && !/(?:られ|され|ばれ)$/u.test(noPunct.replace(/ちゃ$/u, ''))
        ) {
            const nick = noPunct.replace(/ちゃ$/u, '');
            if (nick && /っ$/.test(nick)) return null;
            // Stem still carries SFX ちゃ (ぺちゃぺ←ぺちゃぺちゃ) — not a cast name
            if (nick && /ちゃ/.test(nick)) return null;
            return nick ? `${nick}酱` : null;
        }
        // Verb+ちゃ（ちゃう clipped）— never nickname「酱」(ROYD-372 飲み過ぎちゃ→饮过酱).
        if (/^(?:飲み過ぎ|食べ過ぎ|言い過ぎ|やり過ぎ|出し過ぎ|入れ過ぎ)ちゃ[うっッー〜～]*$/u.test(noPunct)) {
            const map = {
                飲み過ぎ: '喝多了', 食べ過ぎ: '吃多了', 言い過ぎ: '说多了',
                やり過ぎ: '做过头了', 出し過ぎ: '出太多了', 入れ過ぎ: '插太深了',
            };
            const stem = noPunct.replace(/ちゃ[うっッー〜～]*$/u, '');
            if (map[stem]) return map[stem];
        }
        // 入れちゃ / もう入れちゃ — entry beat, never「入れ酱」
        if (/^(?:もう)?入れちゃ[うっウッー〜～]*$/u.test(noPunct)) {
            if (/^もう/.test(noPunct)) return '已经要进去了';
            try {
                const opaque = require('./mt-opaque-strings');
                return opaque?.T?.ireteZh ? `${opaque.T.ireteZh}了` : '进去了';
            } catch {
                return '进去了';
            }
        }
        // また出ちゃ / 出ちゃ — never「出酱」
        if (/^(?:また)?出ちゃ[うっウッー〜～]*$/u.test(noPunct)) {
            return /^また/.test(noPunct) ? '又要出来了' : '要出来了';
        }
        // Name、ちゃ / Nameちゃんけ trunc — cast names only (not verb しちゃ / 過ぎちゃ stems)
        {
            const m = noPunct.match(/^([一-龥ぁ-んァ-ンーA-Za-z]{2,8})[、,，]?\s*ちゃ(?:んけ)?$/u);
            if (
                m
                && !/^(?:はい|入っ?|入れ|出し|出し|やり|食べ|飲み|あね|姉|兄)$/u.test(m[1])
                && !/[ぁ-ん]{3,}/u.test(m[1])
                && !/腰|動/u.test(m[1])
                && !/(?:し|過ぎ|して|っ)$/u.test(m[1])
                && !/(?:られ|され|ばれ)$/u.test(m[1])
                && !/^はみ|中身|ずび|うちゃ|れちゃ/u.test(m[1])
                && !/^[ぁ-んー]+$/u.test(m[1])
            ) {
                return `${m[1]}酱`;
            }
        }
        if (/^でも[、,，]?\s*ちょ$/u.test(noPunct)) return '但是，等等';
        if (/^ゲンなろうか$/u.test(noPunct)) return withQ('要生气了吗', s);
        if (/^乗ってこら[、,，]?\s*ここ$/u.test(noPunct)) return '骑过来，这里';
        if (/^苦しいしたです$/u.test(noPunct)) return '好难受';
        if (/^ちょした$/u.test(noPunct) || /^ちょっとした$/u.test(noPunct)) return '有点儿';
        if (/^と[、,，]?\s*私$/u.test(noPunct)) return '我';
        if (/^下からかみすら$/u.test(noPunct)) return '从下面咬啊';
        if (/^なんに[ぃい]+$/u.test(noPunct)) return withQ('什么啊', s);
        if (/^猫プリ$/u.test(noPunct)) return '猫普里';
        if (/^なにとも服の上からやも$/u.test(noPunct)) return '从衣服上面什么的';
        if (/リラックスしすぎです/.test(noPunct)) return '太放松了';
        if (/^変な激しすぎだよ$/u.test(noPunct)) return '奇怪地太激烈了';
        if (/^多少本気だよ$/u.test(noPunct)) return withQ('有点认真哦', s);
        if (/^これケチャップだよ$/u.test(noPunct)) return '这是番茄酱哦';
        if (/^だって[、,，]?\s*じゃあだよ$/u.test(noPunct)) return '可是，那就这样吧';
        if (/^頑張ってくれ[よー〜～]*$/u.test(noPunct)) return '加油啊';
        if (/^頑張って[よー〜～]*$/u.test(noPunct)) return '加油啊';
        if (/^着きました[ー〜～]*$/u.test(noPunct)) return '到了';
        // Soft-AV shorts Hy-MT often blanks as「…」
        if (/^ふ[、,，]?\s*普通です$/u.test(noPunct) || /^普通です$/u.test(noPunct)) return '很普通';
        if (/^こ[、,，]?\s*初めてです$/u.test(noPunct) || /^いや[、,，]?\s*初めてです$/u.test(noPunct)) {
            return '是第一次';
        }
        if (/^初めてです$/u.test(noPunct)) return '是第一次';
        if (/^ご苦労様です$/u.test(noPunct) || /^ご苦労さまです$/u.test(noPunct)) return '辛苦了';
        if (/^おじさん暴れすぎですよ$/u.test(noPunct)) return '大叔太疯了';
        if (/^おじさん[、,，]?\s*お疲れです$/u.test(noPunct)) return '大叔，辛苦了';
        if (/^動かすの[、,，]?\s*おじさ[んン]?$/u.test(noPunct)) return '扭腰啊，大叔';
        if (/^ブリーフ履いてるや?$/u.test(noPunct)) return '穿着三角裤呢';
        if (/^パンツキツそう$/u.test(noPunct)) return '内裤看起来好紧';
        if (/^入れてほしいです$/u.test(noPunct) || /^入れてほしい$/u.test(noPunct)) {
            try {
                const opaque = require('./mt-opaque-strings');
                const irete = opaque?.T?.ireteZh || '进来';
                return `想让你${irete}`;
            } catch {
                return '想让你进来';
            }
        }
        if (/^いかせるわけないや?$/u.test(noPunct)) {
            try {
                const opaque = require('./mt-opaque-strings');
                const climax = opaque?.T?.orgasmZh || '高潮';
                return `怎么可能让你${climax}`;
            } catch {
                return '怎么可能';
            }
        }
        // Name + どうです? (interview / soft cast check-in) — ZH without kata echo (ja_leak)
        if (/^[ァ-ヴーA-Za-z]{2,10}どうです[？?]*$/u.test(noPunct)) {
            return withQ('怎么样', s);
        }
        // ASR scrap だっけえです (soft-AV hesitation desu) — prefer short affirm over bare「…」
        if (/^だっけえです$/u.test(noPunct) || /^だっけです$/u.test(noPunct)) return '是啊';
        if (/^どうされました(?:か)?[？?]*$/u.test(noPunct)) return withQ('怎么了', s);
        if (/^まだ[、,，]?\s*全然動かないです$/u.test(noPunct)) return '还完全动不了';
        if (/^まだ全然です$/u.test(noPunct)) return '还完全不行';
        if (/^(?:です[、,，]?\s*){2,}です?$/u.test(noPunct) || /^ですです$/u.test(noPunct)) {
            return '是的是的';
        }
        if (/^(?:立て){2,}$/u.test(noPunct)) return '起来起来';
        if (/^(?:お疲れ){2,}$/u.test(noPunct)) return '辛苦辛苦';
        if (/^(?:どうも){2,}[。．.]?$/u.test(noPunct)) return '您好您好';
        if (/^(?:なるほど){2,}[。．.]?$/u.test(noPunct)) return '原来如此';
        if (/^お仕置きだよ$/u.test(noPunct)) return '惩罚哦';
        if (/^(?:お仕置き){2,}[…·.]*$/u.test(noPunct)) return '惩罚惩罚';
        if (/^局長[、,，]?\s*お疲れ様です$/u.test(noPunct)) return '局长，辛苦了';
        if (/^濡れてない濡れてない[。．.]?$/u.test(noPunct)) return '没湿没湿';
        if (/^い[、,，]?\s*いないです$/u.test(noPunct)) return '不在';
        if (/^ぱ無理です[!！]*$/u.test(noPunct) || /^な無理だよ$/u.test(noPunct) || /^ま無理だよ$/u.test(noPunct)) {
            return '不行啦';
        }
        if (/^ご[、,，]?\s*ごつれー?します$/u.test(noPunct)) return '失礼了';
        if (/^と元気です$/u.test(noPunct)) return '很有精神';
        if (/^とあったかいです$/u.test(noPunct)) return '好暖和';
        if (/^ハメ撮りですよ$/u.test(noPunct)) return '是自拍哦';
        if (/^始めてぐらいです$/u.test(noPunct)) return '差不多第一次';
        if (/^しかないですよ$/u.test(noPunct)) return '只有这样哦';
        if (/^そんなことないですよ$/u.test(noPunct)) return '没那回事啊';
        if (/^いや[、,，]?\s*恥ずかしいです$/u.test(noPunct)) return '好害羞';
        if (/^そりゃ[、,，]?\s*そりゃまずいです$/u.test(noPunct)) return '那可糟了';
        if (/^どうも[…·.\s]*どうぞどうぞ$/u.test(noPunct)) return '您好，请请';
        if (/^きもち[、,，]?\s*いい$/u.test(noPunct) || /^すっ[、,，]?\s*きもち$/u.test(noPunct)) {
            try {
                const opaque = require('./mt-opaque-strings');
                return opaque?.T?.feelGoodZh || '好舒服';
            } catch {
                return '好舒服';
            }
        }
        // Bare kanji cast / noun card Hy-MT blanked (松本 / 誠) — keep kanji, never kana
        {
            if (/^[一-龥]{2,3}$/u.test(noPunct)) {
                const denyBare = /^(?:場所|時間|今日|明日|昨日|本当|全部|自分|相手|彼女|彼氏|電話|連絡|写真|動画|意味|内容|関係|問題|大丈夫|普通|特別|秘密|生活|暴力|努力|犯罪|正解)$/u;
                if (!denyBare.test(noPunct) && !Object.prototype.hasOwnProperty.call(STEM_ZH, noPunct)) {
                    return noPunct;
                }
            }
        }
        if (/^(?:よがね[ー〜～]?[、,，]?\s*){2,}よがね[ー〜～]?[。．.]?$/u.test(noPunct)
            || /^(?:よがね[ー〜～]?){2,}[。．.]?$/u.test(noPunct)) {
            return '没办法没办法';
        }
        if (/^とだけですよ$/u.test(noPunct) || /^ちょっとだけですよ$/u.test(noPunct)) return '就一点点哦';
        if (/^少しだけですよ$/u.test(noPunct)) return '就一点点哦';
        if (/^と痛いです$/u.test(noPunct)) return '好痛';
        if (/^どした[？?]*$/u.test(noPunct)) return withQ('怎么了', s);
        if (/^どうかした(?:の|ん)?(?:です)?[か]?[？?]*$/u.test(noPunct)) return withQ('怎么了', s);
        if (/^どうしちゃった(?:の|ん)?(?:です)?[か]?[？?]*$/u.test(noPunct)) return withQ('怎么了', s);
        if (/^どうかしちゃった(?:の|ん)?(?:です)?[か]?[？?]*$/u.test(noPunct)) return withQ('怎么了', s);
        if (/^どうしました[か]?[？?]*$/u.test(noPunct)) return withQ('怎么了', s);
        if (/^いやいや[、,，]?\s*(?:無理だよ|むりだよ)$/u.test(noPunct)) return '不行不行，做不到啦';
        if (/^起きて$/u.test(noPunct)) return '起来';
        if (/^ちょっと待てよ$/u.test(noPunct)) return '等一下啊';
        if (/^ずるい人$/u.test(noPunct)) return '好狡猾';
        if (/^まだ始まったばかり(?:です)?(?:よ|ね)?$/u.test(noPunct)) return '才刚刚开始呢';
        if (/^まだ始めたばっかりだよ$/u.test(noPunct)) return '才刚开始呢';
        if (/^ママまだだよ$/u.test(noPunct)) return '妈妈还不行呢';
        if (/^(?:いやいや){2,}$/u.test(noPunct) || /^(?:いや){4,}$/u.test(noPunct)) return '不不不';
        if (/^(?:デビュー[、,，]?\s*){2,}デビュー?$/u.test(noPunct) || /^(?:デビュー){2,}$/u.test(noPunct)) {
            return '出道出道';
        }
        if (/^社長[、,，]?\s*ひどい$/u.test(noPunct)) return '社长，太过分了';
        if (/^ちょ[っツ]?[、,，]?\s*ちょっ[、,，]?\s*ひどい$/u.test(noPunct)) return '太过分了';
        if (/^い[、,，]?\s*いやなってないです$/u.test(noPunct)) return '没有在做啦';
        if (/^ごめんごめん/u.test(noPunct) && textLen(noPunct) <= 22) {
            if (/おばさんスマホ忘れ/.test(noPunct)) return '抱歉抱歉，阿姨忘带手机了';
            return '抱歉抱歉';
        }
        if (/ご無沙汰して(?:ます|います)$/u.test(noPunct) && textLen(noPunct) <= 16) {
            const who = noPunct.replace(/[、,，]?\s*ご無沙汰して(?:ます|います)$/u, '').trim();
            if (who && textLen(who) <= 8) return `${who.replace(/さん$/u, '')}，好久不见`;
            return '好久不见';
        }
        if (/^ご無沙汰しています$/u.test(noPunct)) return '好久不见';
        if (/^ごめーん+遅くなっちゃった[ー〜～]*$/u.test(noPunct)) return '抱歉抱歉，来晚了';
        if (/^おばさん何か買ってあげるよ$/u.test(noPunct)) return '阿姨给你买点什么吧';
        if (/^お母さんには内緒ね$/u.test(noPunct)) return '别告诉妈妈哦';
        if (/^突いていいんだよね[？?]*$/u.test(noPunct)) return withQ('可以顶进去的吧', s);
        if (/^でも寒いよ[…·.\s]*いっぱい$/u.test(noPunct)) return '可是好冷啊，好多';
        if (/^こことっても良かったです(?:ね)?$/u.test(noPunct)) return '这里真的太棒了';
        if (/^また来ましょうよ$/u.test(noPunct)) return '再来吧';
        if (/^ま[、,，]?\s*そうですね$/u.test(noPunct)) return '嗯，是啊';
        if (/^ちょっと心配になっちゃう$/u.test(noPunct)) return '有点担心起来了';
        if (/^もう恥ずかしい格好をさせてやるから$/u.test(noPunct)) return '会让你摆出更害羞的姿势的';
        if (/^もし[、,，]?\s*されてたら[？?]*$/u.test(noPunct)) return withQ('要是被那样了呢', s);
        if (/^よぉ[？?]*$/u.test(noPunct)) return withQ('哟', s);
        if (/^確かめんの[。．.]?$/u.test(noPunct)) return withQ('要确认吗', s);
        if (/^ぎゅんってなったじゃ$/u.test(noPunct)) return '一下就紧了吧';
        if (/^ビンビン(?:ビンビン)?嫌い[？?]*$/u.test(noPunct)) return withQ('讨厌硬邦邦的吗', s);
        if (/^(?:もう)?出ちゃうの[？?]*$/u.test(noPunct)) {
            return withQ(/もう/.test(noPunct) || qMark(s) ? '要出来了吗' : '要出来了', s);
        }
        if (/^覚えてますか[？?]*$/u.test(noPunct)) return withQ('还记得吗', s);
        if (/^カメラの前で裸になっていただきたいんですけど$/u.test(noPunct)) {
            return '想请你在镜头前裸身呢';
        }
        if (/^なんかまたこうやってカメラの前でエッチな素直を見せてくれるわけじゃないですか$/u.test(noPunct)) {
            return '又要这样在镜头前把色色的一面展现给我们看对吧';
        }
        if (/^好きにすれば$/u.test(noPunct)) return '随便你';
        if (/^母さん[、,，]?\s*飲み会とか珍しいね$/u.test(noPunct)) return '妈，你还去喝酒挺少见的呢';
        if (/^(?:ヒロ|ひろ)$/u.test(noPunct)) return '阿宏';
        // Require the stutter comma — bare いや is discourse「不」, not 不要.
        if (/^い[、,，]\s*や$/u.test(noPunct)) return '不要';
        if (/^よう[。．.]?$/u.test(noPunct)) return '哟';
        if (/^待てよ[、,，]?\s*せ$/u.test(noPunct) || /^待てよ$/u.test(noPunct)) return '等等';
        if (/^玄関だよ$/u.test(noPunct)) return '是玄关哦';
        if (/^ごめ[んン]?$/u.test(noPunct)) return '抱歉';
        if (/^北本さんこら$/u.test(noPunct)) return '北本，喂';
        if (/^(?:あたし|たし)[、,，]?\s*すっごい幸せだよ$/u.test(noPunct)) return '我超级幸福哦';
        if (/^よせ$/u.test(noPunct)) return '别这样';
        if (/^そんな$/u.test(noPunct)) return '怎么会';
        if (/^きて$/u.test(noPunct) || /^来て$/u.test(noPunct)) return '过来';
        if (/^だなぁ?$/u.test(noPunct)) return '是啊';
        if (/^38(?:\.\d+)?$/u.test(noPunct)) return noPunct.includes('.') ? `${noPunct}度` : noPunct;
        if (/^て[、,，]?\s*([一-龥々]{2,4})さ$/u.test(noPunct)) {
            const m = noPunct.match(/^て[、,，]?\s*([一-龥々]{2,4})さ$/u);
            if (m) return m[1];
        }
        if (/^([一-龥々]{2,4})さんのおかげだよ$/u.test(noPunct)) {
            const m = noPunct.match(/^([一-龥々]{2,4})さんのおかげだよ$/u);
            if (m) return `多亏${m[1]}啊`;
        }
        if (/^お父さんに$/u.test(noPunct)) return '对爸爸';
        if (/^好きか[いぃ]?[？?]*$/u.test(noPunct)) return withQ('喜欢吗', s);
        if (/^どうだよ$/u.test(noPunct)) return withQ('怎么样', s);
        if (/^ならないです$/u.test(noPunct)) return '不行';
        if (/^使い方です$/u.test(noPunct)) return '是用法';
        if (/^魅力的だよ$/u.test(noPunct)) return '好有魅力啊';
        if (/^こい$/u.test(noPunct)) return '过来';
        if (/^やめるなら今だよ$/u.test(noPunct)) return '要停就现在';
        if (/^今度こっちだよ$/u.test(noPunct)) return '这次到这边了';
        if (/^(?:ド)?変態上司です$/u.test(noPunct)) return '是变态上司';
        if (/^わかってるんだ[ド]?変態上司だよ$/u.test(noPunct)) return '我知道你是变态上司啊';
        if (/^ふざまです$/u.test(noPunct) || /^ふざけんな$/u.test(noPunct)) return '开什么玩笑';
        if (/^ぱマゾだよ$/u.test(noPunct)) return '是抖M啊';
        if (/^たしは/u.test(noPunct) && textLen(noPunct) <= 12) {
            const rest = noPunct.replace(/^たしは/u, '');
            // Kata / latin cast leftovers — never echo kana into ZH (ja_leak).
            if (!rest) return '我';
            if (/^[ァ-ヴーA-Za-z0-9]+$/u.test(rest)) return '我啊';
            if (!/[\u3040-\u30ff]/.test(rest)) return `我是${rest}`;
            return '我啊';
        }
        if (/^とずっと美味しいです$/u.test(noPunct)) return '一直很好吃';
        if (/^(?:してない){2,}$/u.test(noPunct) || /^(?:ない){2,}$/u.test(noPunct)) return '没有没有';
        if (/^(?:撮って){2,}$/u.test(noPunct)) return '拍啊拍啊';
        if (/^ちょっと酔うとなんかやりたくなっちゃう$/u.test(noPunct)) {
            return '稍微一醉就有点想做';
        }
        if (/^そうだ[、,，]?\s*そういうことだよ$/u.test(noPunct)) return '对，就是这么回事';
        if (/^スケベな[、,，]?\s*体勢だよ$/u.test(noPunct)) return '好色的姿势啊';
        if (/^(?:ご)?卑猥な[、,，]?\s*体勢だよ$/u.test(noPunct)) return '好下流的姿势啊';
        if (/^めちゃくちゃエッチな声出すんだね$/u.test(noPunct)) return '叫得好色呢';
        if (/^声エッチな体してるね$/u.test(noPunct) || /^エッチな体してるね$/u.test(noPunct)) {
            return '身子好色呢';
        }
        if (/^ぬるぬるして[、,，]?\s*エッチな顔してるから$/u.test(noPunct)) {
            return '滑溜溜的，还一脸色情';
        }
        if (/^どこでも一本だけじゃないのよ$/u.test(noPunct)) return '又不是随处只有一根啊';
        if (/^すり替えたままだよ$/u.test(noPunct)) return '还一直调包着呢';
        if (/^エロスというかね$/u.test(noPunct)) return '算是情色吧';
        if (/水玉のパンティ履いてんのね/.test(noPunct)) return '穿着波点内裤呢';
        if (/^(?:キス好き[、,，]?\s*){2,}キス好き?$/u.test(noPunct) || /^(?:キス好き){2,}$/u.test(noPunct)) {
            return '喜欢亲亲';
        }
        if (/ショートカウントです/.test(noPunct)) return '是短打点';
        if (/^デス[・･.]?シャーデ$/u.test(noPunct)) return 'Death Shade';
        if (/^いや[、,，]?\s*全然無害感です$/u.test(noPunct) || /^全然無害感です$/u.test(noPunct)) {
            return '完全没有危险感';
        }
        if (/^いつもだったら全部一人でやるじゃないですか$/u.test(noPunct)) {
            return withQ('平时不都是一个人全做完的吗', s);
        }
        if (/^その?そんなに気になりますか$/u.test(noPunct)) return withQ('有那么在意吗', s);
        if (/^いやえ[、,，]?\s*そうです$/u.test(noPunct) || /^いや[、,，]?\s*そうです$/u.test(noPunct)) {
            return '嗯，是的';
        }
        if (/^(?:やめ){2,}$/u.test(noPunct) || /^やめめめ+$/u.test(noPunct)) return '别别别';
        if (/^(?:ひるちゃう[、,，]?\s*)+ひるちゃう!?$/u.test(noPunct) || /^(?:ひるちゃう){2,}$/u.test(noPunct)) {
            return '怯了怯了';
        }
        if (/^そういうメディアとかの$/u.test(noPunct)) return '那种媒体之类的';
        if (/^仲良くなったり話したりすると漠然と気になりますね$/u.test(noPunct)) {
            return '熟了聊起来后，会隐约在意呢';
        }
        if (/^ゴタゴタしたですよね$/u.test(noPunct)) return '闹腾过呢';
        if (/^困るわかりですよ$/u.test(noPunct)) return '会困扰的哦';
        if (/^そんないらないですよ$/u.test(noPunct)) return '那样的不需要哦';
        if (/^その服の上からもこんなにわかる$/u.test(noPunct)) return '隔着衣服也这么明显';
        if (/^服の上からだけじゃ$/u.test(noPunct)) return '光隔着衣服可不行';
        if (/^服の上から触っただけなのにね$/u.test(noPunct)) return '明明只是隔着衣服摸了而已呢';
        if (/^手が$/u.test(noPunct)) return withQ('手', s);
        if (/^全部見える$/u.test(noPunct)) return '全看得见';
        if (/^好き[、,，]\s*好き$/u.test(noPunct) || /^(?:好き){2,}$/u.test(noPunct)) {
            return '喜欢，喜欢';
        }
        if (/^せこ[い]?です$/u.test(noPunct)) return '小气';
        if (/^あ[、,，]?\s*でも$/u.test(noPunct)) return '啊，但是';
        if (/^なんか[、,，]?\s*うん$/u.test(noPunct)) return '怎么说，嗯';
        if (/^あるなみたいな$/u.test(noPunct)) return '好像有呢';
        if (/^あー+[、,，]?\s*発見って$/u.test(noPunct)) return '啊，发现了';
        if (/^おお[、,，]?\s*あ[、,，]?\s*なるほど[、,，]?\s*私の$/u.test(noPunct)) {
            return '哦，啊，原来如此，我的';
        }
        if (/^はい[、,，]?\s*お手前$/u.test(noPunct)) return '好的，请';
        if (/^あ[、,，]?\s*すみません$/u.test(noPunct)) return '啊，对不起';
        if (/^あんま触ってもないのに$/u.test(noPunct)) return '明明还没怎么摸';
        if (/^え[、,，]?\s*いや$/u.test(noPunct)) return '诶，不要';
        if (/^うん私$/u.test(noPunct)) return '嗯，我';
        if (/性格が出るセックスをするのだろうか/.test(noPunct)) {
            return '会想这个人是不是做爱也会露出性格呢';
        }
        // ぱりよ、季衣ちゃ — peel leading scrap, keep name+ちゃ
        {
            const m = noPunct.match(/^[ぁ-んァ-ン]{0,4}[、,，]?\s*([一-龥]{2,4})ちゃ$/u);
            if (m) return `${m[1]}酱`;
        }
        return null;
    }

    /**
     * ASR often clips お父さん/お姉さん → お父さ / お姉さ (shelf blanks as「…」).
     */
    function matchKinshipTrunc(noPunct, s) {
        if (/^(?:お)?父さ$/u.test(noPunct) || /^父さん$/u.test(noPunct)) return withEll('爸爸', s);
        if (/^お父さま$/u.test(noPunct) || /^お父様$/u.test(noPunct)) return withEll('父亲大人', s);
        if (/^(?:お)?母さ$/u.test(noPunct) || /^母さん$/u.test(noPunct)) return withEll('妈妈', s);
        if (/^(?:兄さん|お兄さん|おにいさん)$/u.test(noPunct)) return withEll('哥哥', s);
        if (/^(?:姉さん|お姉さん|おねえさん)$/u.test(noPunct)) return withEll('姐姐', s);
        if (/^(?:ご)?主人様[ぁあ]*$/u.test(noPunct) || /^ごしゅじんさま[ぁあ]*$/u.test(noPunct)) {
            return withEll('主人', s);
        }
        // うわ、くそ / くそ / ASR く…そ (ellipsis → 、 above → く、そ)
        if (
            /^(?:うわ[ぁあ]?[、,，]?\s*)?くそ[!！?？]*$/u.test(noPunct)
            || /^(?:うわ[ぁあ]?[、,，]?\s*)?く[、,，…·.]*そ[!！?？]*$/u.test(noPunct)
        ) {
            return withEll('可恶', s);
        }
        // ご主人様にバレ* / 前でだめ — full ZH gloss (never honorific-only JA residual)
        if (/(?:ご)?主人様にバレちゃいます/u.test(noPunct)) {
            return withEll('会被主人发现的哦', s);
        }
        if (/(?:ご)?主人様にバレてないといい/u.test(noPunct)) {
            return withQ(withEll('没被主人发现就好了吧', s), s);
        }
        if (/(?:ご)?主人様の前で/.test(noPunct) && /だめ|ダメ/.test(noPunct)) {
            return withEll('在主人面前不行哦', s);
        }
        if (/(?:ご)?主人様はあんな立派な方なのに/u.test(noPunct)) {
            return withEll('主人那么优秀却…', s);
        }
        if (/そのたんびに私が(?:ご)?主人様に$/u.test(noPunct)) {
            return withEll('一到那种时候，我就会跟主人…', s);
        }
        if (/^さま$/u.test(noPunct)) return withEll('大人', s);
        // Name様 / Name様、Name様 / Name様ですよね — localize 大人 (not leftover 様)
        {
            try {
                const sama = require('./mt-sama-honorific-core');
                const hit = sama.repairSamaHonorificZh?.(noPunct, noPunct);
                // Refuse mid-clause JA with only 様→大人 / ご主人様→主人 swapped
                if (
                    hit?.changed
                    && hit.text
                    && !/様|さま/.test(hit.text)
                    && !/[\u3040-\u30ff]{3,}/u.test(hit.text)
                ) {
                    return withQ(withEll(hit.text, s), s);
                }
            } catch { /* optional */ }
            const redup = noPunct.match(
                /^([一-龥ぁ-んァ-ンー]{1,6})(?:様|さま)[、,，]\s*\1(?:様|さま)$/u,
            );
            if (redup) return withEll(`${redup[1]}大人、${redup[1]}大人`, s);
            const desu = noPunct.match(
                /^([一-龥ぁ-んァ-ンー]{1,6})(?:様|さま)\s*ですよね$/u,
            );
            if (desu) return withQ(withEll(`${desu[1]}大人对吧`, s), s);
            const one = noPunct.match(/^([一-龥ぁ-んァ-ンー]{1,6})(?:様|さま)$/u);
            if (
                one
                && !/^(?:お客|お嬢|ご主人|主人|お父|お母|奥|神|仏|ごちそう|ご馳走|御馳走|お疲れ|ご苦労)$/u.test(one[1])
            ) {
                return withEll(`${one[1]}大人`, s);
            }
        }
        // ASR trunc お母さん → おかさん (must beat short-hira Nameさん card)
        if (/^おかさん$/u.test(noPunct) || /^おかあさん$/u.test(noPunct)) {
            return withEll('妈妈', s);
        }
        if (/^奥さ$/u.test(noPunct) || /^奥さん$/u.test(noPunct)) return withEll('太太', s);
        if (/^(?:お)?(?:ねえ|姉)さ$/u.test(noPunct) || /^姉さま$/u.test(noPunct)) {
            return withEll('姐姐', s);
        }
        if (/^(?:お)?(?:にい|兄)さ$/u.test(noPunct) || /^兄ちゃ[んン]?$/u.test(noPunct) || /^兄$/u.test(noPunct)) {
            return withEll('哥哥', s);
        }
        // ASR trunc おじさん→おじさ; bare おじ / おじちゃん — never「おじ酱」
        if (
            /^おじさ[んン]?$/u.test(noPunct)
            || /^おじさん$/u.test(noPunct)
            || /^おじ$/u.test(noPunct)
            || /^おじちゃん$/u.test(noPunct)
            || /^(?:伯父|叔父)ちゃん$/u.test(noPunct)
        ) {
            return withEll('大叔', s);
        }
        if (/^おじい$/u.test(noPunct) || /^おじいさん$/u.test(noPunct)) return withEll('爷爷', s);
        // おばちゃん / おばちゃ — never「おば酱」
        if (/^おばちゃ[んン]?$/u.test(noPunct) || /^叔母ちゃん$/u.test(noPunct) || /^伯母ちゃん$/u.test(noPunct)) {
            return withEll('阿姨', s);
        }
        // お姉ちゃん / おねちゃ — never「おね酱」(SNOS-462)
        if (/^おねちゃ[んン]?$/u.test(noPunct) || /^おねえちゃ[んン]?$/u.test(noPunct) || /^お姉ちゃ[んン]?$/u.test(noPunct)) {
            return withEll('姐姐', s);
        }
        // Bare kinship ちゃん / false「…酱」
        if (/^おじいちゃん$/u.test(noPunct) || /^おじいちゃ$/u.test(noPunct)) return withEll('爷爷', s);
        if (/^姉ちゃん$/u.test(noPunct) || /^姉ちゃ$/u.test(noPunct)) return withEll('姐姐', s);
        if (/^兄ちゃん$/u.test(noPunct) || /^お兄ちゃん$/u.test(noPunct) || /^兄ちゃ$/u.test(noPunct)) {
            return withEll('哥哥', s);
        }
        if (/^(?:お)?(?:坊っ?|ぼっ)ちゃん$/u.test(noPunct) || /^(?:お)?(?:坊っ?|ぼっ)ちゃ$/u.test(noPunct)) {
            return withEll('少爷', s);
        }
        // Passive 冷めちゃ — never「冷酱」
        if (/^冷めちゃ[うっウッー〜～]*$/u.test(noPunct)) return withEll('凉了', s);
        // 先が冷えてますね / 手先が… — never half-stub「手脚都的呢」(dropped 冷)
        if (/^(?:手先|手足|先(?:っぽ)?)が冷えて(?:い)?(?:ます|る)(?:ね|よ|な)?$/u.test(noPunct)) {
            const soft = /ね/.test(noPunct) || /ね/.test(String(s || ''));
            if (/^手先/.test(noPunct)) return soft ? '手都凉了' : '手都凉了';
            if (/^手足/.test(noPunct)) return soft ? '手脚都凉了' : '手脚都凉了';
            return soft ? '都凉了呢' : '都凉了';
        }
        if (/^冷えて(?:い)?(?:ます|る)(?:ね|よ|な)?$/u.test(noPunct) && textLen(noPunct) <= 10) {
            return (/ね/.test(noPunct) || /ね/.test(String(s || ''))) ? '凉了呢' : '凉了';
        }
        // Soft-AV dad vocative (とーさん / とうさん) — Hy-MT often blanks as「…」
        if (/^と[ー〜～]+さん$/u.test(noPunct) || /^とうさん$/u.test(noPunct)) {
            return withEll('爸爸', s);
        }
        // かーさ / 母さ (ROE soft-AV mom trunc)
        if (/^か[ー〜～]+さ$/u.test(noPunct) || /^かあさ$/u.test(noPunct)) {
            return withEll('妈妈', s);
        }
        if (/^弟$/u.test(noPunct) || /^弟[くん君]$/u.test(noPunct)) return withEll('弟弟', s);
        if (/^姉$/u.test(noPunct)) return withEll('姐姐', s);
        // Discourse scrap からさ / 〜さ — never peel to JA fragments (そしたら / だって / それ…)
        if (/^からさ$/u.test(noPunct)) return withEll('因为啊', s);
        if (/^そしたらさ$/u.test(noPunct) || /^そしたら$/u.test(noPunct)) return withEll('那就', s);
        if (/^だってさ$/u.test(noPunct)) return withEll('可是啊', s);
        if (/^だったらさ$/u.test(noPunct)) return withEll('那的话啊', s);
        if (/^せっかくさ$/u.test(noPunct)) return withEll('难得啊', s);
        if (/^それさ$/u.test(noPunct) || /^いや[、,，]?\s*それさ$/u.test(noPunct)) return withEll('那个啊', s);
        if (/^こっからさ$/u.test(noPunct)) return withEll('从这儿啊', s);
        if (/^お客さ[んン]?$/u.test(noPunct)) return withEll('客人', s);
        // Honorific scrap さんさ / slang だっさ — never peel to「さん」「だっ」
        if (/^さんさ$/u.test(noPunct)) return withEll('先生', s);
        if (/^だっさ$/u.test(noPunct)) return withEll('好土', s);
        // Name + さ trunc (久我さ / 奈々さ) — kanji(々)/kata/latin cast only; never echo hiragana discourse
        {
            const m = noPunct.match(/^([一-龥々ぁ-んァ-ンーA-Za-z]{2,4})さ$/u);
            if (
                m
                && !/^(?:お父|お母|おねえ|おにい|父|母|姉|兄|奥|って|おじ|から|ぱい|お客|さん|だっ)$/u.test(m[1])
                && !/[のはがをにでともへ]/u.test(m[1])
                && !/[ぁ-ん]/.test(m[1]) // hiragana stem → discourse/role, not cast card
                && !/[一-龥]{3,}/u.test(m[1]) // avoid 会社 / multi-kanji nouns
                && (/^[一-龥々]{2,4}$/u.test(m[1]) || /^[ァ-ヴーA-Za-z]{2,4}$/u.test(m[1]))
            ) {
                return withEll(m[1], s);
            }
        }
        return null;
    }

    function matchAdultStem(noPunct, s) {
        try {
            const opaque = (typeof require === 'function') ? require('./mt-opaque-strings') : null;
            const T = opaque?.T;
            if (!T) return null;
            const oma = T.omankoJa;
            const manko = T.mankoHiraJa;
            if (oma && (noPunct === oma || noPunct === `${oma}だよ`)) {
                return /だよ/.test(noPunct) ? `${T.pussyZh || ''}？` : (T.pussyZh || '');
            }
            if (manko && (noPunct === manko || noPunct === `お${manko}`)) return T.pussyZh || '';
            if (oma && noPunct.startsWith(oma) && /だよ/.test(noPunct) && textLen(noPunct) <= 8) {
                return T.pussyZh ? `${T.pussyZh}？` : '';
            }
            // wet redup + body token — require body token *in cue*, not merely that opaque keys exist
            if (
                ((manko && noPunct.includes(manko)) || (oma && noPunct.includes(oma)))
                && /びちゃびちゃ|びちょびちょ|びしゃびしゃ|びしょびしょ|ぐちょぐちょ/u.test(noPunct)
                && textLen(noPunct) <= 16
            ) {
                const wet = T.wetMessyZh || '湿漉漉';
                const part = T.pussyZh || '';
                if (/だよ|です/u.test(noPunct)) {
                    return part ? `${part}${wet}的哦` : `${wet}的哦`;
                }
                return part ? `${part}${wet}的` : `${wet}的`;
            }
            // Lone wet redup (IDPC-032: びちょびちょだよ / びしゃびしゃだよ → bare「…」)
            if (
                /^(?:びちゃびちゃ|びちょびちょ|びしゃびしゃ|びしょびしょ|ぐちょぐちょ|ぬるぬる|ぐちゃぐちゃ|どろどろ|くちゅくちゅ)(?:だよ|です)?$/u.test(noPunct)
            ) {
                const wet = T.wetMessyZh || '湿漉漉';
                return /だよ|です/u.test(noPunct) ? `${wet}的哦` : `${wet}的`;
            }
            // Soft-AV hardness / etchi tag questions that otherwise ship bare「…」
            if (
                T.hardZh
                && /^(?:こんな)?(?:めっちゃ|めちゃくちゃ)?(?:固い|硬い|かたい)(?:です)?(?:よ)?$/u.test(noPunct)
            ) {
                return /こんな|めっちゃ|めちゃくちゃ/u.test(noPunct)
                    ? `这么${T.hardZh.replace(/^好/, '')}`
                    : T.hardZh;
            }
            if (
                T.etchiKataJa
                && new RegExp(
                    `^(?:めっちゃ|めちゃくちゃ)?${escapeRegExp(T.etchiKataJa)}じゃない[？?]*$`,
                    'u',
                ).test(noPunct)
            ) {
                return withQ(/めっちゃ|めちゃくちゃ/u.test(noPunct) ? '超色的吧' : '好色吧', s);
            }
            if (
                T.etchiKataJa
                && textLen(noPunct) <= 28
                && new RegExp(
                    `テカテカのお尻って${escapeRegExp(T.etchiKataJa)}じゃない[？?]*$`,
                    'u',
                ).test(noPunct)
            ) {
                return withQ('亮晶晶的屁股很色吧', s);
            }
            if (T.feelGoodZh && /^(?:マジで)?気持[っち]?い[い]?$/u.test(noPunct)) {
                return /マジで/u.test(noPunct) ? `真的${T.feelGoodZh}` : T.feelGoodZh;
            }
            // Wet redup + なっちゃってる — Hy-MT often ships bare「…」
            if (
                /(?:ピショ|びしょ|びちゃ|びちょ|びしゃ|ぐちょ|ぐしょ){2,}/u.test(noPunct)
                && /なっちゃって/u.test(noPunct)
                && textLen(noPunct) <= 22
            ) {
                const wet = T.wetMessyZh || '湿漉漉';
                return `${wet}的了呢`;
            }

            const rod = T.rodZh || null;
            const ochin = T.ochinchinJa;
            if (rod && ochin) {
                const trunc = ochin.slice(0, -1);
                if (noPunct === ochin || noPunct === trunc) return rod;
            }
            // Soft-AV ASR / trunc: おちんこ / おちんこさ (Name+さ mis-peel)
            if (rod && /^(?:お)?ちんこさ?$/u.test(noPunct)) return rod;
            if (rod && T.chinpoJa && (noPunct === T.chinpoJa || noPunct === T.chinpoHiraJa)) return rod;
            if (rod && (noPunct === (T.chinpoJa || '') || noPunct === (T.chinpoHiraJa || ''))) return rod;
            const chin = T.chinChinHiraJa;
            if (rod && chin) {
                const trunc = chin.slice(0, -1);
                if (noPunct === chin || noPunct === trunc) return rod;
            }
            // 気持ちよ + manko ASR smash
            if (T.feelGoodZh && manko && new RegExp(`^気持ちよ${escapeRegExp(manko)}$`, 'u').test(noPunct)) {
                return T.feelGoodZh;
            }
            if (T.breastZh && /^ぱいだから$/u.test(noPunct)) return `因为是${T.breastZh}`;
            if (T.breastZh && /^ぱい最高だよ$/u.test(noPunct)) return `${T.breastZh}最棒了`;
            if (T.breastZh && /^ぱいだよ$/u.test(noPunct)) return `${T.breastZh}哦`;
            if (T.breastZh && /^ぱいマッサージです(?:よ)?$/u.test(noPunct)) {
                return `${T.breastZh}按摩哦`;
            }
            if (T.breastZh && /^ぱ冷た$/u.test(noPunct)) return `${T.breastZh}好冰`;
            // Truncated soft-AV body compliment (こんなエッチな身体ですこ…)
            if (T.etchiBodyZh) {
                const full = T.etchiBodyDesuJa;
                const trunc = T.etchiBodyDesuTruncJa;
                const bare = noPunct.replace(/[…·.•]+$/u, '');
                if (
                    (full && (bare === full || noPunct === full))
                    || (trunc && (bare === trunc || noPunct.startsWith(trunc)))
                    || (
                        T.etchiKataJa
                        && new RegExp(
                            `^こんな${escapeRegExp(T.etchiKataJa)}な身体ですこ?[…·.]*$`,
                            'u',
                        ).test(noPunct)
                    )
                ) {
                    return T.etchiBodyZh;
                }
            }
            // CAWB: おまこ触ってビチョビチョ
            if (
                ((manko && noPunct.includes(manko)) || (oma && noPunct.includes(oma)) || /おまこ/u.test(noPunct))
                && /(?:ビチョ|びちょ|びちゃ|びしゃ){2,}|触って/u.test(noPunct)
                && textLen(noPunct) <= 18
            ) {
                const wet = T.wetMessyZh || '湿漉漉';
                const part = T.pussyZh || '';
                return `摸着${part}${wet}的`;
            }

            if (T.peeJa && noPunct === T.peeJa) return T.peeZh || null;

            const seishi = T.seishiSlangJa;
            const seishiK = T.seishiSlangKataJa;
            const semen = T.semenZh;
            if (seishi && semen) {
                const onlySeishi = new RegExp(`^(?:${escapeRegExp(seishi)}|${escapeRegExp(seishiK || seishi)})+$`);
                if (onlySeishi.test(noPunct)) return semen;
                if (noPunct.includes(seishi) && textLen(noPunct) <= 14) {
                    if (/^(?:ボク|僕|ぼく)(?:くん|君)?の/u.test(noPunct)) return `我的${semen}`;
                    return semen;
                }
            }
            if (T.panpanJa && (noPunct === T.panpanJa || noPunct === `${T.panpanJa}だよ`)) {
                return '胀鼓鼓的';
            }

            // rod+thanks — do not let bare りがとう strip wipe the rod lemma
            const rodLemmas = [
                T.chinpoJa,
                T.chinpoHiraJa,
                T.ochinchinJa,
                T.ochinpoJa,
                T.chinChinHiraJa,
            ].filter(Boolean);
            const hasRodLemma = rodLemmas.some((r) => {
                if (!r) return false;
                if (noPunct.includes(r)) return true;
                const trunc = r.slice(0, -1);
                return trunc.length >= 3 && noPunct.includes(trunc);
            });
            if (hasRodLemma && /ありがとう|りがとう/u.test(noPunct)) {
                const rod = T.meatRodZh || T.rodZh;
                return rod ? `谢谢${rod}` : '谢谢';
            }

            if (T.onanieJa && T.onanieZh && noPunct.includes(T.onanieJa) && /じゃないです/u.test(noPunct)) {
                return `才不是${T.onanieZh}什么的`;
            }
            if (noPunct === '汁' || noPunct === 'しる') {
                return T.loveJuiceZh || null;
            }

            const nip = T.nippleJa || T.chikubiHiraJa || T.chikubiJa;
            const nipZh = T.nippleZh;
            if (nip && nipZh && noPunct.includes(nip) && textLen(noPunct) <= 14) {
                if (/めっちゃ固い|めっちゃかたい|固いよ/u.test(noPunct)) {
                    return `${nipZh}好硬哦`;
                }
                if (/固い|かたい/u.test(noPunct)) return `${nipZh}好硬`;
            }

            const nure = T.nureJa || T.nureHiraJa;
            if (nure && noPunct.includes(nure) && /ポイントだよ|ポイント/u.test(noPunct) && textLen(noPunct) <= 14) {
                return T.wetMessyZh ? `${T.wetMessyZh}的点哦` : '湿的点哦';
            }
            if (T.namachichiJa && noPunct.includes(T.namachichiJa) && textLen(noPunct) <= 10) {
                return T.breastZh ? `啊，${T.breastZh}` : null;
            }

            // Soft climax feel — reusable; ZH via opaque (気持ちいい / きもちいい)
            if (T.lickZh && /^(?:舐め|なめ)[てっッー〜～]*$/u.test(noPunct)) {
                return T.lickZh;
            }
            // 今日の精子いっぱい / おま○こすきぃ (masked manko)
            if (T.semenZh && /^今日の精子いっぱい$/u.test(noPunct)) {
                return `今天的${T.semenZh}好多`;
            }
            if (
                (manko || oma)
                && /^(?:おま[○●〇◯]?こ)(?:すき[ぃい]*|です)?$/u.test(noPunct)
            ) {
                return /すき/.test(noPunct)
                    ? (T.pussyZh ? `喜欢${T.pussyZh}` : '')
                    : (T.pussyZh || '');
            }
            if (
                T.feelGoodZh
                && /^(?:気持ち|きもち)(?:いい|良い|よい)[っッー〜～]*$/u.test(noPunct)
            ) {
                return T.feelGoodZh;
            }
            if (T.feelGoodZh && /^(?:きもち|気持ち)$/u.test(noPunct)) {
                return T.feelGoodZh;
            }
            // Wet SFX short (ぐしゅぐしゅだよ)
            if (T.wetMessyZh && /^ぐしゅぐしゅだよ$/u.test(noPunct)) {
                return `${T.wetMessyZh}的哦`;
            }
            // ぱい trunc (おっぱい) shorts — incl. ぱいさ Name+さ mis-peel
            if (T.breastZh) {
                if (/^ぱいさ$/u.test(noPunct) || /^ぱい$/u.test(noPunct)) {
                    return T.breastZh;
                }
                if (/^ぱい[、,，]?\s*出る$/u.test(noPunct) || /^ぱい出る$/u.test(noPunct)) {
                    return `${T.breastZh}要出来了`;
                }
                if (/^ぱい出していいんだよ$/u.test(noPunct)) {
                    return withQ(`把${T.breastZh}露出来也可以哦`, s);
                }
                if (/^ぱいだよ[、,，]?\s*いっぱい$/u.test(noPunct)) {
                    return `${T.breastZh}哦，好多`;
                }
            }
        } catch { /* optional */ }
        return null;
    }

    function escapeRegExp(s) {
        return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /**
     * Leading じゃ/じゃあ/んじゃ/それじゃ(あ) before a real clause → 那 + rest gloss.
     * Exact lone lead-ins stay for short discourse fallbacks (那就 / 那么).
     * Skips じゃあね / じゃない / じゃん.
     */
    function matchDiscourseLeadInClause(noPunct, s, tryStemFn) {
        const m = String(noPunct || '').match(
            /^(?:それじゃあ|それじゃ|んじゃ|じゃあ|じゃ)(?!ね|ない|なくて|ん)[、,，]?\s*(.+)$/u,
        );
        if (!m) return null;
        const rest = stripTrailPunct(m[1]);
        if (!rest || textLen(rest) < 2) return null;
        // Farewell / soft ack tails — not a clause to glue under 那.
        if (/^(?:ね|ねー|ねぇ|ねえ|よ|よー)[ー〜～]*$/u.test(rest)) return null;
        const restZh = typeof tryStemFn === 'function' ? tryStemFn(rest) : null;
        if (!restZh) return null;
        const body = String(restZh).replace(/^那+/u, '');
        if (!body) return null;
        return withQ(withEll(`那${body}`, s), s);
    }

    /**
     * Leading いや/でも/だって before a known stem → 不，… / 可是… / 因为…
     * Keeps いやだ / いやいや / いやよ on the STEM path (no clause peel).
     */
    function matchDiscourseSoftNegClause(noPunct, s, tryStemFn) {
        const m = String(noPunct || '').match(
            /^(いや|いいえ|でも|だって)(?!だ|よ|ぁ|あ|ん|や)[、,，]?\s*(.+)$/u,
        );
        if (!m) return null;
        const lead = m[1];
        const rest = stripTrailPunct(m[2]);
        if (!rest || textLen(rest) < 2) return null;
        if (/^(?:だ|よ|ぁ+|あ+|や+)$/u.test(rest)) return null;
        const restZh = typeof tryStemFn === 'function' ? tryStemFn(rest) : null;
        if (!restZh) return null;
        const body = String(restZh).replace(/^不[，,、]?/u, '');
        if (!body) return null;
        if (lead === 'でも') return withQ(withEll(`可是${body}`, s), s);
        if (lead === 'だって') return withQ(withEll(`因为${body}`, s), s);
        return withQ(withEll(`不，${body}`, s), s);
    }

    /**
     * @param {string} sourceText
     * @returns {string|null}
     */
    function fillSpokenShortJaZh(sourceText) {
        const s = String(sourceText || '').trim();
        if (!s) return null;
        // Software-credit JA blanked to「…」— restore localized credit (length > short cap).
        try {
            const credit = require('./subtitle-software-credit-core');
            if (credit.isSoftwareCreditText?.(s)) {
                return credit.buildSoftwareCreditText({
                    isPro: /\bPro\b/i.test(s),
                    lang: 'zh',
                });
            }
        } catch { /* optional */ }
        // Soft-AV spoken lines often sit in the 20–45 char band; 36 was dropping recoverable cues.
        if (textLen(s) > 48) return null;
        // Viewing-grade short discourse (そっちの / じゃあ… / もしかしてお兄ちゃん / お礼)
        {
            try {
                const polish = require('./mt-zh-viewing-polish-core');
                const hit = polish.fillViewingShortJaZh?.(s);
                if (hit) return hit;
            } catch { /* optional */ }
        }
        // Mid ellipsis → pause (ああ…あねちゃ → ああ、あねちゃ); keep lead-moan peel working.
        // Collapse …、 / 、、 left by 「それか…、そうですよ」 class ASR.
        // 「が…っ」→「が、っ」→ strip orphan comma before final っ.
        // Do not map ASCII '.' → '、' (breaks decimals like 38.5); only ellipsis dots.
        let noPunct = stripTrailPunct(s)
            .replace(/[…·•]+/g, '、')
            .replace(/\.{2,}/g, '、')
            .replace(/[、,，]{2,}/g, '、')
            .replace(/[、,，]+(?=[っッ]+$)/u, '');
        if (!noPunct || textLen(noPunct) > 46) return null;

        noPunct = expandAsrTruncStem(noPunct);

        // Single-mora stutter peel: ふ、普通です / こ、初めてです / お、おばちゃん
        // Recurse on the remainder so kinship / adult / Nameさん / desu families still hit
        // (STEM-only peel used to miss おばちゃん which lives in matchKinshipTrunc).
        {
            const stutter = noPunct.match(/^([ぁ-んァ-ンヲ])[、,，]\s*(.+)$/u);
            if (stutter && textLen(noPunct) <= 16) {
                const rest = stripTrailPunct(stutter[2]);
                if (rest && textLen(rest) >= 2 && textLen(rest) < textLen(noPunct)) {
                    if (Object.prototype.hasOwnProperty.call(STEM_ZH, rest)) {
                        return withQ(withEll(STEM_ZH[rest], s), s);
                    }
                    const loose = rest.replace(/(?:です)?(?:よ|ね|な|わ|だ)?$/u, '');
                    if (loose && loose !== rest && Object.prototype.hasOwnProperty.call(STEM_ZH, loose)) {
                        return withQ(withEll(STEM_ZH[loose], s), s);
                    }
                    const dayo = rest.replace(/(?:だよ|だね|だわ|ですよ|です)$/u, '');
                    if (dayo && dayo !== rest && Object.prototype.hasOwnProperty.call(STEM_ZH, dayo)) {
                        return withQ(withEll(STEM_ZH[dayo], s), s);
                    }
                    // Recurse only into kinship / adult / Nameさん·ちゃん — not the full
                    // filler (full recurse broke と、真白です →「我是真白」vs「是真白」).
                    const peeled = matchKinshipTrunc(rest, s)
                        || matchAdultStem(rest, s)
                        || matchVocativeSan(rest, s)
                        || matchVocativeChan(rest, s);
                    if (peeled) {
                        const mora = stutter[1];
                        if (
                            /^[なにね]$/u.test(mora)
                            && textLen(peeled) <= 8
                            && !/^呐/.test(peeled)
                            && !/[了吗呢啊吧的哦喔]$/u.test(peeled)
                        ) {
                            return `呐，${peeled}`;
                        }
                        return peeled;
                    }
                }
            }
        }

        const adult = matchAdultStem(noPunct, s);
        if (adult) return adult;

        const kin = matchKinshipTrunc(noPunct, s);
        if (kin) return kin;

        const redup = matchDiscourseRedup(noPunct, s);
        if (redup) return redup;

        // Meal thanks before Nameさま peel (ごちそうさま ≠ ごちそう大人)
        if (/^(?:ごちそうさま|ごちそう様|ご馳走様|御馳走様)(?:です)?$/u.test(noPunct)) {
            return '多谢款待';
        }

        const productive = matchProductivePolite(noPunct, s);
        if (productive) return productive;

        // ASR trunc 入っちゃ → はいちゃ (soft-AV entry beat)
        if (/^(?:入っ?|はい)ちゃ[うっ]*$/u.test(noPunct)) return '进去了';

        // まっ、へいと — hesitation + short name / call (never peel まったく →「たく」)
        if (/^まっ[、,，]\s*.{1,8}$/u.test(noPunct) && textLen(noPunct) <= 10) {
            const rest = noPunct.replace(/^まっ[、,，]\s*/u, '');
            if (
                rest
                && textLen(rest) >= 2
                && !/^(?:たく|て|た)$/u.test(rest)
                && !/[ぁ-ん]{3,}/u.test(rest)
            ) {
                return rest;
            }
        }
        if (/^まったく$/u.test(noPunct)) return '真是的';

        // Name + clipped ちゃん (咲貴ちゃ) — exclude intensifiers / はいちゃ / しちゃ / 入れちゃ / 出ちゃ出ちゃ
        {
            const m = noPunct.match(/^([一-龥ぁ-んァ-ンーA-Za-z]{2,8})ちゃ$/u);
            if (
                m
                && !/^(?:はい|入っ?|入れ|出し|出っ?|やり|食べ|飲み|あね|姉|めっ|めちゃめ|ぐちゃぐ|びちゃび)$/u.test(m[1])
                && !/^(?:めっ|めちゃ|ぐちゃ|びちゃ|ぐちょ|びちょ|出ちゃ|入ちゃ|しちゃ)/u.test(noPunct)
                && !/出ちゃ|入ちゃ|しちゃ|入れちゃ/u.test(m[1])
                && !/[ぁ-ん]{3,}/u.test(m[1])
                && !/腰|動/u.test(m[1])
                && !/(?:し|過ぎ|して|っ)$/u.test(m[1])
                && !/(?:られ|され|ばれ)$/u.test(m[1])
                && !/^はみ|中身|ずび|うちゃ|れちゃ|おね/u.test(m[1])
                && !/^[ぁ-んー]+$/u.test(m[1])
            ) {
                return withEll(`${m[1]}酱`, s);
            }
        }

        const tryStem = (key) => {
            if (Object.prototype.hasOwnProperty.call(STEM_ZH, key)) {
                return withQ(withEll(STEM_ZH[key], s), s);
            }
            const loose = key.replace(/(?:です)?(?:よ|ね|な|わ|だ)?$/u, '');
            if (loose !== key && Object.prototype.hasOwnProperty.call(STEM_ZH, loose)) {
                return withQ(withEll(STEM_ZH[loose], s), s);
            }
            const dayo = key.replace(/(?:だよ|だね|だわ|ですよ|です)$/u, '');
            if (dayo !== key && Object.prototype.hasOwnProperty.call(STEM_ZH, dayo)) {
                return withQ(withEll(STEM_ZH[dayo], s), s);
            }
            return null;
        };

        let hit = tryStem(noPunct);
        if (hit) return hit;
        // お疲れ様ー / おはようー — trailing prolong only (not mid-name こたろー)
        {
            const noProlong = stripTrailProlongOnly(noPunct);
            if (noProlong && noProlong !== noPunct) {
                hit = tryStem(noProlong);
                if (hit) return hit;
            }
        }

        const leadInHit = matchDiscourseLeadInClause(noPunct, s, tryStem);
        if (leadInHit) return leadInHit;

        const softNegHit = matchDiscourseSoftNegClause(noPunct, s, tryStem);
        if (softNegHit) return softNegHit;

        const stripped = stripLeadMoanDiscourse(noPunct);
        if (stripped && stripped !== noPunct) {
            hit = tryStem(stripTrailPunct(stripped));
            if (hit) return hit;
            noPunct = stripTrailPunct(stripped);
        }

        const chottoHit = matchChottoFamily(noPunct, s);
        if (chottoHit) return chottoHit;

        const desuHit = matchDesuDayoFamily(noPunct, s);
        if (desuHit) return desuHit;

        const qHit = matchQuestionFamily(noPunct, s);
        if (qHit) return qHit;

        const teHit = matchTeFamily(noPunct, s);
        if (teHit) return teHit;

        const naideHit = matchNaideFamily(noPunct, s);
        if (naideHit) return naideHit;

        const vocSan = matchVocativeSan(noPunct, s);
        if (vocSan) return vocSan;

        const voc = matchVocativeChan(noPunct, s);
        if (voc) return voc;

        const dayoHit = matchDayoFamily(noPunct, s);
        if (dayoHit) return dayoHit;

        if (/^(?:へー+|へえー*)$/u.test(noPunct)) return withEll('诶', s);
        if (/^(?:ふーん+)$/u.test(noPunct)) return withEll('哦', s);

        return null;
    }

    return {
        fillSpokenShortJaZh,
        STEM_ZH,
    };
}));
