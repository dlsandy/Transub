const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const mergeEllipsis = require('../src/js/delivery-merge-ellipsis-core');
const { removeEllipsisOnlyDeliveryPair } = require('../electron/extensions-bridge');

function writeSrt(filePath, cues) {
    const body = cues.map((c, i) => {
        const n = c.index != null ? c.index : i + 1;
        const sec = String(Math.min(59, n)).padStart(2, '0');
        const end = String(Math.min(59, n + 1)).padStart(2, '0');
        return `${n}\n00:00:${sec},000 --> 00:00:${end},000\n${c.text}\n`;
    }).join('\n');
    fs.writeFileSync(filePath, body, 'utf8');
}

describe('delivery-merge-ellipsis-core', () => {
    it('detects user examples: neighbor glued into previous ZH', () => {
        const a = mergeEllipsis.detectMergeResidueEllipsis({
            prevJa: 'すいません千咲さん、はい。',
            prevZh: '不好意思 千樱小姐 好的通过这份资料来看 其实并不对',
            curJa: 'この資料を通じて違います。',
            curZh: '…',
        });
        assert.strictEqual(a.hit, true, JSON.stringify(a));

        const b = mergeEllipsis.detectMergeResidueEllipsis({
            prevJa: 'すいません大丈夫です。',
            prevZh: '不好意思 没事的以后可得多加注意啊',
            curJa: '次から気をつけましょう。',
            curZh: '…',
        });
        assert.strictEqual(b.hit, true, JSON.stringify(b));
    });

    it('does not drop genuine unrecovered ellipsis when prev ZH is not overfull', () => {
        const det = mergeEllipsis.detectMergeResidueEllipsis({
            prevJa: 'すごく簡単に入っていっちゃう',
            prevZh: '特别轻易就钻进去了',
            curJa: '広がっちゃいましたよ',
            curZh: '…',
        });
        assert.strictEqual(det.hit, false, JSON.stringify(det));
    });

    it('removeEllipsisOnlyDeliveryPair drops merge-residue pair and extends timing', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'transub-merge-ellipsis-'));
        const zhPath = path.join(dir, 'clip.zh.srt');
        const jaPath = path.join(dir, 'clip.src.srt');
        writeSrt(jaPath, [
            { index: 1, text: 'すいません大丈夫です。' },
            { index: 2, text: '次から気をつけましょう。' },
            { index: 3, text: 'さよなら' },
        ]);
        writeSrt(zhPath, [
            { index: 1, text: '不好意思 没事的以后可得多加注意啊' },
            { index: 2, text: '…' },
            { index: 3, text: '再见' },
        ]);
        const res = removeEllipsisOnlyDeliveryPair(zhPath, jaPath, { backupMode: 'off' });
        assert.strictEqual(res.ok, true, res.error || res.reason);
        assert.ok((Number(res.dropped) || 0) >= 1, JSON.stringify(res));
        const zhOut = fs.readFileSync(zhPath, 'utf8');
        const jaOut = fs.readFileSync(jaPath, 'utf8');
        assert.ok(zhOut.includes('不好意思'));
        assert.ok(zhOut.includes('再见'));
        assert.ok(!/(^|\n)…(\r?\n|$)/.test(zhOut.replace(/\r/g, '')), zhOut);
        assert.ok(!jaOut.includes('次から気をつけ'), 'absorbed JA pair should be dropped');
        assert.ok(jaOut.includes('すいません大丈夫'));
        // Prev cue end should cover absorbed neighbor (00:00:01 → at least 00:00:02)
        assert.ok(/00:00:01,000 --> 00:00:0[23],000/.test(zhOut), zhOut);
    });

    it('drops unrecovered bare ellipsis on final delivery by default', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'transub-bare-ellipsis-'));
        const zhPath = path.join(dir, 'clip.zh.srt');
        const jaPath = path.join(dir, 'clip.src.srt');
        writeSrt(jaPath, [
            { index: 1, text: 'なにそれ？' },
            { index: 2, text: '広がっちゃいましたよ' },
            { index: 3, text: 'ちょっと待って' },
        ]);
        writeSrt(zhPath, [
            { index: 1, text: '什么意思呢？' },
            { index: 2, text: '…' },
            { index: 3, text: '等一下' },
        ]);
        const res = removeEllipsisOnlyDeliveryPair(zhPath, jaPath, { backupMode: 'off' });
        assert.strictEqual(res.ok, true, res.error || res.reason);
        // Det-fill or drop — either way bare「…」must not remain on final delivery.
        assert.ok(
            (Number(res.dropped) || 0) >= 1 || (Number(res.detFilled) || 0) >= 1,
            JSON.stringify(res),
        );
        const zhOut = fs.readFileSync(zhPath, 'utf8').replace(/\r/g, '');
        assert.ok(!/(^|\n)…(\n|$)/.test(zhOut), zhOut);
        assert.ok(zhOut.includes('什么意思呢'));
        assert.ok(zhOut.includes('等一下'));
    });

    it('zh-only path still drops bare ellipsis when source is missing', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'transub-bare-ellipsis-zh-'));
        const zhPath = path.join(dir, 'clip.zh.srt');
        writeSrt(zhPath, [
            { index: 1, text: '什么意思呢？' },
            { index: 2, text: '…' },
            { index: 3, text: '等一下' },
        ]);
        const res = removeEllipsisOnlyDeliveryPair(zhPath, '', { backupMode: 'off' });
        assert.strictEqual(res.ok, true, res.error || res.reason);
        assert.ok((Number(res.dropped) || 0) >= 1, JSON.stringify(res));
        const zhOut = fs.readFileSync(zhPath, 'utf8').replace(/\r/g, '');
        assert.ok(!/(^|\n)…(\n|$)/.test(zhOut), zhOut);
    });
});