/**
 * Adult MT opaque loader (public Core).
 *
 * Resolution order:
 *   1. Active TDP overlay (userData/tdp/active/mt-opaque-strings.impl.js) — CDN update
 *   2. Bundled / private-tree mt-opaque-strings.impl.js — installer seed / local full tree
 *   3. Stub — public clone without adult pack (Core still runs)
 *
 * Do not put adult surface forms in this file.
 */
(function (global, factory) {
    const api = factory(global);
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtOpaque = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtOpaqueLoaderFactory(global) {
    function loadStub() {
        try {
            if (typeof require === 'function') {
                return require('./mt-opaque-stub');
            }
        } catch (_) { /* fall through */ }
        return (global && global.TransubMtOpaqueStub) || null;
    }

    function tryRequire(relOrAbs) {
        try {
            if (typeof require !== 'function') return null;
            // Bust cache when hot-reloading overlay after TDP apply.
            try {
                const resolved = require.resolve(relOrAbs);
                delete require.cache[resolved];
            } catch (_) { /* ignore */ }
            return require(relOrAbs);
        } catch (_) {
            return null;
        }
    }

    function resolveImplCandidates() {
        const out = [];
        try {
            if (typeof require === 'function') {
                const path = require('path');
                const fs = require('fs');
                try {
                    const tdpFs = require('../../electron/tdp-fs');
                    const active = path.join(tdpFs.getActiveDir(), 'mt-opaque-strings.impl.js');
                    if (fs.existsSync(active)) out.push(active);
                } catch (_) { /* renderer / no electron */ }
                out.push(path.join(__dirname, 'mt-opaque-strings.impl.js'));
                try {
                    const { getInstallRoot, getProjectRoot } = require('../../electron/app-paths');
                    out.push(path.join(getInstallRoot(), 'src', 'js', 'mt-opaque-strings.impl.js'));
                    out.push(path.join(getProjectRoot(), 'src', 'js', 'mt-opaque-strings.impl.js'));
                } catch (_) { /* ignore */ }
            }
        } catch (_) { /* ignore */ }
        return out;
    }

    /**
     * Overlay impl under tdp/active cannot `require('./mt-sanitize-lexicon')`.
     * Always bind Core lexicon from this loader's directory (public src/js).
     * @param {object|null} mod
     * @returns {object|null}
     */
    function attachCoreLexicon(mod) {
        if (!mod || mod.isStub || typeof mod.attachLexicon !== 'function') return mod;
        let lex = null;
        try {
            if (typeof require === 'function') {
                lex = require('./mt-sanitize-lexicon');
            }
        } catch (_) { /* fall through */ }
        if (!lex && global && global.TransubMtSanitizeLexicon) {
            lex = global.TransubMtSanitizeLexicon;
        }
        if (lex) mod.attachLexicon(lex);
        return mod;
    }

    function loadImpl() {
        for (const candidate of resolveImplCandidates()) {
            const mod = tryRequire(candidate);
            if (mod && typeof mod.applyAdultSemanticFixes === 'function' && !mod.isStub) {
                return attachCoreLexicon(mod);
            }
        }
        if (global && global.TransubMtOpaqueImpl
            && typeof global.TransubMtOpaqueImpl.applyAdultSemanticFixes === 'function') {
            return attachCoreLexicon(global.TransubMtOpaqueImpl);
        }
        return null;
    }

    const impl = loadImpl();
    if (impl) return impl;

    const stub = loadStub();
    if (stub) return stub;

    // Last-resort inline stub (should not happen if mt-opaque-stub.js is packaged).
    return {
        d: () => '',
        re: () => /$a/,
        T: Object.freeze({}),
        RE: Object.freeze({}),
        FIX: Object.freeze({}),
        isStub: true,
        getAsrAdultDomainPairs: () => [],
        getSanitizeIntents: () => [],
        applyTrainingDomainFixes: (text) => ({ text: String(text || ''), changed: false }),
        applyAdultSemanticFixes: (text) => ({ text: String(text || ''), changed: false }),
        remapAdultZhFromJa: () => null,
        shouldKeepOrphanStuckZh: () => false,
        recoverBlankAdultDialogue: () => null,
        localizeRecoveredAdultSurface: () => null,
    };
}));
