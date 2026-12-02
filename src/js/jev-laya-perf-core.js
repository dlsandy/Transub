/**
 * Laya System One performance policy: batch sizing, split depth, wedge profile,
 * confidence presets, Score concurrency, and soft telemetry helpers.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubJevLayaPerf = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function jevLayaPerfFactory() {
    const CHOICE_BATCH_MAX = 32;
    const CHOICE_BATCH_FALLBACK = 16;
    const SCORE_BATCH_MAX = 16;
    const SCORE_BATCH_START = 10;
    const SCORE_BATCH_FLOOR = 8;
    const DEFAULT_SPLIT_DEPTH = 2;
    const WEDGE_PROFILES = Object.freeze(['full', 'balanced']);
    const CONF_PRESETS = Object.freeze({
        lenient: 0.50,
        balanced: 0.55,
        strict: 0.65,
    });

    /** Peripheral wedges skipped when jevDecisionWedgeProfile=balanced. */
    const BALANCED_SKIP_WEDGES = Object.freeze(new Set([
        'kimochi_underfill',
        'film_brief_trust',
        'recycle_soft_clear',
        'address_consistency',
        'waveform_timing_rank',
        'polish_sample_rank',
        'editor_conflict',
        'asr_path_triage',
        'timing_split_merge',
    ]));

    /** High-leverage wedges always kept in balanced (documentation / tests). */
    const BALANCED_KEEP_WEDGES = Object.freeze([
        'accept_revert',
        'faithfulness_verify',
        'asr_second_opinion',
        'semantic_repair',
        'polish_gate',
        'hymt_keep_swap',
        'bilingual_semantic_apply',
        'qc_smart_target_rank',
        'qc_action',
        'pre_mt_soft_hold',
        'blank_mt_priority',
        'post_qc_retranslate',
    ]);

    function normalizeWedgeProfile(value) {
        const s = String(value == null ? 'full' : value).trim().toLowerCase();
        if (s === 'balanced' || s === 'balance' || s === 'lean') return 'balanced';
        return 'full';
    }

    function normalizeConfPreset(value) {
        // Default custom → honor jevDecisionMinConfidence (0.55) for backward compat.
        const s = String(value == null ? 'custom' : value).trim().toLowerCase();
        if (s === 'lenient' || s === 'loose' || s === 'low') return 'lenient';
        if (s === 'strict' || s === 'high') return 'strict';
        if (s === 'balanced' || s === 'balance' || s === 'default') return 'balanced';
        return 'custom';
    }

    function confidenceForPreset(preset) {
        const key = normalizeConfPreset(preset);
        if (key === 'custom') return null;
        return CONF_PRESETS[key] ?? CONF_PRESETS.balanced;
    }

    function resolveMinConfidence(options = {}) {
        const preset = normalizeConfPreset(options.jevDecisionConfPreset);
        if (preset !== 'custom') {
            const fromPreset = confidenceForPreset(preset);
            if (fromPreset != null) return fromPreset;
        }
        const n = Number(options.jevDecisionMinConfidence);
        if (Number.isFinite(n)) {
            return Math.max(0.48, Math.min(0.99, Math.round(n * 100) / 100));
        }
        return CONF_PRESETS.balanced;
    }

    function clampScoreConcurrency(raw) {
        const n = Number(raw);
        if (!Number.isFinite(n)) return 1;
        return n >= 2 ? 2 : 1;
    }

    function resolveScoreConcurrency(options = {}) {
        if (options.jevScoreConcurrency === true || options.jevScoreConcurrency === 'on') return 2;
        if (options.jevScoreConcurrency === false || options.jevScoreConcurrency === 'off') return 1;
        return clampScoreConcurrency(options.jevScoreConcurrency);
    }

    function clampSplitDepth(raw) {
        const n = Number(raw);
        if (!Number.isFinite(n)) return DEFAULT_SPLIT_DEPTH;
        return Math.max(0, Math.min(3, Math.round(n)));
    }

    function resolveSplitDepth(options = {}) {
        return clampSplitDepth(
            options.jevSplitDepth != null ? options.jevSplitDepth : DEFAULT_SPLIT_DEPTH,
        );
    }

    /**
     * Adaptive Score batch size: start modest; bump after consecutive ok batches.
     * @param {{ consecutiveOk?: number, lastFailed?: boolean, preferred?: number }} [state]
     */
    function resolveScoreBatchSize(state = {}, options = {}) {
        const preferred = Number(options.jevScoreBatchSize);
        if (Number.isFinite(preferred) && preferred >= SCORE_BATCH_FLOOR) {
            return Math.max(SCORE_BATCH_FLOOR, Math.min(SCORE_BATCH_MAX, Math.round(preferred)));
        }
        if (state.lastFailed) return SCORE_BATCH_FLOOR;
        const ok = Number(state.consecutiveOk) || 0;
        if (ok >= 2) return SCORE_BATCH_MAX;
        if (ok >= 1) return Math.min(SCORE_BATCH_MAX, SCORE_BATCH_START + 2);
        return SCORE_BATCH_START;
    }

    function resolveChoiceBatchSize(state = {}, options = {}) {
        const preferred = Number(options.jevChoiceBatchSize);
        if (Number.isFinite(preferred) && preferred >= 8) {
            return Math.max(8, Math.min(CHOICE_BATCH_MAX, Math.round(preferred)));
        }
        if (state.lastFailed) return CHOICE_BATCH_FALLBACK;
        return CHOICE_BATCH_MAX;
    }

    function shouldRunLayaWedge(options = {}, wedgeId = '') {
        const id = String(wedgeId || '').trim();
        if (!id) return true;
        if (String(options.jevDecisionMode || '').trim().toLowerCase() === 'off') return false;
        const perf = String(options.perfProfile || options.engineProfile || '').trim().toLowerCase();
        if (perf === 'speed' || perf === 'fast') return false;
        const profile = normalizeWedgeProfile(options.jevDecisionWedgeProfile);
        if (profile === 'balanced' && BALANCED_SKIP_WEDGES.has(id)) return false;
        return true;
    }

    function shouldSkipTinyCandidateSet(items, minCount = 1) {
        const n = Array.isArray(items) ? items.length : 0;
        return n < Math.max(1, Number(minCount) || 1);
    }

    /**
     * Slim Choice question: criteria short; details live in shared state.
     */
    function slimChoiceCriteria(acceptKey, revertKey) {
        return {
            [acceptKey]: acceptKey,
            [revertKey]: revertKey,
        };
    }

    function createTelemetrySink(options = {}) {
        const enabled = !!(options.jevTelemetry || options.jevDecisionTelemetry || options.debugLaya);
        const rows = [];
        return {
            enabled,
            record(event = {}) {
                if (!enabled) return;
                rows.push({
                    at: Date.now(),
                    wedge: String(event.wedge || ''),
                    kind: String(event.kind || 'choice'),
                    candidates: Number(event.candidates) || 0,
                    chunks: Number(event.chunks) || 0,
                    decided: Number(event.decided) || 0,
                    undecided: Number(event.undecided) || 0,
                    splitRetries: Number(event.splitRetries) || 0,
                    ms: Number(event.ms) || 0,
                    skipped: !!event.skipped,
                    reason: event.reason ? String(event.reason) : undefined,
                    batchSize: event.batchSize != null ? Number(event.batchSize) : undefined,
                    concurrency: event.concurrency != null ? Number(event.concurrency) : undefined,
                });
            },
            flush() {
                return rows.slice();
            },
            summaryLine() {
                if (!rows.length) return '';
                const totalMs = rows.reduce((s, r) => s + (r.ms || 0), 0);
                const decided = rows.reduce((s, r) => s + (r.decided || 0), 0);
                const undecided = rows.reduce((s, r) => s + (r.undecided || 0), 0);
                return `Laya telemetry: ${rows.length} wedges, decided ${decided}, undecided ${undecided}, ${totalMs}ms`;
            },
        };
    }

    /**
     * Map adaptive chunks for a list with a dynamic size function.
     * @template T
     * @param {T[]} items
     * @param {(state: { consecutiveOk: number, lastFailed: boolean, index: number }) => number} sizeFn
     */
    function chunkWithAdaptiveSize(items, sizeFn) {
        const list = Array.isArray(items) ? items : [];
        const out = [];
        let i = 0;
        let consecutiveOk = 0;
        let lastFailed = false;
        let index = 0;
        while (i < list.length) {
            const size = Math.max(1, Number(sizeFn({ consecutiveOk, lastFailed, index })) || 8);
            out.push(list.slice(i, i + size));
            i += size;
            index += 1;
        }
        return out;
    }

    /**
     * Run async work over chunks with limited concurrency (1–2).
     * @template T, R
     * @param {T[]} chunks
     * @param {(chunk: T, index: number) => Promise<R>} worker
     * @param {number} concurrency
     * @returns {Promise<R[]>}
     */
    async function mapChunksLimited(chunks, worker, concurrency = 1) {
        const list = Array.isArray(chunks) ? chunks : [];
        const limit = concurrency >= 2 ? 2 : 1;
        if (limit <= 1 || list.length <= 1) {
            const out = [];
            for (let i = 0; i < list.length; i += 1) {
                out.push(await worker(list[i], i));
            }
            return out;
        }
        const results = new Array(list.length);
        let next = 0;
        async function runOne() {
            while (next < list.length) {
                const i = next;
                next += 1;
                results[i] = await worker(list[i], i);
            }
        }
        await Promise.all([runOne(), runOne()]);
        return results;
    }

    return {
        CHOICE_BATCH_MAX,
        CHOICE_BATCH_FALLBACK,
        SCORE_BATCH_MAX,
        SCORE_BATCH_START,
        SCORE_BATCH_FLOOR,
        DEFAULT_SPLIT_DEPTH,
        WEDGE_PROFILES,
        CONF_PRESETS,
        BALANCED_SKIP_WEDGES,
        BALANCED_KEEP_WEDGES,
        normalizeWedgeProfile,
        normalizeConfPreset,
        confidenceForPreset,
        resolveMinConfidence,
        clampScoreConcurrency,
        resolveScoreConcurrency,
        clampSplitDepth,
        resolveSplitDepth,
        resolveScoreBatchSize,
        resolveChoiceBatchSize,
        shouldRunLayaWedge,
        shouldSkipTinyCandidateSet,
        slimChoiceCriteria,
        createTelemetrySink,
        chunkWithAdaptiveSize,
        mapChunksLimited,
    };
}));
