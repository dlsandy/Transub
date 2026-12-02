const assert = require('assert');
const {
    normalizeFilmSeparatorBackend,
    filmSeparatorBackendFamily,
    filmSeparatorBackendLabel,
    isRoFormerSeparatorBackend,
    BACKEND_DEMUCS,
    BACKEND_MEL_BAND,
} = require('../src/js/film-separator-backend-core');

describe('film-separator-backend-core', () => {
    it('normalizes aliases to demucs or mel-band only', () => {
        assert.strictEqual(normalizeFilmSeparatorBackend(''), BACKEND_DEMUCS);
        assert.strictEqual(normalizeFilmSeparatorBackend('htdemucs'), BACKEND_DEMUCS);
        assert.strictEqual(normalizeFilmSeparatorBackend('mel_band'), BACKEND_MEL_BAND);
        assert.strictEqual(normalizeFilmSeparatorBackend('mini-bs'), BACKEND_DEMUCS);
        assert.strictEqual(normalizeFilmSeparatorBackend('mini-bs-roformer'), BACKEND_DEMUCS);
        assert.strictEqual(normalizeFilmSeparatorBackend('mini-bs-roformer-18m'), BACKEND_DEMUCS);
        assert.strictEqual(filmSeparatorBackendFamily('mini-bs-roformer-8m'), BACKEND_DEMUCS);
        assert.strictEqual(filmSeparatorBackendFamily('mini-bs-roformer-v2'), BACKEND_DEMUCS);
    });

    it('labels and roformer check', () => {
        assert.match(filmSeparatorBackendLabel('mel-band-roformer'), /Mel-Band/);
        assert.match(filmSeparatorBackendLabel('mini-bs-roformer-v2.5'), /Demucs/);
        assert.strictEqual(isRoFormerSeparatorBackend('demucs'), false);
        assert.strictEqual(isRoFormerSeparatorBackend('mini-bs-roformer-18m'), false);
        assert.strictEqual(isRoFormerSeparatorBackend('mel-band-roformer'), true);
    });
});