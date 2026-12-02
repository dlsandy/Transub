'use strict';

const assert = require('assert');
const suki = require('../src/js/mt-suki-gloss-core');

describe('mt-suki-gloss-core', () => {
    it('exports repairSukiGlossCollapse', () => {
        assert.strictEqual(typeof suki.repairSukiGlossCollapse, 'function');
    });

    it('recovers pronoun mash after dropped 好き', () => {
        const mash = suki.repairSukiGlossCollapse('我你', '君のことが好きだよ');
        assert.ok(mash.changed);
        assert.ok(/喜欢你/.test(mash.text), mash.text);

        const too = suki.repairSukiGlossCollapse('太你了', '好きすぎる');
        assert.ok(too.changed);
        assert.ok(/太喜欢你了/.test(too.text), too.text);
    });

    it('skips manner 好きなように', () => {
        const out = suki.repairSukiGlossCollapse('我会让你随心所欲的', '好きなようにしてあげるからね');
        assert.strictEqual(out.changed, false);
        assert.strictEqual(out.text, '我会让你随心所欲的');
    });

    it('skips when ZH already has 喜欢', () => {
        const out = suki.repairSukiGlossCollapse('我喜欢你', '君のことが好きだよ');
        assert.strictEqual(out.changed, false);
    });
});
