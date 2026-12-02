'use strict';

const assert = require('assert');
const spoken = require('../src/js/mt-spoken-short-fill-zh-core');
const policy = require('../src/js/hymt-ellipsis-policy-core');
const sanitize = require('../src/js/mt-sanitize-core');

describe('mt-spoken-short-fill-zh-core', () => {
    it('fills reusable spoken stems and te/naide families', () => {
        assert.strictEqual(spoken.fillSpokenShortJaZh('分かった'), '知道了');
        // Idiom — never bare-kanji passthrough / half-simp「楽胜」
        assert.strictEqual(spoken.fillSpokenShortJaZh('楽勝?'), '稳了？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('楽勝'), '稳了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('楽勝です'), '稳了');
        // Prolonged お疲れ様ー must still fill (chorus stack with よろしく)
        assert.strictEqual(spoken.fillSpokenShortJaZh('お疲れ様ー。'), '辛苦了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('お疲れー'), '辛苦了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('何してるの?'), '在做什么？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('やめないで'), '别停');
        assert.strictEqual(spoken.fillSpokenShortJaZh('見てて'), '看着');
        assert.strictEqual(spoken.fillSpokenShortJaZh('触って'), '摸摸');
        assert.strictEqual(spoken.fillSpokenShortJaZh('大好き'), '最喜欢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いいですね'), '真好啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('優しくして'), '温柔一点');
        assert.strictEqual(spoken.fillSpokenShortJaZh('気にしないで'), '别在意');
        assert.strictEqual(spoken.fillSpokenShortJaZh('バイバイ'), '拜拜');
        assert.strictEqual(spoken.fillSpokenShortJaZh('楽しみだよ'), '好期待');
        assert.strictEqual(spoken.fillSpokenShortJaZh('最高だよ'), '太棒了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('はぁ…よかった'), '太好了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ふふ、スパイシーだ'), '好辣');
        assert.ok(/拉娜酱|ラナ酱/.test(spoken.fillSpokenShortJaZh('ラナちゃん') || ''));
        assert.strictEqual(spoken.fillSpokenShortJaZh('あの、はいっ…'), '那个，好');
        assert.ok(/姐姐/.test(spoken.fillSpokenShortJaZh('ああ…あねちゃ') || ''));
        // SY-228 hesitation blanks — must not ship bare「…」
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょ、ちょっと…'), '等等');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっと待った…'), '等一下');
        assert.strictEqual(spoken.fillSpokenShortJaZh('やです'), '不要');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おかしいですよ'), '太奇怪了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('飲み込みました'), '咽下去了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('せんせぇ'), '老师');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ここから近いところです。'), '离这里很近');
        assert.strictEqual(spoken.fillSpokenShortJaZh('秘密です'), '是秘密');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ステキです。'), '真漂亮');
        assert.strictEqual(spoken.fillSpokenShortJaZh('苦しいの?'), '难受吗？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('業務終了です'), '下班了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('始めよー。'), '开始吧');
        // Discourse lead-in じゃ + greeting clause → 那… (not lone「那就」)
        assert.strictEqual(
            spoken.fillSpokenShortJaZh('じゃ、みんなこれからよろしく頼むぞ。'),
            '那大家以后请多关照了',
        );
        assert.strictEqual(
            spoken.fillSpokenShortJaZh('じゃみんなこれからよろしく頼むぞ'),
            '那大家以后请多关照了',
        );
        assert.strictEqual(
            spoken.fillSpokenShortJaZh('みんなこれからよろしく頼むぞ'),
            '大家以后请多关照了',
        );
        assert.strictEqual(spoken.fillSpokenShortJaZh('りがとうございます。'), '谢谢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ようございます'), '您好');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ようございまーす'), '您好');
        assert.strictEqual(spoken.fillSpokenShortJaZh('あ、ようございまーす'), '您好');
        assert.strictEqual(policy.deterministicEllipsisFill('ようございまーす'), '您好');
        assert.strictEqual(
            sanitize.polishOrphanStuckZh('好的~', 'ようございまーす').text,
            '您好',
        );
        assert.strictEqual(
            sanitize.polishOrphanStuckZh('早上好！', 'ようございまーす').text,
            '您好',
        );
        assert.strictEqual(
            sanitize.fillBlankZhSlotsFromJa(
                [{ index: 0, startMs: 0, endMs: 1000, text: '…' }],
                [{ index: 0, startMs: 0, endMs: 1000, text: 'ようございまーす' }],
            ).cues[0].text,
            '您好',
        );
        // Interview leftovers that used to ship bare「…」(EBWH-class)
        assert.strictEqual(spoken.fillSpokenShortJaZh('気まずいです。'), '好尴尬');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いや、気にならない'), '不在意');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いや、ゆってないです'), '我没说');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっとかっこよかったです。'), '有点帅呢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('お会いしましょう。'), '回见');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ナツメ小鳥です'), '我是夏目小鳥');
        assert.strictEqual(spoken.fillSpokenShortJaZh('少ないです'), '很少');
        assert.strictEqual(spoken.fillSpokenShortJaZh('すっごいっ、こんな感じです'), '就是这种感觉');
        assert.strictEqual(spoken.fillSpokenShortJaZh('疲れ様です'), '辛苦了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('なんかさ'), '怎么说呢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おしりです。'), '是屁股');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いいから早く帰れ'), '行了，快点回去');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おかさん'), '妈妈');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ダメだよ栗沢ちゃん'), '不行哦，栗沢酱');
        assert.ok(!/酱/.test(spoken.fillSpokenShortJaZh('入れちゃ') || ''), spoken.fillSpokenShortJaZh('入れちゃ'));
        assert.ok(spoken.fillSpokenShortJaZh('入れちゃ'), '入れちゃ should fill');
        assert.strictEqual(spoken.fillSpokenShortJaZh('なに嬉しければさ'), null);
        assert.strictEqual(policy.deterministicEllipsisFill('気まずいです。'), '好尴尬');
        assert.strictEqual(
            sanitize.fillBlankZhSlotsFromJa(
                [{ index: 0, startMs: 0, endMs: 1000, text: '…' }],
                [{ index: 0, startMs: 0, endMs: 1000, text: '気まずいです。' }],
            ).cues[0].text,
            '好尴尬',
        );
        assert.strictEqual(spoken.fillSpokenShortJaZh('美味しいです'), '好吃');
        assert.strictEqual(spoken.fillSpokenShortJaZh('熱いですよ'), '好烫');
        // Soft-AV ASR trunc kinship / short spoken (DANDYA-045 class)
        assert.strictEqual(spoken.fillSpokenShortJaZh('お父さ'), '爸爸');
        assert.strictEqual(spoken.fillSpokenShortJaZh('お母さ'), '妈妈');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おねえさ'), '姐姐');
        assert.strictEqual(spoken.fillSpokenShortJaZh('姉さ'), '姐姐');
        // おじさん ASR trunc must translate — never ship JA「おじ」via Name+さ peel
        assert.strictEqual(spoken.fillSpokenShortJaZh('おじさ'), '大叔');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おじ'), '大叔');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おじさん'), '大叔');
        assert.strictEqual(spoken.fillSpokenShortJaZh('僕'), '我');
        // DLDSS-583-class leftovers: stutter peel → kinship; dad / Nameさん / masked adult
        assert.strictEqual(spoken.fillSpokenShortJaZh('お、おばちゃん'), '阿姨');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おばちゃん'), '阿姨');
        // おじちゃん / おじいちゃん — kinship gloss, never「おじ酱 / 爷爷酱」
        assert.strictEqual(spoken.fillSpokenShortJaZh('おじちゃん'), '大叔');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おじちゃん?'), '大叔');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おじいちゃん'), '爷爷');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おばあちゃん'), '奶奶');
        // 坊っちゃん — lexical young master, never「坊酱」
        assert.strictEqual(spoken.fillSpokenShortJaZh('坊っちゃん'), '少爷');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ぼっちゃん'), '少爷');
        assert.strictEqual(spoken.fillSpokenShortJaZh('お坊っちゃん'), '少爷');
        // ご主人様にバレ* — full ZH, never honorific-only JA residual
        assert.strictEqual(spoken.fillSpokenShortJaZh('ご主人様にバレちゃいますよ'), '会被主人发现的哦');
        assert.ok(/没被主人发现就好了吧/.test(spoken.fillSpokenShortJaZh('ご主人様にバレてないといいんですか?') || ''));
        assert.strictEqual(spoken.fillSpokenShortJaZh('ご主人様の前で…だめしちゃだめだからね'), '在主人面前不行哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ぽっちゃうさんですね…'), '有点丰满呢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ぱりボクちゃん'), null);
        assert.strictEqual(spoken.fillSpokenShortJaZh('とーさん'), '爸爸');
        assert.strictEqual(spoken.fillSpokenShortJaZh('な、ユイさん'), '呐，结衣桑');
        // な? Name — keep vocative name (never bare「对吧？」)
        assert.strictEqual(spoken.fillSpokenShortJaZh('な? 吉野'), '对吧？吉野');
        assert.strictEqual(spoken.fillSpokenShortJaZh('な？美咲'), '对吧？美咲');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ね？トミー'), '对吧？汤米');
        assert.ok(/希梅桑|ひめ桑/.test(spoken.fillSpokenShortJaZh('ひめさん') || ''));
        assert.strictEqual(spoken.fillSpokenShortJaZh('ひめさん'), '希梅桑');
        assert.strictEqual(spoken.fillSpokenShortJaZh('メイツミさん'), '梅伊兹美桑');
        assert.strictEqual(spoken.fillSpokenShortJaZh('セブサツキさん'), '塞布皐月桑');
        assert.strictEqual(spoken.fillSpokenShortJaZh('カキさん'), '卡基桑');
        assert.strictEqual(spoken.fillSpokenShortJaZh('トミーさん'), '汤米桑');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ルカさん'), '露卡桑');
        assert.strictEqual(spoken.fillSpokenShortJaZh('みさとさん'), '美里桑');
        assert.strictEqual(spoken.fillSpokenShortJaZh('みさとちゃん'), '美里酱');
        assert.ok(/グマ酱/.test(spoken.fillSpokenShortJaZh('グマちゃん') || ''));
        assert.strictEqual(spoken.fillSpokenShortJaZh('めちゃめちゃ'), '超级');
        assert.strictEqual(spoken.fillSpokenShortJaZh('めっちゃ'), '超级');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ぐちゃぐちゃ'), '湿漉漉的');
        assert.ok(!/^酱$/.test(spoken.fillSpokenShortJaZh('さくらんちゃん') || ''));
        assert.ok(/さくらん酱/.test(spoken.fillSpokenShortJaZh('さくらんちゃん') || ''));
        assert.strictEqual(spoken.fillSpokenShortJaZh('おま○こ'), '小穴');
        // お、 predicate / stutter + desu — never echo JA or「我是普通」
        assert.strictEqual(spoken.fillSpokenShortJaZh('お、すごいです。'), '好厉害');
        assert.strictEqual(spoken.fillSpokenShortJaZh('すごいです'), '好厉害');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ふ、普通です'), '很普通');
        assert.strictEqual(spoken.fillSpokenShortJaZh('普通です'), '很普通');
        assert.strictEqual(spoken.fillSpokenShortJaZh('こ、初めてです'), '是第一次');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いや、初めてです'), '是第一次');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ご苦労様です'), '辛苦了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('こっちこっち'), '这边这边');
        assert.strictEqual(spoken.fillSpokenShortJaZh('座って座ってー'), '坐下坐下');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おじさん、お疲れです。'), '大叔，辛苦了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('動かすの、おじさ'), '扭腰啊，大叔');
        assert.strictEqual(spoken.fillSpokenShortJaZh('そのお腰動かしちゃ…'), '扭那个腰啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('や、んばってよー'), '加油啊');
        assert.ok(/进来|想让你/.test(spoken.fillSpokenShortJaZh('いぬてほしいです。') || ''));
        assert.strictEqual(spoken.fillSpokenShortJaZh('クルトカどうです?'), '怎么样？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('だっけえです'), '是啊');
        // IDPC-035-class: trunc nick / breast / soft blanks — no ja_leak「そー酱」「おば酱」
        assert.strictEqual(spoken.fillSpokenShortJaZh('おばちゃ'), '阿姨');
        // Nickname trunc: keep「X酱」(ROYD-372 こーちゃ→喂 was wrong).
        assert.strictEqual(spoken.fillSpokenShortJaZh('そーちゃ'), 'そー酱');
        assert.strictEqual(spoken.fillSpokenShortJaZh('こーちゃ'), 'こー酱');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ごめんねちゃ'), '抱歉啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('こっちゃ'), '这边');
        // Verb trunc やめちゃ / すきちゃ — never nickname「やめ酱 / すき酱」(SNOS-422)
        assert.strictEqual(spoken.fillSpokenShortJaZh('やめちゃ'), '要停下了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('すきちゃ…'), '好喜欢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('好きちゃ'), '好喜欢');
        // Passive trunc — never「はみられ酱 / バレ酱」(false cast nick)
        assert.strictEqual(spoken.fillSpokenShortJaZh('はみられちゃ'), '要露出来了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('はみ出されちゃ'), '要露出来了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('はみ出ちゃ'), '要露出来了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('見られちゃ'), '被看见了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('バレちゃ'), '要露馅了');
        assert.ok(!/酱/.test(spoken.fillSpokenShortJaZh('みられちゃ') || '酱'));
        // Kinship / SFX scrap — never「おね酱 / うちゃう酱 / ぺちゃぺ酱」
        assert.strictEqual(spoken.fillSpokenShortJaZh('おねちゃ'), '姐姐');
        assert.strictEqual(spoken.fillSpokenShortJaZh('うちゃうちゃ'), null);
        assert.strictEqual(spoken.fillSpokenShortJaZh('れちゃれちゃ'), null);
        assert.strictEqual(spoken.fillSpokenShortJaZh('ぺちゃぺちゃ'), null);
        assert.ok(!/酱/.test(spoken.fillSpokenShortJaZh('ぺちゃぺちゃ') || ''));
        assert.strictEqual(spoken.fillSpokenShortJaZh('中身ずびちゃ'), null);
        assert.strictEqual(spoken.fillSpokenShortJaZh('仕方ないな'), '没办法啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('こらこらこらこら'), '喂喂');
        assert.strictEqual(spoken.fillSpokenShortJaZh('行ってらっしゃい'), '去吧');
        assert.strictEqual(spoken.fillSpokenShortJaZh('飲み過ぎちゃ'), '喝多了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('くなっちゃ'), '变成这样了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('内緒だよ'), '保密哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ゆくちゃん'), '要去了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いくちゃ'), '要去了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おしめちゃん'), '屁股');
        assert.strictEqual(spoken.fillSpokenShortJaZh('承知します。'), '明白了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('承知しました'), '明白了');
        // IDPC-032 interview / soft blanks
        assert.strictEqual(spoken.fillSpokenShortJaZh('わからないです'), '不知道');
        assert.strictEqual(spoken.fillSpokenShortJaZh('わかんないです'), '不知道');
        assert.strictEqual(spoken.fillSpokenShortJaZh('まだわかんないです'), '还不清楚');
        assert.strictEqual(spoken.fillSpokenShortJaZh('普通くらいです。'), '一般左右');
        assert.strictEqual(spoken.fillSpokenShortJaZh('スキップじゃないです。'), '不是跳过');
        {
            const opaque = require('../src/js/mt-opaque-strings');
            const wet = opaque.T.wetMessyZh || '湿漉漉';
            assert.strictEqual(spoken.fillSpokenShortJaZh('びちょびちょだよ'), `${wet}的哦`);
            assert.strictEqual(spoken.fillSpokenShortJaZh('びしゃびしゃだよ'), `${wet}的哦`);
            assert.strictEqual(spoken.fillSpokenShortJaZh('びちゃびちゃだよ'), `${wet}的哦`);
        }
        assert.strictEqual(spoken.fillSpokenShortJaZh('いいカンプです'), '感觉不错');
        assert.strictEqual(spoken.fillSpokenShortJaZh('答え方も可愛らしいですね'), '回答方式也好可爱呢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('名前しか聞こえて'), '只听清名字了');
        // Recent batch soft blanks (START-641 / CAWB-079 / DLDSS-569)
        assert.strictEqual(spoken.fillSpokenShortJaZh('どうせ'), '反正');
        assert.strictEqual(spoken.fillSpokenShortJaZh('どうしよう'), '怎么办');
        assert.strictEqual(spoken.fillSpokenShortJaZh('エロすぎだよ'), '太色了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('わかんない。'), '不知道');
        assert.strictEqual(spoken.fillSpokenShortJaZh('書いて書いて'), '写啊写啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('必要だよ'), '需要啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっと照れますね'), '有点害羞呢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('興奮した?'), '兴奋了？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('きもち、きもち、きもち'), '好舒服好舒服');
        assert.strictEqual(spoken.fillSpokenShortJaZh('な、凪青さ'), '呐，凪青');
        {
            const opaque = require('../src/js/mt-opaque-strings');
            assert.strictEqual(
                spoken.fillSpokenShortJaZh('ぱい最高だよ'),
                `${opaque.T.breastZh}最棒了`,
            );
        }
        // START-663 quiz / soft interview blanks
        assert.strictEqual(spoken.fillSpokenShortJaZh('どうですかね?'), '怎么样呢？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('どうでしょう?'), '怎么样？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('って感じです。'), '就是这种感觉');
        assert.strictEqual(spoken.fillSpokenShortJaZh('全然わかんないです'), '完全不知道');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ま、全くないです。'), '完全没有');
        assert.strictEqual(spoken.fillSpokenShortJaZh('そ、その通り。'), '正是如此');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ここ、ここ、ここ'), '这里这里');
        assert.strictEqual(spoken.fillSpokenShortJaZh('こんにちはこんにちは。'), '你好你好');
        assert.strictEqual(spoken.fillSpokenShortJaZh('と、真白です'), '是真白');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ラストだよ。'), '最后了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('絶対だよ'), '绝对的啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('とこだよ。'), '就是这儿啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('雰囲気だけだよ'), '只是气氛而已');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いい匂いだよ'), '好香啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('早いってば'), '都说太快了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('からさ'), '因为啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('めっちゃ久しぶりです。'), '好久没见了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('りました。'), '明白了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっとわざとです。'), '有点故意的');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ご卑猥な体勢だよ'), '好下流的姿势啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('多分大丈夫です。'), '大概没事');
        {
            const opaque = require('../src/js/mt-opaque-strings');
            assert.strictEqual(spoken.fillSpokenShortJaZh('ぱいさ'), opaque.T.breastZh);
        }
        // Batch Name+さ discourse — never echo JA「そしたら」「だって」
        assert.strictEqual(spoken.fillSpokenShortJaZh('そしたらさ'), '那就');
        assert.strictEqual(spoken.fillSpokenShortJaZh('だってさ'), '可是啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('お客さ'), '客人');
        assert.strictEqual(spoken.fillSpokenShortJaZh('せっかくさ'), '难得啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('まったく'), '真是的');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっとだけですよ'), '就一点点哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっとだけだよ'), '就一点点哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('すみません、遅くなりました'), '抱歉，我来晚了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('めちゃくちゃ柔らかい'), '超软的');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いただきます'), '我开动了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いきましょう…いこいこ'), '走吧，来来');
        assert.strictEqual(spoken.fillSpokenShortJaZh('どうされました?'), '怎么了？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('八年ぶりです'), '八年没见了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('松本'), '松本');
        {
            let smart = null;
            try {
                smart = require('../src/js/advanced-smart-translate-core');
            } catch {
                /* Pro-only — absent on public Core checkout */
            }
            if (!smart?.fallbackShortJaCue) return;
            assert.strictEqual(smart.fallbackShortJaCue('この子の母と父で、朝野と申します。'), '我叫朝野');
            assert.strictEqual(smart.fallbackShortJaCue('先日お迎えに越してきた楓と申します。'), '我叫楓');
            // OrgのNameと申します — keep affiliation; never「铃木桑/桑桑」
            assert.strictEqual(
                smart.fallbackShortJaCue('東京公演の鈴木と申します'),
                '我是东京公演的铃木',
            );
            assert.strictEqual(
                smart.fallbackShortJaCue('どうも東京公演の鈴木と申します'),
                '您好，我是东京公演的铃木',
            );
            assert.strictEqual(
                sanitize.sanitizeMtCueText('铃木桑桑', '東京公演の鈴木と申します', { avSoft: true }).text,
                '我是东京公演的铃木',
            );
            assert.strictEqual(
                sanitize.sanitizeMtCueText('铃木桑', '東京公演の鈴木と申します', { avSoft: true }).text,
                '我是东京公演的铃木',
            );
        }
        assert.strictEqual(spoken.fillSpokenShortJaZh('以上です'), '就这些');
        assert.strictEqual(spoken.fillSpokenShortJaZh('そうですか'), '是吗');
        assert.strictEqual(spoken.fillSpokenShortJaZh('どした?'), '怎么了？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おじさんです'), '大叔');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いやそれさ'), '那个啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('我慢はちゃ'), '要忍不住了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('さんさ'), '先生');
        assert.ok(/好久不见/.test(spoken.fillSpokenShortJaZh('鉄男さん、ご無沙汰してます。') || ''));
        {
            const opaque = require('../src/js/mt-opaque-strings');
            assert.strictEqual(spoken.fillSpokenShortJaZh('おちんこさ'), opaque.T.rodZh);
        }
        // JQJ-002-class: recoverable soft shorts + ASR crumb deletes
        assert.strictEqual(spoken.fillSpokenShortJaZh('よぉ?'), '哟？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('確かめんの。'), '要确认吗');
        assert.strictEqual(spoken.fillSpokenShortJaZh('エロ'), '好色');
        assert.strictEqual(spoken.fillSpokenShortJaZh('もう出ちゃうの?'), '要出来了吗？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('出ちゃうの…'), '要出来了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('だーめ'), '不行');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いや、めちゃくちゃいいです。'), '不，超级好');
        assert.strictEqual(spoken.fillSpokenShortJaZh('これだよ。'), '就是这个');
        assert.strictEqual(spoken.fillSpokenShortJaZh('延長だよ'), '延长哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('お嬢様'), '大小姐');
        assert.strictEqual(spoken.fillSpokenShortJaZh('変態じゃん'), '变态啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('今日はおしまい'), '今天到此结束');
        assert.strictEqual(spoken.fillSpokenShortJaZh('マジで気持ちい'), '真的好舒服');
        assert.strictEqual(spoken.fillSpokenShortJaZh('みさきです'), '我是美咲');
        assert.strictEqual(spoken.fillSpokenShortJaZh('それ、真希さん'), '那个，真希');
        assert.strictEqual(spoken.fillSpokenShortJaZh('出ちゃ出ちゃ'), '要出来了');
        assert.ok(!/酱/.test(spoken.fillSpokenShortJaZh('出ちゃ出ちゃ') || ''));
        assert.strictEqual(spoken.fillSpokenShortJaZh('そういうことです。'), '就是这么回事');
        assert.strictEqual(spoken.fillSpokenShortJaZh('まだイケそうです'), '好像还能去');
        assert.strictEqual(spoken.fillSpokenShortJaZh('感じちゃったの?'), '有感觉了吗？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('出てっちゃいますよ。'), '要出来了哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('切れた'), '断了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('大人気です'), '非常受欢迎');
        assert.strictEqual(spoken.fillSpokenShortJaZh('そう思い'), '这么想着');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ぱり無理です'), '果然不行');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いたずらです。'), '是恶作剧');
        assert.strictEqual(spoken.fillSpokenShortJaZh('そうなんです'), '是的呢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('バッチリです'), '完美');
        assert.strictEqual(spoken.fillSpokenShortJaZh('むちゃくちゃ'), '乱七八糟');
        assert.ok(!/酱/.test(spoken.fillSpokenShortJaZh('むちゃくちゃ') || ''));
        assert.strictEqual(spoken.fillSpokenShortJaZh('休憩だよ'), '休息一下');
        assert.strictEqual(spoken.fillSpokenShortJaZh('兄さん'), '哥哥');
        assert.strictEqual(spoken.fillSpokenShortJaZh('当たり前ですよ'), '那当然了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('一回限りです'), '仅此一次');
        assert.strictEqual(spoken.fillSpokenShortJaZh('覚えてますか?'), '还记得吗？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('なくなるぐらいだよ'), '都快没了哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いぐ'), '要去了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('しんむきです'), '很认真');
        assert.ok(/镜头前/.test(spoken.fillSpokenShortJaZh('カメラの前で裸になっていただきたいんですけど…') || ''));
        assert.strictEqual(policy.planEllipsisSlotAction('ぷは', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('きこれ', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('ソオチ', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('うしゅ', '…').action, 'delete');
        // ROE-580-class: mom trunc / nickname / decimal / ASR crumbs
        assert.strictEqual(spoken.fillSpokenShortJaZh('好きにすれば'), '随便你');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっと、母さ'), '等等，妈');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっ…母さ'), '等等，妈');
        assert.strictEqual(spoken.fillSpokenShortJaZh('かーさ'), '妈妈');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ヒロ'), '阿宏');
        assert.strictEqual(spoken.fillSpokenShortJaZh('玄関だよ。'), '是玄关哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('38.5'), '38.5度');
        assert.strictEqual(spoken.fillSpokenShortJaZh('たし、すっごい幸せだよ'), '我超级幸福哦');
        assert.strictEqual(policy.planEllipsisSlotAction('な、な', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('はみゅ', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('ぐぐぐっあぐあっ、あぐっ!', '…').action, 'delete');
        // Root soft_keep fix: ≤3 mora soup → delete (never perpetual「…」)
        assert.strictEqual(policy.planEllipsisSlotAction('チら', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('ひた', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('いです', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('たい', '…').action, 'recover');
        assert.ok(policy.planEllipsisSlotAction('たい', '…').fill);
        assert.strictEqual(spoken.fillSpokenShortJaZh('たい'), '想要');
        // Reaction / polite trunc must det-fill — never soft_keep bare「…」
        assert.strictEqual(policy.planEllipsisSlotAction('へー', '…').fill, '诶');
        assert.strictEqual(policy.planEllipsisSlotAction('ふーん', '…').fill, '哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('失礼しま'), '失礼了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('どどど、失礼しま…'), '失礼了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('失礼します'), '失礼了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('確かに…'), '确实');
        // SNOS-389-class interview / soft predicates — never bare「…」
        assert.strictEqual(spoken.fillSpokenShortJaZh('眠たいです'), '好困');
        assert.strictEqual(spoken.fillSpokenShortJaZh('キツいです'), '好难受');
        assert.strictEqual(spoken.fillSpokenShortJaZh('めっちゃ辛かったです。'), '超级难受');
        assert.strictEqual(spoken.fillSpokenShortJaZh('めっちゃ、そうです。'), '超级是这样');
        assert.strictEqual(spoken.fillSpokenShortJaZh('強かったです'), '好猛');
        assert.strictEqual(spoken.fillSpokenShortJaZh('皆さんそうらしいですよ。'), '大家好像都是这样哦');
        {
            const opaque = require('../src/js/mt-opaque-strings');
            const hit = spoken.fillSpokenShortJaZh('まんこびちゃびちゃだよ') || '';
            assert.ok(hit.includes(opaque.T.pussyZh) && hit.includes(opaque.T.wetMessyZh));
        }
        {
            const blank = require('../src/js/blank-mt-retry-policy-core');
            assert.strictEqual(blank.classifyBlankSlotForLlm('へー', '…'), 'det_only');
            assert.strictEqual(blank.classifyBlankSlotForLlm('失礼しま', '…'), 'det_only');
            // ちゃんと洗えてますか now has stock det-fill (delivery keep path).
            assert.strictEqual(blank.classifyBlankSlotForLlm('ちゃんと洗えてますか?', '…'), 'det_only');
            assert.strictEqual(blank.classifyBlankSlotForLlm('明日は会社に行きます', '…'), 'llm');
        }
        assert.notStrictEqual(policy.planEllipsisSlotAction('へー', '…').reason, 'soft_keep_blank');
        assert.strictEqual(spoken.fillSpokenShortJaZh('やめるなら今だよ'), '要停就现在');
        assert.strictEqual(spoken.fillSpokenShortJaZh('変態上司です'), '是变态上司');
        // JUR-950-class: 奈々さ (々 in name), kinship trunc, adult shorts, ASR crumbs
        assert.strictEqual(spoken.fillSpokenShortJaZh('奈々さ'), '奈々');
        assert.strictEqual(spoken.fillSpokenShortJaZh('て、奈々さ'), '奈々');
        assert.strictEqual(spoken.fillSpokenShortJaZh('奈々さんのおかげだよ'), '多亏奈々啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おとお父さ'), '爸爸');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おじい'), '爷爷');
        assert.strictEqual(spoken.fillSpokenShortJaZh('せたくだよ'), '难得啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('そーだ'), '对了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('好きか?'), '喜欢吗？');
        assert.strictEqual(policy.planEllipsisSlotAction('ほらうう', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('こかぁ', '…').action, 'delete');
        {
            const opaque = require('../src/js/mt-opaque-strings');
            assert.ok(String(spoken.fillSpokenShortJaZh('今日の精子いっぱい') || '').includes(opaque.T.semenZh));
        }

        assert.strictEqual(spoken.fillSpokenShortJaZh('こたろー'), '小太郎');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ごちそうさまです'), '多谢款待');
        assert.strictEqual(spoken.fillSpokenShortJaZh('見てない見てない'), '没看没看');
        assert.strictEqual(spoken.fillSpokenShortJaZh('はいちゃ'), '进去了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('熱くて…ムチムチ'), '又烫又肉感');
        // JERA-class productive / trunc — must not ship bare「…」
        assert.strictEqual(spoken.fillSpokenShortJaZh('りがとう'), '谢谢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('こんにち'), '你好');
        assert.strictEqual(spoken.fillSpokenShortJaZh('触りたいです'), '想摸');
        assert.strictEqual(spoken.fillSpokenShortJaZh('全然いいです'), '完全可以');
        assert.strictEqual(spoken.fillSpokenShortJaZh('どこどこ'), '哪里哪里');
        assert.strictEqual(policy.planEllipsisSlotAction('ずうごご', '…').action, 'delete');
        // Soft-AV discourse / kinship trunc batch
        assert.strictEqual(spoken.fillSpokenShortJaZh('奥さ'), '太太');
        assert.strictEqual(spoken.fillSpokenShortJaZh('まだまだだよ'), '还早呢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('どうぞどうぞー'), '请请');
        assert.strictEqual(spoken.fillSpokenShortJaZh('よろしくま'), '请多指教');
        assert.ok(/不要/.test(spoken.fillSpokenShortJaZh('らめ…らめ…らめ…') || ''));
        assert.strictEqual(policy.planEllipsisSlotAction('めっ、めっ', '…').action, 'delete');
        // Must not delete short real dialogue as kana-mash / stutter scrap
        assert.notStrictEqual(policy.planEllipsisSlotAction('もうすぐ', '…').action, 'delete');
        assert.notStrictEqual(policy.planEllipsisSlotAction('ちがう', '…').action, 'delete');
        assert.notStrictEqual(policy.planEllipsisSlotAction('そこ', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('ひぐっ、ひぐっああっひぐっ、ひぐっ', '…').action, 'delete');
        assert.strictEqual(spoken.fillSpokenShortJaZh('もうすぐ'), '快了');
        // DLDSS-class shorts / ASR slip
        assert.strictEqual(spoken.fillSpokenShortJaZh('生活です'), '是生活');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ぎ、ギラックスしすぎです'), '太放松了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('痛い痛い…'), '好痛好痛');
        assert.strictEqual(spoken.fillSpokenShortJaZh('弟'), '弟弟');
        assert.strictEqual(spoken.fillSpokenShortJaZh('れだよ'), '就是这样');
        assert.strictEqual(spoken.fillSpokenShortJaZh('着きましたー'), '到了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('してないしてない'), '没有没有');
        assert.strictEqual(spoken.fillSpokenShortJaZh('撮って撮って'), '拍啊拍啊');
        // KSBJ-class interview / soft shorts
        assert.strictEqual(spoken.fillSpokenShortJaZh('小澤です。'), '我是小澤');
        assert.strictEqual(spoken.fillSpokenShortJaZh('そんなことないですよ。'), '没那回事啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('届かないです'), '够不着');
        assert.strictEqual(spoken.fillSpokenShortJaZh('やめめめ'), '别别别');
        assert.strictEqual(spoken.fillSpokenShortJaZh('秘密です'), '是秘密');
        // 259LUXU-class shorts
        assert.strictEqual(spoken.fillSpokenShortJaZh('こういうことですよ'), '就是这么回事');
        assert.strictEqual(spoken.fillSpokenShortJaZh('幸せです'), '好幸福');
        assert.strictEqual(spoken.fillSpokenShortJaZh('全部見える'), '全看得见');
        assert.strictEqual(spoken.fillSpokenShortJaZh('好き、好き'), '喜欢，喜欢');
        // ADN-814-class: refusal / office talk — never「我是ダメ」or bare「…」
        assert.strictEqual(spoken.fillSpokenShortJaZh('ダメです'), '不行');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ダメです…'), '不行');
        assert.strictEqual(spoken.fillSpokenShortJaZh('だめ…だめ…'), '不行不行');
        assert.strictEqual(spoken.fillSpokenShortJaZh('これです'), '就是这个');
        assert.strictEqual(spoken.fillSpokenShortJaZh('不倫を疑っている'), '怀疑出轨');
        assert.strictEqual(spoken.fillSpokenShortJaZh('証拠集めたいです'), '想收集证据');
        assert.strictEqual(spoken.fillSpokenShortJaZh('おついください'), '请冷静');
        assert.strictEqual(spoken.fillSpokenShortJaZh('剣丞さん、これ…'), '健二，这个');
        assert.strictEqual(spoken.fillSpokenShortJaZh('健蔵さん、これ…'), '健藏，这个');
        assert.strictEqual(spoken.fillSpokenShortJaZh('こんなこと…も…'), '这种事也');
        assert.strictEqual(spoken.fillSpokenShortJaZh('止めましょう…'), '停下来吧');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ち、違う…'), '不对');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ひとつ'), '一个');
        assert.strictEqual(spoken.fillSpokenShortJaZh('2つ。'), '两个');
        assert.strictEqual(spoken.fillSpokenShortJaZh('わかります'), '明白');
        assert.strictEqual(spoken.fillSpokenShortJaZh('小澤です。'), '我是小澤');
        // WAAA / CAWB soft-AV blank batch
        assert.strictEqual(spoken.fillSpokenShortJaZh('すみませ'), '抱歉');
        assert.strictEqual(spoken.fillSpokenShortJaZh('む、む、無理ですよ'), '不行啦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('しゃる通りです'), '您说得对');
        assert.strictEqual(spoken.fillSpokenShortJaZh('どうぞ、どうぞ、どうぞ'), '请请请');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いきなり…いきなり…'), '突然突然');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちがうちがう'), '不对不对');
        assert.strictEqual(spoken.fillSpokenShortJaZh('行きましょう行きましょう行きましょう'), '走吧走吧');
        assert.strictEqual(spoken.fillSpokenShortJaZh('な、な、なに?'), '什么？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('やめたいです'), '想停下来');
        assert.strictEqual(policy.planEllipsisSlotAction('たって', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('ふにゃふにゃふ', '…').action, 'delete');
        // START-652 clinic / soft spoken blanks
        assert.strictEqual(spoken.fillSpokenShortJaZh('良かったです。'), '太好了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('怖いです。'), '好可怕');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ぱ、やめたいです。'), '想停下来');
        assert.strictEqual(spoken.fillSpokenShortJaZh('それか…、そうですよ'), '或者，是的呀');
        assert.strictEqual(spoken.fillSpokenShortJaZh('出る出る'), '要出来了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('来ましょう来ましょう'), '来吧来吧');
        assert.strictEqual(spoken.fillSpokenShortJaZh('しょ… 手'), '手');
        assert.strictEqual(policy.planEllipsisSlotAction('ーずですよ', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('ごひょんごひょ', '…').action, 'delete');
        // DLDSS soft-AV spoken blanks
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっとおかしいですよ'), '有点奇怪啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('かしいです'), '好害羞');
        // やだ、恥ずかしいよ — never bare「不要」
        assert.strictEqual(spoken.fillSpokenShortJaZh('やだ、恥ずかしいよ。'), '不要，好害羞');
        assert.strictEqual(spoken.fillSpokenShortJaZh('やだ、恥ずかしいよ'), '不要，好害羞');
        assert.strictEqual(spoken.fillSpokenShortJaZh('願いします'), '拜托了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('待て待て'), '等等等等');
        assert.strictEqual(spoken.fillSpokenShortJaZh('お父さま'), '父亲大人');
        assert.strictEqual(spoken.fillSpokenShortJaZh('どうす'), '怎么办');
        assert.strictEqual(spoken.fillSpokenShortJaZh('やらしい声だよ'), '好下流的声音');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっと洗濯物が…っ!'), '衣服有点');
        // Recent soft-AV batch (shf / ABF / FAYS)
        assert.strictEqual(spoken.fillSpokenShortJaZh('俺は'), '我啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('めっちゃ美味かったね。'), '超级好吃呢');
        assert.strictEqual(spoken.fillSpokenShortJaZh('って、さ'), '话说');
        assert.strictEqual(spoken.fillSpokenShortJaZh('めちゃくちゃいいですよ'), '超级好啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('楽しかったです'), '很开心');
        assert.strictEqual(spoken.fillSpokenShortJaZh('離せ'), '放开');
        assert.strictEqual(spoken.fillSpokenShortJaZh('もう一回すよ'), '再来一次哦');
        assert.strictEqual(policy.planEllipsisSlotAction('しゅきゅしゅきゅ', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('今日ちぇ…', '…').action, 'delete');
        {
            const opaque = require('../src/js/mt-opaque-strings');
            assert.ok(String(spoken.fillSpokenShortJaZh(`${opaque.T.nippleJa}めっちゃ固いよ。`) || '').includes(opaque.T.nippleZh));
            assert.strictEqual(spoken.fillSpokenShortJaZh(opaque.T.ochinchinJa.slice(0, -1)), opaque.T.rodZh);
            assert.strictEqual(spoken.fillSpokenShortJaZh(opaque.T.peeJa), opaque.T.peeZh);
            assert.strictEqual(
                spoken.fillSpokenShortJaZh(`${opaque.T.seishiSlangJa}${opaque.T.seishiSlangJa}`),
                opaque.T.semenZh,
            );
            assert.ok(String(spoken.fillSpokenShortJaZh(`ボクくんの${opaque.T.seishiSlangJa}…`) || '').includes(opaque.T.semenZh));
            assert.strictEqual(spoken.fillSpokenShortJaZh('気持ちいい…'), opaque.T.feelGoodZh);
            assert.ok(/不要|不行/.test(spoken.fillSpokenShortJaZh('らめぇ…っ') || ''));
            assert.ok(String(spoken.fillSpokenShortJaZh('ぱい出していいんだよ?') || '').includes(opaque.T.breastZh));
        }
        // FNS-273 / recent shelf: soft-AV shorts still shipping as bare「…」
        assert.strictEqual(spoken.fillSpokenShortJaZh('大事だよ。'), '很重要哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('瞬発力大事だよ'), '爆发力很重要哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('これ瞬発力大事だよ?'), '爆发力很重要哦？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('完璧だよ'), '完美啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いいことだよ。'), '好事啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('舌だよ'), '是舌头哦');
        assert.strictEqual(spoken.fillSpokenShortJaZh('行け行け'), '上啊上啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('頑張ろう頑張ろう'), '加油加油');
        assert.strictEqual(spoken.fillSpokenShortJaZh('行こ行こ。'), '走吧走吧');
        assert.strictEqual(spoken.fillSpokenShortJaZh('いいねいいねー'), '真好真好');
        assert.strictEqual(spoken.fillSpokenShortJaZh('こっちこっちー'), '这边这边');
        assert.strictEqual(spoken.fillSpokenShortJaZh('笑顔笑顔'), '笑一个笑一个');
        assert.strictEqual(spoken.fillSpokenShortJaZh('さ、三人です。'), '三个人');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ちょっとわからないです'), '有点不太清楚');
        assert.strictEqual(spoken.fillSpokenShortJaZh('しょっちゅうですよ'), '经常啊');
        assert.strictEqual(spoken.fillSpokenShortJaZh('嬉しかったです…'), '好开心');
        assert.strictEqual(spoken.fillSpokenShortJaZh('スカート下スクワット'), '裙子下面深蹲');
        assert.strictEqual(policy.deterministicEllipsisFill('大事だよ。'), '很重要哦');
        assert.strictEqual(policy.deterministicEllipsisFill('こっちこっちー'), '这边这边');
        assert.strictEqual(policy.planEllipsisSlotAction('ぺーぺーぺーぺー', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('べーべー、べーべー', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('すしゅ、すしゅる?', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('見', '…').action, 'delete');
        assert.strictEqual(policy.planEllipsisSlotAction('大事だよ。', '…').action, 'recover');
        assert.ok(policy.planEllipsisSlotAction('大事だよ。', '…').fill);
        {
            const opaque = require('../src/js/mt-opaque-strings');
            const wetHit = spoken.fillSpokenShortJaZh('ピショピショなっちゃってるんだな') || '';
            assert.ok(wetHit.includes(opaque.T.wetMessyZh));
        }
    });

    it('wires into ellipsis det-fill and final tidy (no bare …)', () => {
        const samples = [
            ['分かった', '知道了'],
            ['やめないで', '别停'],
            ['見て', '看'],
            ['いこう', '走吧'],
            ['そっか', '这样啊'],
            ['へー', '诶'],
            ['ちょ、ちょっと…', '等等'],
            ['やです', '不要'],
            ['せんせぇ', '老师'],
            ['おかしいですよ', '太奇怪了'],
        ];
        for (const [ja, zh] of samples) {
            assert.strictEqual(policy.deterministicEllipsisFill(ja), zh);
            const plan = policy.planEllipsisSlotAction(ja, '…');
            assert.strictEqual(plan.action, 'recover');
            const tidy = sanitize.sanitizeMtCueText('…', ja, { finalTidy: true });
            assert.ok(tidy?.text && tidy.text !== '…', `${ja} still …`);
            assert.ok(!/^[…·.•\s]*$/.test(tidy.text), `${ja} empty tidy`);
        }
    });

    it('does not hard-delete short recoverable loans / reactions', () => {
        for (const ja of ['バイバイ', 'ティッシュ', 'へー', 'ふーん', 'イク', 'たぶん']) {
            const plan = policy.planEllipsisSlotAction(ja, '…');
            assert.strictEqual(plan.action, 'recover', ja);
        }
    });
});
