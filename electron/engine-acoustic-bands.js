/**
 * Acoustic scene bands: whole-file sniff + sliding probes + range re-listen.
 * Nested inside engine batch (allowDuringBatch + skip compute lock).
 */
const path = require('path');
const fs = require('fs');
const { asString, asPlainObject } = require('./ipc-validate');
const { probeAcousticWindow, probeVocalClarityWindow } = require('./ffmpeg-bridge');
const bandCore = require('../src/js/acoustic-band-core');
const filmAudioPolicy = require('../src/js/film-audio-auto-policy-core');

function loadContentProfile() {
    try {
        return require('../src/js/content-profile-core');
    } catch (_) {
        return null;
    }
}

function loadSubtitleCues(subPath) {
    const filePath = asString(subPath, 4096).trim();
    if (!filePath || !fs.existsSync(filePath)) return [];
    try {
        const { parseSubtitle } = require('./subtitle-format');
        const raw = fs.readFileSync(filePath, 'utf8');
        const ext = path.extname(filePath).replace(/^\./, '').toLowerCase() || 'srt';
        const parsed = parseSubtitle(raw, ext);
        return (parsed.cues || []).map((c, i) => ({
            index: i,
            startMs: Number(c.startMs) || 0,
            endMs: Number(c.endMs) || 0,
            text: String(c.text || '').trim(),
        })).filter((c) => c.text);
    } catch (_) {
        return [];
    }
}

function writeSubtitleCues(subPath, cues) {
    const filePath = asString(subPath, 4096).trim();
    if (!filePath) return { ok: false, error: 'no_path' };
    try {
        const { writeSubtitleDocument } = require('./extensions-bridge');
        const { parseSubtitle } = require('./subtitle-format');
        const raw = fs.readFileSync(filePath, 'utf8');
        const ext = path.extname(filePath).replace(/^\./, '').toLowerCase() || 'srt';
        const doc = parseSubtitle(raw, ext);
        const written = writeSubtitleDocument(filePath, {
            cues: (cues || []).map((c) => ({
                startMs: c.startMs,
                endMs: c.endMs,
                text: c.text,
            })),
            format: doc.format || ext,
            header: doc.header,
            backupMode: 'off',
        });
        return { ok: !!written?.ok, error: written?.error, path: filePath };
    } catch (err) {
        return { ok: false, error: err.message || String(err) };
    }
}

function cuesInRange(cues, startMs, endMs) {
    return (cues || []).filter((c) => {
        const s = Number(c.startMs) || 0;
        const e = Number(c.endMs) || 0;
        return e > startMs && s < endMs;
    });
}

/**
 * Single sniff window → applyAcousticHints for whole-file VAD nudge.
 * Optionally also builds a sliding band plan (probes) for later re-listen.
 */
