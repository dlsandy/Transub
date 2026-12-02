'use strict';

const assert = require('assert');
const { createFilmAudioChipUi } = require('../src/js/film-audio-chip-ui-core.js');

describe('TransubFilmAudioChipUi separator persist guards', () => {
    it('resolveSeparatorReady does not auto-fallback when allowFallback is false', async () => {
        const select = {
            value: 'mel-band-roformer',
            options: [
                { value: 'demucs' },
                { value: 'mel-band-roformer' },
            ],
            dispatchEvent() { return true; },
        };
        const api = createFilmAudioChipUi({
            els: { filmSeparatorBackendSelect: select },
            getAdvancedEntitled: () => true,
            getSavedOptionsSnapshot: () => ({ filmSeparatorBackend: 'mel-band-roformer' }),
            probeSeparatorStatus: async () => ({
                ok: true,
                backends: {
                    demucs: { ok: true, status: 'ready', installed: true },
                    'mel-band-roformer': { ok: false, status: 'missing', installed: false },
                },
            }),
            policyApi: {
                isSeparatorBackendReadyFromProbe: (_probe, backend) => String(backend).includes('demucs'),
                findReadySeparatorBackend: () => 'demucs',
            },
            presetGateApi: {},
        });
        const before = select.value;
        const res = await api.resolveSeparatorReady({ allowFallback: false });
        assert.strictEqual(res.ready, false);
        assert.strictEqual(res.backend, 'mel-band-roformer');
        assert.strictEqual(select.value, before);

        const userRes = await api.resolveSeparatorReady({ allowFallback: true });
        assert.strictEqual(userRes.ready, true);
        assert.strictEqual(userRes.backend, 'demucs');
        assert.strictEqual(select.value, 'demucs');
    });

    it('setFilmAudioEnhanceMode load path migrates legacy mini-bs to demucs without auto-fallback', async () => {
        const select = {
            value: 'demucs',
            options: [
                { value: 'demucs' },
                { value: 'mel-band-roformer' },
            ],
            disabled: false,
        };
        const modeSelect = { value: 'off' };
        const api = createFilmAudioChipUi({
            els: {
                filmSeparatorBackendSelect: select,
                filmAudioEnhanceModeSelect: modeSelect,
            },
            getAdvancedEntitled: () => true,
            getSavedOptionsSnapshot: () => ({
                filmAudioEnhanceMode: 'on',
                filmSeparatorBackend: 'mini-bs-roformer-v2',
            }),
            probeSeparatorStatus: async () => ({
                ok: true,
                backends: {
                    demucs: { ok: true, status: 'ready', installed: true },
                    'mel-band-roformer': { ok: false, status: 'missing', installed: false },
                },
            }),
            policyApi: {
                isSeparatorBackendReadyFromProbe: (_probe, backend) => {
                    const b = String(backend || '');
                    return b === 'demucs' || b.startsWith('demucs');
                },
                findReadySeparatorBackend: () => 'demucs',
                normalizeMode: (v) => {
                    const m = String(v || '').trim().toLowerCase();
                    return (m === 'on' || m === 'auto' || m === 'off') ? m : 'off';
                },
            },
            settingsNormApi: {
                normalizeFilmAudioEnhanceMode: (v) => {
                    const m = String(v || '').trim().toLowerCase();
                    return (m === 'on' || m === 'auto' || m === 'off') ? m : 'off';
                },
            },
        });
        await api.setFilmAudioEnhanceMode('on', {
            fromUser: false,
            persist: false,
            preferredBackend: 'mini-bs-roformer-v2',
        });
        assert.strictEqual(select.value, 'demucs');
        assert.strictEqual(modeSelect.value, 'off');
    });

    it('setFilmAudioEnhanceMode paints auto on chip before separator probe resolves', async () => {
        let resolveProbe;
        const probePromise = new Promise((resolve) => { resolveProbe = resolve; });
        const modeSelect = { value: 'off' };
        const chipLabel = { textContent: '' };
        const menuItemAuto = {
            dataset: { filmAudioMode: 'auto' },
            classList: {
                _active: false,
                toggle(name, on) { if (name === 'active') this._active = !!on; },
            },
            setAttribute() {},
        };
        const menuItemOff = {
            dataset: { filmAudioMode: 'off' },
            classList: {
                _active: true,
                toggle(name, on) { if (name === 'active') this._active = !!on; },
            },
            setAttribute() {},
        };
        const menu = {
            querySelectorAll() { return [menuItemOff, menuItemAuto]; },
        };
        const api = createFilmAudioChipUi({
            els: {
                filmAudioEnhanceModeSelect: modeSelect,
                filmAudioEnhanceChipLabel: chipLabel,
                filmAudioEnhanceMenu: menu,
                filmSeparatorBackendSelect: {
                    value: 'demucs',
                    options: [{ value: 'demucs' }],
                    disabled: false,
                },
            },
            getAdvancedEntitled: () => true,
            getSavedOptionsSnapshot: () => ({ filmAudioEnhanceMode: 'off' }),
            probeSeparatorStatus: () => probePromise,
            policyApi: {
                isSeparatorBackendReadyFromProbe: () => true,
                findReadySeparatorBackend: () => '',
                normalizeMode: (v) => {
                    const m = String(v || '').trim().toLowerCase();
                    return (m === 'on' || m === 'auto' || m === 'off') ? m : 'off';
                },
            },
            settingsNormApi: {
                normalizeFilmAudioEnhanceMode: (v) => {
                    const m = String(v || '').trim().toLowerCase();
                    return (m === 'on' || m === 'auto' || m === 'off') ? m : 'off';
                },
            },
        });

        const pending = api.setFilmAudioEnhanceMode('auto', { fromUser: true, persist: false });
        // Must reflect selection before the engine probe finishes.
        assert.strictEqual(modeSelect.value, 'auto');
        assert.strictEqual(chipLabel.textContent, '自动');
        assert.strictEqual(menuItemAuto.classList._active, true);
        assert.strictEqual(menuItemOff.classList._active, false);

        resolveProbe({
            ok: true,
            backends: { demucs: { ok: true, status: 'ready', installed: true } },
        });
        const committed = await pending;
        assert.strictEqual(committed, 'auto');
        assert.strictEqual(modeSelect.value, 'auto');
    });

    it('setFilmAudioEnhanceMode restores previous mode when user gate fails', async () => {
        const modeSelect = { value: 'off' };
        let openedModels = 0;
        const api = createFilmAudioChipUi({
            els: {
                filmAudioEnhanceModeSelect: modeSelect,
                filmSeparatorBackendSelect: {
                    value: 'demucs',
                    options: [{ value: 'demucs' }],
                    disabled: false,
                },
            },
            getAdvancedEntitled: () => true,
            getSavedOptionsSnapshot: () => ({ filmAudioEnhanceMode: 'off' }),
            probeSeparatorStatus: async () => ({
                ok: true,
                backends: { demucs: { ok: false, status: 'missing', installed: false } },
            }),
            policyApi: {
                isSeparatorBackendReadyFromProbe: () => false,
                findReadySeparatorBackend: () => '',
                normalizeMode: (v) => {
                    const m = String(v || '').trim().toLowerCase();
                    return (m === 'on' || m === 'auto' || m === 'off') ? m : 'off';
                },
            },
            settingsNormApi: {
                normalizeFilmAudioEnhanceMode: (v) => {
                    const m = String(v || '').trim().toLowerCase();
                    return (m === 'on' || m === 'auto' || m === 'off') ? m : 'off';
                },
            },
            showToast: () => {},
            openAppSettings: () => { openedModels += 1; },
        });

        await api.setFilmAudioEnhanceMode('off', { fromUser: false, persist: false, skipGate: true });
        // Settings <select> already holds next value when change fires.
        modeSelect.value = 'auto';
        const result = await api.setFilmAudioEnhanceMode('auto', { fromUser: true, persist: false });
        assert.strictEqual(result, 'off');
        assert.strictEqual(modeSelect.value, 'off');
        assert.strictEqual(openedModels, 1);
    });

    it('settings path uses dialog and does not open models library', async () => {
        const modeSelect = { value: 'off' };
        let openedModels = 0;
        let confirmCalls = 0;
        const api = createFilmAudioChipUi({
            els: {
                filmAudioEnhanceModeSelect: modeSelect,
                filmSeparatorBackendSelect: {
                    value: 'mel-band-roformer',
                    options: [
                        { value: 'demucs' },
                        { value: 'mel-band-roformer' },
                    ],
                    disabled: false,
                },
            },
            getAdvancedEntitled: () => true,
            getSavedOptionsSnapshot: () => ({ filmAudioEnhanceMode: 'off' }),
            probeSeparatorStatus: async () => ({
                ok: true,
                backends: {
                    demucs: { ok: false, status: 'missing', installed: false },
                    'mel-band-roformer': { ok: false, status: 'missing', installed: false },
                },
            }),
            policyApi: {
                isSeparatorBackendReadyFromProbe: () => false,
                findReadySeparatorBackend: () => '',
                normalizeMode: (v) => {
                    const m = String(v || '').trim().toLowerCase();
                    return (m === 'on' || m === 'auto' || m === 'off') ? m : 'off';
                },
            },
            settingsNormApi: {
                normalizeFilmAudioEnhanceMode: (v) => {
                    const m = String(v || '').trim().toLowerCase();
                    return (m === 'on' || m === 'auto' || m === 'off') ? m : 'off';
                },
            },
            showToast: () => {},
            openAppSettings: () => { openedModels += 1; },
            appConfirm: async () => { confirmCalls += 1; return true; },
        });

        await api.setFilmAudioEnhanceMode('off', { fromUser: false, persist: false, skipGate: true });
        modeSelect.value = 'on';
        const result = await api.setFilmAudioEnhanceMode('on', {
            fromUser: true,
            persist: false,
            openModelsOnMissing: false,
        });
        assert.strictEqual(result, 'off');
        assert.strictEqual(modeSelect.value, 'off');
        assert.strictEqual(openedModels, 0);
        assert.strictEqual(confirmCalls, 1);
    });

    it('warnIfSelectedSeparatorMissing confirms without opening models', async () => {
        let openedModels = 0;
        let confirmCalls = 0;
        const api = createFilmAudioChipUi({
            els: {
                filmSeparatorBackendSelect: {
                    value: 'mel-band-roformer',
                    options: [{ value: 'mel-band-roformer' }],
                },
            },
            getSavedOptionsSnapshot: () => ({ filmSeparatorBackend: 'mel-band-roformer' }),
            probeSeparatorStatus: async () => ({
                ok: true,
                backends: {
                    'mel-band-roformer': { ok: false, status: 'missing', installed: false },
                },
            }),
            policyApi: {
                isSeparatorBackendReadyFromProbe: () => false,
                findReadySeparatorBackend: () => '',
            },
            openAppSettings: () => { openedModels += 1; },
            appConfirm: async () => { confirmCalls += 1; return true; },
        });
        const ok = await api.warnIfSelectedSeparatorMissing('mel-band-roformer');
        assert.strictEqual(ok, false);
        assert.strictEqual(openedModels, 0);
        assert.strictEqual(confirmCalls, 1);
    });
});
