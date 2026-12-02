const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { getProjectRoot, getInstallRoot } = require('./app-paths');
const { createWaveformPeakReducer, normalizeWaveformPeaks } = require('./waveform-peaks');

/** @type {Set<import('child_process').ChildProcess>} */
const activeFfmpegProcs = new Set();

function trackFfmpegProc(proc) {
    if (!proc) return;
    activeFfmpegProcs.add(proc);
    const clear = () => { activeFfmpegProcs.delete(proc); };
    proc.once('close', clear);
    proc.once('error', clear);
}

function killFfmpegProc(proc) {
    if (!proc) return;
    const pid = proc.pid;
    try {
        if (process.platform === 'win32' && pid) {
            execFile('taskkill', ['/pid', String(pid), '/T', '/F'], {
                windowsHide: true,
                timeout: 8000,
            }, () => { /* ignore */ });
            return;
        }
        proc.kill();
    } catch (_) { /* ignore */ }
}

function cancelActiveFfmpegJobs() {
    const procs = [...activeFfmpegProcs];
    for (const proc of procs) killFfmpegProc(proc);
    activeFfmpegProcs.clear();
    return { ok: true, cancelled: procs.length };
}

function getBundledBinaryRoots() {
    const roots = [];
    const add = (dir) => {
        const resolved = path.resolve(String(dir || ''));
        if (resolved && !roots.includes(resolved)) roots.push(resolved);
    };
    // Bundled `_internal/bin` ships next to the exe (or project root in dev),
    // not under userData — never look in getWritableRoot() for binaries.
    try {
        add(getInstallRoot());
    } catch {
        /* ignore */
    }
    try {
        add(getProjectRoot());
    } catch {
        /* ignore */
    }
    add(process.cwd());
    return roots;
}