async function prepareAcousticForItem(input = {}) {
    const options = { ...asPlainObject(input.options) };
    const mediaPath = asString(input.mediaPath, 4096).trim();
    const durationSec = Math.max(0, Number(input.durationSec) || Number(options.durationSec) || 0);
    const onLog = typeof input.onLog === 'function' ? input.onLog : null;
    const ffmpegPath = options.ffmpegPath || options.ffmpegPathSetting || input.ffmpegPath;

    if (!bandCore.shouldRunAcousticBandAdapt(options)) {
        return {
            ok: true,
            skipped: true,
            reason: 'disabled',
            options,
            senseAcoustic: null,
            bands: [],
            windows: [],
        };
    }
    if (!mediaPath || !fs.existsSync(mediaPath)) {
        return {
            ok: true,
            skipped: true,
            reason: 'no_media',
            options,
            senseAcoustic: null,
            bands: [],
            windows: [],
        };
    }

    const cp = loadContentProfile();
    const profile = String(options.contentProfile || options.senseProfile || 'unknown').toLowerCase();
    const shouldProbe = cp?.shouldProbeAcoustic
        ? cp.shouldProbeAcoustic({
            profile,
            confidence: options.senseConfidence,
            strongAv: options.strongAv,
            force: options.forceAcousticProbe === true,
        })
        : true;

    let senseAcoustic = null;
    let notes = [];

    if (shouldProbe) {
        const sniff = cp?.resolveSenseSniffWindow
            ? cp.resolveSenseSniffWindow({ durationSec, windowSec: 12 })
            : { startSec: durationSec > 60 ? 90 : 0, durationSec: 12, reason: 'default' };
        try {
            const probe = await probeAcousticWindow(mediaPath, {
                startSec: sniff.startSec,
                durationSec: sniff.durationSec,
                ffmpegPath,
            });
            if (probe?.ok !== false && (probe.hint || probe.meanVolumeDb != null)) {
                const rawHint = bandCore.hintFromProbe(probe);
                const hint = bandCore.remapHintForContentProfile(rawHint, profile);
                const remappedMusicToSoft = rawHint === 'music' && hint === 'soft';
                senseAcoustic = {
                    hint,
                    musicLikely: !!probe.musicLikely && !remappedMusicToSoft,
                    softSparse: !!probe.softSparse,
                    softDense: !!probe.softDense || remappedMusicToSoft,
                    noisyFloor: !!probe.noisyFloor,
                    meanVolumeDb: probe.meanVolumeDb,
                    maxVolumeDb: probe.maxVolumeDb,
                    silenceRatio: probe.silenceRatio,
                    startSec: probe.startSec ?? sniff.startSec,
                    durationSec: sniff.durationSec,
                    reason: sniff.reason,
                };
                if (cp?.applyAcousticHints) {
                    const applied = cp.applyAcousticHints(options, senseAcoustic, {
                        profile,
                        filmAudioEnhanceMode: options.filmAudioEnhanceMode,
                    });
                    Object.assign(options, applied.overrides || {});
                    notes = applied.notes || [];
                } else {
                    const patch = bandCore.resolveBandPatch(senseAcoustic.hint, options);
                    Object.assign(options, patch.overrides || {});
                    notes = patch.notes || [];
                }
                if (notes.length) onLog?.(`声学嗅探（${senseAcoustic.hint}）: ${notes.join('；')}`);
                else onLog?.(`声学嗅探: ${senseAcoustic.hint} @${Math.round(senseAcoustic.startSec || 0)}s`);
            }
        } catch (err) {
            onLog?.(`声学嗅探跳过: ${err?.message || err}`);
        }
    }

    // Sliding bands for post-ASR re-listen (capped).
    let windows = [];
    let bands = [];
    try {
        const plan = bandCore.planProbeWindows({ durationSec });
        const probed = [];
        for (const win of plan) {
            // Skip the sniff window we already ran if close.
            if (senseAcoustic
                && Math.abs((senseAcoustic.startSec || 0) - win.startSec) < 4) {
                probed.push({
                    ...win,
                    hint: senseAcoustic.hint,
                    musicLikely: senseAcoustic.musicLikely,
                    softSparse: senseAcoustic.softSparse,
                    softDense: senseAcoustic.softDense,
                    noisyFloor: senseAcoustic.noisyFloor,
                });
                continue;
            }
            const hit = await probeAcousticWindow(mediaPath, {
                startSec: win.startSec,
                durationSec: win.durationSec,
                ffmpegPath,
            });
            if (hit?.ok === false && hit.error) continue;
            const rawHint = bandCore.hintFromProbe(hit);
            const hint = bandCore.remapHintForContentProfile(rawHint, profile);
            const remappedMusicToSoft = rawHint === 'music' && hint === 'soft';
            probed.push({
                ...win,
                hint,
                musicLikely: !!hit.musicLikely && !remappedMusicToSoft,
                softSparse: !!hit.softSparse,
                softDense: !!hit.softDense || remappedMusicToSoft,
                noisyFloor: !!hit.noisyFloor,
                meanVolumeDb: hit.meanVolumeDb,
                silenceRatio: hit.silenceRatio,
            });
        }
        windows = probed;
        bands = bandCore.mergeWindowsToBands(probed);
        if (bands.length) {
            const summary = bandCore.summarizeBands(bands);
            onLog?.(
                `声学分带 ${bands.length} 段`
                + `（软${summary.soft}·噪${summary.noisy}·乐${summary.music}`
                + `·访${summary.interview || 0}）`,
            );
        }
    } catch (err) {
        onLog?.(`声学分带跳过: ${err?.message || err}`);
    }

    return {
        ok: true,
        skipped: false,
        options,
        senseAcoustic,
        bands,
        windows,
        notes,
        primaryHint: senseAcoustic?.hint || 'neutral',
    };
}

