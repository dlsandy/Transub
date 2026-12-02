/**
 * Language data pack (TDP) IPC — CDN open download; apply is open (no Pro gate).
 * Extracted from advanced-bridge to keep the monolith under soft LOC ceiling.
 */
'use strict';

/**
 * @param {(channel: string, handler: Function) => void} register
 * @param {{ syncDeferred?: boolean }} [opts]
 */
function registerAdvancedTdpIpc(register, opts = {}) {
    if (typeof register !== 'function') {
        throw new Error('registerAdvancedTdpIpc: register required');
    }

    try {
        const tdpRuntime = require('./tdp-runtime');
        const syncDeferred = opts.syncDeferred !== false;
        if (syncDeferred) {
            // Defer syncAppliedState off the first advanced IPC so entitlement/UI can settle first.
            const schedule = (typeof setImmediate === 'function')
                ? setImmediate
                : (fn) => setTimeout(fn, 0);
            schedule(() => {
                try {
                    tdpRuntime.syncAppliedState();
                } catch (syncErr) {
                    console.warn('[tdp] deferred sync failed:', syncErr?.message || syncErr);
                }
            });
        }

        register('transub-tdp-get-status', async () => ({
            ok: true,
            tdp: tdpRuntime.localStatus(),
        }));

        register('transub-tdp-check', async () => tdpRuntime.checkForUpdate());

        register('transub-tdp-pull', async (event) => {
            const sendProgress = (info) => {
                try {
                    event.sender.send('transub-tdp-progress', info);
                } catch { /* ignore */ }
            };
            return tdpRuntime.pullUpdate({ onProgress: sendProgress });
        });

        register('transub-tdp-cancel-pull', async () => tdpRuntime.cancelPull());

        register('transub-tdp-sync', async () => tdpRuntime.syncAppliedState());
    } catch (err) {
        console.warn('[tdp] bridge setup skipped:', err?.message || err);
    }
}

module.exports = {
    registerAdvancedTdpIpc,
};