/** True when a custom FFmpeg path sits under the app install / extract tree (wiped on update). */
function isPathInsideInstallTree(targetPath) {
    const raw = String(targetPath || '').trim();
    if (!raw) return false;
    let installRoot;
    try {
        installRoot = getInstallRoot();
    } catch {
        return false;
    }
    if (!installRoot) return false;
    const resolvedTarget = path.resolve(raw);
    const resolvedRoot = path.resolve(installRoot);
    const rel = path.relative(resolvedRoot, resolvedTarget);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function buildBundledBinaryCandidates(exeName) {
    const names = process.platform === 'win32'
        ? [`${exeName}.exe`, exeName]
        : [exeName, `${exeName}.exe`];
    const candidates = [];
    for (const root of getBundledBinaryRoots()) {
        for (const name of names) {
            candidates.push(path.join(root, '_internal', 'bin', name));
            candidates.push(path.join(root, name));
            candidates.push(path.join(root, 'tools', name));
        }
    }
    return candidates;
}

function findExistingExecutable(candidates) {
    for (const candidate of candidates) {
        if (!candidate) continue;
        if (fs.existsSync(candidate)) return path.resolve(candidate);
    }
    return null;
}

function findBundledFfprobePath() {
    return findExistingExecutable(buildBundledBinaryCandidates('ffprobe'));
}

function findBundledFfmpegPath() {
    return findExistingExecutable(buildBundledBinaryCandidates('ffmpeg'));
}

function findFfprobePath(ffmpegPathSetting) {
    const custom = resolveFfprobeFromSetting(ffmpegPathSetting);
    if (custom) return custom;
    return findBundledFfprobePath() || 'ffprobe';
}

function isPathExecutableName(exe) {
    const name = String(exe || '').trim().toLowerCase();
    return name === 'ffmpeg' || name === 'ffprobe' || name === 'ffmpeg.exe' || name === 'ffprobe.exe';
}

function hasMarkOfTheWeb(filePath) {
    if (process.platform !== 'win32') return false;
    const resolved = path.resolve(String(filePath || ''));
    if (!resolved || !fs.existsSync(resolved)) return false;
    try {
        return fs.existsSync(`${resolved}:Zone.Identifier`);
    } catch {
        return false;
    }
}

function unblockWindowsExecutable(filePath) {
    const resolved = path.resolve(String(filePath || ''));
    if (process.platform !== 'win32' || !resolved || !fs.existsSync(resolved)) {
        return Promise.resolve({ ok: false, skipped: true });
    }

    return new Promise((resolve) => {
        const ps = spawn('powershell.exe', [
            '-NoProfile',
            '-ExecutionPolicy', 'Bypass',
            '-Command', `Unblock-File -LiteralPath ${JSON.stringify(resolved)} -ErrorAction Stop`,
        ], { windowsHide: true });
        ps.on('close', (code) => resolve({ ok: code === 0 }));
        ps.on('error', (err) => resolve({ ok: false, error: err.message || String(err) }));
    });
}

async function ensureWindowsExecutableReady(exe, toolLabel = 'FFmpeg') {
    if (process.platform !== 'win32') return { ok: true };
    const resolved = String(exe || '').trim();
    if (!resolved || isPathExecutableName(resolved) || !fs.existsSync(resolved)) {
        return { ok: true };
    }

    const targets = [resolved];
    try {
        const stat = fs.statSync(resolved);
        if (stat.isDirectory()) {
            targets.length = 0;
            for (const name of ['ffmpeg.exe', 'ffprobe.exe']) {
                const candidate = path.join(resolved, name);
                if (fs.existsSync(candidate)) targets.push(candidate);
            }
        } else {
            const dir = path.dirname(resolved);
            for (const name of ['ffmpeg.exe', 'ffprobe.exe']) {
                const sibling = path.join(dir, name);
                if (fs.existsSync(sibling) && !targets.includes(sibling)) targets.push(sibling);
            }
        }
    } catch {
        /* ignore stat errors */
    }

    const blocked = targets.filter((target) => hasMarkOfTheWeb(target));
    if (!blocked.length) return { ok: true };

    for (const target of blocked) {
        await unblockWindowsExecutable(target);
    }

    const stillBlocked = blocked.filter((target) => hasMarkOfTheWeb(target));
    if (stillBlocked.length) {
        const sample = stillBlocked[0];
        return {
            ok: false,
            error: `Windows 拦截了 ${toolLabel}（${sample} 仍带有「来自互联网」标记）。请在资源管理器中右键 ffmpeg.exe → 属性 → 勾选「解除锁定」，或在 Windows 安全中心 → 病毒和威胁防护 → 保护历史记录 中允许该程序。`,
        };
    }
    return { ok: true, unblocked: true };
}

function formatExecutableSpawnError(err, exe, toolLabel) {
    const code = String(err?.code || '').toUpperCase();
    const target = String(exe || '').trim();
    if (code === 'EACCES' || code === 'EPERM') {
        return `Windows 拒绝运行 ${toolLabel}${target ? `（${target}）` : ''}。请在 Windows 安全中心允许：病毒和威胁防护 → 保护历史记录 中允许该程序，或为 ffmpeg.exe 添加排除项。`;
    }
    if (code === 'ENOENT' && target && !isPathExecutableName(target) && fs.existsSync(target)) {
        return `Windows 可能拦截了 ${toolLabel}（${target}）。请右键该文件 → 属性 → 勾选「解除锁定」后重试。`;
    }
    if (target && !isPathExecutableName(target) && hasMarkOfTheWeb(target)) {
        return `Windows 拦截了 ${toolLabel}（${target} 带有「来自互联网」标记）。请右键该文件 → 属性 → 勾选「解除锁定」后重试。`;
    }
    return `无法运行 ${toolLabel}。请在设置 → FFmpeg 中重新设置路径，或将其加入系统 PATH`;
}

function resolveFfprobeFromSetting(ffmpegPathSetting) {
    const raw = String(ffmpegPathSetting || '').trim();
    if (!raw) return null;

    let resolved = path.resolve(raw);
    try {
        if (fs.existsSync(resolved)) {
            const stat = fs.statSync(resolved);
            if (stat.isDirectory()) {
                const winProbe = path.join(resolved, 'ffprobe.exe');
                if (fs.existsSync(winProbe)) return winProbe;
                const unixProbe = path.join(resolved, 'ffprobe');
                if (fs.existsSync(unixProbe)) return unixProbe;
                return winProbe;
            }
            const base = path.basename(resolved).toLowerCase();
            if (base === 'ffmpeg.exe' || base === 'ffmpeg') {
                const dir = path.dirname(resolved);
                const sibling = path.join(dir, base.includes('.exe') ? 'ffprobe.exe' : 'ffprobe');
                if (fs.existsSync(sibling)) return sibling;
                return path.join(dir, 'ffprobe.exe');
            }
            if (base === 'ffprobe.exe' || base === 'ffprobe') {
                return resolved;
            }
        }
    } catch {
        /* ignore stat errors */
    }

    if (/\.exe$/i.test(resolved)) {
        const dir = path.dirname(resolved);
        const base = path.basename(resolved).toLowerCase();
        if (base.includes('ffmpeg')) {
            return path.join(dir, 'ffprobe.exe');
        }
        return resolved;
    }

    return path.join(resolved, 'ffprobe.exe');
}

function resolveFfmpegValidation(ffmpegPathSetting) {
    const customRaw = String(ffmpegPathSetting || '').trim();
    if (customRaw) {
        const ffprobePath = resolveFfprobeFromSetting(customRaw);
        if (ffprobePath && fs.existsSync(ffprobePath)) {
            return {
                ok: true,
                path: ffprobePath,
                custom: true,
                ffmpegPath: customRaw,
            };
        }
        return {
            ok: false,
            path: ffprobePath || customRaw,
            custom: true,
            ffmpegPath: customRaw,
            error: `未在指定路径找到 ffprobe${ffprobePath ? `：${ffprobePath}` : ''}`,
        };
    }

    const bundled = findBundledFfprobePath();
    if (bundled) {
        return { ok: true, path: bundled, bundled: true };
    }
    return { ok: true, path: 'ffprobe', usePath: true };
}

function parseDurationFromFfprobeOutput(text) {
    const match = String(text || '').match(/"duration"\s*:\s*"([0-9.]+)"/);
    return match ? Number(match[1]) : 0;
}

function parseVideoStreamFromFfprobeOutput(text) {
    try {
        const data = JSON.parse(String(text || ''));
        const stream = Array.isArray(data.streams) ? data.streams[0] : null;
        return {
            duration: Number(data.format?.duration) || 0,
            codec: String(stream?.codec_name || '').toLowerCase(),
            width: Number(stream?.width) || 0,
            height: Number(stream?.height) || 0,
        };
    } catch {
        return {
            duration: parseDurationFromFfprobeOutput(text),
            codec: '',
            width: 0,
            height: 0,
        };
    }
}

function normalizeMediaLangTag(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!s || s === 'und' || s === 'unknown') return '';
    const base = s.split('-')[0];
    const map = {
        jpn: 'ja', jp: 'ja', japanese: 'ja', ja: 'ja',
        eng: 'en', english: 'en', en: 'en',
        chi: 'zh', zho: 'zh', cmn: 'zh', chinese: 'zh', zh: 'zh',
        yue: 'yue', cantonese: 'yue',
        kor: 'ko', korean: 'ko', ko: 'ko',
    };
    // Product sense/MT only act on ja/zh/yue/ko/en — drop exotic ISO tags (nn/de/fr/…).
    return map[base] || '';
}

function parseMediaMetaFromFfprobeOutput(text) {
    const base = parseVideoStreamFromFfprobeOutput(text);
    const audioLanguages = [];
    try {
        const data = JSON.parse(String(text || ''));
        const streams = Array.isArray(data.streams) ? data.streams : [];
        for (const stream of streams) {
            if (String(stream?.codec_type || '').toLowerCase() !== 'audio') continue;
            const tags = stream.tags || {};
            const lang = normalizeMediaLangTag(tags.language || tags.LANGUAGE || tags.lang);
            if (lang && !audioLanguages.includes(lang)) audioLanguages.push(lang);
        }
        const formatTags = data.format?.tags || {};
        const formatLang = normalizeMediaLangTag(
            formatTags.language || formatTags.LANGUAGE || formatTags.lang,
        );
        if (formatLang && !audioLanguages.includes(formatLang)) {
            audioLanguages.unshift(formatLang);
        }
        // Prefer first video stream dimensions when multiple streams listed
        const video = streams.find((s) => String(s?.codec_type || '').toLowerCase() === 'video');
        if (video) {
            base.codec = String(video.codec_name || base.codec || '').toLowerCase();
            base.width = Number(video.width) || base.width;
            base.height = Number(video.height) || base.height;
        }
    } catch { /* ignore */ }
    return {
        ...base,
        audioLanguages,
        language: audioLanguages[0] || '',
    };
}

