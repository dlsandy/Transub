const assert = require('assert');
const qc = require('../src/js/delivery-underfill-qc-core');

describe('delivery-underfill-qc-core', () => {
    it('classifies bare 哈 / under-lick / ja leak / recoverable …', () => {
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('哈', 'はぁ やめやめ')?.kind,
            'bare_ha',
        );
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('舔', 'ポテチ舐めて?')?.kind,
            'under_lick',
        );
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('[object Object]', '久しぶりのテスト')?.kind,
            'ja_leak',
        );
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('まだ何も', 'まだ何も答えられない')?.kind,
            'ja_leak',
        );
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('…', 'まだ何も答えられない')?.kind,
            'ellipsis_recover',
        );
        // Pure moan「哈…」is acceptable
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('哈…', 'はぁはぁ'),
            null,
        );
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('早上好', 'おはようございます'),
            null,
        );
    });

    it('repairs filler「嗯」over soft-AV lexical JA (ぺるぺるしちゃうね)', () => {
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('嗯', 'ぺるぺるしちゃうね…んっ')?.kind,
            'vocative_stub',
        );
        const repaired = qc.repairDeliveryUnderfillCues(
            [
                { index: 0, startMs: 0, endMs: 36950, text: '嗯' },
            ],
            [
                { index: 0, startMs: 0, endMs: 3000, text: 'ぺるぺるしちゃうね…んっ' },
            ],
        );
        assert.ok(repaired.changed);
        assert.ok(/舔/.test(repaired.cues[0].text), repaired.cues[0].text);
        assert.ok(!/^(?:嗯+|啊+)$/u.test(String(repaired.cues[0].text || '').trim()));
    });

    it('repairs bare 哈 and under-translated 舔 after viewing-punct style collapse', () => {
        const repaired = qc.repairDeliveryUnderfillCues(
            [
                { index: 0, startMs: 0, endMs: 1000, text: '哈' },
                { index: 1, startMs: 1000, endMs: 2000, text: '舔' },
                { index: 2, startMs: 2000, endMs: 3000, text: '好的' },
            ],
            [
                { index: 0, startMs: 0, endMs: 1000, text: 'はぁ やめやめ' },
                { index: 1, startMs: 1000, endMs: 2000, text: 'ポテチ舐めて?' },
                { index: 2, startMs: 2000, endMs: 3000, text: 'はい' },
            ],
            { skipFillBlank: true },
        );
        assert.ok(repaired.changed);
        assert.ok(repaired.stats.repaired >= 2);
        assert.ok(/别/.test(repaired.cues[0].text), repaired.cues[0].text);
        assert.ok(/薯片|舔舔/.test(repaired.cues[1].text), repaired.cues[1].text);
        assert.ok(!qc.isJaLeakZh(repaired.cues[0].text));
        assert.strictEqual(repaired.cues[2].text, '好的');
    });

    it('repairs JA leak leftovers and keeps intentional Nameさん cards', () => {
        assert.ok(qc.isIntentionalNameCardZh('みか', 'みかさん'));
        assert.ok(qc.isIntentionalNameCardZh('我是美咲', 'みさきです'));
        assert.ok(!qc.isIntentionalNameCardZh('しり', 'おしりです。'));
        assert.strictEqual(qc.tryRecoverJaLeakText('みさきです'), '我是美咲');
        assert.strictEqual(qc.tryRecoverJaLeakText('だーめ'), '不行');
        assert.strictEqual(qc.tryRecoverJaLeakText('出ちゃうの…'), '要出来了');
        assert.strictEqual(qc.tryRecoverJaLeakText('出ちゃ出ちゃ'), '要出来了');
        assert.strictEqual(qc.tryRepairCueText('出ちゃ出酱', '出ちゃ出ちゃ').text, '要出来了');
        assert.strictEqual(qc.tryRecoverJaLeakText('そういうことです。'), '就是这么回事');
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('みか', 'みかさん'),
            null,
        );
        assert.strictEqual(
            qc.classifyDeliveryUnderfill('しり', 'おしりです。')?.kind,
            'ja_leak',
        );
        assert.strictEqual(
            qc.tryRepairCueText('疲れ様', 'お疲れ様です').text,
            '辛苦了',
        );
        assert.strictEqual(
            qc.tryRepairCueText('呐 んか', 'なんかさ').text,
            '怎么说呢',
        );
        assert.strictEqual(
            qc.tryRepairCueText('しり', 'おしりです。').text,
            '是屁股',
        );
        assert.ok(!/酱|入れ/.test(qc.tryRepairCueText('入れ酱', '入れちゃ').text));
        assert.ok(/来了|进去/.test(qc.tryRepairCueText('入れ酱', '入れちゃ').text));
        assert.strictEqual(
            qc.tryRepairCueText('みか', 'みかさん').text,
            'みか',
        );
        assert.strictEqual(
            qc.tryRepairCueText('おか', 'おかさん?').text,
            '妈妈',
        );
        assert.strictEqual(
            qc.tryRepairCueText('ダメだよ栗沢酱', 'ダメだよ栗沢ちゃん').text,
            '不行哦，栗沢酱',
        );
        assert.strictEqual(
            qc.tryRepairCueText('お兄酱', 'お兄ちゃん').text,
            '哥哥',
        );
        assert.strictEqual(
            qc.tryRepairCueText('酱', 'グマちゃん').text,
            'グマ酱',
        );
        assert.strictEqual(
            qc.tryRepairCueText('酱', 'めちゃめちゃ').text,
            '超级',
        );
        assert.strictEqual(
            qc.tryRepairCueText('メイツミ', 'メイツミさん').text,
            '梅伊兹美桑',
        );
        assert.strictEqual(
            qc.tryRepairCueText('カキ桑', 'カキさん').text,
            '卡基桑',
        );
        assert.strictEqual(
            qc.tryRepairCueText('ルカ桑', 'ルカさん').text,
            '露卡桑',
        );
        assert.ok(qc.isJaLeakZh('酱'));
        assert.ok(!qc.isJaLeakZh('グマ酱'));
        assert.ok(!qc.isJaLeakZh('梅伊兹美桑'));
        assert.ok(!qc.isJaLeakZh('卡基桑'));
        assert.ok(!qc.isJaLeakZh('汤米桑'));
        assert.ok(qc.isJaLeakZh('セブサツキ桑'));
        assert.ok(!qc.isJaLeakZh('塞布皐月桑'));
        assert.strictEqual(
            qc.tryRepairCueText('セブサツキ桑', 'セブサツキさん').text,
            '塞布皐月桑',
        );
    });

    it('countDeliveryUnderfill reports remaining defects', () => {
        const stats = qc.countDeliveryUnderfill(
            [
                { index: 0, startMs: 0, endMs: 1000, text: '哈' },
                { index: 1, startMs: 1000, endMs: 2000, text: '…' },
            ],
            [
                { index: 0, startMs: 0, endMs: 1000, text: 'はぁ やめやめ' },
                { index: 1, startMs: 1000, endMs: 2000, text: 'まだ何も答えられない' },
            ],
        );
        assert.ok(stats.bareHa >= 1);
        assert.ok(stats.ellipsisRecover >= 1);
        assert.ok(stats.totalLeft >= 2);
        assert.ok(/裸哈|实义省略号/.test(qc.summarizeUnderfillStats(stats)));
    });
});
