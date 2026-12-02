const fs = require('fs');
const path = require('path');
const { getWritableRoot } = require('./app-paths');

const HISTORY_FILE_NAME = 'transub-task-history.json';
const MAX_ENTRIES = 100;

/** In-memory cache — avoids sync re-read+parse on every batch item / tray tick. */
let cachedEntries = null;
let cachedMtimeMs = -1;

function getHistoryFilePath() {
    return path.join(getWritableRoot(), HISTORY_FILE_NAME);
}

function loadTaskHistory() {
    const filePath = getHistoryFilePath();
    if (!fs.existsSync(filePath)) {
        cachedEntries = [];
        cachedMtimeMs = -1;
        return { entries: [] };
    }
    try {
        const mtimeMs = fs.statSync(filePath).mtimeMs;
        if (cachedEntries && cachedMtimeMs === mtimeMs) {
            return { entries: cachedEntries };
        }
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        cachedEntries = Array.isArray(parsed.entries) ? parsed.entries : [];
        cachedMtimeMs = mtimeMs;
        return { entries: cachedEntries };
    } catch {
        cachedEntries = [];
        cachedMtimeMs = -1;
        return { entries: [] };
    }
}

function appendTaskHistory(entry) {
    const filePath = getHistoryFilePath();
    const { entries } = loadTaskHistory();
    const startedAt = entry.startedAt || new Date().toISOString();
    const finishedAt = entry.finishedAt || new Date().toISOString();
    let wallSec = Number(entry.wallSec);
    if (!Number.isFinite(wallSec) || wallSec < 0) {
        const start = Date.parse(startedAt);
        const end = Date.parse(finishedAt);
        wallSec = Number.isFinite(start) && Number.isFinite(end) && end >= start
            ? Math.round((end - start) / 1000)
            : 0;
    }
    const opts = entry.options && typeof entry.options === 'object' ? entry.options : {};
    const rawOutputs = Array.isArray(entry.outputs) ? entry.outputs : [];
    const outputs = rawOutputs.slice(0, 80).map((o) => ({
        videoPath: String(o?.videoPath || '').trim(),
        subtitlePath: String(o?.subtitlePath || '').trim(),
        sourceSubtitlePath: String(o?.sourceSubtitlePath || '').trim(),
        targetSubtitlePath: String(o?.targetSubtitlePath || '').trim(),
        bilingualSubtitlePath: String(o?.bilingualSubtitlePath || '').trim(),
        status: String(o?.status || '').trim() || 'done',
    })).filter((o) => o.subtitlePath || o.videoPath);
    const asrModel = String(
        entry.asrModel || opts.engineAsrModel || opts.asrModel || '',
    ).trim();
    const mtModel = String(
        entry.mtModel || opts.engineMtModel || opts.sakuraMtModel || opts.llmMtModel || '',
    ).trim();
    let stageWallSec = null;
    if (entry.stageWallSec && typeof entry.stageWallSec === 'object') {
        stageWallSec = {
            prep: Math.max(0, Math.round(Number(entry.stageWallSec.prep) || 0)),
            asr: Math.max(0, Math.round(Number(entry.stageWallSec.asr) || 0)),
            mt: Math.max(0, Math.round(Number(entry.stageWallSec.mt) || 0)),
            finish: Math.max(0, Math.round(Number(entry.stageWallSec.finish) || 0)),
        };
    }
    const record = {
        id: entry.id || `job-${Date.now()}`,
        startedAt,
        finishedAt,
        wallSec,
        totalDurationSec: Math.max(0, Number(entry.totalDurationSec) || 0),
        device: String(entry.device || opts.device || '').trim(),
        task: String(entry.task || opts.task || '').trim(),
        asrModel,
        mtModel,
        ...(stageWallSec ? { stageWallSec } : {}),
        total: Number(entry.total) || 0,
        generated: Number(entry.generated) || 0,
        skipped: Number(entry.skipped) || 0,
        failed: Number(entry.failed) || 0,
        cancelled: !!entry.cancelled,
        options: opts,
        errors: Array.isArray(entry.errors) ? entry.errors.slice(0, 8) : [],
        outputs,
    };
    const next = [record, ...entries].slice(0, MAX_ENTRIES);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    // Compact JSON on hot path — pretty-print was blocking main on every append.
    fs.writeFileSync(filePath, `${JSON.stringify({ version: 1, entries: next })}\n`, 'utf8');
    cachedEntries = next;
    try { cachedMtimeMs = fs.statSync(filePath).mtimeMs; } catch { cachedMtimeMs = Date.now(); }
    return record;
}

function clearTaskHistory() {
    const filePath = getHistoryFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, `${JSON.stringify({ version: 1, entries: [] })}\n`, 'utf8');
    cachedEntries = [];
    try { cachedMtimeMs = fs.statSync(filePath).mtimeMs; } catch { cachedMtimeMs = Date.now(); }
    return { ok: true, entries: [] };
}

module.exports = {
    loadTaskHistory,
    appendTaskHistory,
    clearTaskHistory,
};