function probeVideo(filePath, ffprobePath) {
    const resolved = path.resolve(String(filePath || ''));
    if (!fs.existsSync(resolved)) {
        return Promise.resolve({ ok: false, error: '文件不存在' });
    }
    const exe = ffprobePath || findFfprobePath();
    const args = [
        '-v', 'error',
        '-show_entries', 'stream=index,codec_type,codec_name,width,height:stream_tags=language,LANGUAGE,lang',
        '-show_entries', 'format=duration:format_tags=language,LANGUAGE,lang',
        '-of', 'json',
        resolved,
    ];

    return (async () => {
        const ready = await ensureWindowsExecutableReady(exe, 'ffprobe');
        if (!ready.ok) return { ok: false, error: ready.error };

        return new Promise((resolve) => {
            let stdout = '';
            let stderr = '';
            let proc;
            try {
                proc = spawn(exe, args, { windowsHide: true });
            } catch (err) {
                resolve({ ok: false, error: err.message || String(err) });
                return;
            }
            proc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
            proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
            proc.on('error', (err) => {
                resolve({
                    ok: false,
                    error: formatExecutableSpawnError(err, exe, 'ffprobe'),
                });
            });
            proc.on('close', (code) => {
                if (code !== 0) {
                    resolve({ ok: false, error: stderr.trim() || `ffprobe 退出码 ${code}` });
                    return;
                }
                const info = parseMediaMetaFromFfprobeOutput(stdout);
                resolve({
                    ok: true,
                    duration: info.duration,
                    codec: info.codec,
                    width: info.width,
                    height: info.height,
                    language: info.language || '',
                    audioLanguages: info.audioLanguages || [],
                    path: resolved,
                });
            });
        });
    })();
}

function validateFfprobeExecutable(ffprobePath) {
    const exe = String(ffprobePath || '').trim();
    if (!exe) {
        return Promise.resolve({ ok: false, error: '未指定 ffprobe 路径' });
    }
    if (exe !== 'ffprobe' && !fs.existsSync(exe)) {
        return Promise.resolve({ ok: false, error: `文件不存在：${exe}` });
    }

    return (async () => {
        const ready = await ensureWindowsExecutableReady(exe, 'ffprobe');
        if (!ready.ok) return { ok: false, error: ready.error };

        return new Promise((resolve) => {
            let stdout = '';
            let proc;
            try {
                proc = spawn(exe, ['-version'], { windowsHide: true });
            } catch (err) {
                resolve({ ok: false, error: err.message || String(err) });
                return;
            }
            proc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
            proc.stderr.on('data', (chunk) => { stdout += chunk.toString(); });
            proc.on('error', (err) => {
                resolve({
                    ok: false,
                    error: formatExecutableSpawnError(err, exe, 'ffprobe'),
                });
            });
            proc.on('close', (code) => {
                if (code !== 0) {
                    resolve({ ok: false, error: `ffprobe 检测失败（退出码 ${code}）` });
                    return;
                }
                const versionLine = stdout.split(/\r?\n/).find((line) => /ffprobe version/i.test(line)) || '';
                resolve({
                    ok: true,
                    path: exe,
                    version: versionLine.replace(/^ffprobe version\s+/i, '').trim() || '未知版本',
                });
            });
        });
    })();
}

function resolveFfmpegForExecution(ffmpegPathSetting) {
    const customRaw = String(ffmpegPathSetting || '').trim();
    if (!customRaw) {
        const bundled = findBundledFfmpegPath();
        if (bundled) {
            return { ok: true, path: bundled, bundled: true };
        }
        return { ok: true, path: 'ffmpeg', usePath: true };
    }
    const exe = resolveFfmpegFromSetting(ffmpegPathSetting);
    if (exe !== 'ffmpeg' && !fs.existsSync(exe)) {
        return {
            ok: false,
            path: exe,
            error: `未在指定路径找到 ffmpeg：${exe}。请在设置 → FFmpeg 中设置路径（需包含 ffmpeg.exe），或将其加入系统 PATH`,
        };
    }
    return {
        ok: true,
        path: exe,
        custom: true,
        ffmpegPath: customRaw,
    };
}

function validateFfmpegExecutable(ffmpegPath) {
    const exe = String(ffmpegPath || '').trim();
    if (!exe) {
        return Promise.resolve({ ok: false, error: '未指定 ffmpeg 路径' });
    }
    if (exe !== 'ffmpeg' && !fs.existsSync(exe)) {
        return Promise.resolve({ ok: false, error: `文件不存在：${exe}` });
    }

    return (async () => {
        const ready = await ensureWindowsExecutableReady(exe, 'ffmpeg');
        if (!ready.ok) return { ok: false, error: ready.error };

        return new Promise((resolve) => {
            let stdout = '';
            let proc;
            try {
                proc = spawn(exe, ['-version'], { windowsHide: true });
            } catch (err) {
                resolve({ ok: false, error: err.message || String(err) });
                return;
            }
            proc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
            proc.stderr.on('data', (chunk) => { stdout += chunk.toString(); });
            proc.on('error', (err) => {
                resolve({
                    ok: false,
                    error: formatExecutableSpawnError(err, exe, 'ffmpeg'),
                });
            });
            proc.on('close', (code) => {
                if (code !== 0) {
                    resolve({ ok: false, error: `ffmpeg 检测失败（退出码 ${code}）` });
                    return;
                }
                const versionLine = stdout.split(/\r?\n/).find((line) => /ffmpeg version/i.test(line)) || '';
                resolve({
                    ok: true,
                    path: exe,
                    version: versionLine.replace(/^ffmpeg version\s+/i, '').trim() || '未知版本',
                });
            });
        });
    })();
}

function buildFfmpegSetupResult(validation, ffmpegResolved, extras = {}) {
    const customPath = String(validation.ffmpegPath || extras.ffmpegPath || '').trim();
    const insideInstall = !!(validation.custom && customPath && isPathInsideInstallTree(customPath));
    return {
        ok: true,
        ffprobePath: validation.path,
        ffmpegPath: customPath,
        version: extras.version || null,
        ffmpegVersion: extras.ffmpegVersion || null,
        custom: !!validation.custom,
        bundled: !!validation.bundled || !!ffmpegResolved.bundled,
        usePath: !!validation.usePath || !!ffmpegResolved.usePath,
        insideInstall,
        quick: !!extras.quick,
        warning: insideInstall
            ? '自定义 FFmpeg 位于软件安装/解压目录内，更新或重装时可能被覆盖。请改用安装目录外的路径。'
            : undefined,
    };
}

