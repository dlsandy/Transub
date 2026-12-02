'use strict';

const assert = require('assert');
const half = require('../src/js/mt-half-translate-repair-core');
const spoken = require('../src/js/mt-spoken-short-fill-zh-core');
const sanitize = require('../src/js/mt-sanitize-core');

describe('mt-half-translate-repair-core (JUR-924-class)', () => {
    it('flags bare「那就」on じゃあ+predicate', () => {
        assert.ok(half.looksLikeJaaStubMisattach('那就', 'じゃあ行きますよ'));
        assert.ok(half.looksLikeJaaStubMisattach('那就', 'じゃあ頑張ってね'));
        assert.ok(!half.looksLikeJaaStubMisattach('那就', 'じゃあ'));
        assert.ok(!half.looksLikeJaaStubMisattach('那就', 'じゃあね'));
    });

    it('fills and repairs half-translated stubs', () => {
        assert.strictEqual(spoken.fillSpokenShortJaZh('じゃあ行きますよ'), '那我开始了');
        assert.strictEqual(spoken.fillSpokenShortJaZh('かーちゃん'), '妈妈');
        assert.strictEqual(spoken.fillSpokenShortJaZh('もう入れちゃ'), '已经要进去了');
        // 先が冷えてますね — never「手脚都的呢」(dropped 冷 / unjustified 手脚)
        assert.strictEqual(spoken.fillSpokenShortJaZh('先が冷えてますね。'), '都凉了呢');
        assert.strictEqual(half.glossSakiHieteCueZh('先が冷えてますね。'), '都凉了呢');
        assert.ok(half.looksLikeBrokenDouDeZh('手脚都的呢'));
        assert.strictEqual(
            sanitize.sanitizeMtCueText('手脚都的呢', '先が冷えてますね。', { contentProfile: 'av_soft' }).text,
            '都凉了呢',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('手脚都冷的呢', '先が冷えてますね。', { contentProfile: 'av_soft' }).text,
            '都凉了呢',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('…', '手先が冷えてますね。', { contentProfile: 'av_soft' }).text,
            '手都凉了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあ、やめる?', { avSoft: true }).text,
            '那要停吗？',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('かー酱', 'かーちゃん', { avSoft: true }).text,
            '妈妈',
        );
        // やだ、恥ずかしいよ — never collapse to bare「不要」
        assert.strictEqual(
            sanitize.sanitizeMtCueText('不要', 'やだ、恥ずかしいよ。', { avSoft: true }).text,
            '不要，好害羞',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('…', 'やだ、恥ずかしいよ。', { avSoft: true }).text,
            '不要，好害羞',
        );
        // な? 吉野 — never drop vocative name to bare「对吧？」
        assert.strictEqual(
            sanitize.sanitizeMtCueText('对吧？', 'な? 吉野', { avSoft: true }).text,
            '对吧？吉野',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('对吧，吉野', 'な? 吉野', { avSoft: true }).text,
            '对吧，吉野',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('…', 'な? 吉野', { avSoft: true }).text,
            '对吧？吉野',
        );
        // おじちゃん? → never「おじ酱」; kinship ちゃん gloss without「…酱」
        assert.strictEqual(
            sanitize.sanitizeMtCueText('おじ酱', 'おじちゃん?', { avSoft: true }).text,
            '大叔',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('おじちゃん?', 'おじちゃん?', { avSoft: true }).text,
            '大叔',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('爷爷酱', 'おじいちゃん', { avSoft: true }).text,
            '爷爷',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('おば酱', 'おばちゃん', { avSoft: true }).text,
            '阿姨',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('もう入れ酱', 'もう入れちゃ', { avSoft: true }).text,
            '已经要进去了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('好舒服', 'だって気持ちいいから…', { avSoft: true }).text,
            '因为好舒服嘛…',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあまた', { avSoft: true }).text,
            '再见啦',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあもう帰り', { avSoft: true }).text,
            '那我回去了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('また出酱', 'また出ちゃ', { avSoft: true }).text.replace(/射了$/, '出来了'),
            '又要出来了',
        );
        assert.ok(/又要/.test(sanitize.sanitizeMtCueText('また出酱', 'また出ちゃ', { avSoft: true }).text));
        // はみ出ちゃ peep-out must not become climax「要出来了」
        {
            const hami = sanitize.sanitizeMtCueText('はみ出酱', 'はみ出ちゃ', { contentProfile: 'av_soft' });
            assert.ok(/露出来|露出/.test(hami.text) && !/酱|要出来了|露射/.test(hami.text), hami.text);
        }
        assert.strictEqual(
            sanitize.sanitizeMtCueText('せんぷ酱', 'せんぷちゃん', { avSoft: true }).text,
            '前辈',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあ吸うの?', { avSoft: true }).text,
            '那要吸吗？',
        );
        assert.ok(
            /看起来好舒服|好舒服/.test(
                sanitize.sanitizeMtCueText('好舒服', '気持ちよさそう', { avSoft: true }).text,
            ),
        );
        assert.ok(
            !/心情/.test(sanitize.sanitizeMtCueText('好舒服', '気持ちよさそう', { avSoft: true }).text),
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('冷酱', '冷めちゃ', { avSoft: true }).text,
            '凉了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('疲大人', '疲れ様', { avSoft: true }).text,
            '辛苦了',
        );
        assert.ok(
            /要射了|射了/.test(
                sanitize.sanitizeMtCueText('要出来了', 'すぐ出ちゃいます', { contentProfile: 'av_soft' }).text,
            ),
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('ごちそうさま', 'ごちそうさま', { avSoft: true }).text,
            '多谢款待',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('ごちそう大人', 'ごちそうさま', { avSoft: true }).text,
            '多谢款待',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあ寝るね', { contentProfile: 'av_soft' }).text,
            '那我睡了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあ寝よっか', { contentProfile: 'av_soft' }).text,
            '那睡觉吧',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあ寝ようか', { avSoft: true }).text,
            '那睡觉吧',
        );
        assert.strictEqual(
            half.fillJaDiscoursePredicateZh('じゃあ寝よっか'),
            '那睡觉吧',
        );
        // Reusable after-じゃあ families (not title-gated)
        assert.strictEqual(half.fillJaDiscoursePredicateZh('じゃあ始めよっか'), '那开始吧');
        assert.strictEqual(half.fillJaDiscoursePredicateZh('じゃあ行こっか'), '那走吧');
        assert.strictEqual(half.fillJaDiscoursePredicateZh('じゃあやめよっか'), '那停吧');
        assert.strictEqual(half.fillJaDiscoursePredicateZh('じゃあしよっか'), '那做吧');
        assert.strictEqual(half.fillJaDiscoursePredicateZh('じゃあ見せて'), '那给我看看');
        assert.strictEqual(half.fillJaDiscoursePredicateZh('じゃあ座って'), '那坐下');
        assert.strictEqual(half.fillJaDiscoursePredicateZh('じゃあ続き'), '那继续');
        assert.strictEqual(half.fillJaDiscoursePredicateZh('じゃあね'), '再见啦');
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあ行くよ', { avSoft: true }).text,
            '那走了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあまた明日', { avSoft: true }).text,
            '明天见',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあお先に', { avSoft: true }).text,
            '那我先走了',
        );
        assert.ok(
            /要射了|射了/.test(
                sanitize.sanitizeMtCueText('要射了', 'やばい、イっちゃう', { contentProfile: 'av_soft' }).text,
            ),
        );
        assert.ok(
            /要射了|射了/.test(
                sanitize.sanitizeMtCueText('要射了', '待ってイッちゃ', { contentProfile: 'av_soft' }).text,
            ),
        );
        assert.ok(
            /美里酱/.test(
                sanitize.sanitizeMtCueText('みさと酱', 'れ、みさとちゃん?', { contentProfile: 'av_soft' }).text,
            ),
        );
        assert.ok(
            /爸爸|父亲/.test(
                sanitize.sanitizeMtCueText('…', '父さん', { contentProfile: 'av_soft' }).text,
            ),
        );
        // 坊っちゃん — never cast「坊酱」; never wipe mid-sentence address
        assert.strictEqual(
            sanitize.sanitizeMtCueText('坊酱', '坊っちゃん', { contentProfile: 'av_soft' }).text,
            '少爷',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('…', '坊っちゃん', { avSoft: true }).text,
            '少爷',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '坊っちゃん的日常生活就全部交给我吧',
                '坊っちゃんの身の回りのことは私に全てお任せください',
                { avSoft: true },
            ).text,
            '少爷的日常生活就全部交给我吧',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '的日常生活就全部交给我吧',
                '坊っちゃんの身の回りのことは私に全てお任せください',
                { avSoft: true },
            ).text,
            '少爷的日常生活就全部交给我吧',
        );
        // Mid-phrase address wipe:「为了的成长」「孤字的」
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '为了的成长 我什么都愿意做',
                '坊っちゃんの成長のためなら私',
                { avSoft: true },
            ).text,
            '为了少爷的成长 我什么都愿意做',
        );
        assert.ok(
            /^少爷的/.test(
                sanitize.sanitizeMtCueText('的', '坊っちゃんの舌', { avSoft: true }).text,
            ),
        );
        // ご主人様にバレ* / ぽっちゃり / 本小姐 / orphan 酱 (MKMP-768-class)
        assert.ok(
            /会被主人发现/.test(
                sanitize.sanitizeMtCueText(
                    '主人にバレちゃいますよ',
                    'ご主人様にバレちゃいますよ',
                    { avSoft: true },
                ).text,
            ),
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('是胖嘟嘟小姐呢', 'ぽっちゃうさんですね…', { avSoft: true }).text,
            '是有点丰满呢',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('得由本小姐来搞定', 'この私に', { avSoft: true }).text,
            '交给我',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '酱 请更用力地打我吧',
                'ちゃんもっとぶってきてください…',
                { avSoft: true },
            ).text,
            '请更用力地打我吧',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('ぱりボク酱', 'ぱりボクちゃん', { avSoft: true }).text,
            '',
        );
        assert.ok(
            /欢迎|出门/.test(
                sanitize.sanitizeMtCueText('…', 'いらっしゃい、いってきます', { contentProfile: 'av_soft' }).text,
            ),
        );
        assert.ok(
            !/要射了|射了/.test(
                sanitize.sanitizeMtCueText('要射了', 'はいきゅ', { contentProfile: 'av_soft' }).text,
            ),
        );
        assert.ok(
            /要射了|射了/.test(
                sanitize.sanitizeMtCueText('要射了', 'イキそ', { contentProfile: 'av_soft' }).text,
            ),
        );
        assert.ok(
            /爸爸/.test(
                sanitize.sanitizeMtCueText('喂 爸爸', 'ねえ、父さん', { contentProfile: 'av_soft' }).text,
            ),
        );
        assert.ok(
            /请喝茶|喝茶/.test(
                sanitize.sanitizeMtCueText('好的 请喝茶', 'はい、お茶どうぞ。', { contentProfile: 'av_soft' }).text,
            ),
        );
        assert.ok(
            /戳|突/.test(
                sanitize.sanitizeMtCueText('再用力戳 往深处戳', 'もっと突いて、奥突いて', {
                    contentProfile: 'av_soft',
                }).text,
            ),
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('不行', 'だ、め…', { contentProfile: 'av_soft' }).text,
            '不行',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあいいですよ', { contentProfile: 'av_soft' }).text,
            '那好吧',
        );
        assert.ok(
            /谢谢哥哥/.test(
                sanitize.sanitizeMtCueText('りがとお兄酱', 'りがとお兄ちゃん', {
                    contentProfile: 'av_soft',
                }).text,
            ),
        );
        // Travel どこいったんだよ — never climax「跑哪儿射了」(non-soft)
        {
            const travel = sanitize.sanitizeMtCueText('跑哪儿射了啊', 'どこいったんだよ', {
                contentProfile: 'general',
            });
            assert.ok(/去了/.test(travel.text) && !/射/.test(travel.text), travel.text);
            const blank = sanitize.sanitizeMtCueText('…', 'どこいったんだよ', {
                contentProfile: 'general',
            });
            assert.ok(/去了|哪/.test(blank.text) && !/射/.test(blank.text), blank.text);
            const soft = sanitize.sanitizeMtCueText('跑哪儿去了', 'どこいったんだよ', {
                contentProfile: 'av_soft',
            });
            assert.ok(/去了/.test(soft.text) && !/射/.test(soft.text), soft.text);
        }
    });
});
