/**
 * Unstick soft-AV ZH particle glue from MT (吗我 / 呢啊 / 吧啊 …).
 * Non-adult surface — reusable cue-shape fixes, not title-gated.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubZhDialogueParticleUnstick = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function zhDialogueParticleUnstickFactory() {
    /**
     * @param {string} text
     * @returns {{ text: string, changed: boolean }}
     */
    function unstickZhDialogueParticles(text) {
        let cur = String(text || '');
        if (!cur) return { text: cur, changed: false };
        const before = cur;

        // 要剪掉吗我？ → 要剪掉吗？我？
        cur = cur.replace(
            /([吗])(?![？?])(我|你|他|她|咱|我们|你们)([？?]*)/gu,
            (_, q, pron, mark) => `${q}？${pron}${mark || '？'}`.replace(/？{2,}/g, '？'),
        );

        // 正在拍摄呢啊 / 加点催情剂吧啊 真带感 — trailing particle echo (not 呢啊嗯 moan).
        cur = cur.replace(/呢啊(?![嗯啊哈唔呵])/gu, '呢');
        cur = cur.replace(/吧啊(?![嗯啊哈唔呵])(?=\s|真|好|不|$)/gu, '吧');

        // Collapse accidental double question marks from the first rule.
        cur = cur.replace(/？{2,}/g, '？').replace(/\?{2,}/g, '?');

        const next = cur.trim();
        return { text: next, changed: next !== String(text || '').trim() };
    }

    return {
        unstickZhDialogueParticles,
    };
}));