/** Path/existence check only — no process spawn (fast cold-start path). */
function validateFfmpegSetupQuick(ffmpegPathSetting) {
    const validation = resolveFfmpegValidation(ffmpegPathSetting);
    if (!validation.ok) return validation;
    const ffmpegResolved = resolveFfmpegForExecution(ffmpegPathSetting);
    if (!ffmpegResolved.ok) return ffmpegResolved;
    if (ffmpegResolved.path !== 'ffmpeg' && !fs.existsSync(ffmpegResolved.path)) {
        return {
            ok: false,
            error: `未在指定路径找到 ffmpeg：${ffmpegResolved.path}`,
        };
    }
    if (validation.path !== 'ffprobe' && !fs.existsSync(validation.path)) {
        return {
            ok: false,
            error: `未在指定路径找到 ffprobe：${validation.path}`,
        };
    }
    return buildFfmpegSetupResult(validation, ffmpegResolved, {
        ffmpegPath: ffmpegPathSetting,
        quick: true,
    });
}

async function validateFfmpegSetup(ffmpegPathSetting, options = {}) {
    if (options.quick) {
        return validateFfmpegSetupQuick(ffmpegPathSetting);
    }

    const validation = resolveFfmpegValidation(ffmpegPathSetting);
    if (!validation.ok) return validation;
    const versionCheck = await validateFfprobeExecutable(validation.path);
    if (!versionCheck.ok) return versionCheck;

    const ffmpegResolved = resolveFfmpegForExecution(ffmpegPathSetting);
    if (!ffmpegResolved.ok) return ffmpegResolved;
    const ffmpegCheck = await validateFfmpegExecutable(ffmpegResolved.path);
    if (!ffmpegCheck.ok) return ffmpegCheck;

    return buildFfmpegSetupResult(validation, ffmpegResolved, {
        ffmpegPath: ffmpegPathSetting,
        version: versionCheck.version,
        ffmpegVersion: ffmpegCheck.version,
    });
}

function normalizeFfmpegPath(value) {
    return String(value || '').trim();
}

function resolveFfmpegFromSetting(ffmpegPathSetting) {
    const raw = String(ffmpegPathSetting || '').trim();
    if (!raw) return 'ffmpeg';

    let resolved = path.resolve(raw);
    try {
        if (fs.existsSync(resolved)) {
            const stat = fs.statSync(resolved);
            if (stat.isDirectory()) {
                const winExe = path.join(resolved, 'ffmpeg.exe');
                if (fs.existsSync(winExe)) return winExe;
                const unixExe = path.join(resolved, 'ffmpeg');
                if (fs.existsSync(unixExe)) return unixExe;
                return winExe;
            }
            const base = path.basename(resolved).toLowerCase();
            if (base === 'ffmpeg.exe' || base === 'ffmpeg') {
                return resolved;
            }
            if (base === 'ffprobe.exe' || base === 'ffprobe') {
                const dir = path.dirname(resolved);
                const sibling = path.join(dir, base.includes('.exe') ? 'ffmpeg.exe' : 'ffmpeg');
                if (fs.existsSync(sibling)) return sibling;
                return path.join(dir, 'ffmpeg.exe');
            }
        }
    } catch {
        /* ignore stat errors */
    }

    if (/\.exe$/i.test(resolved)) {
        const dir = path.dirname(resolved);
        const base = path.basename(resolved).toLowerCase();
        if (base.includes('ffprobe')) {
            return path.join(dir, 'ffmpeg.exe');
        }
        return resolved;
    }

    return path.join(resolved, 'ffmpeg.exe');
}

function parseSilenceDetectLog(stderr, offsetSec = 0, clipEndSec = null) {
    const intervals = [];
    let pendingStart = null;
    const lines = String(stderr || '').split(/\r?\n/);
    for (const line of lines) {
        const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
        if (startMatch) {
            pendingStart = Number(startMatch[1]) + offsetSec;
            continue;
        }
        const endMatch = line.match(/silence_end:\s*([0-9.]+)/);
        if (endMatch && pendingStart != null) {
            const end = Number(endMatch[1]) + offsetSec;
            if (end > pendingStart) {
                intervals.push({ startSec: pendingStart, endSec: end });
            }
            pendingStart = null;
        }
    }
    // FFmpeg often emits silence_start without silence_end when silence runs to EOF
    if (pendingStart != null && clipEndSec != null && Number.isFinite(clipEndSec) && clipEndSec > pendingStart) {
        intervals.push({ startSec: pendingStart, endSec: Number(clipEndSec) });
    }
    return intervals;
}

function clampSilenceIntervals(intervals, startSec, endSec, minSilenceSec) {
    const minDur = Math.max(0.05, Number(minSilenceSec) || 0.25);
    return (intervals || [])
        .map(({ startSec: s, endSec: e }) => ({
            startSec: Math.max(s, startSec),
            endSec: Math.min(e, endSec),
        }))
        .filter(({ startSec: s, endSec: e }) => e - s >= minDur && s < endSec && e > startSec);
}

function silenceMidpointsToMs(intervals, startMs, endMs, minSegmentMs = 400) {
    const span = Math.max(1, Math.round(Number(endMs) || 0) - Math.round(Number(startMs) || 0));
    // Soften edge margin on short cues so mid-phrase pauses near edges still qualify
    const requested = Math.max(100, Math.round(Number(minSegmentMs) || 400));
    const minSeg = Math.min(requested, Math.max(120, Math.floor(span * 0.18)));
    const points = (intervals || [])
        .map(({ startSec, endSec }) => Math.round(((startSec + endSec) / 2) * 1000))
        .filter((ms) => ms > startMs + minSeg && ms < endMs - minSeg)
        .sort((a, b) => a - b);

    const deduped = [];
    for (const ms of points) {
        if (!deduped.length || ms - deduped[deduped.length - 1] >= minSeg) {
            deduped.push(ms);
        }
    }
    return deduped;
}

function buildSilenceDetectFilter(noiseDb, minSilenceSec, options = {}) {
    const noise = Number.isFinite(Number(noiseDb)) ? Number(noiseDb) : -35;
    const minSilence = Math.max(0.04, Number(minSilenceSec) || 0.25);
    const highpassHz = Math.max(0, Math.round(Number(options.highpassHz) || 80));
    const atrimStart = Math.max(0, Number(options.atrimStartSec) || 0);
    const atrimDuration = Math.max(0.2, Number(options.atrimDurationSec) || 0);
    const parts = [
        // Exact window after coarse keyframe seek; reset PTS so silence times are relative to 0
        `atrim=start=${atrimStart}:duration=${atrimDuration}`,
        'asetpts=PTS-STARTPTS',
        'aformat=channel_layouts=mono',
    ];
    // Drop low-frequency rumble so room noise / AC hum is less likely to mask short pauses
    if (highpassHz > 0) parts.push(`highpass=f=${highpassHz}`);
    parts.push(`silencedetect=noise=${noise}dB:duration=${minSilence}`);
    return parts.join(',');
}

