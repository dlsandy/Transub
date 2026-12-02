/**
 * Settings form apply / read: options → DOM and DOM → saved options object.
 * Shell injects DOM/state helpers via createSettingsFormApply(deps).
 */
(function (global, factory) {
    const api = factory(global);
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubSettingsFormApply = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function settingsFormApplyFactory(global) {
    /**
     * @param {object} deps shell adapters
     */
    function createSettingsFormApply(deps) {
        const d = deps || {};
        const els = d.els || {};
        const settingsNormApi = d.settingsNormApi || {};
        const savedOptionsApi = d.savedOptionsApi || settingsNormApi || {};
        const translateStyleApi = d.translateStyleApi || {};
        const externalImportApi = d.externalImportApi || {};
        const DEFAULT_AUDIO_SUFFIXES = d.DEFAULT_AUDIO_SUFFIXES || '';

        const stashTwaiLegacyFromOptions = d.stashTwaiLegacyFromOptions || (() => {});
        const ensureEngineInstallPathFilled = d.ensureEngineInstallPathFilled || (async () => {});
        const syncProxySettingsUi = d.syncProxySettingsUi || (() => {});
        const syncTransubStationSettingsUi = d.syncTransubStationSettingsUi || (() => {});
        const ensureSelectValue = d.ensureSelectValue || (() => {});
        const isLlmInferencePickModelId = d.isLlmInferencePickModelId || (() => false);
        const syncEngineBackendUi = d.syncEngineBackendUi || (() => {});
        const applyDualLineOrderToForm = d.applyDualLineOrderToForm || (() => {});
        const updateTranslateStyleUi = d.updateTranslateStyleUi || (() => {});
        const applySubFormatsToForm = d.applySubFormatsToForm || (() => {});
        const toQuickTargetLang = d.toQuickTargetLang || ((v) => v);
        const mtRouteApi = d.mtRouteApi || (() => ({}));
        const getTranslateModeUi = d.getTranslateModeUi || (() => null);
        const readSubtitleTargetLangFromForm = d.readSubtitleTargetLangFromForm || (() => '');
        const applyBurnSettingsToForm = d.applyBurnSettingsToForm || (() => {});
        const syncLogLevelHint = d.syncLogLevelHint || (() => {});
        const syncExpertExtraChipsUi = d.syncExpertExtraChipsUi || (() => {});
        const getAutoScanApi = d.getAutoScanApi || (() => ({}));
        const refreshAutoScanFoldersListUi = d.refreshAutoScanFoldersListUi || (() => {});
        const refreshSubtitleEditorPathHint = d.refreshSubtitleEditorPathHint || (async () => {});
        const setPostBatchQcFixMode = d.setPostBatchQcFixMode || (() => {});
        const setFilmAudioEnhanceMode = d.setFilmAudioEnhanceMode || (() => {});
        const applyActivePresetIdToSelect = d.applyActivePresetIdToSelect || (() => {});
        const syncQuickExtrasBar = d.syncQuickExtrasBar || (() => {});
        const normalizeViewingCleanMode = d.normalizeViewingCleanMode
            || ((value, fallback = 'clear') => {
                const v = String(value || '').trim().toLowerCase();
                if (v === 'off' || v === 'light' || v === 'clear') return v;
                return fallback;
            });
        const refreshPostBatchTextPresetSelect = d.refreshPostBatchTextPresetSelect || (async () => {});
        const syncDeviceOptionsForMode = d.syncDeviceOptionsForMode || (() => {});
        const syncBatchSizeUi = d.syncBatchSizeUi || (() => {});
        const syncExpertCustomHints = d.syncExpertCustomHints || (() => {});
        const syncTranslateModeFromOptions = d.syncTranslateModeFromOptions || (() => {});
        const applyMtTargetCapabilityToForm = d.applyMtTargetCapabilityToForm || (() => {});
        const syncChineseSubtitleVariantUi = d.syncChineseSubtitleVariantUi || (() => {});
        const refreshModelSelects = d.refreshModelSelects || (async () => {});
        const syncParamsModeChipUi = d.syncParamsModeChipUi || (() => {});
        const updateParamsSummary = d.updateParamsSummary || (() => {});
        const updateAsrWindowTip = d.updateAsrWindowTip || (() => {});
        const updateQwenAsrBatchHint = d.updateQwenAsrBatchHint || (async () => {});

        function syncOutputTrackNamingUi() {
            const writeTarget = els.outputWriteTargetCheck
                ? !!els.outputWriteTargetCheck.checked
                : true;
            const writeSource = els.outputWriteSourceCheck
                ? !!els.outputWriteSourceCheck.checked
                : false;
            if (!writeTarget && !writeSource && els.outputWriteTargetCheck) {
                els.outputWriteTargetCheck.checked = true;
            }
            const allowNaming = els.outputWriteTargetCheck
                ? !!els.outputWriteTargetCheck.checked
                : true;
            if (els.targetSubtitleNamingSelect) {
                els.targetSubtitleNamingSelect.disabled = !allowNaming;
            }
            els.targetSubtitleNamingWrap?.classList.toggle('opacity-50', !allowNaming);
            els.targetSubtitleNamingWrap?.classList.toggle('pointer-events-none', !allowNaming);
        }

        function syncAsrSecondOpinionModelUi() {
            const mode = String(els.asrSecondOpinionSelect?.value || 'auto').trim().toLowerCase();
            const enabled = mode === 'auto' || mode === 'on';
            if (els.asrSecondOpinionModelSelect) {
                els.asrSecondOpinionModelSelect.disabled = !enabled;
            }
            els.asrSecondOpinionModelWrap?.classList.toggle('opacity-50', !enabled);
            els.asrSecondOpinionModelWrap?.classList.toggle('pointer-events-none', !enabled);
        }

        const readTaskFromForm = d.readTaskFromForm || (() => 'translate');
        const readTranslateModeFromForm = d.readTranslateModeFromForm || (() => 'engine');
        const readEngineBackendFromForm = d.readEngineBackendFromForm || (() => 'transub');
        const engineInstallPathForSave = d.engineInstallPathForSave || (() => '');
        const readLlmMtModelFromForm = d.readLlmMtModelFromForm || (() => '');
        const readDualLineOrderFromForm = d.readDualLineOrderFromForm || (() => 'target-first');
        const readSubFormatsFromForm = d.readSubFormatsFromForm || (() => []);
        const readModelPathFromForm = d.readModelPathFromForm || (() => '');
        const normalizeChineseSubtitleVariant = d.normalizeChineseSubtitleVariant || ((v) => v);
        const readTwaiLegacyOptions = d.readTwaiLegacyOptions || (() => ({}));
        const getActiveParamsPresetId = d.getActiveParamsPresetId || (() => '');
        const getActiveComboPlanId = d.getActiveComboPlanId || (() => '');
        const setActiveComboPlanId = d.setActiveComboPlanId || (() => {});
        const syncComboPlanChipFromOptions = d.syncComboPlanChipFromOptions || (() => {});
        const getPostBatchQcFixMode = d.getPostBatchQcFixMode || (() => 'smart');
        const resolveOutputDirFromForm = d.resolveOutputDirFromForm || (() => '');

        const getAdvancedEntitled = typeof d.getAdvancedEntitled === 'function'
            ? d.getAdvancedEntitled
            : () => !!d.advancedEntitled;
        const getSavedOptionsSnapshot = d.getSavedOptionsSnapshot || (() => null);
        const getMtUseFormState = d.getMtUseFormState
            || d.getMtUseForm
            || (() => false);
        const setMtUseFormState = d.setMtUseFormState
            || d.setMtUseForm
            || (() => {});
        const getAutoScanFoldersDraft = d.getAutoScanFoldersDraft || (() => []);
        const setAutoScanFoldersDraft = d.setAutoScanFoldersDraft || (() => {});
        let wizardContentTypesDraft = [];
        let wizardTargetLangsDraft = ['zh-Hans'];
        const getWizardContentTypesDraft = d.getWizardContentTypesDraft
            || (() => wizardContentTypesDraft.slice());
        const setWizardContentTypesDraft = d.setWizardContentTypesDraft
            || ((v) => {
                wizardContentTypesDraft = Array.isArray(v) ? v.slice() : [];
            });
        const getWizardTargetLangsDraft = d.getWizardTargetLangsDraft
            || (() => wizardTargetLangsDraft.slice());
        const setWizardTargetLangsDraft = d.setWizardTargetLangsDraft
            || ((v) => {
                wizardTargetLangsDraft = Array.isArray(v) && v.length ? v.slice() : ['zh-Hans'];
            });
        const setInsertSoftwareCreditIsDefault = d.setInsertSoftwareCreditIsDefault || (() => {});

        function readTwaiLegacyOptionsFromSnapshot() {
            return readTwaiLegacyOptions();
        }

        async function applyOptionsToForm(options = {}, { applyUiMode = true } = {}) {
            void applyUiMode;
            stashTwaiLegacyFromOptions(options);
            if (els.engineBackendSelect) {
                els.engineBackendSelect.value = options.engineBackend === 'twai' ? 'twai' : 'transub';
            }
            if (els.engineInstallPathInput && options.engineInstallPath != null) {
                els.engineInstallPathInput.value = options.engineInstallPath;
            }
            // Await bundled-path refill before any renderList (e.g. setAutoSenseEnabled),
            // otherwise empty-state env hint sticks after the banner is later hidden.
            await ensureEngineInstallPathFilled();
            if (els.engineUrlInput && options.engineUrl != null) {
                els.engineUrlInput.value = options.engineUrl;
            }
            if (els.engineHfEndpointInput && options.engineHfEndpoint != null) {
                els.engineHfEndpointInput.value = options.engineHfEndpoint;
            }
            if (els.engineHfTokenInput && options.engineHfToken != null) {
                els.engineHfTokenInput.value = options.engineHfToken;
            }
            if (els.proxyEnabledCheck) {
                els.proxyEnabledCheck.checked = !!options.proxyEnabled;
            }
            if (els.proxyUrlInput) {
                els.proxyUrlInput.value = options.proxyUrl != null ? options.proxyUrl : '';
            }
            if (els.proxyBypassInput) {
                els.proxyBypassInput.value = options.proxyBypass != null && String(options.proxyBypass).trim()
                    ? options.proxyBypass
                    : 'localhost,127.0.0.1,::1,<local>';
            }
            {
                const stationEnabledEl = (typeof document !== 'undefined'
                    ? document.getElementById('transubStationEnabledCheck')
                    : null)
                    || els.transubStationEnabledCheck;
                const stationUrlEl = (typeof document !== 'undefined'
                    ? document.getElementById('transubStationUrlInput')
                    : null)
                    || els.transubStationUrlInput;
                const stationModelEl = (typeof document !== 'undefined'
                    ? document.getElementById('transubStationModelInput')
                    : null)
                    || els.transubStationModelInput;
                if (stationEnabledEl) {
                    els.transubStationEnabledCheck = stationEnabledEl;
                    stationEnabledEl.checked = !!options.transubStationEnabled;
                }
                if (stationUrlEl) {
                    els.transubStationUrlInput = stationUrlEl;
                    stationUrlEl.value = options.transubStationUrl != null
                        && String(options.transubStationUrl).trim()
                        ? String(options.transubStationUrl).trim()
                        : 'http://127.0.0.1:8787';
                }
                if (stationModelEl) {
                    els.transubStationModelInput = stationModelEl;
                    stationModelEl.value = String(options.transubStationModel || '').trim();
                }
            }
            syncTransubStationSettingsUi();
            if (els.githubMirrorsInput) {
                const list = Array.isArray(options.githubMirrorUrls)
                    ? options.githubMirrorUrls
                    : (options.githubMirrorUrls != null
                        ? String(options.githubMirrorUrls).split(/\r?\n/)
                        : ['https://g.blfrp.cn/', 'https://gh-proxy.com/', 'https://gh.nxnow.top/', 'https://ghproxy.net/']);
                els.githubMirrorsInput.value = list
                    .map((u) => String(u || '').trim())
                    .filter(Boolean)
                    .join('\n');
            }
            syncProxySettingsUi();
            if (els.engineProfileSelect && options.engineProfile) {
                els.engineProfileSelect.value = options.engineProfile;
            }
            if (els.engineAsrModelSelect && options.engineAsrModel) {
                ensureSelectValue(els.engineAsrModelSelect, options.engineAsrModel, {
                    label: `${options.engineAsrModel}`,
                });
            }
            {
                const activeMt = options.engineMtModel != null ? String(options.engineMtModel || '') : '';
                const activeIsLlm = isLlmInferencePickModelId(activeMt)
                    && !/^opus[-_]?mt/i.test(activeMt);
                const llmMt = options.engineLlmMtModel != null
                    ? String(options.engineLlmMtModel || '')
                    : (activeIsLlm ? activeMt : '');
                if (els.engineMtModelSelect) els.engineMtModelSelect.value = '';
                ensureSelectValue(els.engineLlmMtModelSelect, llmMt, {
                    label: llmMt ? `${llmMt}` : '',
                    allowEmpty: true,
                });
            }
            if (els.engineVadModelSelect && options.engineVadModel) {
                ensureSelectValue(els.engineVadModelSelect, options.engineVadModel, {
                    label: `${options.engineVadModel}`,
                });
            }
            if (els.engineAutoStartCheck) {
                els.engineAutoStartCheck.checked = options.engineAutoStart !== false;
            }
            syncEngineBackendUi();
            if (els.installPathInput && options.installPath) {
                els.installPathInput.value = options.installPath;
            }
            if (els.deviceSelect && options.device) {
                els.deviceSelect.value = options.device;
            }
            {
                const liveTask = (typeof document !== 'undefined'
                    ? document.getElementById('taskSelect')
                    : null)
                    || els.taskSelect
                    || null;
                if (liveTask) {
                    els.taskSelect = liveTask;
                    const task = options.task === 'transcribe' || options.task === 'dual'
                        ? options.task
                        : 'translate';
                    liveTask.value = task;
                }
            }
            if (els.overwriteCheck) {
                els.overwriteCheck.checked = !!options.overwrite;
            }
            if (els.outputWriteTargetCheck) {
                els.outputWriteTargetCheck.checked = options.outputWriteTarget !== false;
            }
            if (els.outputWriteSourceCheck) {
                els.outputWriteSourceCheck.checked = options.outputWriteSource === true;
            }
            if (els.targetSubtitleNamingSelect) {
                const naming = String(options.targetSubtitleNaming || 'media').trim().toLowerCase();
                els.targetSubtitleNamingSelect.value = naming === 'lang' ? 'lang' : 'media';
            }
            syncOutputTrackNamingUi();
            if (els.mergeBilingualCheck) {
                els.mergeBilingualCheck.checked = !!options.mergeBilingualSubtitles;
            }
            if (els.insertSoftwareCreditCheck) {
                els.insertSoftwareCreditCheck.checked = options.insertSoftwareCredit !== false;
            }
            setInsertSoftwareCreditIsDefault(!!options.insertSoftwareCreditIsDefault);
            applyDualLineOrderToForm(options.dualLineOrder || 'target-first');
            if (els.smartTranslateCheck) {
                els.smartTranslateCheck.checked = !!options.smartTranslate;
            }
            if (els.smartTranslateFaithfulCheck) {
                const task = options.task === 'transcribe' || options.task === 'dual'
                    ? options.task
                    : 'translate';
                els.smartTranslateFaithfulCheck.checked = (task === 'translate' || task === 'dual')
                    && !!options.smartTranslateFaithfulTone;
            }
            if (els.translateStyleEnabledCheck) {
                const enabledNorm = translateStyleApi.normalizeTranslateStyleEnabled;
                const enabled = typeof enabledNorm === 'function'
                    ? !!enabledNorm(options.translateStyleEnabled)
                    : !!(options.translateStyleEnabled === true
                        || options.translateStyleEnabled === 1
                        || options.translateStyleEnabled === '1'
                        || options.translateStyleEnabled === 'true'
                        || options.translateStyleEnabled === 'on');
                if (typeof d.setTranslateStyleEnabledState === 'function') {
                    d.setTranslateStyleEnabledState(enabled, { syncDom: true, fromRemote: true });
                } else {
                    els.translateStyleEnabledCheck.checked = enabled;
                }
            } else if (typeof d.setTranslateStyleEnabledState === 'function') {
                const enabledNorm = translateStyleApi.normalizeTranslateStyleEnabled;
                const enabled = typeof enabledNorm === 'function'
                    ? !!enabledNorm(options.translateStyleEnabled)
                    : !!options.translateStyleEnabled;
                d.setTranslateStyleEnabledState(enabled, { syncDom: true, fromRemote: true });
            }
            if (els.translateStylePresetSelect) {
                const preset = translateStyleApi.normalizeTranslateStylePreset?.(
                    options.translateStylePreset,
                    { entitled: getAdvancedEntitled() },
                ) || options.translateStylePreset || 'natural_spoken';
                els.translateStylePresetSelect.value = preset;
            }
            if (els.translateStyleCustomNoteInput) {
                els.translateStyleCustomNoteInput.value = String(options.translateStyleCustomNote || '');
            }
            if (els.translateStyleMenuCustomNote) {
                els.translateStyleMenuCustomNote.value = String(options.translateStyleCustomNote || '');
            }
            updateTranslateStyleUi();
            if (els.smartTranslateHybridCheck) {
                // Pro 智能翻译 always prefers sentence MT; capability sync may uncheck for display.
                els.smartTranslateHybridCheck.checked = true;
            }
            if (els.smartTranslatePolishCheck) {
                els.smartTranslatePolishCheck.checked = options.smartTranslatePlotPolish !== false;
            }
            if (els.smartTranslateVerifyCheck) {
                els.smartTranslateVerifyCheck.checked = options.smartTranslateFaithfulVerify !== false;
            }
            if (els.jevDecisionModeSelect) {
                const mode = settingsNormApi?.normalizeJevDecisionMode
                    ? settingsNormApi.normalizeJevDecisionMode(options.jevDecisionMode)
                    : (String(options.jevDecisionMode || 'auto').toLowerCase() === 'off' ? 'off' : 'auto');
                els.jevDecisionModeSelect.value = mode;
            }
            if (els.jevDecisionEndpointInput) {
                els.jevDecisionEndpointInput.value = String(
                    options.jevDecisionEndpoint || options.jevEndpoint || 'local',
                ).trim() || 'local';
            }
            if (els.jevDecisionEndpointResolved) {
                try {
                    const jevApi = (typeof globalThis !== 'undefined' && globalThis.TransubJevDecision) || null;
                    const pref = String(els.jevDecisionEndpointInput?.value || 'local').trim() || 'local';
                    const resolved = jevApi?.formatResolvedEndpointLabel
                        ? jevApi.formatResolvedEndpointLabel(pref)
                        : pref;
                    els.jevDecisionEndpointResolved.textContent = `解析：${resolved}`;
                } catch {
                    els.jevDecisionEndpointResolved.textContent = '';
                }
            }
            if (els.jevDecisionWedgeProfileSelect) {
                const profile = settingsNormApi?.normalizeJevWedgeProfile
                    ? settingsNormApi.normalizeJevWedgeProfile(options.jevDecisionWedgeProfile)
                    : (String(options.jevDecisionWedgeProfile || 'full').toLowerCase() === 'balanced'
                        ? 'balanced'
                        : 'full');
                els.jevDecisionWedgeProfileSelect.value = profile;
            }
            if (els.jevDecisionConfPresetSelect) {
                const preset = settingsNormApi?.normalizeJevConfPreset
                    ? settingsNormApi.normalizeJevConfPreset(options.jevDecisionConfPreset)
                    : 'custom';
                els.jevDecisionConfPresetSelect.value = preset;
            }
            if (els.jevDecisionMinConfidenceInput) {
                const conf = settingsNormApi?.resolveJevMinConfidence
                    ? settingsNormApi.resolveJevMinConfidence({
                        jevDecisionConfPreset: options.jevDecisionConfPreset,
                        jevDecisionMinConfidence: options.jevDecisionMinConfidence,
                    })
                    : (settingsNormApi?.clampJevMinConfidence
                        ? settingsNormApi.clampJevMinConfidence(options.jevDecisionMinConfidence)
                        : 0.55);
                els.jevDecisionMinConfidenceInput.value = String(conf);
            }
            if (els.jevScoreConcurrencySelect) {
                const conc = settingsNormApi?.clampJevScoreConcurrency
                    ? settingsNormApi.clampJevScoreConcurrency(options.jevScoreConcurrency)
                    : 1;
                els.jevScoreConcurrencySelect.value = String(conc);
            }
            if (els.smartTranslateAddressCheck) {
                els.smartTranslateAddressCheck.checked = options.smartTranslateAddressConsistency !== false;
            }
            if (els.smartTranslatePolishLimitInput) {
                const lim = settingsNormApi?.clampPolishSampleLimit
                    ? settingsNormApi.clampPolishSampleLimit(options.smartTranslatePolishSampleLimit)
                    : (() => {
                        const n = Number(options.smartTranslatePolishSampleLimit);
                        return Number.isFinite(n) ? Math.max(4, Math.min(96, Math.round(n))) : 72;
                    })();
                els.smartTranslatePolishLimitInput.value = String(lim);
            }
            if (els.asrSecondOpinionSelect) {
                const mode = settingsNormApi.normalizeAsrSecondOpinion
                    ? settingsNormApi.normalizeAsrSecondOpinion(options.asrSecondOpinion)
                    : (String(options.asrSecondOpinion || 'auto').toLowerCase() === 'off' ? 'off'
                        : (String(options.asrSecondOpinion || '').toLowerCase() === 'on' ? 'on' : 'auto'));
                els.asrSecondOpinionSelect.value = mode;
            }
            if (els.asrSecondOpinionModelSelect) {
                const modelId = settingsNormApi.normalizeAsrSecondOpinionModel
                    ? settingsNormApi.normalizeAsrSecondOpinionModel(options.asrSecondOpinionModel)
                    : (String(options.asrSecondOpinionModel || '').trim() || 'auto');
                if (modelId === 'auto') {
                    els.asrSecondOpinionModelSelect.value = 'auto';
                } else {
                    ensureSelectValue(els.asrSecondOpinionModelSelect, modelId, {
                        label: modelId,
                    });
                }
            }
            syncAsrSecondOpinionModelUi();
            if (els.hyMtWindowLinesSelect) {
                const mode = settingsNormApi.normalizeHyMtWindowLines
                    ? settingsNormApi.normalizeHyMtWindowLines(options.hyMtWindowLines)
                    : (String(options.hyMtWindowLines || 'auto').trim() || 'auto');
                els.hyMtWindowLinesSelect.value = mode;
            }
            if (els.sensevoiceRichTagsSelect) {
                const mode = settingsNormApi.normalizeSensevoiceRichTags
                    ? settingsNormApi.normalizeSensevoiceRichTags(options.sensevoiceRichTags)
                    : 'sidecar';
                els.sensevoiceRichTagsSelect.value = mode;
            }
            if (els.sensevoiceEmotionMtStyleSelect) {
                const mode = settingsNormApi.normalizeSensevoiceEmotionMtStyle
                    ? settingsNormApi.normalizeSensevoiceEmotionMtStyle(options.sensevoiceEmotionMtStyle)
                    : 'off';
                els.sensevoiceEmotionMtStyleSelect.value = mode;
            }
            if (els.glossaryPromptInjectModeSelect) {
                const mode = settingsNormApi.normalizeGlossaryPromptInjectMode
                    ? settingsNormApi.normalizeGlossaryPromptInjectMode(options.glossaryPromptInjectMode)
                    : 'hitOnly';
                els.glossaryPromptInjectModeSelect.value = mode;
            }
            if (els.qualityPipelineModeSelect) {
                const mode = settingsNormApi.normalizeQualityPipelineMode
                    ? settingsNormApi.normalizeQualityPipelineMode(options.qualityPipelineMode)
                    : (String(options.qualityPipelineMode || 'auto').toLowerCase() === 'off' ? 'off'
                        : (String(options.qualityPipelineMode || '').toLowerCase() === 'on' ? 'on' : 'auto'));
                els.qualityPipelineModeSelect.value = mode;
            }
            if (els.postQcLoopMaxPassesInput) {
                const n = settingsNormApi.clampPostQcLoopMaxPasses
                    ? settingsNormApi.clampPostQcLoopMaxPasses(options.postQcLoopMaxPasses)
                    : Math.max(0, Math.min(2, Math.round(Number(options.postQcLoopMaxPasses) || 1)));
                els.postQcLoopMaxPassesInput.value = String(n);
            }
            if (els.asrSemanticRepairSelect) {
                const mode = settingsNormApi.normalizeAsrSemanticRepair
                    ? settingsNormApi.normalizeAsrSemanticRepair(options.asrSemanticRepair)
                    : (String(options.asrSemanticRepair || 'auto').toLowerCase() === 'off' ? 'off'
                        : (String(options.asrSemanticRepair || '').toLowerCase() === 'thorough' ? 'thorough' : 'auto'));
                els.asrSemanticRepairSelect.value = mode;
            }
            {
                const briefSel = document.getElementById('reconstructBriefSampleModeSelect')
                    || els.reconstructBriefSampleModeSelect;
                const mode = options.filmBriefSampleMode === 'full' ? 'full' : 'auto';
                if (briefSel) briefSel.value = mode;
                // Keep localStorage reconstruct prefs aligned (main window UI); editor reads options via IPC.
                try {
                    const key = 'transub-editor-reconstruct-prefs';
                    const raw = JSON.parse(localStorage.getItem(key) || '{}') || {};
                    if (raw.briefSampleMode !== mode) {
                        raw.briefSampleMode = mode;
                        localStorage.setItem(key, JSON.stringify(raw));
                    }
                } catch (_) { /* ignore */ }
            }
            // filmAudioEnhanceMode / enhanceForVadOnly are settings-only — do not clear
            // when a patch omits them (scene presets strip these keys).
            const hasFilmEnhanceMode = Object.prototype.hasOwnProperty.call(options, 'filmAudioEnhanceMode');
            const hasFilmEnhance = Object.prototype.hasOwnProperty.call(options, 'filmAudioEnhance');
            const hasEnhanceVadOnly = Object.prototype.hasOwnProperty.call(options, 'enhanceForVadOnly');
            // Prefer live DOM: #paramsModal fragment replaceWith can leave els stale.
            const liveSepSelect = typeof document !== 'undefined'
                ? document.getElementById('filmSeparatorBackendSelect')
                : null;
            if (liveSepSelect && els.filmSeparatorBackendSelect !== liveSepSelect) {
                els.filmSeparatorBackendSelect = liveSepSelect;
            }
            const liveSepWrap = typeof document !== 'undefined'
                ? document.getElementById('filmSeparatorBackendWrap')
                : null;
            if (liveSepWrap && els.filmSeparatorBackendWrap !== liveSepWrap) {
                els.filmSeparatorBackendWrap = liveSepWrap;
            }
            // Apply persisted separator BEFORE mode gate — setFilmAudioEnhanceMode probes
            // readiness async and must not race the HTML default (demucs).
            const hasSep = Object.prototype.hasOwnProperty.call(options, 'filmSeparatorBackend');
            let appliedSeparatorBackend = '';
            if (els.filmSeparatorBackendSelect) {
                let sep = 'demucs';
                try {
                    const { normalizeFilmSeparatorBackend } = require('./settings-options-normalize-core');
                    sep = normalizeFilmSeparatorBackend(
                        hasSep ? options.filmSeparatorBackend : els.filmSeparatorBackendSelect.value,
                    );
                } catch {
                    sep = String(
                        hasSep ? options.filmSeparatorBackend : els.filmSeparatorBackendSelect.value || 'demucs',
                    ).trim() || 'demucs';
                }
                if (hasSep || !els.filmSeparatorBackendSelect.value) {
                    els.filmSeparatorBackendSelect.value = sep;
                }
                appliedSeparatorBackend = String(els.filmSeparatorBackendSelect.value || sep || '').trim();
            } else if (hasSep) {
                try {
                    const { normalizeFilmSeparatorBackend } = require('./settings-options-normalize-core');
                    appliedSeparatorBackend = normalizeFilmSeparatorBackend(options.filmSeparatorBackend);
                } catch {
                    appliedSeparatorBackend = String(options.filmSeparatorBackend || '').trim();
                }
            }
            let filmEnhanceMode = String(els.filmAudioEnhanceModeSelect?.value || 'off').trim().toLowerCase();
            if (hasFilmEnhanceMode || hasFilmEnhance) {
                try {
                    const {
                        normalizeFilmAudioEnhanceMode,
                    } = require('./settings-options-normalize-core');
                    filmEnhanceMode = normalizeFilmAudioEnhanceMode(
                        hasFilmEnhanceMode ? options.filmAudioEnhanceMode : undefined,
                        { filmAudioEnhance: options.filmAudioEnhance },
                    );
                } catch {
                    const raw = String(options.filmAudioEnhanceMode || '').trim().toLowerCase();
                    if (raw === 'on' || raw === 'auto' || raw === 'off') filmEnhanceMode = raw;
                    else filmEnhanceMode = options.filmAudioEnhance ? 'on' : 'off';
                }
                if (els.filmAudioEnhanceModeSelect) {
                    els.filmAudioEnhanceModeSelect.value = filmEnhanceMode;
                }
                void setFilmAudioEnhanceMode(filmEnhanceMode, {
                    persist: false,
                    fromUser: false,
                    preferredBackend: appliedSeparatorBackend,
                });
            }
            const filmEnhanceAllows = filmEnhanceMode === 'on' || filmEnhanceMode === 'auto';
            const filmEnhanceOn = filmEnhanceMode === 'on';
            if (els.enhanceForVadOnlyCheck) {
                if (hasFilmEnhanceMode || hasFilmEnhance || hasEnhanceVadOnly) {
                    els.enhanceForVadOnlyCheck.checked = filmEnhanceAllows
                        && (hasEnhanceVadOnly
                            ? !!options.enhanceForVadOnly
                            : !!els.enhanceForVadOnlyCheck.checked);
                }
                els.enhanceForVadOnlyCheck.disabled = !filmEnhanceAllows;
            }
            if (els.filmSeparatorBackendSelect) {
                els.filmSeparatorBackendSelect.disabled = !filmEnhanceAllows;
            }
            if (els.filmSeparatorBackendWrap) {
                els.filmSeparatorBackendWrap.classList.toggle('opacity-50', !filmEnhanceAllows);
            }
            if (els.filmVadPresetCheck) {
                const hasFilmVad = Object.prototype.hasOwnProperty.call(options, 'filmVadPreset');
                if (hasFilmVad) {
                    els.filmVadPresetCheck.checked = !!options.filmVadPreset && !filmEnhanceAllows;
                } else if ((hasFilmEnhanceMode || hasFilmEnhance) && filmEnhanceAllows) {
                    els.filmVadPresetCheck.checked = false;
                }
            }
            const setOptNum = (el, value) => {
                if (!el) return;
                el.value = value == null || value === '' ? '' : String(value);
            };
            setOptNum(els.filmVadThresholdInput, options.filmVadThreshold);
            setOptNum(els.filmVadMinSpeechInput, options.filmVadMinSpeechDurationMs);
            setOptNum(els.filmVadMinSilenceInput, options.filmVadMinSilenceDurationMs);
            setOptNum(els.filmHallucinationSilenceInput, options.filmHallucinationSilenceThreshold);
            if (els.filmDemucsAutoSplitMinutesInput) {
                const n = Number(options.filmDemucsAutoSplitMinutes);
                els.filmDemucsAutoSplitMinutesInput.value = String(
                    Number.isFinite(n) ? Math.max(0, Math.min(720, Math.round(n))) : 120,
                );
            }
            if (els.filmDemucsChunkMinutesInput) {
                const n = Number(options.filmDemucsChunkMinutes);
                els.filmDemucsChunkMinutesInput.value = String(
                    Number.isFinite(n) ? Math.max(10, Math.min(240, Math.round(n))) : 60,
                );
            }
            if (els.qcSmartLlmSplitCheck) {
                els.qcSmartLlmSplitCheck.checked = options.qcSmartLlmSplit !== false;
            }
            if (els.qcSmartRetranscribeCheck) {
                els.qcSmartRetranscribeCheck.checked = options.qcSmartRetranscribe !== false;
            }
            if (els.qcSmartSemanticReviewCheck) {
                els.qcSmartSemanticReviewCheck.checked = options.qcSmartSemanticReview !== false;
            }
            if (els.qcSmartIntensitySelect) {
                const v = String(options.qcSmartIntensity || 'light').toLowerCase();
                els.qcSmartIntensitySelect.value = (v === 'medium' || v === 'strong') ? v : 'light';
            }
            if (els.qcSmartMaxRetranscribeInput) {
                const n = Number(options.qcSmartMaxRetranscribeRanges);
                els.qcSmartMaxRetranscribeInput.value = String(
                    Number.isFinite(n) ? Math.max(1, Math.min(24, Math.round(n))) : 8,
                );
            }
            if (els.deleteSourcesAfterMergeCheck) {
                els.deleteSourcesAfterMergeCheck.checked = !!options.mergeBilingualSubtitles
                    && !!options.deleteSourcesAfterMergeBilingual;
            }
            applySubFormatsToForm(options.subFormats);
            if (els.releaseGpuAfterCheck) {
                // null = auto (unchecked in UI means use default sakura/smart behavior)
                els.releaseGpuAfterCheck.checked = options.releaseGpuAfter === true;
            }
            if (els.autoCpuOnGpuBusyCheck) {
                els.autoCpuOnGpuBusyCheck.checked = !!options.autoCpuOnGpuBusy;
            }
            const tgtLangApi = (typeof window !== 'undefined' ? window.TransubSubtitleTargetLang : null)
                || (typeof globalThis !== 'undefined' ? globalThis.TransubSubtitleTargetLang : null);
            if (els.chineseSubtitleVariantSelect) {
                const formFromTarget = options.subtitleTargetLang && tgtLangApi?.formValueFromTargetLang
                    ? tgtLangApi.formValueFromTargetLang(options.subtitleTargetLang)
                    : '';
                const cv = String(formFromTarget || options.chineseSubtitleVariant || 'simplified');
                const allowed = new Set([
                    'simplified', 'traditional', 'traditional-tw', 'traditional-hk',
                    'en', 'ja', 'ko',
                ]);
                const next = allowed.has(cv) ? cv : 'simplified';
                els.chineseSubtitleVariantSelect.value = next;
            }
            if (els.quickTargetLangSelect) {
                const task = options.task === 'transcribe' || options.task === 'dual'
                    ? options.task
                    : 'translate';
                const srcLang = String(options.language || '').trim();
                const cv = toQuickTargetLang(
                    els.chineseSubtitleVariantSelect?.value
                    || options.chineseSubtitleVariant
                    || 'simplified',
                );
                const tgtApi = tgtLangApi;
                const chipNorm = settingsNormApi.normalizeSubtitleTargetChipValue
                    ? settingsNormApi.normalizeSubtitleTargetChipValue(
                        options.subtitleTargetChip || '',
                    )
                    : String(options.subtitleTargetChip || '').trim();
                const zhChip = new Set([
                    'simplified', 'traditional', 'traditional-tw', 'traditional-hk',
                ]);
                // Prefer persisted chip. Legacy (no subtitleTargetChip): transcribe→原文.
                // Yue + 简/繁/外文 + stale transcribe → keep chip and heal task to translate.
                let nextChip = 'source';
                let healYueTranslate = false;
                const yueSrc = typeof tgtApi?.isYueSourceLanguage === 'function'
                    ? !!tgtApi.isYueSourceLanguage(srcLang)
                    : (() => {
                        const s = String(srcLang || '').trim().toLowerCase();
                        return s === 'yue' || s === 'zh-yue' || s === 'cantonese';
                    })();
                if (task === 'transcribe') {
                    if (chipNorm === 'source' || !chipNorm) {
                        nextChip = 'source';
                    } else if (
                        yueSrc
                        && (zhChip.has(chipNorm) || chipNorm === 'en' || chipNorm === 'ja' || chipNorm === 'ko')
                    ) {
                        nextChip = chipNorm;
                        healYueTranslate = true;
                    } else if (zhChip.has(chipNorm) || chipNorm === 'en' || chipNorm === 'ja' || chipNorm === 'ko') {
                        // Stale chip with transcribe — show 原文 (task wins).
                        nextChip = 'source';
                    } else {
                        nextChip = 'source';
                    }
                } else if (chipNorm && chipNorm !== 'source') {
                    nextChip = chipNorm;
                } else {
                    nextChip = cv;
                }
                els.quickTargetLangSelect.value = nextChip;
                if (healYueTranslate) {
                    const liveTask = (typeof document !== 'undefined'
                        ? document.getElementById('taskSelect')
                        : null)
                        || els.taskSelect
                        || null;
                    if (liveTask) {
                        const cur = String(liveTask.value || '').trim();
                        liveTask.value = cur === 'dual' ? 'dual' : 'translate';
                        els.taskSelect = liveTask;
                    }
                }
            }
            if (options.lastMtByTarget && mtRouteApi().normalizeLastMtByTarget) {
                getTranslateModeUi()?.setLastMtByTargetState?.(
                    mtRouteApi().normalizeLastMtByTarget(options.lastMtByTarget),
                );
            }
            getTranslateModeUi()?.setPrevSubtitleTargetLangForMt?.(readSubtitleTargetLangFromForm());
            if (els.glossaryMtCheck) {
                els.glossaryMtCheck.checked = !!options.glossaryMtEnabled;
            }
            if (els.glossaryPromptCheck) {
                els.glossaryPromptCheck.checked = !!options.glossaryPromptEnabled;
            }
            if (els.outputModeSelect) {
                els.outputModeSelect.value = options.outputMode === 'custom' || options.outputDir ? 'custom' : 'same';
            }
            if (els.outputDirInput && options.outputDir != null) {
                els.outputDirInput.value = options.outputDir;
            }
            if (els.audioSuffixesInput && options.audioSuffixes) {
                els.audioSuffixesInput.value = options.audioSuffixes;
            }
            if (els.ffmpegPathInput && options.ffmpegPath != null) {
                els.ffmpegPathInput.value = options.ffmpegPath;
            }
            applyBurnSettingsToForm(options);
            els.outputDirWrap?.classList.toggle('hidden', (els.outputModeSelect?.value || 'same') !== 'custom');
            if (els.logLevelSelect && options.logLevel) {
                els.logLevelSelect.value = String(options.logLevel).toUpperCase();
            }
            syncLogLevelHint();
            if (els.maxBatchSizeInput && options.maxBatchSize != null) {
                els.maxBatchSizeInput.value = String(options.maxBatchSize);
            }
            if (options.language) {
                const lang = String(options.language).trim().toLowerCase();
                const supported = ['auto', 'ja', 'zh', 'yue', 'ko', 'en'];
                // Ignore exotic tags (nn/de/…) so the form never sticks on garbage ISO codes.
                if (supported.includes(lang)) {
                    const liveLang = (typeof document !== 'undefined'
                        ? document.getElementById('languageSelect')
                        : null)
                        || els.languageSelect
                        || null;
                    if (liveLang) {
                        els.languageSelect = liveLang;
                        if ([...liveLang.options].some((o) => o.value === lang)) {
                            liveLang.value = lang;
                        }
                    }
                    const quickLang = (typeof document !== 'undefined'
                        ? document.getElementById('quickLanguageSelect')
                        : null)
                        || els.quickLanguageSelect
                        || null;
                    if (quickLang && [...quickLang.options].some((o) => o.value === lang)) {
                        els.quickLanguageSelect = quickLang;
                        quickLang.value = lang;
                    }
                }
            }
            if (els.beamSizeInput && options.beamSize != null) {
                els.beamSizeInput.value = String(options.beamSize);
            }
            if (els.vadEnabledCheck) {
                els.vadEnabledCheck.checked = options.vadEnabled !== false;
            }
            if (els.vadSensitiveCheck) {
                els.vadSensitiveCheck.checked = !!options.vadSensitive;
            }
            if (els.vadThresholdInput && options.vadThreshold != null) {
                els.vadThresholdInput.value = String(options.vadThreshold);
            }
            if (els.vadMinSpeechDurationInput && options.vadMinSpeechDurationMs != null) {
                els.vadMinSpeechDurationInput.value = String(options.vadMinSpeechDurationMs);
            }
            if (els.vadMinSilenceDurationInput && options.vadMinSilenceDurationMs != null) {
                els.vadMinSilenceDurationInput.value = String(options.vadMinSilenceDurationMs);
            }
            if (els.vadSpeechPadInput && options.vadSpeechPadMs != null) {
                els.vadSpeechPadInput.value = String(options.vadSpeechPadMs);
            }
            if (els.vadMaxSingleSegmentInput) {
                let maxSeg = options.vadMaxSingleSegmentMs;
                if (maxSeg == null && options.targetChunkDurationS != null) {
                    const sec = Number(options.targetChunkDurationS);
                    if (Number.isFinite(sec) && sec > 0) maxSeg = Math.round(sec * 1000);
                }
                if (maxSeg != null) els.vadMaxSingleSegmentInput.value = String(maxSeg);
            }
            {
                const alignCheck = (typeof document !== 'undefined'
                    ? document.getElementById('timingAlignCheck')
                    : null)
                    || els.timingAlignCheck
                    || null;
                if (alignCheck) {
                    els.timingAlignCheck = alignCheck;
                    if (Object.prototype.hasOwnProperty.call(options, 'timingAlign')) {
                        alignCheck.checked = options.timingAlign !== false;
                    }
                }
                const alignModelSel = (typeof document !== 'undefined'
                    ? document.getElementById('timingAlignModelSelect')
                    : null)
                    || els.timingAlignModelSelect
                    || null;
                if (alignModelSel && options.timingAlignModel != null) {
                    els.timingAlignModelSelect = alignModelSel;
                    const alignModel = settingsNormApi.normalizeTimingAlignModel
                        ? settingsNormApi.normalizeTimingAlignModel(options.timingAlignModel)
                        : String(options.timingAlignModel || 'ten').trim();
                    ensureSelectValue(alignModelSel, alignModel, {
                        label: alignModel,
                    });
                }
            }
            if (els.hallucinationSilenceInput) {
                const hallu = options.hallucinationSilenceThreshold;
                els.hallucinationSilenceInput.value = (hallu != null && hallu !== '' && Number(hallu) > 0)
                    ? String(hallu)
                    : '';
            }
            if (els.vadAggressiveCheck) {
                els.vadAggressiveCheck.checked = !!options.vadAggressive && !options.vadSensitive;
            }
            if (els.audioLightDenoiseCheck) {
                els.audioLightDenoiseCheck.checked = !!options.audioLightDenoise;
            }
            if (els.perfProfileSelect) {
                els.perfProfileSelect.value = String(options.perfProfile || 'quality') === 'speed'
                    ? 'speed'
                    : 'quality';
            }
            {
                // Prefer live DOM: #paramsModal fragment replaceWith can leave els stale.
                const liveRt = typeof document !== 'undefined'
                    ? document.getElementById('qwenAsrRuntimeSelect')
                    : null;
                if (liveRt && els.qwenAsrRuntimeSelect !== liveRt) {
                    els.qwenAsrRuntimeSelect = liveRt;
                }
                if (els.qwenAsrRuntimeSelect) {
                    const runtime = (typeof TransubQwenAsrRuntime !== 'undefined' && TransubQwenAsrRuntime.normalizeQwenAsrRuntime)
                        ? TransubQwenAsrRuntime.normalizeQwenAsrRuntime(options.qwenAsrRuntime)
                        : (() => {
                            const v = String(options.qwenAsrRuntime || 'hf').trim().toLowerCase();
                            return (v === 'llamacpp' || v === 'llama' || v === 'gguf') ? 'llamacpp' : 'hf';
                        })();
                    els.qwenAsrRuntimeSelect.value = runtime;
                }
            }
            if (els.qwenAsrBatchModeSelect) {
                const qwenBatch = (typeof TransubQwenAsrBatch !== 'undefined' && TransubQwenAsrBatch.normalizeQwenAsrBatchMode)
                    ? TransubQwenAsrBatch.normalizeQwenAsrBatchMode(options.qwenAsrBatchMode)
                    : (() => {
                        const v = String(options.qwenAsrBatchMode || 'auto').trim().toLowerCase();
                        if (v === 'conservative' || v === 'aggressive') return v;
                        return 'auto';
                    })();
                els.qwenAsrBatchModeSelect.value = qwenBatch;
            }
            syncExpertExtraChipsUi();
            if (els.retranscribeWarmLightCheck) {
                els.retranscribeWarmLightCheck.checked = !!options.retranscribeWarmLight;
            }
            if (els.subtitleBakModeSelect) {
                const bakMode = String(options.subtitleBakMode || 'off').trim();
                els.subtitleBakModeSelect.value = ['off', 'beside', 'appBackup'].includes(bakMode)
                    ? bakMode
                    : 'off';
            }
            if (els.transcriptKeepDirInput && options.transcriptKeepDir != null) {
                els.transcriptKeepDirInput.value = options.transcriptKeepDir;
            }
            if (els.shelfOpenAfterBatchCheck) {
                els.shelfOpenAfterBatchCheck.checked = !!options.shelfOpenAfterBatch;
            }
            if (els.trayProgressCheck) {
                els.trayProgressCheck.checked = !!options.trayProgressEnabled;
            }
            if (els.showTaskResourceUsageCheck) {
                els.showTaskResourceUsageCheck.checked = options.showTaskResourceUsage !== false;
            }
            if (els.rememberLastOpenDirCheck) {
                els.rememberLastOpenDirCheck.checked = options.rememberLastOpenDir !== false;
            }
            {
                const api = getAutoScanApi();
                setAutoScanFoldersDraft(api.normalizeAutoScanFolders
                    ? api.normalizeAutoScanFolders(options.autoScanFolders)
                    : (Array.isArray(options.autoScanFolders) ? options.autoScanFolders.slice() : []));
                refreshAutoScanFoldersListUi();
                if (els.autoScanRecursiveCheck) {
                    els.autoScanRecursiveCheck.checked = options.autoScanRecursive !== false;
                }
            }
            {
                const norm = settingsNormApi;
                setWizardContentTypesDraft(norm.normalizeWizardContentTypes
                    ? norm.normalizeWizardContentTypes(options.wizardPresetIds || options.wizardContentTypes)
                    : (Array.isArray(options.wizardPresetIds) ? options.wizardPresetIds.slice()
                        : (Array.isArray(options.wizardContentTypes) ? options.wizardContentTypes.slice() : [])));
                setWizardTargetLangsDraft(norm.normalizeWizardTargetLangs
                    ? norm.normalizeWizardTargetLangs(options.wizardTargetLangs)
                    : (Array.isArray(options.wizardTargetLangs) && options.wizardTargetLangs.length
                        ? options.wizardTargetLangs.slice()
                        : ['zh-Hans']));
            }
            if (els.minimizeToTrayCheck) {
                els.minimizeToTrayCheck.checked = options.minimizeToTrayEnabled !== false;
            }
            if (els.minimizeToTrayOnStartCheck) {
                els.minimizeToTrayOnStartCheck.checked = !!options.minimizeToTrayOnStart;
            }
            if (els.trayNotifyCheck) {
                els.trayNotifyCheck.checked = !!options.trayNotifyEnabled;
            }
            if (els.startupWindowSelect) {
                const startup = String(options.startupWindow || '').trim().toLowerCase();
                els.startupWindowSelect.value = (startup === 'editor' || startup === 'subtitle-editor')
                    ? 'editor'
                    : 'generator';
            }
            if (els.subtitleEditorBackendSelect) {
                const backend = String(options.subtitleEditorBackend || '').trim().toLowerCase();
                if (backend === 'external') els.subtitleEditorBackendSelect.value = 'external';
                else if (backend === 'auto') els.subtitleEditorBackendSelect.value = 'auto';
                else els.subtitleEditorBackendSelect.value = 'electron';
            }
            if (els.subtitleEditorPathInput && options.subtitleEditorPath != null) {
                els.subtitleEditorPathInput.value = String(options.subtitleEditorPath || '');
            }
            void refreshSubtitleEditorPathHint();
            if (els.uiLocaleSelect) {
                const nextLocale = (window.TransubI18n?.normalizeUiLocale
                    || ((v) => String(v || '').trim() || 'zh-Hans'))(
                    options.uiLocale,
                );
                window.TransubI18n?.fillUiLocaleSelect?.(els.uiLocaleSelect, { selected: nextLocale });
                els.uiLocaleSelect.value = nextLocale;
                await window.TransubI18n?.setLocale?.(nextLocale, { apply: true, persist: true });
            }
            if (els.tdpAutoCheckIntervalSelect) {
                const tdpInterval = String(options.tdpAutoCheckInterval || 'weekly').trim().toLowerCase();
                els.tdpAutoCheckIntervalSelect.value = ['off', 'daily', 'weekly', 'monthly'].includes(tdpInterval)
                    ? tdpInterval
                    : 'weekly';
            }
            if (els.autoUpdateCheckIntervalSelect) {
                const interval = String(options.autoUpdateCheckInterval || 'weekly').trim().toLowerCase();
                els.autoUpdateCheckIntervalSelect.value = ['off', 'daily', 'weekly', 'monthly'].includes(interval)
                    ? interval
                    : 'weekly';
            }
            if (els.postBatchQcCheck) {
                els.postBatchQcCheck.checked = options.postBatchQc !== false;
            }
            void setPostBatchQcFixMode(options.postBatchQcFixMode || 'smart', { persist: false });
            if (els.externalImportActionSelect) {
                els.externalImportActionSelect.value = externalImportApi.normalizeExternalImportAction
                    ? externalImportApi.normalizeExternalImportAction(options.externalImportAction)
                    : (options.externalImportAction || externalImportApi.DEFAULT_EXTERNAL_IMPORT_ACTION || 'list_when_idle');
            }
            setMtUseFormState(!!options.mtUseForm);
            if (Object.prototype.hasOwnProperty.call(options, 'activePresetId')) {
                applyActivePresetIdToSelect(options.activePresetId || '');
            }
            if (Object.prototype.hasOwnProperty.call(options, 'activeComboPlanId')) {
                setActiveComboPlanId(options.activeComboPlanId || '');
                syncComboPlanChipFromOptions(options);
            }
            syncQuickExtrasBar();
            if (els.postBatchCpsSplitCheck) {
                els.postBatchCpsSplitCheck.checked = options.postBatchCpsSplit !== false;
            }
            if (els.qcSilenceSplitCharsInput) {
                const n = Number(options.qcSilenceSplitChars);
                els.qcSilenceSplitCharsInput.value = String(
                    Number.isFinite(n) ? Math.max(0, Math.min(500, Math.round(n))) : 15,
                );
            }
            if (els.postBatchRemoveNoiseCheck) {
                els.postBatchRemoveNoiseCheck.checked = options.postBatchRemoveNoise !== false;
            }
            if (els.postBatchCompressRepCheck) {
                els.postBatchCompressRepCheck.checked = options.postBatchCompressRepetition !== false;
            }
            if (els.postBatchViewingPunctModeSelect) {
                els.postBatchViewingPunctModeSelect.value = normalizeViewingCleanMode(
                    options.postBatchViewingPunctMode,
                    options.postBatchSimplifyViewingPunctuation === false ? 'off' : 'clear',
                );
            }
            if (els.postBatchInterjectionModeSelect) {
                els.postBatchInterjectionModeSelect.value = normalizeViewingCleanMode(
                    options.postBatchInterjectionMode,
                    options.postBatchCompactPureInterjections === false ? 'off' : 'clear',
                );
            }
            if (els.postBatchOnomatopoeiaModeSelect) {
                els.postBatchOnomatopoeiaModeSelect.value = normalizeViewingCleanMode(
                    options.postBatchOnomatopoeiaMode,
                    options.postBatchCompactPureInterjections === false ? 'off' : 'clear',
                );
            }
            await refreshPostBatchTextPresetSelect(options.postBatchTextPresetGroupId || '');
            syncDeviceOptionsForMode();
            syncBatchSizeUi();
            syncExpertCustomHints();
            // Apply 翻译方式 from options BEFORE Chinese-variant / smart-UI sync, which
            // re-reads radios (HTML default is 机器翻译) and would otherwise clobber llm/smart.
            syncTranslateModeFromOptions(options);
            applyMtTargetCapabilityToForm({ toast: false, refreshSelect: false });
            syncChineseSubtitleVariantUi();
            void refreshModelSelects(options);
            syncExpertExtraChipsUi();
            syncParamsModeChipUi();
            updateParamsSummary();
            updateAsrWindowTip();
            void updateQwenAsrBatchHint();
        }

        function buildSavedOptionsFromForm() {
            const task = readTaskFromForm();
            const translateMode = readTranslateModeFromForm();
            const snapOpts = () => getSavedOptionsSnapshot() || {};
            /** Lazy settings DOM: prefer last good snapshot over hard defaults. */
            const snapHas = (key) => Object.prototype.hasOwnProperty.call(snapOpts(), key);
            const snapVal = (key, fallback) => (snapHas(key) ? snapOpts()[key] : fallback);
            const viewingPunct = els.postBatchViewingPunctModeSelect
                ? normalizeViewingCleanMode(els.postBatchViewingPunctModeSelect.value, 'clear')
                : normalizeViewingCleanMode(snapVal('postBatchViewingPunctMode', 'clear'), 'clear');
            const viewingInterj = els.postBatchInterjectionModeSelect
                ? normalizeViewingCleanMode(els.postBatchInterjectionModeSelect.value, 'clear')
                : normalizeViewingCleanMode(snapVal('postBatchInterjectionMode', 'clear'), 'clear');
            const viewingOnomato = els.postBatchOnomatopoeiaModeSelect
                ? normalizeViewingCleanMode(els.postBatchOnomatopoeiaModeSelect.value, 'clear')
                : normalizeViewingCleanMode(snapVal('postBatchOnomatopoeiaMode', 'clear'), 'clear');
            const assemble = savedOptionsApi.assembleSavedOptionsFromFields
                || settingsNormApi.assembleSavedOptionsFromFields;
            if (!assemble) {
                throw new Error('settings-saved-options-core 未加载，无法保存设置');
            }
            const built = assemble({
                    engineBackend: readEngineBackendFromForm(),
                    engineInstallPath: engineInstallPathForSave(),
                    engineUrl: els.engineUrlInput?.value.trim() || 'http://127.0.0.1:8765',
                    // '' = official HF hub (valid); missing input must not force mirror.
                    engineHfEndpoint: els.engineHfEndpointInput
                        ? (els.engineHfEndpointInput.value?.trim() ?? '')
                        : (snapHas('engineHfEndpoint')
                            ? String(snapOpts().engineHfEndpoint ?? '')
                            : 'https://hf-mirror.com'),
                    engineHfToken: els.engineHfTokenInput
                        ? (els.engineHfTokenInput.value?.trim() ?? '')
                        : String(snapVal('engineHfToken', '') || ''),
                    proxyEnabled: !!els.proxyEnabledCheck?.checked,
                    proxyUrl: els.proxyUrlInput?.value?.trim() || '',
                    proxyBypass: els.proxyBypassInput?.value?.trim() || '',
                    transubStationEnabled: !!(
                        (typeof document !== 'undefined'
                            ? document.getElementById('transubStationEnabledCheck')
                            : null)
                        || els.transubStationEnabledCheck
                    )?.checked,
                    transubStationUrl: String(
                        ((typeof document !== 'undefined'
                            ? document.getElementById('transubStationUrlInput')
                            : null)
                            || els.transubStationUrlInput
                        )?.value || '',
                    ).trim() || 'http://127.0.0.1:8787',
                    transubStationModel: String(
                        ((typeof document !== 'undefined'
                            ? document.getElementById('transubStationModelInput')
                            : null)
                            || els.transubStationModelInput
                        )?.value || '',
                    ).trim(),
                    githubMirrorsText: els.githubMirrorsInput
                        ? (els.githubMirrorsInput.value ?? '')
                        : undefined,
                    githubMirrorUrls: els.githubMirrorsInput
                        ? undefined
                        : (Array.isArray(snapOpts().githubMirrorUrls)
                            ? snapOpts().githubMirrorUrls
                            : undefined),
                    engineProfile: els.engineProfileSelect?.value
                        || snapVal('engineProfile', 'quality'),
                    engineAsrModel: els.engineAsrModelSelect?.value
                        || snapVal('engineAsrModel', 'qwen3-asr-1.7b-ja-anime-galgame'),
                    engineOpusMtModel: '',
                    engineLlmMtModel: els.engineLlmMtModelSelect
                        ? readLlmMtModelFromForm()
                        : String(snapVal('engineLlmMtModel', '') || ''),
                    translateMode,
                    engineVadModel: els.engineVadModelSelect?.value
                        || snapVal('engineVadModel', 'firered-vad'),
                    engineAutoStart: els.engineAutoStartCheck ? !!els.engineAutoStartCheck.checked : true,
                    // TWAI path UI removed; keep snapshot so old twai configs are not wiped on save.
                    // Same for ffmpegPath / maxBatchSize (UI removed; whitelist keys stay for now).
                    installPath: els.installPathInput
                        ? (els.installPathInput.value.trim() || '')
                        : String(getSavedOptionsSnapshot()?.installPath || '').trim(),
                    device: els.deviceSelect?.value || snapVal('device', 'cuda'),
                    task,
                    overwrite: !!els.overwriteCheck?.checked,
                    outputWriteTarget: els.outputWriteTargetCheck
                        ? !!els.outputWriteTargetCheck.checked
                        : (snapHas('outputWriteTarget') ? !!snapOpts().outputWriteTarget : true),
                    outputWriteSource: els.outputWriteSourceCheck
                        ? !!els.outputWriteSourceCheck.checked
                        : (snapHas('outputWriteSource') ? !!snapOpts().outputWriteSource : false),
                    targetSubtitleNaming: els.targetSubtitleNamingSelect?.value || 'media',
                    mergeBilingualSubtitles: !!els.mergeBilingualCheck?.checked,
                    insertSoftwareCredit: els.insertSoftwareCreditCheck
                        ? !!els.insertSoftwareCreditCheck.checked
                        : (snapHas('insertSoftwareCredit')
                            ? !!snapOpts().insertSoftwareCredit
                            : true),
                    dualLineOrder: readDualLineOrderFromForm(),
                    smartTranslate: !!els.smartTranslateCheck?.checked,
                    smartTranslateFaithfulTone: !!els.smartTranslateFaithfulCheck?.checked,
                    translateStyleEnabled: typeof d.getTranslateStyleEnabled === 'function'
                        ? !!d.getTranslateStyleEnabled()
                        : !!els.translateStyleEnabledCheck?.checked,
                    translateStylePreset: els.translateStylePresetSelect?.value || 'natural_spoken',
                    translateStyleCustomNote: els.translateStyleCustomNoteInput?.value || '',
                    // Hybrid sentence MT is the Pro 智能翻译 path (not a user toggle).
                    // Persist preference on; runtime / capability may still skip JA→ZH-incompatible jobs.
                    smartTranslateHybridMt: true,
                    smartTranslatePlotPolish: els.smartTranslatePolishCheck
                        ? !!els.smartTranslatePolishCheck.checked
                        : true,
                    smartTranslateFaithfulVerify: els.smartTranslateVerifyCheck
                        ? !!els.smartTranslateVerifyCheck.checked
                        : true,
                    smartTranslateAddressConsistency: els.smartTranslateAddressCheck
                        ? !!els.smartTranslateAddressCheck.checked
                        : true,
                    smartTranslatePolishSampleLimitRaw: els.smartTranslatePolishLimitInput?.value,
                    jevDecisionMode: els.jevDecisionModeSelect?.value || 'auto',
                    jevDecisionEndpoint: els.jevDecisionEndpointInput?.value || 'local',
                    jevDecisionWedgeProfile: els.jevDecisionWedgeProfileSelect?.value || 'full',
                    jevDecisionConfPreset: els.jevDecisionConfPresetSelect?.value || 'custom',
                    jevDecisionMinConfidenceRaw: els.jevDecisionMinConfidenceInput?.value,
                    jevScoreConcurrency: els.jevScoreConcurrencySelect?.value || '1',
                    asrSecondOpinion: els.asrSecondOpinionSelect?.value || 'auto',
                    asrSecondOpinionModel: (() => {
                        const raw = String(els.asrSecondOpinionModelSelect?.value || '').trim();
                        return raw || 'auto';
                    })(),
                    hyMtWindowLines: els.hyMtWindowLinesSelect?.value || 'auto',
                    sensevoiceRichTags: els.sensevoiceRichTagsSelect?.value || 'sidecar',
                    sensevoiceEmotionMtStyle: els.sensevoiceEmotionMtStyleSelect?.value || 'off',
                    sensevoiceSdhExport: els.sensevoiceRichTagsSelect?.value === 'sdh',
                    glossaryPromptInjectMode: els.glossaryPromptInjectModeSelect?.value || 'hitOnly',
                    glossaryAlwaysCharacterMax: 8,
                    glossaryConditionalPostReplace: true,
                    qualityPipelineMode: els.qualityPipelineModeSelect?.value || 'auto',
                    postQcLoopMaxPassesRaw: els.postQcLoopMaxPassesInput?.value,
                    asrSemanticRepair: els.asrSemanticRepairSelect?.value || 'auto',
                    filmBriefSampleMode: document.getElementById('reconstructBriefSampleModeSelect')?.value
                        || els.reconstructBriefSampleModeSelect?.value,
                    advancedEntitled: getAdvancedEntitled(),
                    filmAudioEnhanceMode: (() => {
                        const raw = els.filmAudioEnhanceModeSelect?.value
                            ?? getSavedOptionsSnapshot()?.filmAudioEnhanceMode;
                        try {
                            const {
                                normalizeFilmAudioEnhanceMode,
                            } = require('./settings-options-normalize-core');
                            return normalizeFilmAudioEnhanceMode(raw, {
                                filmAudioEnhance: getSavedOptionsSnapshot()?.filmAudioEnhance,
                            });
                        } catch {
                            const m = String(raw || '').trim().toLowerCase();
                            if (m === 'on' || m === 'auto' || m === 'off') return m;
                            return getSavedOptionsSnapshot()?.filmAudioEnhance ? 'on' : 'off';
                        }
                    })(),
                    filmAudioEnhance: (() => {
                        const mode = String(els.filmAudioEnhanceModeSelect?.value || '').trim().toLowerCase();
                        if (mode === 'on') return true;
                        if (mode === 'auto' || mode === 'off') return false;
                        return !!getSavedOptionsSnapshot()?.filmAudioEnhance;
                    })(),
                    filmSeparatorBackend: (() => {
                        const liveSep = typeof document !== 'undefined'
                            ? document.getElementById('filmSeparatorBackendSelect')
                            : null;
                        if (liveSep && els.filmSeparatorBackendSelect !== liveSep) {
                            els.filmSeparatorBackendSelect = liveSep;
                        }
                        const raw = els.filmSeparatorBackendSelect?.value
                            || getSavedOptionsSnapshot()?.filmSeparatorBackend
                            || 'demucs';
                        try {
                            const { normalizeFilmSeparatorBackend } = require('./settings-options-normalize-core');
                            return normalizeFilmSeparatorBackend(raw);
                        } catch {
                            return String(raw || 'demucs').trim() || 'demucs';
                        }
                    })(),
                    enhanceForVadOnly: (() => {
                        const mode = String(els.filmAudioEnhanceModeSelect?.value || '').trim().toLowerCase();
                        const allows = mode === 'on' || mode === 'auto';
                        if (els.filmAudioEnhanceModeSelect && els.enhanceForVadOnlyCheck) {
                            return allows && !!els.enhanceForVadOnlyCheck.checked;
                        }
                        const snap = getSavedOptionsSnapshot();
                        const snapMode = String(snap?.filmAudioEnhanceMode || '').trim().toLowerCase();
                        const snapAllows = snapMode === 'on' || snapMode === 'auto'
                            || (!snapMode && !!snap?.filmAudioEnhance);
                        return snapAllows && !!snap?.enhanceForVadOnly;
                    })(),
                    filmVadPreset: !!els.filmVadPresetCheck?.checked,
                    filmVadThresholdRaw: els.filmVadThresholdInput?.value,
                    filmVadMinSpeechDurationMsRaw: els.filmVadMinSpeechInput?.value,
                    filmVadMinSilenceDurationMsRaw: els.filmVadMinSilenceInput?.value,
                    filmHallucinationSilenceThresholdRaw: els.filmHallucinationSilenceInput?.value,
                    filmDemucsAutoSplitMinutesRaw: els.filmDemucsAutoSplitMinutesInput?.value,
                    filmDemucsChunkMinutesRaw: els.filmDemucsChunkMinutesInput?.value,
                    qcSmartLlmSplit: els.qcSmartLlmSplitCheck ? !!els.qcSmartLlmSplitCheck.checked : true,
                    qcSmartRetranscribe: els.qcSmartRetranscribeCheck
                        ? !!els.qcSmartRetranscribeCheck.checked
                        : true,
                    qcSmartSemanticReview: els.qcSmartSemanticReviewCheck
                        ? !!els.qcSmartSemanticReviewCheck.checked
                        : true,
                    qcSmartIntensity: els.qcSmartIntensitySelect?.value || 'light',
                    qcSmartMaxRetranscribeRangesRaw: els.qcSmartMaxRetranscribeInput?.value,
                    deleteSourcesAfterMergeBilingual: !!els.deleteSourcesAfterMergeCheck?.checked,
                    subFormats: readSubFormatsFromForm(),
                    releaseGpuAfter: els.releaseGpuAfterCheck?.checked ? true : null,
                    autoCpuOnGpuBusy: !!els.autoCpuOnGpuBusyCheck?.checked,
                    modelPath: readModelPathFromForm('translate') || readModelPathFromForm('transcribe') || '',
                    transcribeModelPath: readModelPathFromForm('transcribe'),
                    translateModelPath: readModelPathFromForm('translate'),
                    chineseSubtitleVariant: (() => {
                        const form = settingsNormApi.normalizeSubtitleTargetFormValue
                            ? settingsNormApi.normalizeSubtitleTargetFormValue(
                                els.chineseSubtitleVariantSelect?.value || 'simplified',
                            )
                            : String(els.chineseSubtitleVariantSelect?.value || 'simplified');
                        if (form === 'en' || form === 'ja' || form === 'ko') return 'simplified';
                        return normalizeChineseSubtitleVariant(form);
                    })(),
                    subtitleTargetForm: settingsNormApi.normalizeSubtitleTargetFormValue
                        ? settingsNormApi.normalizeSubtitleTargetFormValue(
                            els.chineseSubtitleVariantSelect?.value || 'simplified',
                        )
                        : String(els.chineseSubtitleVariantSelect?.value || 'simplified'),
                    subtitleTargetChip: (() => {
                        const chip = els.quickTargetLangSelect?.value
                            || els.chineseSubtitleVariantSelect?.value
                            || 'simplified';
                        if (settingsNormApi.normalizeSubtitleTargetChipValue) {
                            return settingsNormApi.normalizeSubtitleTargetChipValue(chip) || 'source';
                        }
                        const s = String(chip || '').trim();
                        return (s === 'source' || s === 'original') ? 'source' : s || 'source';
                    })(),
                    subtitleTargetLang: settingsNormApi.normalizeSubtitleTargetLang
                        ? settingsNormApi.normalizeSubtitleTargetLang(
                            els.chineseSubtitleVariantSelect?.value || 'simplified',
                            els.chineseSubtitleVariantSelect?.value || 'simplified',
                        )
                        : 'zh-Hans',
                    lastMtByTarget: mtRouteApi().normalizeLastMtByTarget
                        ? mtRouteApi().normalizeLastMtByTarget(
                            getTranslateModeUi()?.getLastMtByTargetState?.() || {},
                        )
                        : (getTranslateModeUi()?.getLastMtByTargetState?.() || {}),
                    glossaryMtEnabled: els.glossaryMtCheck
                        ? !!els.glossaryMtCheck.checked
                        : !!els.quickGlossaryMtCheck?.checked,
                    glossaryPromptEnabled: els.glossaryPromptCheck ? !!els.glossaryPromptCheck.checked : false,
                    logLevel: els.logLevelSelect?.value || 'DEBUG',
                    maxBatchSize: Number(els.maxBatchSizeInput?.value) || 8,
                    language: (() => {
                        // Visible 片源 chip wins over hidden settings #languageSelect.
                        const liveQuick = (typeof document !== 'undefined'
                            ? document.getElementById('quickLanguageSelect')
                            : null)
                            || els.quickLanguageSelect
                            || null;
                        const liveLang = (typeof document !== 'undefined'
                            ? document.getElementById('languageSelect')
                            : null)
                            || els.languageSelect
                            || null;
                        if (liveQuick) els.quickLanguageSelect = liveQuick;
                        if (liveLang) els.languageSelect = liveLang;
                        const fromForm = String(
                            liveQuick?.value
                            || liveLang?.value
                            || '',
                        ).trim();
                        if (fromForm) return fromForm;
                        const snap = getSavedOptionsSnapshot();
                        return String(snap?.language || 'auto').trim() || 'auto';
                    })(),
                    beamSize: Number(els.beamSizeInput?.value) || 5,
                    vadEnabled: els.vadEnabledCheck ? !!els.vadEnabledCheck.checked : true,
                    vadSensitive: els.vadSensitiveCheck
                        ? !!els.vadSensitiveCheck.checked
                        : !!snapVal('vadSensitive', false),
                    vadThreshold: els.vadThresholdInput?.value,
                    vadMinSpeechDurationMs: els.vadMinSpeechDurationInput?.value,
                    vadMinSilenceDurationMs: els.vadMinSilenceDurationInput?.value,
                    vadSpeechPadMs: els.vadSpeechPadInput?.value,
                    vadMaxSingleSegmentMsRaw: els.vadMaxSingleSegmentInput?.value,
                    vadAggressive: !!els.vadAggressiveCheck?.checked,
                    timingAlign: (() => {
                        const el = (typeof document !== 'undefined'
                            ? document.getElementById('timingAlignCheck')
                            : null)
                            || els.timingAlignCheck
                            || null;
                        if (el) {
                            els.timingAlignCheck = el;
                            return !!el.checked;
                        }
                        const snap = getSavedOptionsSnapshot();
                        return snap?.timingAlign !== false;
                    })(),
                    timingAlignModel: (() => {
                        const el = (typeof document !== 'undefined'
                            ? document.getElementById('timingAlignModelSelect')
                            : null)
                            || els.timingAlignModelSelect
                            || null;
                        if (el) {
                            els.timingAlignModelSelect = el;
                            const v = String(el.value || '').trim();
                            if (v) return v;
                        }
                        const snap = getSavedOptionsSnapshot();
                        const fromSnap = String(snap?.timingAlignModel || '').trim();
                        return fromSnap || 'ten';
                    })(),
                    // No dedicated checkbox — keep from snapshot / song preset id.
                    singingKaraoke: (() => {
                        const snap = getSavedOptionsSnapshot();
                        if (snap && Object.prototype.hasOwnProperty.call(snap, 'singingKaraoke')) {
                            return !!snap.singingKaraoke;
                        }
                        return String(getActiveParamsPresetId?.() || '').trim() === 'zh-yue-qwen3-song';
                    })(),
                    audioLightDenoise: !!els.audioLightDenoiseCheck?.checked,
                    perfProfile: els.perfProfileSelect?.value || 'quality',
                    // Lazy settings DOM: never hard-default to hf when snapshot already has llamacpp.
                    qwenAsrRuntime: (() => {
                        const live = typeof document !== 'undefined'
                            ? document.getElementById('qwenAsrRuntimeSelect')
                            : null;
                        if (live && els.qwenAsrRuntimeSelect !== live) {
                            els.qwenAsrRuntimeSelect = live;
                        }
                        const el = live || els.qwenAsrRuntimeSelect;
                        if (el && (typeof el.isConnected !== 'boolean' || el.isConnected)) {
                            return el.value || 'hf';
                        }
                        const snap = getSavedOptionsSnapshot();
                        if (snap && Object.prototype.hasOwnProperty.call(snap, 'qwenAsrRuntime')) {
                            return snap.qwenAsrRuntime || 'hf';
                        }
                        return 'hf';
                    })(),
                    qwenAsrFallbackHf: true,
                    qwenAsrBatchMode: els.qwenAsrBatchModeSelect?.value || 'auto',
                    twaiLegacy: readTwaiLegacyOptionsFromSnapshot(),
                    hallucinationSilenceThresholdRaw: els.hallucinationSilenceInput?.value,
                    retranscribeWarmLight: !!els.retranscribeWarmLightCheck?.checked,
                    subtitleBakMode: els.subtitleBakModeSelect?.value,
                    keepTranscript: true,
                    transcriptKeepDir: els.transcriptKeepDirInput?.value.trim() || '',
                    shelfOpenAfterBatch: !!els.shelfOpenAfterBatchCheck?.checked,
                    trayProgressEnabled: els.trayProgressCheck ? !!els.trayProgressCheck.checked : true,
                    showTaskResourceUsage: els.showTaskResourceUsageCheck
                        ? !!els.showTaskResourceUsageCheck.checked
                        : true,
                    rememberLastOpenDir: els.rememberLastOpenDirCheck
                        ? !!els.rememberLastOpenDirCheck.checked
                        : true,
                    minimizeToTrayEnabled: els.minimizeToTrayCheck ? !!els.minimizeToTrayCheck.checked : true,
                    minimizeToTrayOnStart: !!els.minimizeToTrayOnStartCheck?.checked,
                    trayNotifyEnabled: !!els.trayNotifyCheck?.checked,
                    startupWindow: els.startupWindowSelect?.value,
                    subtitleEditorBackend: els.subtitleEditorBackendSelect?.value || 'auto',
                    subtitleEditorPath: els.subtitleEditorPathInput?.value?.trim() || '',
                    uiLocale: els.uiLocaleSelect?.value
                        || window.TransubI18n?.getLocale?.()
                        || 'zh-Hans',
                    autoUpdateCheckInterval: els.autoUpdateCheckIntervalSelect?.value,
                    tdpAutoCheckInterval: els.tdpAutoCheckIntervalSelect?.value,
                    activePresetId: getActiveParamsPresetId(),
                    activeComboPlanId: getActiveComboPlanId(),
                    mtUseForm: !!getMtUseFormState(),
                    settingsUiMode: 'standard',
                    externalImportAction: els.externalImportActionSelect?.value,
                    postBatchQc: els.postBatchQcCheck ? !!els.postBatchQcCheck.checked : true,
                    postBatchQcFixMode: getPostBatchQcFixMode(),
                    qcSilenceSplitCharsRaw: els.qcSilenceSplitCharsInput?.value,
                    postBatchCpsSplit: els.postBatchCpsSplitCheck ? !!els.postBatchCpsSplitCheck.checked : true,
                    postBatchRemoveNoise: els.postBatchRemoveNoiseCheck ? !!els.postBatchRemoveNoiseCheck.checked : true,
                    postBatchCompressRepetition: els.postBatchCompressRepCheck ? !!els.postBatchCompressRepCheck.checked : true,
                    postBatchViewingPunctMode: viewingPunct,
                    postBatchInterjectionMode: viewingInterj,
                    postBatchOnomatopoeiaMode: viewingOnomato,
                    postBatchTextPresetGroupId: els.postBatchTextPresetGroupSelect?.value || '',
                    outputMode: els.outputModeSelect?.value,
                    outputDir: resolveOutputDirFromForm(),
                    audioSuffixes: els.audioSuffixesInput?.value.trim() || DEFAULT_AUDIO_SUFFIXES,
                    ffmpegPath: els.ffmpegPathInput
                        ? (els.ffmpegPathInput.value.trim() || '')
                        : (getSavedOptionsSnapshot()?.ffmpegPath || ''),
                    burnContainer: els.settingsBurnContainerSelect?.value,
                    burnEncoderId: els.settingsBurnEncoderSelect?.value,
                    burnAudioMode: els.settingsBurnAudioModeSelect?.value,
                    burnCrf: els.settingsBurnCrf?.value,
                    burnResolutionId: els.settingsBurnResolutionSelect?.value,
                    burnFpsId: els.settingsBurnFpsSelect?.value,
                    burnEncodeSpeedId: els.settingsBurnEncodeSpeedSelect?.value,
                    burnOutputSuffix: els.settingsBurnOutputSuffix?.value,
                    burnOutputDir: els.settingsBurnOutputDirInput?.value?.trim() || '',
                    autoScanFolders: getAutoScanFoldersDraft(),
                    autoScanRecursive: els.autoScanRecursiveCheck
                        ? !!els.autoScanRecursiveCheck.checked
                        : true,
                    wizardContentTypes: getWizardContentTypesDraft(),
                    wizardPresetIds: getWizardContentTypesDraft(),
                    wizardTargetLangs: getWizardTargetLangsDraft(),
                }, settingsNormApi);
            stashTwaiLegacyFromOptions(built);
            return built;
        }
        return {
            applyOptionsToForm,
            buildSavedOptionsFromForm,
            syncOutputTrackNamingUi,
            syncAsrSecondOpinionModelUi,
        };
    }

    return { createSettingsFormApply };
}));
