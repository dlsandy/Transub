/**
 * Film vocal-separator backend ids for Pro film audio enhance.
 * Pure helpers (browser + Node). Default remains Demucs.
 * Legacy Mini-BS values normalize to Demucs (product support removed).
 */
(function (global, factory) {
    const api = factory(global);
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubFilmSeparatorBackend = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function filmSeparatorBackendFactory() {
    const BACKEND_DEMUCS = 'demucs';
    const BACKEND_MEL_BAND = 'mel-band-roformer';

    const FAMILY_KNOWN = [BACKEND_DEMUCS, BACKEND_MEL_BAND];

    const LABELS = {
        [BACKEND_DEMUCS]: 'Demucs（默认）',
        [BACKEND_MEL_BAND]: 'Mel-Band-RoFormer',
    };

    /** Catalog / download ids (same as engine backends except demucs keeps legacy id). */
    const CATALOG_IDS = {
        [BACKEND_DEMUCS]: 'demucs',
        [BACKEND_MEL_BAND]: 'mel-band-roformer',
    };

    function isMiniBsRetiredRaw(s) {
        const t = String(s || '').trim().toLowerCase().replace(/_/g, '-');
        return t === 'mini-bs' || t === 'minibs' || t.startsWith('mini-bs-roformer') || t.startsWith('mini-bs');
    }

    /**
     * Engine / probe family (never a retired Mini-BS size variant).
     * @param {unknown} raw
     * @returns {'demucs'|'mel-band-roformer'}
     */
    function filmSeparatorBackendFamily(raw) {
        const s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
        if (!s || isMiniBsRetiredRaw(s)) return BACKEND_DEMUCS;
        if (s === 'htdemucs' || s === 'ht-demucs') return BACKEND_DEMUCS;
        if (s === 'melband-roformer' || s === 'mel-band' || s === 'melband'
            || s === BACKEND_MEL_BAND) {
            return BACKEND_MEL_BAND;
        }
        if (FAMILY_KNOWN.includes(s)) return s;
        return BACKEND_DEMUCS;
    }

    /**
     * Persisted / settings value. Retired Mini-BS ids migrate to Demucs.
     * @param {unknown} raw
     * @returns {string}
     */
    function normalizeFilmSeparatorBackend(raw) {
        return filmSeparatorBackendFamily(raw);
    }

    function filmSeparatorBackendLabel(raw) {
        const family = filmSeparatorBackendFamily(raw);
        return LABELS[family] || family;
    }

    function isRoFormerSeparatorBackend(raw) {
        return filmSeparatorBackendFamily(raw) === BACKEND_MEL_BAND;
    }

    return {
        BACKEND_DEMUCS,
        BACKEND_MEL_BAND,
        KNOWN_FILM_SEPARATOR_BACKENDS: FAMILY_KNOWN,
        FILM_SEPARATOR_BACKEND_LABELS: LABELS,
        FILM_SEPARATOR_CATALOG_IDS: CATALOG_IDS,
        normalizeFilmSeparatorBackend,
        filmSeparatorBackendFamily,
        filmSeparatorBackendLabel,
        isRoFormerSeparatorBackend,
    };
}));