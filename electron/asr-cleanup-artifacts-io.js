/**
 * Write ASR cleanup sidecars next to a subtitle:
 *   {stem}.asr-raw.srt              — cues before cleanup
 *   {stem}.asr-cleanup-artifacts.json — removed / changed / stages
 */
const fs = require('fs');
const path = require('path');
const artifactsCore = require('../src/js/asr-cleanup-artifacts-core');

function resolveSidecarStem(subtitlePath) {
    const filePath = String(subtitlePath || '').trim();
    if (!filePath) return null;
    const dir = path.dirname(filePath);
    const base = path.basename(filePath, path.extname(filePath));
    if (!base) return null;
    return path.join(dir, base);
}

function writeAsrCleanupArtifacts({
    subtitlePath,
    rawCues,
    cleanedCues,
    stages,
    summary,
    options = {},
} = {}) {
    if (!artifactsCore.shouldWriteCleanupArtifacts(options)) {
        return { ok: true, skipped: true, reason: 'disabled' };
    }
    const stem = resolveSidecarStem(subtitlePath);
    if (!stem) return { ok: true, skipped: true, reason: 'no_path' };

    const before = Array.isArray(rawCues) ? rawCues : [];
    const after = Array.isArray(cleanedCues) ? cleanedCues : [];
    const diff = artifactsCore.diffCleanupArtifacts(before, after, { stages });
    const autoOnlyChanges = options.asrCleanupArtifacts !== true
        && options.asrCleanupArtifacts !== 'on';
    if (autoOnlyChanges
        && !diff.removedCount
        && !diff.changedCount
        && !diff.addedCount) {
        return { ok: true, skipped: true, reason: 'no_changes', diff };
    }

    const rawPath = `${stem}.asr-raw.srt`;
    const jsonPath = `${stem}.asr-cleanup-artifacts.json`;
    try {
        const { serializeSubtitle } = require('./subtitle-format');
        const rawDoc = {
            format: 'srt',
            cues: before.map((c, i) => ({
                index: i + 1,
                startMs: Math.round(Number(c.startMs) || 0),
                endMs: Math.round(Number(c.endMs) || 0),
                text: String(c.text || '').trim(),
            })).filter((c) => c.text),
        };
        fs.writeFileSync(rawPath, serializeSubtitle(rawDoc), 'utf8');
        fs.writeFileSync(jsonPath, `${JSON.stringify({
            version: 1,
            summary: summary || artifactsCore.summarizeArtifacts(diff),
            removedCount: diff.removedCount,
            changedCount: diff.changedCount,
            addedCount: diff.addedCount,
            stages: diff.stages,
            removed: diff.removed,
            changed: diff.changed,
            added: diff.added,
        }, null, 2)}\n`, 'utf8');
        return {
            ok: true,
            skipped: false,
            rawPath,
            artifactsPath: jsonPath,
            diff,
            summary: artifactsCore.summarizeArtifacts(diff),
        };
    } catch (err) {
        return { ok: false, error: err.message || String(err) };
    }
}

module.exports = {
    resolveSidecarStem,
    writeAsrCleanupArtifacts,
};