/**
 * When filmAudioEnhanceMode=auto: multi-window proxy-SNR probe → set filmAudioEnhance.
 */
async function resolveAutoFilmAudioEnhance(input = {}) {
    const options = { ...asPlainObject(input.options) };
    const mediaPath = asString(input.mediaPath, 4096).trim();
    const durationSec = Math.max(0, Number(input.durationSec) || Number(options.durationSec) || 0);
    const onLog = typeof input.onLog === 'function' ? input.onLog : null;
    const ffmpegPath = options.ffmpegPath || options.ffmpegPathSetting || input.ffmpegPath;
    const entitled = input.entitled === true;
    const modelReady = input.modelReady !== false;
    const mode = filmAudioPolicy.normalizeMode(
        options.filmAudioEnhanceMode ?? input.filmAudioEnhanceMode,
        { filmAudioEnhance: options.filmAudioEnhance },
    );

    if (mode !== 'auto') {
        const resolved = filmAudioPolicy.resolveFilmAudioEnhanceForJob({
            filmAudioEnhanceMode: mode,
            filmAudioEnhance: options.filmAudioEnhance,
            entitled,
            modelReady,
        });
        options.filmAudioEnhance = !!resolved.filmAudioEnhance;
        options.filmAudioEnhanceMode = mode;
        return {
            ok: true,
            skipped: true,
            reason: resolved.reason,
            options,
            decision: resolved,
        };
    }

    if (!mediaPath || !fs.existsSync(mediaPath)) {
        const resolved = filmAudioPolicy.resolveFilmAudioEnhanceForJob({
            filmAudioEnhanceMode: 'auto',
            entitled,
            modelReady,
            probed: true,
            medianProxySnrDb: null,
            acoustic: input.acoustic || options.senseAcoustic,
        });
        options.filmAudioEnhance = false;
        options.filmAudioEnhanceMode = 'auto';
        if (resolved.note) onLog?.(resolved.note);
        return { ok: true, skipped: false, reason: 'no_media', options, decision: resolved };
    }

    onLog?.('人声清晰度探测…');
    const windows = filmAudioPolicy.planClarityWindows({ durationSec });
    const samples = [];
    let lastAcoustic = input.acoustic || options.senseAcoustic || null;
    let failNotes = 0;
    for (const win of windows) {
        try {
            const hit = await probeVocalClarityWindow(mediaPath, {
                startSec: win.startSec,
                durationSec: win.durationSec,
                ffmpegPath,
            });
            if (hit?.ok === false) {
                failNotes += 1;
                if (failNotes <= 2) {
                    const detail = String(hit.error || '').trim().replace(/\s+/g, ' ').slice(0, 160);
                    onLog?.(
                        `清晰度窗 @${Math.round(win.startSec || 0)}s 失败`
                        + (detail ? `：${detail}` : ''),
                    );
                }
                continue;
            }
            if (Number.isFinite(hit.proxySnrDb)) samples.push(hit.proxySnrDb);
            lastAcoustic = {
                ...(lastAcoustic || {}),
                hint: hit.hint || lastAcoustic?.hint,
                // Keep prior soft/music flags from acoustic sniff when this window
                // only contributes volume stats (do not wipe with false).
                softSparse: !!(hit.softSparse || lastAcoustic?.softSparse),
                softDense: !!(hit.softDense || lastAcoustic?.softDense),
                musicLikely: !!(hit.musicLikely || lastAcoustic?.musicLikely),
                noisyFloor: !!(hit.noisyFloor || lastAcoustic?.noisyFloor),
                meanVolumeDb: hit.meanVolumeDb ?? lastAcoustic?.meanVolumeDb,
                maxVolumeDb: hit.maxVolumeDb ?? lastAcoustic?.maxVolumeDb,
                speechMeanDb: hit.speechMeanDb,
                noiseFloorDb: hit.noiseFloorDb,
                proxySnrDb: hit.proxySnrDb,
                startSec: hit.startSec ?? win.startSec,
                durationSec: win.durationSec,
            };
        } catch (err) {
            failNotes += 1;
            onLog?.(`清晰度窗跳过: ${err?.message || err}`);
        }
    }

    // Reuse a usable proxy SNR already attached to acoustic sniff / last window
    // (e.g. simple volumedetect fallback) when the sample list stayed empty.
    if (!samples.length && Number.isFinite(Number(lastAcoustic?.proxySnrDb))) {
        samples.push(Number(lastAcoustic.proxySnrDb));
    }

    const decision = filmAudioPolicy.resolveFilmAudioEnhanceForJob({
        filmAudioEnhanceMode: 'auto',
        entitled,
        modelReady,
        probed: true,
        proxySnrSamples: samples,
        acoustic: lastAcoustic,
    });
    options.filmAudioEnhance = !!decision.filmAudioEnhance;
    options.filmAudioEnhanceMode = 'auto';
    if (decision.filmAudioEnhance) {
        // Match mutex: Demucs path clears light denoise / sensitive VAD.
        options.audioLightDenoise = false;
        options.vadSensitive = false;
        options.filmVadPreset = false;
    }
    if (decision.note) onLog?.(decision.note);
    return {
        ok: true,
        skipped: false,
        options,
        decision,
        samples,
        windows,
        senseAcoustic: lastAcoustic,
    };
}