function detectSilenceInRange(filePath, startMs, endMs, options = {}) {
    const resolved = path.resolve(String(filePath || ''));
    if (!fs.existsSync(resolved)) {
        return Promise.resolve({ ok: false, error: '文件不存在' });
    }

    const startMsNum = Math.max(0, Math.round(Number(startMs) || 0));
    const endMsNum = Math.max(startMsNum + 100, Math.round(Number(endMs) || 0));
    const startSec = startMsNum / 1000;
    const endSec = endMsNum / 1000;
    const durationSec = endSec - startSec;
    if (durationSec < 0.2) {
        return Promise.resolve({
            ok: false,
            error: `字幕时间范围过短（${durationSec.toFixed(3)}s），无法分析静音`,
        });
    }

    const noiseDb = Number(options.noiseDb);
    const minSilenceSec = Math.max(0.04, Number(options.minSilenceSec) || 0.25);
    const noise = Number.isFinite(noiseDb) ? noiseDb : -35;
    const ffmpegResolved = resolveFfmpegForExecution(options.ffmpegPathSetting || options.ffmpegPath);
    if (!ffmpegResolved.ok) {
        return Promise.resolve({ ok: false, error: ffmpegResolved.error });
    }
    const exe = ffmpegResolved.path;
    // Coarse input seek (fast) + atrim to the exact window (accurate). Avoids keyframe skew
    // without decoding from the start of long videos.
    const seekPadSec = Math.min(2, startSec);
    const coarseSeekSec = Math.max(0, startSec - seekPadSec);
    const atrimStartSec = startSec - coarseSeekSec;
    const af = buildSilenceDetectFilter(noise, minSilenceSec, {
        ...options,
        atrimStartSec,
        atrimDurationSec: durationSec,
    });
    const args = [
        '-hide_banner',
        '-nostats',
        '-ss', String(coarseSeekSec),
        '-i', resolved,
        '-t', String(atrimStartSec + durationSec + 0.05),
        '-vn',
        '-sn',
        '-dn',
        '-af', af,
        '-f', 'null',
        '-',
    ];

    return (async () => {
        const ready = await ensureWindowsExecutableReady(exe, 'ffmpeg');
        if (!ready.ok) return { ok: false, error: ready.error };

        return new Promise((resolve) => {
            let stderr = '';
            let proc;
            let settled = false;
            let timer = null;
            const finish = (result) => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                resolve(result);
            };
            try {
                proc = spawn(exe, args, { windowsHide: true });
                trackFfmpegProc(proc);
            } catch (err) {
                finish({ ok: false, error: err.message || String(err) });
                return;
            }
            const timeoutMs = Math.max(
                20000,
                Math.min(120000, Math.round(durationSec * 8000) + 15000),
            );
            timer = setTimeout(() => {
                killFfmpegProc(proc);
                finish({ ok: false, error: 'ffmpeg_timeout', timedOut: true });
            }, timeoutMs);
            proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
            proc.on('error', (err) => {
                finish({
                    ok: false,
                    error: formatExecutableSpawnError(err, exe, 'ffmpeg'),
                });
            });
            proc.on('close', (code, signal) => {
                if (settled) return;
                if (signal || code === null) {
                    finish({ ok: false, cancelled: true, error: '已取消' });
                    return;
                }
                if (code !== 0 && !/silence_/.test(stderr)) {
                    finish({ ok: false, error: stderr.trim() || `ffmpeg 退出码 ${code}` });
                    return;
                }
                const rawIntervals = parseSilenceDetectLog(stderr, startSec, endSec);
                // Allow slightly shorter intervals after window clamping
                const intervals = clampSilenceIntervals(
                    rawIntervals,
                    startSec,
                    endSec,
                    Math.max(0.04, minSilenceSec * 0.75),
                );
                const splitPointsMs = silenceMidpointsToMs(
                    intervals,
                    startMsNum,
                    endMsNum,
                    options.minSegmentMs,
                );
                finish({
                    ok: true,
                    intervals: intervals.map(({ startSec: s, endSec: e }) => ({
                        startMs: Math.round(s * 1000),
                        endMs: Math.round(e * 1000),
                    })),
                    splitPointsMs,
                    meta: {
                        startMs: startMsNum,
                        endMs: endMsNum,
                        durationMs: endMsNum - startMsNum,
                        noiseDb: noise,
                        minSilenceSec,
                    },
                });
            });
        });
    })();
}

/**
 * 按时间范围导出音频片段（16k mono wav，供区间重转写）
 */
function extractMediaRange(filePath, startMs, endMs, outPath, options = {}) {
    const resolved = path.resolve(String(filePath || ''));
    const output = path.resolve(String(outPath || ''));
    if (!fs.existsSync(resolved)) {
        return Promise.resolve({ ok: false, error: '媒体文件不存在' });
    }
    if (!output) {
        return Promise.resolve({ ok: false, error: '缺少输出路径' });
    }

    const startSec = Math.max(0, Number(startMs) || 0) / 1000;
    const endSec = Math.max(startSec + 0.15, Number(endMs) || 0) / 1000;
    const durationSec = endSec - startSec;
    if (durationSec < 0.2) {
        return Promise.resolve({ ok: false, error: '截取时间范围过短' });
    }

    const ffmpegResolved = resolveFfmpegForExecution(options.ffmpegPathSetting || options.ffmpegPath);
    if (!ffmpegResolved.ok) {
        return Promise.resolve({ ok: false, error: ffmpegResolved.error });
    }
    const exe = ffmpegResolved.path;

    try {
        fs.mkdirSync(path.dirname(output), { recursive: true });
    } catch (err) {
        return Promise.resolve({ ok: false, error: err.message || String(err) });
    }

    const args = [
        '-hide_banner',
        '-nostats',
        '-y',
        '-ss', String(startSec),
        '-t', String(durationSec),
        '-i', resolved,
        '-vn',
        '-sn',
        '-dn',
        '-ac', '1',
        '-ar', '16000',
        '-c:a', 'pcm_s16le',
        output,
    ];

    return (async () => {
        const ready = await ensureWindowsExecutableReady(exe, 'ffmpeg');
        if (!ready.ok) return { ok: false, error: ready.error };

        return new Promise((resolve) => {
            let stderr = '';
            let proc;
            let settled = false;
            const finish = (result) => {
                if (settled) return;
                settled = true;
                resolve(result);
            };
            try {
                proc = spawn(exe, args, { windowsHide: true });
                trackFfmpegProc(proc);
            } catch (err) {
                finish({ ok: false, error: err.message || String(err) });
                return;
            }
            proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
            proc.on('error', (err) => {
                finish({
                    ok: false,
                    error: formatExecutableSpawnError(err, exe, 'ffmpeg'),
                });
            });
            proc.on('close', (code, signal) => {
                if (signal || code === null) {
                    finish({ ok: false, cancelled: true, error: '已取消' });
                    return;
                }
                if (code !== 0 || !fs.existsSync(output)) {
                    finish({ ok: false, error: stderr.trim().slice(-400) || `ffmpeg 退出码 ${code}` });
                    return;
                }
                finish({
                    ok: true,
                    path: output,
                    startMs: Math.round(startSec * 1000),
                    endMs: Math.round(endSec * 1000),
                    durationMs: Math.round(durationSec * 1000),
                });
            });
        });
    })();
}

