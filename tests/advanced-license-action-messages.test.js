const assert = require('assert');
const api = require('../src/js/advanced-license-action-messages-core');

describe('advanced-license-action-messages-core', () => {
    it('formats device_limit / transfer_cooldown / recovery_quota with guidance', () => {
        const limit = api.formatLicenseActionMessage({
            ok: false,
            error: '已绑定 1 台设备，请先换机到本机',
            code: 'device_limit',
            hint: '可换机到本机，或使用「本机重装恢复」',
        }, (s) => s);
        assert.match(limit, /本机重装恢复/);

        const cool = api.formatLicenseActionMessage({
            ok: false,
            error: '换机冷却中',
            code: 'transfer_cooldown',
        }, (s) => s);
        assert.match(cool, /复制激活诊断/);

        const quota = api.formatLicenseActionMessage({
            ok: false,
            error: '本机重装恢复次数已用尽',
            code: 'recovery_quota',
        }, (s) => s);
        assert.match(quota, /换机冷却/);
    });
});