/**
 * After primary ASR: re-listen divergent acoustic bands with patched VAD.
 */
function loadInterviewBandCore() {
    try {
        return require('../src/js/asr-interview-band-core');
    } catch (_) {
        return null;
    }
}

async function runAcousticBandRelistenPass(input = {}) {
    const options = asPlainObject(input.options);
    const mediaPath = asString(input.mediaPath, 4096).trim();
    const subtitlePath = asString(input.subtitlePath || input.sourceSubtitlePath, 4096).trim();
    const onLog = typeof input.onLog === 'function' ? input.onLog : null;
    const onProgress = typeof input.onProgress === 'function' ? input.onProgress : null;

    if (!bandCore.shouldRunAcousticBandAdapt(options)) {
        return { ok: true, skipped: true, reason: 'disabled' };
    }
    if (!mediaPath || !fs.existsSync(mediaPath) || !subtitlePath || !fs.existsSync(subtitlePath)) {
        return { ok: true, skipped: true, reason: 'no_media_or_subtitle' };
    }

    let bands = Array.isArray(input.bands) ? input.bands.slice() : [];
    let primaryHint = String(input.primaryHint || options.senseAcoustic?.hint || 'neutral');

    if (!bands.length) {
        const prep = await prepareAcousticForItem({
            mediaPath,
            durationSec: input.durationSec || options.durationSec,
            options,
            onLog,
            ffmpegPath: options.ffmpegPath,
        });
        bands = prep.bands || [];
        primaryHint = prep.primaryHint || primaryHint;
    }

    const metaCore = require('../src/js/subtitle-meta-core');
    const { transcribeRangeWithEngine } = require('./engine-bridge');
    let working = loadSubtitleCues(subtitlePath);
    if (!working.length) {
        return { ok: true, skipped: true, reason: 'empty_subtitle' };
    }

    // Post-ASR interview / talk bands → sensitive VAD re-listen (mid-file dynamic thr).
    // Soft-AV + Qwen-galgame: cue「です/ます」极易误判访谈；声学嗅探已是访0 时不要再
    // 臆造 8 分钟级同模型补听（MIHD-011：4 段全「未优于主票」白烧 ~5min）。
    const interviewCore = loadInterviewBandCore();
    const contentProfile = String(
        options.contentProfile || options.senseProfile || '',
    ).toLowerCase();
    const acousticInterviewN = bands.filter(
        (b) => String(b?.hint || '').toLowerCase() === 'interview',
    ).length;
    const skipCueInterview = contentProfile === 'av_soft' && acousticInterviewN === 0;
    if (skipCueInterview) {
        onLog?.('访谈带：soft-AV 且声学访=0，跳过台词启发式补听');
    } else if (interviewCore?.planInterviewBandsFromCues) {
        try {
            const durationSec = Math.max(
                0,
                Number(input.durationSec) || Number(options.durationSec) || 0,
            ) || (
                working.length
                    ? Math.max(...working.map((c) => (Number(c.endMs) || 0) / 1000))
                    : 0
            );
            const interviewBands = interviewCore.planInterviewBandsFromCues(working, {
                durationSec,
                contentProfile: options.contentProfile || options.senseProfile,
                senseProfile: options.senseProfile,
                // Keep pace with acoustic-band DEFAULT_MAX_RELISTEN so mid-file
                // talk islands are not dropped after a long soft-AV intro.
                maxBands: Math.max(
                    interviewCore.DEFAULT_MAX_BANDS || 6,
                    bandCore.DEFAULT_MAX_RELISTEN || 6,
                ),
                // Soft-AV: require interview lexicon (not bare です/ます) + shorter chunks.
                ...(contentProfile === 'av_soft' ? {
                    requireLexical: true,
                    minMeanScore: 2.0,
                    minScoreSum: 10,
                    chunkSec: 180,
                    maxChunksPerBand: 1,
                } : {}),
            });
            if (interviewBands.length) {
                bands = bands.concat(interviewBands);
                onLog?.(
                    `访谈带 ${interviewBands.length} 段`
                    + `（灵敏阈值补听）`,
                );
            }
        } catch (err) {
            onLog?.(`访谈带检测跳过: ${err?.message || err}`);
        }
    }

    const maxRelistenSec = Math.max(
        30,
        Number(options.acousticBandMaxRelistenSec)
            || bandCore.DEFAULT_MAX_RELISTEN_SEC
            || 180,
    );
    const selected = bandCore.selectRelistenBands(bands, {
        primaryHint,
        maxRelistenSec,
        maxChunksPerBand: bandCore.DEFAULT_MAX_CHUNKS_PER_BAND || 1,
    });
    if (!selected.length) {
        return {
            ok: true,
            skipped: true,
            reason: 'no_divergent_bands',
            bandCount: bands.length,
            primaryHint,
        };
    }

    // Stop warm Hy-MT / llama before range ASR so 10GB cards do not sit on 503.
    try {
        const { ensureEngineRunning } = require('./engine-bridge');
        const ensure = await ensureEngineRunning(options);
        if (ensure?.ok && ensure.baseUrl) {
            await require('./local-llm-reclaim').prepareForAsr({
                appendLog: typeof onLog === 'function' ? onLog : null,
                baseUrl: ensure.baseUrl,
                releaseEngineGpu: false,
                reason: 'prepare_for_acoustic_band',
            });
        }
    } catch (_) { /* optional */ }

    let replacedWindows = 0;
    let attempted = 0;
    const accepted = [];

    for (let i = 0; i < selected.length; i += 1) {
        const band = selected[i];
        let startMs = Math.max(0, Math.round((Number(band.startSec) || 0) * 1000));
        let endMs = Math.max(startMs + 1000, Math.round((Number(band.endSec) || 0) * 1000));
        const spanSec = (endMs - startMs) / 1000;
        if (spanSec > maxRelistenSec + 1) {
            endMs = startMs + Math.round(maxRelistenSec * 1000);
            onLog?.(
                `声学分带过长（${Math.round(spanSec)}s），截断至 ${maxRelistenSec}s `
                + `@${Math.round(startMs / 1000)}s`,
            );
        }
        const patch = bandCore.resolveBandPatch(band.hint, options);
        const rangeOpts = {
            ...options,
            ...patch.overrides,
            // Range path keeps Demucs off; light denoise still honored.
            filmAudioEnhance: false,
            task: 'transcribe',
            smartTranslate: false,
            releaseGpuAfter: false,
        };
        attempted += 1;
        const bandPct = Math.round(82 + ((i + 0.5) / selected.length) * 8);
        onProgress?.({
            stage: 'transcribe',
            percent: bandPct,
            detail: `声学分带补听 ${i + 1}/${selected.length}（${band.hint}）`,
        });
        try {
            const primarySlice = cuesInRange(working, startMs, endMs);
            const res = await transcribeRangeWithEngine({
                mediaPath,
                startMs,
                endMs,
                padMs: 400,
                subtitlePath,
                asrModel: options.engineAsrModel || options.primaryAsr,
                asrCandidates: [options.engineAsrModel || options.primaryAsr].filter(Boolean),
                allowDuringBatch: true,
                _skipComputeLock: true,
                options: rangeOpts,
            }, {
                allowDuringBatch: true,
                _skipComputeLock: true,
                options: rangeOpts,
                onProgress: (info) => onProgress?.({
                    stage: 'transcribe',
                    percent: bandPct,
                    detail: info?.detail || info?.message
                        || `声学分带 ${i + 1}/${selected.length}`,
                }),
            });
            if (!res?.ok || !Array.isArray(res.cues) || !res.cues.length) continue;
            if (!bandCore.shouldAcceptBandRelisten(primarySlice, res.cues, band.hint)) {
                onLog?.(`声学分带 ${band.hint} @${Math.round(band.startSec)}s 未优于主票，保留`);
                continue;
            }
            const replacedDoc = metaCore.replaceCuesInTimeRange(
                working,
                startMs,
                endMs,
                res.cues,
            );
            working = replacedDoc.cues.map((c, idx) => ({
                index: idx,
                startMs: c.startMs,
                endMs: c.endMs,
                text: c.text,
            }));
            replacedWindows += 1;
            accepted.push({
                hint: band.hint,
                startSec: band.startSec,
                endSec: band.endSec,
            });
            onLog?.(
                `声学分带已采纳 ${band.hint} `
                + `${Math.round(band.startSec)}–${Math.round(band.endSec)}s`,
            );
            try {
                const { mergeRangeAsrConfidenceMeta } = require('./asr-confidence-seed');
                mergeRangeAsrConfidenceMeta(subtitlePath, res.cues, {
                    startMs,
                    endMs,
                    allowHeuristic: true,
                });
            } catch (_) { /* ignore */ }
        } catch (err) {
            onLog?.(`声学分带窗 ${i + 1} 跳过: ${err?.message || err}`);
        }
    }

    // Always free primary ASR before sibling second-opinion / LLM when we held
    // weights across phase-1 — even if no band window actually ran.
    if (attempted > 0 || options.holdPrimaryAsrForPostPass === true) {
        try {
            const { releaseGpuAfterQcRetranscribeBurst } = require('./engine-qc-retranscribe-options');
            await releaseGpuAfterQcRetranscribeBurst(options);
        } catch (_) { /* ignore */ }
    }

    if (!replacedWindows) {
        return {
            ok: true,
            skipped: false,
            replacedWindows: 0,
            attempted,
            selected: selected.length,
            primaryHint,
            bandCount: bands.length,
        };
    }

    const written = writeSubtitleCues(subtitlePath, working);
    return {
        ok: !!written?.ok,
        error: written?.error,
        skipped: false,
        replacedWindows,
        attempted,
        accepted,
        primaryHint,
        bandCount: bands.length,
    };
}

module.exports = {
    prepareAcousticForItem,
    resolveAutoFilmAudioEnhance,
    runAcousticBandRelistenPass,
};