/**
 * Extract normalized peak envelope for timeline waveform preview.
 * Returns peaks in 0..1. Streams mono PCM and reduces peaks online
 * (no full-media PCM Buffer.concat on the Electron main process).
 */
function extractWaveformPeaks(filePath, options = {}) {
    const resolved = path.resolve(String(filePath || ''));
    if (!fs.existsSync(resolved)) {
        return Promise.resolve({ ok: false, error: '文件不存在' });
    }

    const peaksPerSec = Math.max(5, Math.min(800, Number(options.peaksPerSec) || 20));
    const maxPeaks = Math.max(200, Math.min(48000, Number(options.maxPeaks) || 6000));
    const startSec = Math.max(0, Number(options.startSec) || 0);
    const durationSecOpt = Math.max(0, Number(options.durationSec) || 0);
    const normRef = Number(options.normRef) || 0;
    const ffmpegResolved = resolveFfmpegForExecution(options.ffmpegPathSetting || options.ffmpegPath);
    if (!ffmpegResolved.ok) {
        return Promise.resolve({ ok: false, error: ffmpegResolved.error });
    }
    const exe = ffmpegResolved.path;
    const args = ['-hide_banner', '-nostats'];
    // Input seek keeps long-file detail windows usable. Overview uses start 0.
    if (startSec > 0) args.push('-ss', startSec.toFixed(3));
    if (durationSecOpt > 0) args.push('-t', durationSecOpt.toFixed(3));
    args.push(
        '-i', resolved,
        '-vn',
        '-sn',
        '-dn',
        '-ac', '1',
        '-ar', '8000',
        '-f', 's16le',
        '-',
    );

    return (async () => {
        const ready = await ensureWindowsExecutableReady(exe, 'ffmpeg');
        if (!ready.ok) return { ok: false, error: ready.error };

        return new Promise((resolve) => {
            let settled = false;
            const finish = (result) => {
                if (settled) return;
                settled = true;
                resolve(result);
            };
            let proc;
            try {
                proc = spawn(exe, args, { windowsHide: true });
                trackFfmpegProc(proc);
            } catch (err) {
                finish({ ok: false, error: err.message || String(err) });
                return;
            }

            const reducer = createWaveformPeakReducer({
                peaksPerSec,
                maxPeaks,
                durationSec: durationSecOpt,
            });
            let stderr = '';

            proc.stdout.on('data', (chunk) => {
                if (reducer.capped) return;
                reducer.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
                if (reducer.capped) {
                    try { proc.kill('SIGKILL'); } catch { /* ignore */ }
                }
            });
            proc.stderr.on('data', (chunk) => {
                stderr += chunk.toString();
                if (stderr.length > 4000) stderr = stderr.slice(-2000);
            });
            proc.on('error', (err) => {
                finish({
                    ok: false,
                    error: formatExecutableSpawnError(err, exe, 'ffmpeg'),
                });
            });
            proc.on('close', (code, signal) => {
                const reduced = reducer.finish();
                const peaks = reduced.peaks;
                if (signal || code === null) {
                    // Safety-cap kill still returns peaks collected so far.
                    if (!(reduced.capped && peaks.length >= 8)) {
                        finish({ ok: false, cancelled: true, error: '已取消' });
                        return;
                    }
                } else if (code !== 0 && reduced.sampleCount < 8 && peaks.length < 8) {
                    finish({ ok: false, error: stderr.trim().slice(-300) || `ffmpeg 退出码 ${code}` });
                    return;
                }
                if (peaks.length < 8 && reduced.sampleCount < 8) {
                    finish({ ok: false, error: '未能提取到音频波形' });
                    return;
                }
                if (!peaks.length) {
                    finish({ ok: false, error: '未能提取到音频波形' });
                    return;
                }
                const durationSec = reduced.sampleCount / reduced.sampleRate;
                finish({
                    ok: true,
                    peaks: normalizeWaveformPeaks(peaks, reduced.peakMax, normRef),
                    peakMax: reduced.peakMax,
                    durationSec,
                    startSec,
                    truncated: !!reduced.capped,
                    peaksPerSec: peaks.length / Math.max(0.001, durationSec),
                    sampleRate: reduced.sampleRate,
                });
            });
        });
    })();
}

/**
 * 短窗声学探测：volumedetect + silencedetect（可由 startSec 跳过片头）。
 * 用于自动感知判断是否偏配乐 / 软声稀疏对白。
 */
