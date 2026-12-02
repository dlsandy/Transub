/**
 * Run one media file with options from transub-settings.json (no ASR/MT overrides).
 *
 * Usage:
 *   node tools/run-one-from-settings.js "E:\\path\\to\\video.mp4"
 *   TRANSUB_MEDIA=E:\\path\\to\\video.mp4 node tools/run-one-from-settings.js
 *
 * Optional:
 *   TRANSUB_ADVANCED_DEV_UNLOCK=1  (default 1 here for Pro smart/hybrid gates in headless)
 *   TRANSUB_LOG=tmp/run-one.log
 */
'use strict';

process.env.TRANSUB_ADVANCED_DEV_UNLOCK = process.env.TRANSUB_ADVANCED_DEV_UNLOCK || '1';

const fs = require('fs');
const path = require('path');
const { loadSettings } = require('../electron/settings-data');
const { runEngineBatch, stopEngineJobs } = require('../electron/engine-bridge');

const media = String(
    process.argv[2]
    || process.env.TRANSUB_MEDIA
    || '',
).trim();

if (!media || !fs.existsSync(media)) {
    console.error('Usage: node tools/run-one-from-settings.js <mediaPath>');
    console.error('Media missing:', media || '(empty)');
    process.exit(2);
}

const logPath = String(process.env.TRANSUB_LOG || '').trim()
    || path.join('tmp', `run-one-${Date.now()}.log`);
fs.mkdirSync(path.dirname(logPath), { recursive: true });
const logStream = fs.createWriteStream(logPath, { flags: 'a' });

function log(...args) {
    const line = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
    const stamped = `[${new Date().toISOString()}] ${line}`;
    console.log(stamped);
    try { logStream.write(`${stamped}\n`); } catch { /* ignore */ }
}

const loaded = loadSettings();
const options = { ...(loaded.options || {}) };
// Ensure engine can start from this checkout.
if (!String(options.engineInstallPath || '').trim()) {
    options.engineInstallPath = path.resolve('transub-engine');
}
options.engineAutoStart = true;

log('media', media);
log('log', path.resolve(logPath));
log('task', options.task, 'translateMode', options.translateMode,
    'hybridMt', options.smartTranslateHybridMt,
    'asr', options.engineAsrModel,
    'llmMt', options.engineLlmMtModel || options.lastMtByTarget?.zh,
    'filmEnhance', options.filmAudioEnhance, options.filmAudioEnhanceMode,
    'separator', options.filmSeparatorBackend);

process.on('SIGINT', () => {
    log('SIGINT — stopping jobs');
    try { stopEngineJobs(); } catch { /* ignore */ }
    process.exit(130);
});
process.on('SIGTERM', () => {
    log('SIGTERM — stopping jobs');
    try { stopEngineJobs(); } catch { /* ignore */ }
    process.exit(143);
});

const t0 = Date.now();
runEngineBatch({
    items: [{ fullPath: path.resolve(media) }],
    options,
    minimizeToTray: false,
    invokeSender: {
        send: (_ch, x) => {
            if (!x || typeof x !== 'object') return;
            const pct = x.percent != null ? `${x.percent}%` : '';
            const detail = String(x.detail || x.message || x.error || '').slice(0, 200);
            const stage = x.stage || x.phase || '';
            if (pct || detail || stage) {
                log(stage, pct, detail);
            }
        },
    },
}).then((r) => {
    const sec = Math.round((Date.now() - t0) / 1000);
    log('DONE', `elapsed=${sec}s`, r?.ok ? 'ok' : 'fail', r?.error || r?.message || '');
    try { logStream.end(); } catch { /* ignore */ }
    process.exit(r?.ok ? 0 : 1);
}).catch((err) => {
    log('FATAL', err?.stack || err?.message || String(err));
    try { logStream.end(); } catch { /* ignore */ }
    process.exit(1);
});
