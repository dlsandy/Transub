/**
 * Background TDP language-pack checks driven by settings.tdpAutoCheckInterval.
 * Values: off | daily | weekly | monthly (default weekly).
 * Applies updates without Pro entitlement.
 */
const { loadSettings, patchSettings } = require('./settings-data');

const VALID_INTERVALS = new Set(['off', 'daily', 'weekly', 'monthly']);

const INTERVAL_MS = {
    daily: 24 * 60 * 60 * 1000,
    weekly: 7 * 24 * 60 * 60 * 1000,
    monthly: 30 * 24 * 60 * 60 * 1000,
};

const POLL_MS = 60 * 60 * 1000;
const STARTUP_DELAY_MS = 8_000;

/** @type {NodeJS.Timeout|null} */
let startupTimer = null;
/** @type {NodeJS.Timeout|null} */
let pollTimer = null;
let checkRunning = false;
/** @type {import('electron').App|null} */
let boundApp = null;

function normalizeTdpAutoCheckInterval(value) {
    const v = String(value || '').trim().toLowerCase();
    if (!v) return 'weekly';
    return VALID_INTERVALS.has(v) ? v : 'off';
}

function isTdpAutoCheckDue(interval, lastCheckAt, now = Date.now()) {
    const normalized = normalizeTdpAutoCheckInterval(interval);
    if (normalized === 'off') return false;
    const span = INTERVAL_MS[normalized];
    if (!span) return false;
    const last = Date.parse(String(lastCheckAt || ''));
    if (!Number.isFinite(last)) return true;
    return now - last >= span;
}

function clearTdpAutoCheckTimers() {
    if (startupTimer) {
        clearTimeout(startupTimer);
        startupTimer = null;
    }
    if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
    }
}

async function runTdpAutoCheckOnce() {
    if (checkRunning) return;
    checkRunning = true;
    try {
        const settings = loadSettings() || {};
        const options = settings.options || settings || {};
        const interval = normalizeTdpAutoCheckInterval(options.tdpAutoCheckInterval);
        if (!isTdpAutoCheckDue(interval, options.lastTdpAutoCheckAt)) return;

        const tdpRuntime = require('./tdp-runtime');
        // Ensure local/bundled pack is applied first (offline-friendly).
        try { tdpRuntime.syncAppliedState(); } catch { /* ignore */ }

        const checked = await tdpRuntime.checkForUpdate();
        try {
            patchSettings({
                options: {
                    ...(options || {}),
                    lastTdpAutoCheckAt: new Date().toISOString(),
                },
            });
        } catch (err) {
            console.warn('[tdp-auto-check] patch last check failed:', err?.message || err);
        }

        if (checked?.ok && checked.updateAvailable) {
            const pulled = await tdpRuntime.pullUpdate();
            if (!pulled?.ok) {
                console.warn('[tdp-auto-check] pull failed:', pulled?.error || 'unknown');
            }
        }
    } catch (err) {
        console.warn('[tdp-auto-check] check failed:', err?.message || err);
    } finally {
        checkRunning = false;
    }
}

function scheduleTdpAutoChecks(app) {
    boundApp = app || boundApp;
    clearTdpAutoCheckTimers();
    startupTimer = setTimeout(() => {
        runTdpAutoCheckOnce().catch(() => {});
    }, STARTUP_DELAY_MS);
    pollTimer = setInterval(() => {
        runTdpAutoCheckOnce().catch(() => {});
    }, POLL_MS);
    if (typeof pollTimer.unref === 'function') pollTimer.unref();
}

function syncTdpAutoCheckFromOptions(app, options = {}) {
    scheduleTdpAutoChecks(app || boundApp);
    const interval = normalizeTdpAutoCheckInterval(options.tdpAutoCheckInterval);
    if (interval !== 'off' && isTdpAutoCheckDue(interval, options.lastTdpAutoCheckAt)) {
        runTdpAutoCheckOnce().catch(() => {});
    }
}

function stopTdpAutoChecks() {
    clearTdpAutoCheckTimers();
}

module.exports = {
    normalizeTdpAutoCheckInterval,
    isTdpAutoCheckDue,
    scheduleTdpAutoChecks,
    syncTdpAutoCheckFromOptions,
    stopTdpAutoChecks,
    runTdpAutoCheckOnce,
};