function parseAcousticProbeLog(stderr, durationSec) {
    const text = String(stderr || '');
    const meanMatch = text.match(/mean_volume:\s*([-\d.]+)\s*dB/i);
    const maxMatch = text.match(/max_volume:\s*([-\d.]+)\s*dB/i);
    const meanVolumeDb = meanMatch ? Number(meanMatch[1]) : null;
    const maxVolumeDb = maxMatch ? Number(maxMatch[1]) : null;
    const dur = Math.max(1, Number(durationSec) || 12);
    const intervals = parseSilenceDetectLog(text, 0, dur);
    let silenceSec = 0;
    for (const { startSec, endSec } of intervals) {
        silenceSec += Math.max(0, endSec - startSec);
    }
    const silenceRatio = Math.max(0, Math.min(1, silenceSec / dur));
    const mean = Number.isFinite(meanVolumeDb) ? meanVolumeDb : -30;
    const max = Number.isFinite(maxVolumeDb) ? maxVolumeDb : mean;
    const dyn = max - mean;

    // Lots of quiet gaps + low mean → soft / sparse dialogue
    const softSparse = silenceRatio > 0.4 && mean < -32;
    // Continuous soft bed (moans / breath / soft dialogue fill): little silence,
    // moderate mean, limited crest — soft-AV mid-scenes often look "dense" on
    // volumedetect alone and used to be mis-tagged as music (raised VAD ≥0.55).
    const softDense = !softSparse
        && silenceRatio < 0.22
        && mean <= -16
        && mean > -38
        && dyn < 20;
    // Loud, dense, flat → likely BGM / continuous mix (stricter than softDense)
    const musicLikely = !softSparse && !softDense
        && silenceRatio < 0.15
        && mean > -16
        && dyn < 14;
    // Elevated floor with moderate silence → ambient noise; denoise helps talk
    const noisyFloor = !softSparse && !softDense && !musicLikely
        && mean > -24
        && silenceRatio > 0.2
        && silenceRatio < 0.55;

    let hint = 'neutral';
    if (softSparse || softDense) hint = 'soft';
    else if (musicLikely) hint = 'music';
    else if (noisyFloor) hint = 'noisy';

    return {
        ok: true,
        durationSec: dur,
        meanVolumeDb: Number.isFinite(meanVolumeDb) ? meanVolumeDb : null,
        maxVolumeDb: Number.isFinite(maxVolumeDb) ? maxVolumeDb : null,
        silenceRatio: Math.round(silenceRatio * 1000) / 1000,
        silenceSec: Math.round(silenceSec * 100) / 100,
        musicLikely,
        softSparse,
        softDense,
        noisyFloor,
        hint,
    };
}

/**
 * Build the labeled asplit graph for vocal-clarity proxy SNR.
 * Must run via -filter_complex (not -af): all asplit pads are labeled, so -af
 * has no unlabeled output to feed the null muxer and the probe silently fails.
 */
function buildVocalClarityFilterComplex(noiseDb = -35, minSilenceSec = 0.35) {
    const noise = Number.isFinite(Number(noiseDb)) ? Number(noiseDb) : -35;
    const minSilence = Math.max(0.15, Number(minSilenceSec) || 0.35);
    return [
        'aformat=channel_layouts=mono,asplit=3[full][sp][hp]',
        `[full]silencedetect=noise=${noise}dB:duration=${minSilence},volumedetect[fullout]`,
        '[sp]highpass=f=300,lowpass=f=3400,volumedetect,anullsink',
        '[hp]highpass=f=4500,volumedetect,anullsink',
    ].join(';');
}

function runFfmpegVolumeDetect(filePath, options = {}) {
    const resolved = path.resolve(String(filePath || ''));
    if (!fs.existsSync(resolved)) {
        return Promise.resolve({ ok: false, error: '文件不存在' });
    }
    const durationSec = Math.max(0.4, Math.min(30, Number(options.durationSec) || 12));
    const startSec = Math.max(0, Math.min(86400, Number(options.startSec) || 0));
    const ffmpegResolved = resolveFfmpegForExecution(options.ffmpegPathSetting || options.ffmpegPath);
    if (!ffmpegResolved?.ok) {
        return Promise.resolve({ ok: false, error: ffmpegResolved?.error || 'ffmpeg 不可用' });
    }
    const exe = ffmpegResolved.path;
    const filterComplex = String(options.filterComplex || '').trim();
    const filter = String(options.filter || 'volumedetect').trim() || 'volumedetect';
    const mapLabelRaw = String(options.mapLabel || '').trim();
    const args = [
        '-hide_banner',
        '-nostats',
        '-ss', String(startSec),
        '-t', String(durationSec),
        '-i', resolved,
        '-vn',
    ];
    if (filterComplex) {
        // Multi-output / labeled graphs require filter_complex + an explicit map.
        const mapLabel = mapLabelRaw
            ? (mapLabelRaw.startsWith('[') ? mapLabelRaw : `[${mapLabelRaw}]`)
            : '[fullout]';
        args.push('-filter_complex', filterComplex, '-map', mapLabel);
    } else {
        args.push('-af', filter);
    }
    args.push('-f', 'null', '-');

    return (async () => {
        const ready = await ensureWindowsExecutableReady(exe, 'ffmpeg');
        if (!ready.ok) return { ok: false, error: ready.error };

        return new Promise((resolve) => {
            let stderr = '';
            let settled = false;
            const finish = (result) => {
                if (settled) return;
                settled = true;
                resolve(result);
            };
            let proc;
            try {
                proc = spawn(exe, args, { windowsHide: true });
                trackFfmpegProc(proc);
            } catch (err) {
                finish({ ok: false, error: err.message || String(err) });
                return;
            }
            proc.stderr.on('data', (chunk) => {
                stderr += chunk.toString();
                if (stderr.length > 24000) stderr = stderr.slice(-12000);
            });
            proc.on('error', (err) => {
                finish({
                    ok: false,
                    error: formatExecutableSpawnError(err, exe, 'ffmpeg'),
                });
            });
            proc.on('close', (code, signal) => {
                if (signal || code === null) {
                    finish({ ok: false, cancelled: true, error: '已取消' });
                    return;
                }
                finish({ ok: true, stderr, code, startSec, durationSec });
            });
        });
    })();
}

function parseMeanVolumeDb(stderr) {
    const text = String(stderr || '');
    const means = [...text.matchAll(/mean_volume:\s*([-\d.]+)\s*dB/gi)]
        .map((m) => Number(m[1]))
        .filter((n) => Number.isFinite(n));
    return means.length ? means[means.length - 1] : null;
}

/**
 * Parse multi-volumedetect clarity log (full + speech-band + optional residual).
 * Filter order expected: silencedetect+volumedetect (full), speech bandpass, highpass residual.
 */
function parseVocalClarityProbeLog(stderr, durationSec) {
    const acoustic = parseAcousticProbeLog(stderr, durationSec);
    const text = String(stderr || '');
    const means = [...text.matchAll(/mean_volume:\s*([-\d.]+)\s*dB/gi)]
        .map((m) => Number(m[1]))
        .filter((n) => Number.isFinite(n));
    const speechMeanDb = means.length >= 2 ? means[1] : (means[0] ?? acoustic.meanVolumeDb);
    let noiseFloorDb = means.length >= 3 ? means[2] : null;
    if (!Number.isFinite(noiseFloorDb) && Number.isFinite(acoustic.meanVolumeDb)) {
        const dyn = (Number.isFinite(acoustic.maxVolumeDb) ? acoustic.maxVolumeDb : acoustic.meanVolumeDb)
            - acoustic.meanVolumeDb;
        noiseFloorDb = acoustic.meanVolumeDb - Math.max(6, Number.isFinite(dyn) ? dyn * 0.5 : 6);
    }
    const proxySnrDb = (Number.isFinite(speechMeanDb) && Number.isFinite(noiseFloorDb))
        ? (speechMeanDb - noiseFloorDb)
        : null;
    return {
        ...acoustic,
        speechMeanDb: Number.isFinite(speechMeanDb) ? speechMeanDb : null,
        noiseFloorDb: Number.isFinite(noiseFloorDb) ? noiseFloorDb : null,
        proxySnrDb: Number.isFinite(proxySnrDb) ? Math.round(proxySnrDb * 10) / 10 : null,
    };
}

