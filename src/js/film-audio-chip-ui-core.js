/**
 * Toolbar「人声分离」chip + settings select sync + Pro / model gates.
 */
(function (global, factory) {
    const api = factory(global);
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubFilmAudioChipUi = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function filmAudioChipUiFactory(global) {
    const MODE_LABELS = Object.freeze({
        off: '关闭',
        on: '开启',
        auto: '自动',
    });

    function createFilmAudioChipUi(deps) {
        const d = deps || {};
        const els = d.els || {};
        const settingsNormApi = d.settingsNormApi
            || (global && global.TransubSettingsOptionsNormalize)
            || {};
        const policyApi = d.policyApi
            || (global && global.TransubFilmAudioAutoPolicy)
            || {};
        const presetGateApi = d.presetGateApi
            || (global && global.TransubPresetFilmAudioGate)
            || {};
        const modelsUiApi = d.modelsUiApi
            || (global && global.TransubEngineModelsUi)
            || {};
        const audioMutexApi = d.audioMutexApi
            || (global && global.TransubAudioOptionMutex)
            || {};

        const getAdvancedEntitled = d.getAdvancedEntitled || (() => false);
        const getSavedOptionsSnapshot = d.getSavedOptionsSnapshot || (() => null);
        const promptProUnlockRequired = d.promptProUnlockRequired || (() => {});
        const persistFormOptionsQuiet = d.persistFormOptionsQuiet || (async () => {});
        const updateParamsSummary = d.updateParamsSummary || (() => {});
        const openAppSettings = d.openAppSettings || (() => {});
        const showToast = d.showToast || d.appendLog || (() => {});
        const appConfirm = d.appConfirm || (async (opts) => {
            const msg = typeof opts === 'string'
                ? opts
                : String(opts?.message || opts?.title || '');
            if (typeof global !== 'undefined' && typeof global.confirm === 'function' && msg) {
                global.confirm(msg);
            }
            return true;
        });
        const uiTf = d.uiTf || ((s) => s);
        const renderList = d.renderList || (() => {});
        const getFilmAudioEnhanceMenuOpen = d.getFilmAudioEnhanceMenuOpen || (() => false);
        const setFilmAudioEnhanceMenuOpenState = d.setFilmAudioEnhanceMenuOpenState || (() => {});
        const setParamsMoreMenuOpen = d.setParamsMoreMenuOpen || (() => {});
        const setPostTaskMenuOpen = d.setPostTaskMenuOpen || (() => {});
        const setAddMenuOpen = d.setAddMenuOpen || (() => {});
        const setModelsMenuOpen = d.setModelsMenuOpen || (() => {});
        const setTranslateMenuOpen = d.setTranslateMenuOpen || (() => {});
        const setBilingualMenuOpen = d.setBilingualMenuOpen || (() => {});
        const setTranslateStyleMenuOpen = d.setTranslateStyleMenuOpen || (() => {});
        const probeSeparatorStatus = d.probeSeparatorStatus || (async () => null);
        const isDemucsRuntimeUsable = d.isDemucsRuntimeUsable
            || ((probe) => !!modelsUiApi.isDemucsRuntimeUsable?.(probe));

        /** Last mode that finished apply (success or intentional off). Used to restore after failed gates. */
        let lastCommittedMode = null;
        /** Bumps on every setFilmAudioEnhanceMode so a slow probe cannot overwrite a newer pick. */
        let modeApplySeq = 0;

        function normalizeMode(value, ctx) {
            if (settingsNormApi.normalizeFilmAudioEnhanceMode) {
                return settingsNormApi.normalizeFilmAudioEnhanceMode(value, ctx);
            }
            if (policyApi.normalizeMode) return policyApi.normalizeMode(value, ctx);
            const m = String(value || '').trim().toLowerCase();
            if (m === 'on' || m === 'auto' || m === 'off') return m;
            return ctx?.filmAudioEnhance ? 'on' : 'off';
        }

        function modeLabel(mode) {
            return MODE_LABELS[mode] || MODE_LABELS.off;
        }

        function getFilmAudioEnhanceMode() {
            if (els.filmAudioEnhanceModeSelect?.value) {
                return normalizeMode(els.filmAudioEnhanceModeSelect.value);
            }
            const snap = getSavedOptionsSnapshot();
            return normalizeMode(snap?.filmAudioEnhanceMode, {
                filmAudioEnhance: snap?.filmAudioEnhance,
            });
        }

        function applyMutexForMode(mode) {
            const allows = mode === 'on' || mode === 'auto';
            if (allows && audioMutexApi.applyFilmEnhanceOn) {
                const n = audioMutexApi.applyFilmEnhanceOn({
                    filmAudioEnhance: true,
                    filmVadPreset: !!els.filmVadPresetCheck?.checked,
                    vadSensitive: !!els.vadSensitiveCheck?.checked,
                    audioLightDenoise: !!els.audioLightDenoiseCheck?.checked,
                });
                if (els.filmVadPresetCheck) els.filmVadPresetCheck.checked = !!n.filmVadPreset;
                if (els.vadSensitiveCheck) els.vadSensitiveCheck.checked = !!n.vadSensitive;
                if (els.quickVadSensitiveCheck) {
                    els.quickVadSensitiveCheck.checked = !!n.vadSensitive;
                }
                if (els.audioLightDenoiseCheck) {
                    els.audioLightDenoiseCheck.checked = !!n.audioLightDenoise;
                }
            } else if (mode === 'off' && els.enhanceForVadOnlyCheck) {
                // keep enhanceForVadOnly value but disable control below
            }
            if (els.enhanceForVadOnlyCheck) {
                if (mode === 'off') els.enhanceForVadOnlyCheck.checked = false;
                els.enhanceForVadOnlyCheck.disabled = !allows;
            }
            const sepSelect = liveSeparatorSelect();
            if (sepSelect) sepSelect.disabled = !allows;
            const sepWrap = (typeof document !== 'undefined'
                ? document.getElementById('filmSeparatorBackendWrap')
                : null) || els.filmSeparatorBackendWrap;
            if (sepWrap) {
                if (els.filmSeparatorBackendWrap !== sepWrap) els.filmSeparatorBackendWrap = sepWrap;
                sepWrap.classList.toggle('opacity-50', !allows);
            }
            if (els.enhanceForVadOnlyWrap) {
                els.enhanceForVadOnlyWrap.classList.toggle('opacity-50', !allows);
            }
        }

        function syncFilmAudioEnhanceChipUi() {
            const mode = getFilmAudioEnhanceMode();
            const label = modeLabel(mode);
            if (els.filmAudioEnhanceChipLabel) {
                els.filmAudioEnhanceChipLabel.textContent = label;
            }
            if (els.filmAudioEnhanceChipBtn) {
                els.filmAudioEnhanceChipBtn.title = uiTf('人声分离 · {label}', { label });
            }
            els.filmAudioEnhanceMenu?.querySelectorAll('[data-film-audio-mode]').forEach((item) => {
                const active = item.dataset.filmAudioMode === mode;
                item.classList.toggle('active', active);
                item.setAttribute('aria-checked', active ? 'true' : 'false');
            });
            if (els.filmAudioEnhanceModeSelect && els.filmAudioEnhanceModeSelect.value !== mode) {
                els.filmAudioEnhanceModeSelect.value = mode;
            }
        }

        function setFilmAudioEnhanceMenuOpen(open) {
            setFilmAudioEnhanceMenuOpenState(!!open);
            els.filmAudioEnhanceMenu?.classList.toggle('hidden', !open);
            els.filmAudioEnhanceChipBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
            if (open) {
                syncFilmAudioEnhanceChipUi();
                setParamsMoreMenuOpen(false);
                setPostTaskMenuOpen(false);
                setAddMenuOpen(false);
                setModelsMenuOpen(false);
                setTranslateMenuOpen(false);
                setBilingualMenuOpen(false);
                setTranslateStyleMenuOpen(false);
            }
        }

        function liveSeparatorSelect() {
            const live = typeof document !== 'undefined'
                ? document.getElementById('filmSeparatorBackendSelect')
                : null;
            if (live && els.filmSeparatorBackendSelect !== live) {
                els.filmSeparatorBackendSelect = live;
            }
            return els.filmSeparatorBackendSelect || live || null;
        }

        function syncSeparatorBackendSelect(nextBackend) {
            const id = String(nextBackend || '').trim();
            const select = liveSeparatorSelect();
            if (!id || !select) return;
            let value = id;
            if (![...select.options].some((o) => o.value === value)) {
                value = '';
            }
            if (!value || select.value === value) return;
            select.value = value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        }

        /**
         * @param {{ allowFallback?: boolean, preferredBackend?: string }} [opts]
         * @returns {Promise<{ ready: boolean, backend: string, probe: object|null, error?: string }>}
         */
        async function resolveSeparatorReady(opts = {}) {
            const allowFallback = opts.allowFallback !== false;
            const preferred = String(opts.preferredBackend || '').trim();
            const select = liveSeparatorSelect();
            // Prefer an explicit / already-applied value over the HTML default on a fresh select.
            const backend = String(
                preferred
                || select?.value
                || getSavedOptionsSnapshot()?.filmSeparatorBackend
                || 'demucs',
            ).trim() || 'demucs';
            let probe = null;
            try {
                // Always fetch full probe (backends map) so we can fall back across separators.
                probe = await probeSeparatorStatus('');
            } catch (_) {
                probe = null;
            }
            if (!probe || probe.ok === false) {
                return {
                    ready: false,
                    backend,
                    probe,
                    error: String(probe?.error || '引擎未就绪，无法确认人声分离模型'),
                };
            }
            const gateDeps = {
                isDemucsReadyFromProbe: presetGateApi.isDemucsReadyFromProbe,
                isDemucsRuntimeUsable,
            };
            let ready = false;
            if (policyApi.isSeparatorBackendReadyFromProbe) {
                ready = !!policyApi.isSeparatorBackendReadyFromProbe(probe, backend, gateDeps);
            } else if (presetGateApi.isDemucsReadyFromProbe) {
                ready = !!presetGateApi.isDemucsReadyFromProbe(probe, { isDemucsRuntimeUsable });
            } else {
                ready = !!isDemucsRuntimeUsable(probe);
            }
            if (ready) return { ready: true, backend, probe };

            // User turning on enhance: if Demucs is selected but Mel/Mini is installed,
            // auto-pick a ready separator. Never do this on settings load/apply — that
            // races the HTML default (demucs) and wipes the persisted filmSeparatorBackend.
            if (!allowFallback) {
                return {
                    ready: false,
                    backend,
                    probe,
                    error: '请先在模型库下载当前人声分离器（Demucs / Mel-Band）',
                };
            }
            const fallback = policyApi.findReadySeparatorBackend
                ? policyApi.findReadySeparatorBackend(probe, backend)
                : '';
            if (fallback) {
                syncSeparatorBackendSelect(fallback);
                return { ready: true, backend: fallback, probe };
            }
            return {
                ready: false,
                backend,
                probe,
                error: '请先在模型库下载当前人声分离器（Demucs / Mel-Band）',
            };
        }

        function applyModeToUi(mode) {
            if (els.filmAudioEnhanceModeSelect) {
                els.filmAudioEnhanceModeSelect.value = mode;
            }
            applyMutexForMode(mode);
            syncFilmAudioEnhanceChipUi();
        }

        async function setFilmAudioEnhanceMode(nextMode, {
            fromUser = false,
            persist = true,
            skipGate = false,
            preferredBackend = '',
            /** Main-page chip: jump to models library. Settings: dialog only (stay on Pro tab). */
            openModelsOnMissing = true,
        } = {}) {
            const seq = ++modeApplySeq;
            let mode = normalizeMode(nextMode, {
                filmAudioEnhance: getSavedOptionsSnapshot()?.filmAudioEnhance,
            });
            // Prefer last committed value: settings <select> already holds nextMode on change,
            // so reading the live control would wrongly treat the new pick as "previous".
            const previousMode = lastCommittedMode != null
                ? lastCommittedMode
                : getFilmAudioEnhanceMode();

            if (!skipGate && (mode === 'on' || mode === 'auto') && !getAdvancedEntitled()) {
                if (fromUser) {
                    void promptProUnlockRequired({ featureLabel: '人声分离' });
                }
                mode = 'off';
                applyModeToUi(mode);
                lastCommittedMode = mode;
                if (persist && fromUser) {
                    await persistFormOptionsQuiet();
                    updateParamsSummary();
                }
                try { renderList(); } catch (_) { /* ignore */ }
                return mode;
            }

            // Paint chip / select immediately — engine separator probe can take seconds.
            applyModeToUi(mode);

            if (!skipGate && (mode === 'on' || mode === 'auto')) {
                const readiness = await resolveSeparatorReady({
                    // Only auto-swap separator when the user explicitly enables enhance.
                    allowFallback: !!fromUser,
                    preferredBackend,
                });
                if (seq !== modeApplySeq) {
                    return getFilmAudioEnhanceMode();
                }
                const ready = !!(readiness && readiness.ready);
                if (!ready) {
                    if (fromUser) {
                        const detail = String(readiness?.error || '').trim();
                        const msg = uiTf(detail || '请先在模型库下载人声分离模型后再开启');
                        if (openModelsOnMissing) {
                            showToast(msg, 'warn');
                            try {
                                openAppSettings('models', {
                                    openLibrary: true,
                                    libraryFilter: 'separate',
                                });
                            } catch (_) {
                                openAppSettings('models', { openLibrary: true });
                            }
                        } else {
                            try {
                                await appConfirm({
                                    title: uiTf('人声分离器未安装'),
                                    message: uiTf(
                                        '当前选择的人声分离器尚未安装。请到主界面「模型管理」下载安装后再开启。',
                                    ),
                                    primaryLabel: uiTf('知道了'),
                                    hideSecondary: true,
                                });
                            } catch (_) {
                                showToast(msg, 'warn');
                            }
                        }
                        // Keep previous mode (do not commit nextMode).
                        mode = previousMode;
                        applyModeToUi(mode);
                        try { renderList(); } catch (_) { /* ignore */ }
                        return mode;
                    }
                    // Load / programmatic: do not leave on/auto when model missing.
                    mode = 'off';
                    applyModeToUi(mode);
                    lastCommittedMode = mode;
                    try { renderList(); } catch (_) { /* ignore */ }
                    return mode;
                }
            }

            if (seq !== modeApplySeq) {
                return getFilmAudioEnhanceMode();
            }

            // Re-sync after possible separator fallback swap during probe.
            applyModeToUi(mode);
            lastCommittedMode = mode;
            if (persist && fromUser) {
                await persistFormOptionsQuiet();
                updateParamsSummary();
            }
            // Refresh task cards so the vocal-sep icon beside filenames tracks mode=on/off.
            try { renderList(); } catch (_) { /* ignore */ }
            return mode;
        }

        /**
         * Settings-only: if the chosen separator is not installed, remind via dialog
         * (never navigate to 模型管理). Main-page chip does not use this path.
         * @param {string} [preferredBackend]
         * @returns {Promise<boolean>} true when ready
         */
        async function warnIfSelectedSeparatorMissing(preferredBackend = '') {
            const readiness = await resolveSeparatorReady({
                allowFallback: false,
                preferredBackend,
            });
            if (readiness?.ready) return true;
            const detail = String(readiness?.error || '').trim();
            try {
                await appConfirm({
                    title: uiTf('人声分离器未安装'),
                    message: uiTf(
                        detail
                        || '当前选择的人声分离器尚未安装。请到主界面「模型管理」下载安装后再使用。',
                    ),
                    primaryLabel: uiTf('知道了'),
                    hideSecondary: true,
                });
            } catch (_) {
                showToast(
                    uiTf(detail || '请先在模型库下载人声分离模型'),
                    'warn',
                );
            }
            return false;
        }

        return {
            MODE_LABELS,
            normalizeMode,
            modeLabel,
            getFilmAudioEnhanceMode,
            setFilmAudioEnhanceMode,
            syncFilmAudioEnhanceChipUi,
            setFilmAudioEnhanceMenuOpen,
            getFilmAudioEnhanceMenuOpen,
            resolveSeparatorReady,
            warnIfSelectedSeparatorMissing,
        };
    }

    return { createFilmAudioChipUi };
}));
