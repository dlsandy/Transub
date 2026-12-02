/**
 * Format Pro license action errors / recovery guidance for settings UI.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubAdvancedLicenseActionMessages = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function advancedLicenseActionMessagesFactory() {
    function formatLicenseActionMessage(res, uiTx) {
        const tx = typeof uiTx === 'function' ? uiTx : ((s) => s);
        if (!res) return tx('失败');
        if (res.ok) return res.message || tx('完成');

        const parts = [];
        const error = String(res.error || '').trim() || tx('失败');
        parts.push(error);
        const hint = String(res.hint || '').trim();
        if (hint && hint !== error) parts.push(hint);

        const code = String(res.code || '').trim();
        if (code === 'device_limit') {
            parts.push(tx('建议：先「换机到本机」；若刚重装/改路径，优先「本机重装恢复」。'));
        } else if (code === 'transfer_cooldown') {
            parts.push(tx('换机冷却中可改用「本机重装恢复」（每年有限次数），或点「复制激活诊断」联系支持。'));
        } else if (code === 'recovery_quota') {
            parts.push(tx('恢复次数已用尽时，请等待换机冷却结束，或复制激活诊断联系支持。'));
        } else if (code === 'device_unbound') {
            parts.push(tx('可重新「领取并激活 / 激活」，或「换机到本机 / 本机重装恢复」。'));
        }

        if (Number.isFinite(res.recoveriesRemaining) && code === 'recovery_quota') {
            parts.push(tx('本年恢复次数已用尽。'));
        }

        return parts.filter(Boolean).join(' ');
    }

    return {
        formatLicenseActionMessage,
    };
}));
