'use strict';

const assert = require('assert');
const botchan = require('../src/js/mt-botchan-address-repair-core');
const sanitize = require('../src/js/mt-sanitize-core');
const spoken = require('../src/js/mt-spoken-short-fill-zh-core');

describe('mt-botchan-address-repair-core', () => {
    const av = { avSoft: true };

    it('restores dropped 少爷 subject/object/possessive', () => {
        assert.ok(
            /少爷坚信/.test(
                sanitize.sanitizeMtCueText(
                    '坚信只要努力就没有办不到的事',
                    '坊っちゃんはやればなんなんでもできると信じておられます。',
                    av,
                ).text,
            ),
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('也能感受到吧？', '坊っちゃんも感じてますか?', av).text,
            '少爷也能感受到吧？',
        );
        assert.ok(
            /教给少爷呢/.test(
                sanitize.sanitizeMtCueText(
                    '我一直想找个机会把这种事情教给呢',
                    'いつか坊っちゃんにこういうことを教えしてあげたいと思ってたんですよ',
                    av,
                ).text,
            ),
        );
        assert.ok(
            /舔少爷这里/.test(
                sanitize.sanitizeMtCueText(
                    '我可以舔这里吗？',
                    '坊っちゃんのここ舐めてもいいんですか?',
                    av,
                ).text,
            ),
        );
        assert.ok(
            /对少爷/.test(
                sanitize.sanitizeMtCueText(
                    '对我可做不出那种事啊',
                    '坊っちゃんに対してそんなことできないですよ',
                    av,
                ).text,
            ),
        );
        assert.ok(
            /我的少爷可是/.test(
                sanitize.sanitizeMtCueText(
                    '我的可是全世界最棒的呢',
                    '私の坊っちゃんは世界一ですね',
                    av,
                ).text,
            ),
        );
    });

    it('keeps intentional 你 for 坊っちゃん', () => {
        assert.strictEqual(
            sanitize.sanitizeMtCueText('你在忍着对吧？', '坊っちゃん我慢してるんですか?', av).text,
            '你在忍着对吧？',
        );
    });

    it('core export + thanks / くそ fills', () => {
        const hit = botchan.repairBotchanDroppedAddressZh(
            '果然是个特别的人呢',
            '坊っちゃんはやっぱり特別です。',
        );
        assert.ok(hit.changed && /少爷果然/.test(hit.text), hit.text);
        assert.ok(/该说声谢谢吧/.test(
            sanitize.sanitizeMtCueText('谢谢', 'りがとうございますだろ。', av).text,
        ));
        assert.strictEqual(spoken.fillSpokenShortJaZh('うわ、く…そ'), '可恶');
        assert.ok(/可恶/.test(sanitize.sanitizeMtCueText('…', 'うわ、く…そ', av).text));
    });
});
