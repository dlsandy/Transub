/**
 * Public Core stub: adult lexicon / semantic APIs no-op when impl pack is absent.
 * Real surfaces live in mt-opaque-strings.impl.js (installer / CDN / private tree only).
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtOpaque = api;
        global.TransubMtOpaqueStub = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtOpaqueStubFactory() {
    const emptyRe = /$a/;
    const T = Object.freeze({});
    const RE = Object.freeze({});
    const FIX = Object.freeze({});

    function d(b64) {
        const s = String(b64 || '');
        if (!s) return '';
        try {
            if (typeof Buffer !== 'undefined') {
                return Buffer.from(s, 'base64').toString('utf8');
            }
            if (typeof atob === 'function') {
                const bin = atob(s);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
                if (typeof TextDecoder !== 'undefined') {
                    return new TextDecoder('utf-8').decode(bytes);
                }
                return bin;
            }
        } catch (_) {
            return '';
        }
        return '';
    }

    function re() {
        return emptyRe;
    }

    return {
        d,
        re,
        T,
        RE,
        FIX,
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
