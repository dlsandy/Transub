const assert = require('assert');
const {
    unstickZhDialogueParticles,
} = require('../src/js/zh-dialogue-particle-unstick-core');

describe('zh-dialogue-particle-unstick-core', () => {
    it('splits 吗+pronoun glue from soft-AV MT', () => {
        const a = unstickZhDialogueParticles('要剪掉吗我？');
        assert.strictEqual(a.changed, true);
        assert.strictEqual(a.text, '要剪掉吗？我？');
    });

    it('trims 呢啊 / 吧啊 particle echoes without touching moan tails', () => {
        const a = unstickZhDialogueParticles('正在拍摄呢啊');
        assert.strictEqual(a.text, '正在拍摄呢');
        const b = unstickZhDialogueParticles('加点催情剂吧啊 真带感');
        assert.strictEqual(b.text, '加点催情剂吧 真带感');
        const moan = unstickZhDialogueParticles('今天敏感度超高呢啊嗯 就那种表情');
        assert.strictEqual(moan.text, '今天敏感度超高呢啊嗯 就那种表情');
    });
});
