'use strict';

const assert = require('assert');
const Module = require('module');
const path = require('path');

describe('registerAdvancedTdpIpc', () => {
    it('registers five transub-tdp-* channels', () => {
        const runtimePath = require.resolve('../electron/tdp-runtime');
        const originalLoad = Module._load;
        Module._load = function mockLoad(request, parent, isMain) {
            const resolved = (() => {
                try {
                    return Module._resolveFilename(request, parent, isMain);
                } catch (_) {
                    return request;
                }
            })();
            if (resolved === runtimePath || request === './tdp-runtime' || request.endsWith('/tdp-runtime')) {
                return {
                    syncAppliedState: () => ({ ok: true }),
                    localStatus: () => ({ applied: true }),
                    checkForUpdate: async () => ({ ok: true, update: false }),
                    pullUpdate: async () => ({ ok: true }),
                    cancelPull: async () => ({ ok: true }),
                };
            }
            return originalLoad(request, parent, isMain);
        };
        try {
            const tdpIpcPath = path.join(__dirname, '..', 'electron', 'advanced-tdp-ipc.js');
            delete require.cache[require.resolve('../electron/advanced-tdp-ipc')];
            delete require.cache[tdpIpcPath];
            const { registerAdvancedTdpIpc } = require('../electron/advanced-tdp-ipc');
            const channels = [];
            registerAdvancedTdpIpc((name) => {
                channels.push(name);
            }, { syncDeferred: false });
            assert.deepStrictEqual(channels, [
                'transub-tdp-get-status',
                'transub-tdp-check',
                'transub-tdp-pull',
                'transub-tdp-cancel-pull',
                'transub-tdp-sync',
            ]);
        } finally {
            Module._load = originalLoad;
            delete require.cache[require.resolve('../electron/advanced-tdp-ipc')];
        }
    });
});