function probeAcousticWindow(filePath, options = {}) {
    const durationSec = Math.max(4, Math.min(20, Number(options.durationSec) || 12));
    const startSec = Math.max(0, Math.min(86400, Number(options.startSec) || 0));
    const noiseDb = Number.isFinite(Number(options.noiseDb)) ? Number(options.noiseDb) : -35;
    const minSilence = Math.max(0.15, Number(options.minSilenceSec) || 0.35);
    const filter = `silencedetect=noise=${noiseDb}dB:duration=${minSilence},volumedetect`;
    return runFfmpegVolumeDetect(filePath, { ...options, startSec, durationSec, filter })
        .then((raw) => {
            if (!raw || raw.ok === false) return raw;
            const parsed = parseAcousticProbeLog(raw.stderr, durationSec);
            if (parsed.meanVolumeDb == null && parsed.maxVolumeDb == null && raw.code !== 0) {
                return {
                    ok: false,
                    error: String(raw.stderr || '').trim().slice(-280) || `ffmpeg 退出码 ${raw.code}`,
                };
            }
            return { ...parsed, startSec };
        });
}

/**
 * Deep vocal-clarity probe: speech-band mean vs silence/residual floor → proxy SNR.
 */
function probeVocalClarityWindow(filePath, options = {}) {
    const durationSec = Math.max(8, Math.min(20, Number(options.durationSec) || 15));
    const startSec = Math.max(0, Math.min(86400, Number(options.startSec) || 0));
    const noiseDb = Number.isFinite(Number(options.noiseDb)) ? Number(options.noiseDb) : -35;
    const minSilence = Math.max(0.15, Number(options.minSilenceSec) || 0.35);
    const filterComplex = buildVocalClarityFilterComplex(noiseDb, minSilence);

    return (async () => {
        let raw = await runFfmpegVolumeDetect(filePath, {
            ...options,
            startSec,
            durationSec,
            filterComplex,
            mapLabel: 'fullout',
        });
        let usedFallback = false;
        let parsed = (raw && raw.ok !== false)
            ? parseVocalClarityProbeLog(raw.stderr, durationSec)
            : { meanVolumeDb: null, speechMeanDb: null, proxySnrDb: null };

        const complexUsable = !!(raw && raw.ok !== false
            && (Number.isFinite(parsed.proxySnrDb)
                || Number.isFinite(parsed.speechMeanDb)
                || Number.isFinite(parsed.meanVolumeDb)));

        // Older / odd ffmpeg builds may still reject the graph — fall back to the
        // same simple volumedetect path used by acoustic sniff (SNR estimated from dynamics).
        if (!complexUsable) {
            usedFallback = true;
            raw = await runFfmpegVolumeDetect(filePath, {
                ...options,
                startSec,
                durationSec,
                filter: `silencedetect=noise=${noiseDb}dB:duration=${minSilence},volumedetect`,
            });
            if (!raw || raw.ok === false) return raw;
            parsed = parseVocalClarityProbeLog(raw.stderr, durationSec);
        }

        if (parsed.meanVolumeDb == null && parsed.speechMeanDb == null
            && (raw.code !== 0 || !Number.isFinite(parsed.proxySnrDb))) {
            return {
                ok: false,
                error: String(raw.stderr || '').trim().slice(-280) || `ffmpeg 退出码 ${raw.code}`,
                usedFallback,
            };
        }

        // Refine noise floor on first substantial silence island when available.
        try {
            const intervals = parseSilenceDetectLog(raw.stderr, 0, durationSec);
            const quiet = (intervals || []).find((iv) => (iv.endSec - iv.startSec) >= 0.5);
            if (quiet) {
                const quietDur = Math.min(3, Math.max(0.5, quiet.endSec - quiet.startSec));
                const quietHit = await runFfmpegVolumeDetect(filePath, {
                    ...options,
                    startSec: startSec + quiet.startSec,
                    durationSec: quietDur,
                    filter: 'volumedetect',
                });
                if (quietHit?.ok !== false) {
                    const floor = parseMeanVolumeDb(quietHit.stderr);
                    if (Number.isFinite(floor)) {
                        const speech = Number.isFinite(parsed.speechMeanDb)
                            ? parsed.speechMeanDb
                            : parsed.meanVolumeDb;
                        const snr = Number.isFinite(speech) ? speech - floor : null;
                        parsed = {
                            ...parsed,
                            noiseFloorDb: floor,
                            proxySnrDb: Number.isFinite(snr) ? Math.round(snr * 10) / 10 : parsed.proxySnrDb,
                            noiseFloorSource: 'silence_segment',
                        };
                    }
                }
            }
        } catch (_) { /* keep asplit residual floor */ }

        return { ...parsed, startSec, ok: true, usedFallback };
    })();
}

module.exports = {
    findFfprobePath,
    findBundledFfprobePath,
    findBundledFfmpegPath,
    isPathInsideInstallTree,
    resolveFfprobeFromSetting,
    resolveFfmpegFromSetting,
    resolveFfmpegForExecution,
    resolveFfmpegValidation,
    validateFfprobeExecutable,
    validateFfmpegExecutable,
    validateFfmpegSetup,
    validateFfmpegSetupQuick,
    probeVideo,
    normalizeFfmpegPath,
    parseSilenceDetectLog,
    clampSilenceIntervals,
    silenceMidpointsToMs,
    buildSilenceDetectFilter,
    detectSilenceInRange,
    extractMediaRange,
    extractWaveformPeaks,
    probeAcousticWindow,
    parseAcousticProbeLog,
    probeVocalClarityWindow,
    parseVocalClarityProbeLog,
    buildVocalClarityFilterComplex,
    runFfmpegVolumeDetect,
    cancelActiveFfmpegJobs,
    trackFfmpegProc,
    killFfmpegProc,
    ensureWindowsExecutableReady,
    formatExecutableSpawnError,
    normalizeMediaLangTag,
    parseMediaMetaFromFfprobeOutput,
};
