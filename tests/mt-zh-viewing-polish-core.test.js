'use strict';

const assert = require('assert');
const polish = require('../src/js/mt-zh-viewing-polish-core');
const spoken = require('../src/js/mt-spoken-short-fill-zh-core');
const sanitize = require('../src/js/mt-sanitize-core');

describe('mt-zh-viewing-polish-core', () => {
    it('fills viewing short JA discourse', () => {
        assert.strictEqual(polish.fillViewingShortJaZh('そっちの…'), '那边…');
        assert.strictEqual(polish.fillViewingShortJaZh('じゃあ…'), '那…');
        assert.strictEqual(polish.fillViewingShortJaZh('んじゃ'), '那');
        assert.strictEqual(spoken.fillSpokenShortJaZh('そっちの…'), '那边…');
        assert.strictEqual(spoken.fillSpokenShortJaZh('もしかしてお兄ちゃん…'), '难道是哥哥…');
        assert.strictEqual(
            spoken.fillSpokenShortJaZh('お店の方の許可は取ってる?'),
            '店里许可拿到了吗？',
        );
        assert.strictEqual(
            spoken.fillSpokenShortJaZh('お兄ちゃんのも柔らかいよ'),
            '哥哥的也软哦',
        );
    });

    it('polishes invent / written / kinship mash / empty', () => {
        assert.strictEqual(
            polish.polishViewingZh('那边的', 'そっちの…').text,
            '那边…',
        );
        assert.strictEqual(
            polish.polishViewingZh('得到店里那边的许可了吗？', 'お店の方の許可は取ってる?').text,
            '店里许可拿到了吗？',
        );
        assert.strictEqual(
            polish.polishViewingZh(
                '那个 稍微 作为对你做过的那件事的谢意',
                'ちょっと、あの、してくれてたお礼に',
            ).text,
            '那个，想谢谢你',
        );
        assert.strictEqual(
            polish.polishViewingZh('那就', 'じゃあ…').text,
            '那…',
        );
        assert.strictEqual(
            polish.polishViewingZh('もしかしてお兄酱', 'もしかしてお兄ちゃん…').text,
            '难道是哥哥…',
        );
        assert.strictEqual(
            polish.polishViewingZh('酱的也软的', 'お兄ちゃんのも柔らかいよ').text,
            '哥哥的也软的',
        );
        // Pure SFX scrap wipe stays empty for prune (not forced「…」)
        assert.strictEqual(
            polish.polishViewingZh('', 'よすぎちゃうえ').text,
            '',
        );
        assert.strictEqual(
            polish.polishViewingZh('', 'じゃあ…').text,
            '那…',
        );
        assert.ok(
            !/[ぁ-ん]/.test(
                polish.polishViewingZh('すごいメリ酱', 'おーすごいメリちゃん').text,
            ),
        );
    });

    it('sanitize round-trip hits viewing polish', () => {
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那边的', 'そっちの…', { avSoft: true }).text,
            '那边…',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあ…', { avSoft: true }).text,
            '那…',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '得到店里那边的许可了吗？',
                'お店の方の許可は取ってる?',
                { avSoft: true },
            ).text,
            '店里许可拿到了吗？',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '那个 稍微 作为对你做过的那件事的谢意',
                'ちょっと、あの、してくれてたお礼に',
                { avSoft: true },
            ).text,
            '那个，想谢谢你',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                'もしかしてお兄酱',
                'もしかしてお兄ちゃん…',
                { avSoft: true },
            ).text,
            '难道是哥哥…',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '酱的也软的',
                'お兄ちゃんのも柔らかいよ',
                { avSoft: true },
            ).text,
            '哥哥的也软的',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '…',
                'お兄ちゃんのも柔らかいよ',
                { avSoft: true },
            ).text,
            '哥哥的也软哦',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('よすぎ酱', 'よすぎちゃうえ', { avSoft: true }).text,
            '',
        );
    });

    it('lands FNS-277-class viewing defects', () => {
        assert.strictEqual(
            sanitize.stripPromptLeak('必须逐句译出完整语义').text,
            '',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('必须逐句译出完整语义', '服汚れちゃうから', { avSoft: true }).text,
            '衣服会脏的',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('喂 い', 'ねえ、いやっ!', { avSoft: true }).text,
            '喂，不要',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('喂，いやっ', 'ねえ、いやっ!', { avSoft: true }).text,
            '喂，不要',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('れー酱', 'うん、れーちゃん…', { avSoft: true }).text,
            '蕾酱',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('呐 诺 伊基', 'ね、の、のいき', { avSoft: true }).text,
            '…',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('雷？', 'あ、あれー?', { avSoft: true }).text,
            '诶？',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('大乔', 'だいじょ、だいじょーん!', { avSoft: true }).text,
            '没事',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('超想进去', 'めちゃくちゃ入りたいん?', { avSoft: true }).text,
            '超想进去',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('吃了 怎么样 章鱼', '食べて、どう、タコ', { avSoft: true }).text,
            '吃了 怎么样 章鱼',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('亚尔托 你同居过吗？', 'ヤルト、同棲…', { avSoft: true }).text,
            '你同居过吗？',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('别用手指戳我啦 斯那', '指でつんつんやめてすな、すな', { avSoft: true }).text,
            '别用手指戳我啦',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('喂 等等', 'ねえ、待って待って待って。', { avSoft: true }).text,
            '喂，等一下',
        );
    });
});
