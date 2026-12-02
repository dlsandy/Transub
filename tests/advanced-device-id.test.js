const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

describe('advanced-device-id', () => {
    it('dual-writes device id and prefers oldest stored identity', () => {
        const writable = fs.mkdtempSync(path.join(os.tmpdir(), 'transub-dev-w-'));
        const legacy = fs.mkdtempSync(path.join(os.tmpdir(), 'transub-dev-l-'));
        const deviceFile = 'transub-advanced-device.json';

        const Module = require('module');
        const originalLoad = Module._load;
        Module._load = function mockLoad(request, parent, isMain) {
            if (request === './app-paths' || request.endsWith(`${path.sep}app-paths`)) {
                return {
                    getWritableRoot: () => writable,
                    getLegacyUserDataRoot: () => legacy,
                };
            }
            return originalLoad.apply(this, arguments);
        };

        try {
            delete require.cache[require.resolve('../electron/advanced-device-id')];
            const deviceIdApi = require('../electron/advanced-device-id');

            const older = {
                version: 1,
                deviceId: 'legacy-device-aaaaaaaaaaaaaaaa',
                createdAt: '2026-01-01T00:00:00.000Z',
            };
            fs.writeFileSync(path.join(legacy, deviceFile), `${JSON.stringify(older)}\n`, 'utf8');

            const id = deviceIdApi.getAdvancedDeviceId();
            assert.strictEqual(id, older.deviceId);

            const writableDoc = JSON.parse(fs.readFileSync(path.join(writable, deviceFile), 'utf8'));
            const legacyDoc = JSON.parse(fs.readFileSync(path.join(legacy, deviceFile), 'utf8'));
            assert.strictEqual(writableDoc.deviceId, older.deviceId);
            assert.strictEqual(legacyDoc.deviceId, older.deviceId);

            const diag = deviceIdApi.getLicenseSupportDiagnostics({
                licenseId: 'afd_test',
                outTradeNo: '123',
            });
            assert.strictEqual(diag.deviceId, older.deviceId);
            assert.strictEqual(diag.licenseId, 'afd_test');
            assert.strictEqual(diag.outTradeNo, '123');
            assert.ok(Array.isArray(diag.storePaths));
            assert.ok(diag.storePaths.length >= 2);
        } finally {
            Module._load = originalLoad;
            delete require.cache[require.resolve('../electron/advanced-device-id')];
            try { fs.rmSync(writable, { recursive: true, force: true }); } catch (_) { /* ignore */ }
            try { fs.rmSync(legacy, { recursive: true, force: true }); } catch (_) { /* ignore */ }
        }
    });
});
