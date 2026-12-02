/**
 * Diff ASR cues before vs after cleanup (raw + artifacts sidecars).
 * Pure: no I/O. Electron writes sidecars via asr-cleanup-artifacts-io.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubAsrCleanupArtifacts = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function asrCleanupArtifactsFactory() {
    function normText(text) {
        return String(text || '').trim();
    }

    function cueKey(cue) {
        const start = Math.round(Number(cue?.startMs) || 0);
        const end = Math.round(Number(cue?.endMs) || start);
        return `${start}|${end}|${normText(cue?.text)}`;
    }

    function slimCue(cue) {
        return {
            startMs: Math.round(Number(cue?.startMs) || 0),
            endMs: Math.round(Number(cue?.endMs) || 0),
            text: normText(cue?.text),
        };
    }

    /**
     * @param {object[]} before
     * @param {object[]} after
     * @param {{ stages?: object[] }} [meta]
     * @returns {{
     *   removed: object[],
     *   changed: object[],
     *   added: object[],
     *   removedCount: number,
     *   changedCount: number,
     *   addedCount: number,
     *   stages: object[],
     * }}
     */
    function diffCleanupArtifacts(before, after, meta = {}) {
        const beforeList = (Array.isArray(before) ? before : []).map(slimCue).filter((c) => c.text);
        const afterList = (Array.isArray(after) ? after : []).map(slimCue).filter((c) => c.text);
        const afterKeys = new Set(afterList.map(cueKey));
        const beforeKeys = new Set(beforeList.map(cueKey));

        const removed = beforeList.filter((c) => !afterKeys.has(cueKey(c)));
        const added = afterList.filter((c) => !beforeKeys.has(cueKey(c)));

        // Text edits that kept roughly the same window (overlap ≥50%).
        const changed = [];
        const usedAfter = new Set();
        for (const b of beforeList) {
            if (afterKeys.has(cueKey(b))) continue;
            let best = null;
            for (let i = 0; i < afterList.length; i += 1) {
                if (usedAfter.has(i)) continue;
                const a = afterList[i];
                if (beforeKeys.has(cueKey(a))) continue;
                const overlap = Math.min(b.endMs, a.endMs) - Math.max(b.startMs, a.startMs);
                const union = Math.max(b.endMs, a.endMs) - Math.min(b.startMs, a.startMs);
                if (!(union > 0) || overlap / union < 0.5) continue;
                if (b.text === a.text) continue;
                const score = overlap / union;
                if (!best || score > best.score) best = { i, a, score };
            }
            if (best) {
                usedAfter.add(best.i);
                changed.push({ before: b, after: best.a });
            }
        }

        const changedKeys = new Set(changed.map((row) => cueKey(row.before)));
        const removedOnly = removed.filter((c) => !changedKeys.has(cueKey(c)));
        const addedKeys = new Set(changed.map((row) => cueKey(row.after)));
        const addedOnly = added.filter((c) => !addedKeys.has(cueKey(c)));

        return {
            removed: removedOnly,
            changed,
            added: addedOnly,
            removedCount: removedOnly.length,
            changedCount: changed.length,
            addedCount: addedOnly.length,
            stages: Array.isArray(meta.stages) ? meta.stages : [],
        };
    }

    function shouldWriteCleanupArtifacts(options = {}) {
        if (options.asrCleanupArtifacts === false || options.asrCleanupArtifacts === 'off') {
            return false;
        }
        if (options.asrCleanupArtifacts === true || options.asrCleanupArtifacts === 'on') {
            return true;
        }
        // auto (default): write when cleanup changed something.
        return true;
    }

    function summarizeArtifacts(diff) {
        const parts = [];
        if (diff?.removedCount) parts.push(`删除 ${diff.removedCount}`);
        if (diff?.changedCount) parts.push(`改写 ${diff.changedCount}`);
        if (diff?.addedCount) parts.push(`新增 ${diff.addedCount}`);
        return parts.length ? `ASR 清理痕迹：${parts.join(' · ')}` : 'ASR 清理痕迹：无';
    }

    return {
        cueKey,
        slimCue,
        diffCleanupArtifacts,
        shouldWriteCleanupArtifacts,
        summarizeArtifacts,
    };
}));
