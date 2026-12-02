/**
 * Film audio enhance mode + SNR-proxy auto policy (pure).
 * Auto enables separation when proxy vocal clarity (SNR) is low.
 * Soft JA beds use the same SNR gate; clarity windows sample only the first 30 minutes.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubFilmAudioAutoPolicy = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function filmAudioAutoPolicyFactory() {
    /** Enable Demucs/RoFormer when median proxy SNR is below this (dB). */
    const SNR_ENABLE_DB = 12;
    const CLARITY_WINDOW_SEC = 15;
    const CLARITY_MAX_WINDOWS = 3;
    const CLARITY_HOP_SEC = 45;
    /** Soft / clarity auto-probes only sample within the first N seconds of media. */
    const CLARITY_SAMPLE_CAP_SEC = 30 * 60;

    function loadNorm() {
        try {
            if (typeof module !== 'undefined' && module.exports) {
                return require('./settings-options-normalize-core');
            }
        } catch { /* optional */ }
        return (typeof globalThis !== 'undefined' && globalThis.TransubSettingsOptionsNormalize) || null;
    }

    function normalizeMode(value, ctx) {
        const norm = loadNorm();
        if (norm?.normalizeFilmAudioEnhanceMode) {
            return norm.normalizeFilmAudioEnhanceMode(value, ctx);
        }
        const mode = String(value == null ? '' : value).trim().toLowerCase();
        if (mode === 'on' || mode === 'auto' || mode === 'off') return mode;
        if (!mode) return ctx?.filmAudioEnhance ? 'on' : 'off';
        return 'off';
    }

    function median(nums) {
        const list = (nums || []).filter((n) => Number.isFinite(n)).slice().sort((a, b) => a - b);
        if (!list.length) return null;
        const mid = Math.floor(list.length / 2);
        if (list.length % 2) return list[mid];
        return (list[mid - 1] + list[mid]) / 2;
    }

    /**
     * Plan up to 3 clarity windows within the first 30 minutes (soft JA / long films).
     * Spreads across the capped span so soft beds are not judged only from the cold open.
     * @returns {Array<{ startSec: number, durationSec: number }>}
     */
    function planClarityWindows(input = {}) {
        const durationSec = Math.max(0, Number(input.durationSec) || 0);
        const windowSec = Math.max(8, Math.min(20, Number(input.windowSec) || CLARITY_WINDOW_SEC));
        const hopSec = Math.max(windowSec, Number(input.hopSec) || CLARITY_HOP_SEC);
        const maxWindows = Math.max(1, Math.min(5, Number(input.maxWindows) || CLARITY_MAX_WINDOWS));
        const sampleCapRaw = Number(input.maxSampleSec);
        const sampleCapSec = Number.isFinite(sampleCapRaw)
            ? Math.max(0, sampleCapRaw)
            : CLARITY_SAMPLE_CAP_SEC;

        // Unknown duration: stay near the open (same spirit as acoustic sniff). Do not
        // pretend the file is 30 minutes and seek past EOF on short clips.
        if (!(durationSec > 0)) {
            const out = [];
            for (let i = 0; i < maxWindows; i += 1) {
                out.push({
                    startSec: Math.round(i * Math.min(hopSec, 45) * 10) / 10,
                    durationSec: windowSec,
                });
            }
            return out.length ? out : [{ startSec: 0, durationSec: windowSec }];
        }

        // Soft-voice / clarity recognition samples only inside this prefix of the film.
        const sampleEnd = sampleCapSec > 0
            ? Math.min(durationSec, sampleCapSec)
            : durationSec;

        let introSkip = Number(input.introSkipSec);
        if (!Number.isFinite(introSkip)) {
            if (sampleEnd < 60) {
                introSkip = Math.min(sampleEnd * 0.35, Math.max(0, sampleEnd - windowSec));
            } else {
                introSkip = Math.min(180, Math.max(60, sampleEnd * 0.08));
            }
        }
        introSkip = Math.max(0, introSkip);

        if (sampleEnd < windowSec + 2) {
            return [{ startSec: 0, durationSec: Math.max(4, sampleEnd) }];
        }

        const maxStart = Math.max(0, sampleEnd - windowSec - 0.25);
        const start0 = Math.min(introSkip, maxStart);
        const span = Math.max(0, maxStart - start0);
        const adaptiveHop = span > 0 && maxWindows > 1
            ? Math.max(hopSec, span / (maxWindows - 1))
            : hopSec;

        const out = [];
        let start = start0;
        for (let i = 0; i < maxWindows && start <= maxStart + 0.01; i += 1) {
            const dur = Math.min(windowSec, Math.max(4, sampleEnd - start));
            out.push({
                startSec: Math.round(start * 10) / 10,
                durationSec: dur,
            });
            start += adaptiveHop;
        }
        if (!out.length) {
            out.push({ startSec: 0, durationSec: windowSec });
        }
        return out;
    }

    /**
     * Whether soft-AV acoustic flags are present (JA soft beds / sparse dialogue).
     * Auto mode still runs SNR — soft no longer forces a hard skip.
     */
    function isSoftAcoustic(acoustic = {}) {
        return !!(acoustic.softSparse || acoustic.softDense
            || String(acoustic.hint || '').toLowerCase() === 'soft');
    }

    /**
     * Resolve effective filmAudioEnhance for a job item.
     * @param {object} input
     * @returns {{
     *   filmAudioEnhance: boolean,
     *   mode: string,
     *   ranProbe: boolean,
     *   enable: boolean,
     *   medianProxySnrDb: number|null,
     *   reason: string,
     *   note: string,
     * }}
     */
    function resolveFilmAudioEnhanceForJob(input = {}) {
        const entitled = input.entitled !== false && !!input.entitled;
        const modelReady = input.modelReady !== false;
        const mode = normalizeMode(
            input.filmAudioEnhanceMode ?? input.mode,
            { filmAudioEnhance: input.filmAudioEnhance },
        );

        if (mode === 'off') {
            return {
                filmAudioEnhance: false,
                mode,
                ranProbe: false,
                enable: false,
                medianProxySnrDb: null,
                reason: 'mode_off',
                note: '',
            };
        }
        if (mode === 'on') {
            const ok = entitled && modelReady;
            return {
                filmAudioEnhance: ok,
                mode,
                ranProbe: false,
                enable: ok,
                medianProxySnrDb: null,
                reason: ok ? 'mode_on' : (!entitled ? 'pro_required' : 'model_not_ready'),
                note: ok ? '' : (!entitled ? '人声分离需 Pro' : '人声分离模型未就绪'),
            };
        }

        // auto
        if (!entitled) {
            return {
                filmAudioEnhance: false,
                mode,
                ranProbe: false,
                enable: false,
                medianProxySnrDb: null,
                reason: 'pro_required',
                note: '自动人声分离需 Pro',
            };
        }
        if (!modelReady) {
            return {
                filmAudioEnhance: false,
                mode,
                ranProbe: false,
                enable: false,
                medianProxySnrDb: null,
                reason: 'model_not_ready',
                note: '自动人声分离：模型未就绪，已跳过',
            };
        }

        const acoustic = input.acoustic && typeof input.acoustic === 'object' ? input.acoustic : {};
        const soft = isSoftAcoustic(acoustic);
        const softTag = soft ? '·软声' : '';

        const snr = Number.isFinite(input.medianProxySnrDb)
            ? Number(input.medianProxySnrDb)
            : median(input.proxySnrSamples);
        const threshold = Number.isFinite(Number(input.snrEnableDb))
            ? Number(input.snrEnableDb)
            : SNR_ENABLE_DB;

        if (!Number.isFinite(snr)) {
            return {
                filmAudioEnhance: false,
                mode,
                ranProbe: !!input.probed,
                enable: false,
                medianProxySnrDb: null,
                reason: 'probe_failed',
                note: soft
                    ? '自动→跳过（软声清晰度探测失败）'
                    : '自动→跳过（清晰度探测失败）',
            };
        }

        const enable = snr < threshold;
        const snrLabel = Math.round(snr * 10) / 10;
        return {
            filmAudioEnhance: enable,
            mode,
            ranProbe: true,
            enable,
            medianProxySnrDb: snr,
            reason: enable ? (soft ? 'low_snr_soft' : 'low_snr') : (soft ? 'snr_ok_soft' : 'snr_ok'),
            note: enable
                ? `自动→开启人声分离${softTag} (SNR≈${snrLabel} dB)`
                : `自动→跳过${softTag} (SNR≈${snrLabel} dB)`,
        };
    }

    /**
     * Persist-time derived bool from mode (auto → false until job resolve).
     */
    function derivePersistedFilmAudioEnhance(mode, entitled = true) {
        if (!entitled) return false;
        return normalizeMode(mode) === 'on';
    }

    /**
     * Gate selecting on/auto from UI.
     * @returns {{ ok: boolean, reason: ''|'pro'|'model' }}
     */
    function gateFilmAudioEnhanceModeSelection(nextMode, gate = {}) {
        const mode = normalizeMode(nextMode, gate);
        if (mode === 'off') return { ok: true, reason: '' };
        if (!gate.entitled) return { ok: false, reason: 'pro' };
        if (gate.modelReady === false) return { ok: false, reason: 'model' };
        return { ok: true, reason: '' };
    }

    function resolveSeparatorFamily(raw) {
        const b = String(raw || 'demucs').trim().toLowerCase().replace(/_/g, '-');
        try {
            const sep = (typeof require === 'function')
                ? require('./film-separator-backend-core')
                : (typeof globalThis !== 'undefined' ? globalThis.TransubFilmSeparatorBackend : null);
            if (sep && typeof sep.filmSeparatorBackendFamily === 'function') {
                return sep.filmSeparatorBackendFamily(b);
            }
        } catch { /* fall through */ }
        if (b === 'mel-band-roformer' || b.startsWith('mel-band') || b.startsWith('melband')) {
            return 'mel-band-roformer';
        }
        if (b.startsWith('mini-bs') || b === 'minibs') return 'demucs';
        return 'demucs';
    }

    function isProbeStatusUsable(statusProbe = {}) {
        if (!statusProbe || statusProbe.ok === false) return false;
        const status = String(statusProbe.status || '').trim();
        if (/^\d{3}$/.test(status)) {
            return statusProbe.installed === true;
        }
        return status === 'ready'
            || status === 'partial'
            || status === 'need_torch_cuda'
            || status === 'need_torch_rocm'
            || status === 'need_torch_xpu'
            || statusProbe.installed === true;
    }

    /**
     * Pick status slice for a separator family from a full or targeted probe.
     */
    function separatorStatusSlice(probe, backend) {
        if (!probe || typeof probe !== 'object') return null;
        const family = resolveSeparatorFamily(backend);
        const backends = probe.backends && typeof probe.backends === 'object'
            ? probe.backends
            : {};
        const bp = backends[family];
        // Targeted probe (backend=…) often has no backends map — use top-level.
        if (!bp && String(probe.backend || '').replace(/_/g, '-') === family) {
            return probe;
        }
        if (bp && typeof bp === 'object') {
            return {
                ...probe,
                backend: family,
                status: bp.status || probe.status,
                installed: bp.installed != null ? bp.installed : probe.installed,
                hint: bp.hint || probe.hint,
                ok: probe.ok,
            };
        }
        if (family === 'demucs') return probe;
        return null;
    }

    /**
     * Separator backend readiness from audio-separate probe payload.
     * RoFormer readiness uses status/installed directly (do not require Demucs-only helpers).
     */
    function isSeparatorBackendReadyFromProbe(probe, backend, deps = {}) {
        if (!probe || probe.ok === false) return false;
        const family = resolveSeparatorFamily(backend);
        const statusProbe = separatorStatusSlice(probe, family) || (
            family === 'demucs' ? probe : null
        );
        if (!statusProbe) return false;
        if (family === 'demucs') {
            if (typeof deps.isDemucsReadyFromProbe === 'function') {
                return !!deps.isDemucsReadyFromProbe(statusProbe, deps);
            }
            if (typeof deps.isDemucsRuntimeUsable === 'function') {
                return !!deps.isDemucsRuntimeUsable(statusProbe);
            }
        }
        return isProbeStatusUsable(statusProbe);
    }

    /**
     * If the selected backend is not ready, return another ready family from probe.backends.
     * Prefer Mel-Band → Demucs (recommended Mel-Band first after preferred miss).
     * @returns {string} ready backend family id or ''
     */
    function findReadySeparatorBackend(probe, preferredBackend) {
        if (!probe || probe.ok === false) return '';
        const preferred = resolveSeparatorFamily(preferredBackend);
        if (isSeparatorBackendReadyFromProbe(probe, preferred)) return preferred;
        const order = ['mel-band-roformer', 'demucs'];
        for (const id of order) {
            if (id === preferred) continue;
            if (isSeparatorBackendReadyFromProbe(probe, id)) return id;
        }
        return '';
    }

    /**
     * applyAcousticHints must not override user on/off; auto leaves bool unset for later.
     */
    function protectFilmAudioEnhanceFromHints(overrides = {}, mode) {
        const out = { ...(overrides || {}) };
        const m = normalizeMode(mode, { filmAudioEnhance: overrides.filmAudioEnhance });
        if (m === 'on') {
            out.filmAudioEnhance = true;
        } else if (m === 'off') {
            out.filmAudioEnhance = false;
        } else if (m === 'auto') {
            // Job resolve owns the bool; strip hint-forced false so auto can enable later.
            delete out.filmAudioEnhance;
        }
        return out;
    }

    return {
        SNR_ENABLE_DB,
        CLARITY_WINDOW_SEC,
        CLARITY_MAX_WINDOWS,
        CLARITY_HOP_SEC,
        CLARITY_SAMPLE_CAP_SEC,
        normalizeMode,
        median,
        planClarityWindows,
        isSoftAcoustic,
        resolveFilmAudioEnhanceForJob,
        derivePersistedFilmAudioEnhance,
        gateFilmAudioEnhanceModeSelection,
        resolveSeparatorFamily,
        isProbeStatusUsable,
        separatorStatusSlice,
        isSeparatorBackendReadyFromProbe,
        findReadySeparatorBackend,
        protectFilmAudioEnhanceFromHints,
    };
}));
