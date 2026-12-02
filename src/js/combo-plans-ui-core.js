/**
 * Combo plans modal UI: one-click recommend first; full catalog secondary.
 */
(function (global, factory) {
    const api = factory(global);
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubComboPlansUi = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function comboPlansUiFactory(global) {
    function esc(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function createComboPlansUi(deps) {
        const d = deps || {};
        const electron = d.electron || (typeof global !== 'undefined' ? global.__ELECTRON__ : null);
        const els = d.els || {};
        const coreApi = d.comboPlansApi || global.TransubComboPlans || {};
        const recommendApi = d.comboPlansRecommendApi || global.TransubComboPlansRecommend || {};
        const missingApi = d.missingModelsApi || global.TransubEngineMissingModels || {};
        const formatApi = d.downloadFormatApi || global.TransubEngineDownloadFormat || {};
        const uiTf = d.uiTf || ((t, n) => {
            if (typeof global.TransubUiTf === 'function') return global.TransubUiTf(t, n);
            return String(t || '').replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => (n && n[k] != null ? String(n[k]) : `{${k}}`));
        });
        const uiTxDep = d.uiTx;
        const uiTx = (t) => {
            if (typeof uiTxDep === 'function') {
                const out = uiTxDep(t);
                if (out != null && String(out) !== '') return String(out);
            }
            if (typeof global.TransubI18n?.tx === 'function') {
                const out = global.TransubI18n.tx(t);
                if (out != null && String(out) !== '') return String(out);
            }
            return String(t || '');
        };
        const showToast = d.showToast || (() => {});
        const appendLog = d.appendLog || (() => {});
        const appConfirm = d.appConfirm || (async () => false);
        const getAdvancedEntitled = typeof d.getAdvancedEntitled === 'function'
            ? d.getAdvancedEntitled
            : () => !!d.advancedEntitled;
        const promptProUnlock = d.promptProUnlockRequired || (async () => {});
        const downloadEngineModels = d.downloadEngineModels || (async () => ({ ok: false }));
        const refreshEngineModels = d.refreshEngineModels || (async () => {});
        const getCachedEngineModels = d.getCachedEngineModels || (() => []);
        const applyOptionsToForm = d.applyOptionsToForm || (async () => {});
        const buildSavedOptionsFromForm = d.buildSavedOptionsFromForm || (() => ({}));
        const saveOptions = d.saveOptions || (async () => ({ ok: false }));
        const setSavedOptionsSnapshot = d.setSavedOptionsSnapshot || (() => {});
        const markSettingsDirty = d.markSettingsDirty || (() => {});
        const updateParamsSummary = d.updateParamsSummary || (() => {});
        const syncParamsModeChipUi = d.syncParamsModeChipUi || (() => {});
        const syncTranslateChipUi = d.syncTranslateChipUi || (() => {});
        const getActiveComboPlanId = d.getActiveComboPlanId || (() => '');
        const setActiveComboPlanId = d.setActiveComboPlanId || (() => {});
        const getCachedHardwareRecommend = d.getCachedHardwareRecommend || (() => null);
        const setCachedHardwareRecommend = d.setCachedHardwareRecommend || (() => {});
        const refreshEngineGpuStatus = d.refreshEngineGpuStatus || (async () => null);
        const getFormLanguage = d.getFormLanguage || (() => {
            const opts = buildSavedOptionsFromForm() || {};
            return opts.language || 'ja';
        });
        const getFormTargetLang = d.getFormTargetLang || (() => {
            const opts = buildSavedOptionsFromForm() || {};
            return opts.subtitleTargetLang || 'zh-Hans';
        });
        const getFormDevice = d.getFormDevice || (() => {
            const opts = buildSavedOptionsFromForm() || {};
            return opts.device || '';
        });

        let plans = [];
        let selectedId = '';
        let fullPlanCache = new Map();
        let filters = typeof coreApi.emptyFilters === 'function'
            ? coreApi.emptyFilters()
            : { language: '', subtitleTargetLang: '', hardwareTier: '', translateMode: '', pro: 'all', group: '' };
        let recommendPrefs = typeof recommendApi.emptyRecommendPrefs === 'function'
            ? recommendApi.emptyRecommendPrefs()
            : { language: 'ja', subtitleTargetLang: 'zh-Hans', qualityBias: 'quality', translateDepth: 'auto' };
        let lastRecommend = null;
        let lastHardwareProbe = null;
        let hardwareProbeInFlight = null;
        let viewMode = 'recommend'; // recommend | browse
        let phase = 'browse'; // browse | downloading | ready
        let pendingPlan = null;
        let downloadUnsub = null;
        let bound = false;

        function $(id) {
            if (typeof document !== 'undefined') {
                const live = document.getElementById(id);
                if (live) return live;
            }
            return els[id] || null;
        }

        function filterRoot() {
            return $('comboPlansFilters') || $('comboPlansModal');
        }

        function readFilterValue(key, fallback) {
            const root = filterRoot();
            const active = root?.querySelector?.(`.combo-plan-filter-chip.is-active[data-filter-key="${key}"]`);
            if (active) return String(active.getAttribute('data-filter-value') || '');
            return fallback;
        }

        function readFiltersFromDom() {
            filters = {
                language: readFilterValue('language', ''),
                subtitleTargetLang: readFilterValue('subtitleTargetLang', ''),
                hardwareTier: readFilterValue('hardwareTier', ''),
                translateMode: readFilterValue('translateMode', ''),
                pro: readFilterValue('pro', 'all') || 'all',
                group: readFilterValue('group', ''),
                query: String($('comboPlansSearch')?.value || '').trim(),
            };
            return filters;
        }

        function setFilterChip(key, value) {
            const root = filterRoot();
            if (!root) return;
            root.querySelectorAll(`.combo-plan-filter-chip[data-filter-key="${key}"]`).forEach((btn) => {
                const on = String(btn.getAttribute('data-filter-value') || '') === String(value);
                btn.classList.toggle('is-active', on);
                btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
        }

        function resetFiltersDom() {
            filters = coreApi.emptyFilters ? coreApi.emptyFilters() : filters;
            setFilterChip('language', '');
            setFilterChip('subtitleTargetLang', '');
            setFilterChip('hardwareTier', '');
            setFilterChip('translateMode', '');
            setFilterChip('pro', 'all');
            setFilterChip('group', '');
            const search = $('comboPlansSearch');
            if (search) search.value = '';
        }

        function setRecChip(key, value) {
            const root = $('comboPlansRecommendView') || $('comboPlansModal');
            if (!root) return;
            root.querySelectorAll(`.combo-rec-chip[data-rec-key="${key}"], [data-rec-key="${key}"] .combo-rec-chip`).forEach((btn) => {
                const on = String(btn.getAttribute('data-rec-value') || '') === String(value);
                btn.classList.toggle('is-active', on);
                btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            // Groups use data-rec-key on parent.
            root.querySelectorAll(`[data-rec-key="${key}"] .combo-rec-chip`).forEach((btn) => {
                const on = String(btn.getAttribute('data-rec-value') || '') === String(value);
                btn.classList.toggle('is-active', on);
                btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
        }

        function syncRecommendChipsDom() {
            setRecChip('language', recommendPrefs.language);
            setRecChip('qualityBias', recommendPrefs.qualityBias);
            setRecChip('translateDepth', recommendPrefs.translateDepth);
            const entitled = getAdvancedEntitled();
            const better = $('comboRecDepthChips')?.querySelector?.('[data-rec-value="better"]');
            if (better) {
                better.hidden = false;
                better.classList.toggle('is-disabled', !entitled);
                better.title = entitled
                    ? uiTx('混合翻译：句级翻译 + 润色')
                    : uiTx('需 Pro；未解锁时将回退到免费推理');
            }
        }

        function mergeHardwareProbe(parts = {}) {
            const hw = getCachedHardwareRecommend() || {};
            const live = lastHardwareProbe || {};
            const formDevice = String(getFormDevice() || '').trim().toLowerCase();
            const device = formDevice
                || String(parts.device || live.device || hw.device || '').trim().toLowerCase();
            const vramMb = Number(
                parts.vramMb
                || live.vramMb
                || hw.vramMb
                || hw.vramMiB
                || parts.memTotalMiB
                || live.memTotalMiB
                || 0,
            );
            const vramGb = Number(parts.vramGb) > 0
                ? Number(parts.vramGb)
                : (Number(live.vramGb) > 0
                    ? Number(live.vramGb)
                    : (Number(hw.vramGb) > 0
                        ? Number(hw.vramGb)
                        : (vramMb > 0 ? vramMb / 1024 : 0)));
            const gpuName = String(
                parts.gpuName || live.gpuName || hw.gpuName || parts.name || '',
            ).trim();
            const preferCuda = device !== 'cpu'
                && parts.preferCuda !== false
                && hw.preferCuda !== false
                && live.preferCuda !== false;
            return {
                vramGb,
                vramMb: vramMb > 0 ? vramMb : (vramGb > 0 ? Math.round(vramGb * 1024) : 0),
                memTotalMiB: vramMb > 0 ? vramMb : undefined,
                preferCuda,
                hasCuda: parts.hasCuda ?? live.hasCuda ?? hw.hasCuda,
                hasRocm: parts.hasRocm ?? live.hasRocm ?? hw.hasRocm,
                hasXpu: parts.hasXpu ?? live.hasXpu ?? hw.hasXpu,
                hasGpu: parts.hasGpu ?? live.hasGpu ?? hw.hasGpu ?? (vramGb > 0 || !!gpuName),
                hasDiscreteGpu: parts.hasDiscreteGpu
                    ?? live.hasDiscreteGpu
                    ?? hw.hasDiscreteGpu
                    ?? hw.discreteGpu
                    ?? (vramGb > 0 || !!gpuName),
                gpuName,
                device: device === 'cpu' ? 'cpu' : (device || (preferCuda ? 'cuda' : '')),
            };
        }

        function hardwareProbeFromCache() {
            return mergeHardwareProbe();
        }

        function rememberHardwareProbe(probe) {
            if (!probe || !(Number(probe.vramGb) > 0 || Number(probe.vramMb) > 0)) return;
            lastHardwareProbe = { ...probe, at: Date.now() };
            const prev = getCachedHardwareRecommend() || {};
            setCachedHardwareRecommend({
                ...prev,
                vramMb: Number(probe.vramMb) > 0
                    ? Number(probe.vramMb)
                    : Math.round(Number(probe.vramGb) * 1024),
                gpuName: probe.gpuName || prev.gpuName,
                device: probe.device || prev.device,
                at: Date.now(),
            });
        }

        async function ensureHardwareProbe({ force = false } = {}) {
            const cached = mergeHardwareProbe();
            if (!force && Number(cached.vramGb) > 0) {
                lastHardwareProbe = cached;
                return cached;
            }
            if (hardwareProbeInFlight) return hardwareProbeInFlight;
            hardwareProbeInFlight = (async () => {
                try {
                    // Prefer OS-level sample (nvidia-smi / registry) — does not need Engine up.
                    const sample = await electron?.transubGetSystemResources?.({ includeGpu: true });
                    const memTotalMiB = Number(sample?.gpu?.memTotalMiB || 0);
                    if (memTotalMiB > 0) {
                        const probe = mergeHardwareProbe({
                            vramMb: memTotalMiB,
                            vramGb: memTotalMiB / 1024,
                            memTotalMiB,
                            gpuName: String(sample.gpu?.name || '').trim(),
                            hasGpu: true,
                            hasDiscreteGpu: true,
                            preferCuda: String(getFormDevice() || '').toLowerCase() !== 'cpu',
                        });
                        rememberHardwareProbe(probe);
                        return probe;
                    }
                } catch { /* ignore */ }
                try {
                    const res = await refreshEngineGpuStatus({ silent: true, recommend: true });
                    const vramMb = Number(res?.vramMb || res?.device?.vramMb || 0);
                    if (vramMb > 0) {
                        const probe = mergeHardwareProbe({
                            vramMb,
                            vramGb: vramMb / 1024,
                            gpuName: String(res?.gpuName || res?.device?.gpuName || '').trim(),
                            hasCuda: res?.hasCuda,
                            hasRocm: res?.hasRocm,
                            hasXpu: res?.hasXpu,
                            hasGpu: true,
                        });
                        rememberHardwareProbe(probe);
                        return probe;
                    }
                } catch { /* ignore */ }
                const fallback = mergeHardwareProbe();
                lastHardwareProbe = fallback;
                return fallback;
            })().finally(() => {
                hardwareProbeInFlight = null;
            });
            return hardwareProbeInFlight;
        }

        const MODEL_SELECT_HELP_URL = 'https://github.com/dlsandy/Transub/discussions/106';

        function syncChipLabel() {
            const labelEl = $('comboPlanChipLabel');
            const btn = $('comboPlanChipBtn');
            if (btn) {
                const base = uiTx('模型组合推荐');
                const labelSpan = btn.querySelector?.('.param-chip-label');
                if (labelSpan) labelSpan.textContent = base;
                btn.setAttribute('aria-label', base);
                btn.title = uiTx('按片源与本机显存一键推荐识别+翻译配方');
            }
            const titleEl = $('comboPlansTitle');
            if (titleEl) titleEl.textContent = uiTx('模型组合推荐');
            const helpBtn = $('modelsPickHelpBtn');
            if (helpBtn) {
                const helpLabel = uiTx('选模求助');
                const helpSpan = helpBtn.querySelector?.('.param-chip-label');
                if (helpSpan) helpSpan.textContent = helpLabel;
                helpBtn.setAttribute('aria-label', helpLabel);
                helpBtn.title = uiTx('打开官方讨论区，按你的需求人工推荐模型组合');
            }
            if (!labelEl) return;
            const id = String(getActiveComboPlanId() || '').trim();
            if (!id) {
                labelEl.textContent = '';
                labelEl.hidden = true;
                labelEl.classList.add('hidden');
                return;
            }
            const hit = plans.find((p) => p.id === id) || fullPlanCache.get(id);
            let name = '';
            if (hit && typeof recommendApi.buildActiveComboChipLabel === 'function') {
                name = recommendApi.buildActiveComboChipLabel(hit);
            }
            if (!name) name = hit?.name ? String(hit.name).slice(0, 18) : id.slice(0, 12);
            labelEl.hidden = false;
            labelEl.classList.remove('hidden');
            labelEl.textContent = name;
        }

        function setViewMode(mode) {
            viewMode = mode === 'browse' ? 'browse' : 'recommend';
            const modal = $('comboPlansModal');
            const rec = $('comboPlansRecommendView');
            const browse = $('comboPlansBrowseView');
            if (modal) {
                modal.classList.toggle('combo-plans-mode-recommend', viewMode === 'recommend');
                modal.classList.toggle('combo-plans-mode-browse', viewMode === 'browse');
            }
            if (rec) {
                const show = viewMode === 'recommend';
                rec.classList.toggle('hidden', !show);
                rec.hidden = !show;
                rec.setAttribute('aria-hidden', show ? 'false' : 'true');
            }
            if (browse) {
                const show = viewMode === 'browse';
                browse.classList.toggle('hidden', !show);
                browse.hidden = !show;
                browse.setAttribute('aria-hidden', show ? 'false' : 'true');
            }
            const statusEl = $('comboPlansStatus');
            if (statusEl && phase !== 'downloading') {
                statusEl.textContent = viewMode === 'browse'
                    ? uiTx('浏览全部配方（进阶）')
                    : uiTx('按片源与本机显存给出一条推荐');
            }
        }

        function filteredPlans() {
            return typeof coreApi.filterComboPlans === 'function'
                ? coreApi.filterComboPlans(plans, readFiltersFromDom())
                : plans;
        }

        function renderList() {
            const listEl = $('comboPlansList');
            const emptyEl = $('comboPlansEmpty');
            if (!listEl) return;
            const rows = filteredPlans();
            if (!rows.length) {
                listEl.innerHTML = '';
                if (emptyEl) {
                    emptyEl.hidden = false;
                    emptyEl.classList.remove('hidden');
                }
                return;
            }
            if (emptyEl) {
                emptyEl.hidden = true;
                emptyEl.classList.add('hidden');
            }
            listEl.innerHTML = rows.map((p) => {
                const pair = coreApi.formatComboPlanLangPair?.(p) || '';
                const mode = coreApi.translateModeLabel?.(p.translateMode) || p.translateMode;
                const vram = Number(p.hardware?.minVramGb);
                const ram = Number(p.hardware?.minSystemRamGb);
                const hwNeed = [
                    Number.isFinite(vram) && vram > 0 ? `显存 ≥${vram}GB` : (p.hardware?.tier === 'cpu' ? '无独显' : ''),
                    Number.isFinite(ram) && ram > 0 ? `内存 ≥${ram}GB` : '',
                ].filter(Boolean).join(' · ');
                const proBadge = p.requiresPro
                    ? '<span class="combo-plan-pro-badge ml-1 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1">Pro</span>'
                    : '';
                const officialBadge = p.official
                    ? '<span class="ml-1 text-[10px] font-semibold text-violet-700 bg-violet-50 border border-violet-200 rounded px-1">官方</span>'
                    : '';
                const active = p.id === selectedId ? ' is-active ring-1 ring-violet-300 bg-violet-50/60' : '';
                return `<button type="button" class="combo-plan-card w-full text-left px-3 py-2.5 rounded-lg border border-gray-200 hover:border-violet-200 hover:bg-violet-50/40 transition${active}" data-combo-plan-id="${esc(p.id)}">
                    <div class="flex items-start justify-between gap-2">
                        <span class="text-sm font-medium text-gray-900 leading-snug">${esc(p.name)}${officialBadge}${proBadge}</span>
                    </div>
                    <div class="mt-1 flex flex-wrap gap-1.5 text-[11px] text-gray-600">
                        <span class="inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5">${esc(pair)}</span>
                        <span class="inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5">${esc(mode)}</span>
                    </div>
                    ${hwNeed ? `<p class="mt-1.5 text-[11px] text-gray-700">硬件：${esc(hwNeed)}</p>` : ''}
                    ${p.summary ? `<p class="mt-1 text-[11px] text-gray-500 line-clamp-2">${esc(p.summary)}</p>` : ''}
                </button>`;
            }).join('');
        }

        function renderDetail(plan) {
            const detailEl = $('comboPlansDetail');
            if (!detailEl) return;
            if (!plan) {
                detailEl.innerHTML = `<p class="text-sm text-gray-500">${esc(uiTx('请选择一个组合方案'))}</p>`;
                return;
            }
            const pair = coreApi.formatComboPlanLangPair?.(plan) || '';
            const mode = coreApi.translateModeLabel?.(plan.translateMode) || plan.translateMode;
            const proLine = plan.requiresPro
                ? `<p class="text-xs text-amber-700 font-medium">◆ ${esc(uiTx('需 Pro 解锁'))}</p>`
                : '';
            const officialLine = plan.official
                ? `<p class="text-xs text-violet-700 font-medium">${esc(uiTx('官方推荐'))}</p>`
                : '';
            const models = (plan.models || []).map((m) => `<li class="text-xs text-gray-700">${esc(m)}</li>`).join('');
            detailEl.innerHTML = `
                <h4 class="text-sm font-semibold text-gray-900">${esc(plan.name)}</h4>
                ${officialLine}
                ${proLine}
                <p class="text-xs text-gray-600 mt-2 leading-relaxed">${esc(plan.description || plan.summary || '')}</p>
                <dl class="mt-3 space-y-1.5 text-xs text-gray-700">
                    <div class="flex gap-2"><dt class="text-gray-500 shrink-0">方向</dt><dd>${esc(pair)}</dd></div>
                    <div class="flex gap-2"><dt class="text-gray-500 shrink-0">译法</dt><dd>${esc(mode)}</dd></div>
                    <div class="flex gap-2"><dt class="text-gray-500 shrink-0">硬件</dt><dd>${esc(plan.hardware?.label || '')}</dd></div>
                    <div class="flex gap-2"><dt class="text-gray-500 shrink-0">识别</dt><dd>${esc(plan.options?.engineAsrModel || '—')}</dd></div>
                    <div class="flex gap-2"><dt class="text-gray-500 shrink-0">翻译模型</dt><dd>${esc(plan.options?.engineLlmMtModel || uiTx('自动匹配') || '自动')}</dd></div>
                    ${coreApi.polishModelId?.(plan) ? `<div class="flex gap-2"><dt class="text-gray-500 shrink-0">润色模型</dt><dd>${esc(coreApi.polishModelId(plan))}</dd></div>` : ''}
                </dl>
                ${models ? `<p class="mt-3 text-[11px] font-medium text-gray-600">${esc(uiTx('所需模型'))}</p><ul class="mt-1 space-y-0.5 list-disc list-inside">${models}</ul>` : ''}
            `;
            const browseApply = $('comboPlansBrowseApplyBtn');
            if (browseApply) browseApply.disabled = phase === 'downloading' || !plan?.id;
        }

        function paintRecommendCard(rec, plan) {
            const card = $('comboRecCard');
            const applyBtn = $('comboPlansApplyBtn');
            if (!card || !rec?.plan) return;
            const p = plan || rec.plan;
            selectedId = p.id;
            const asr = p.options?.engineAsrModel || '—';
            const mt = p.options?.engineLlmMtModel || '';
            const polish = coreApi.polishModelId?.(p) || '';
            const mode = coreApi.translateModeLabel?.(p.translateMode, { withProMark: false }) || p.translateMode;
            const chip = typeof recommendApi.buildActiveComboChipLabel === 'function'
                ? recommendApi.buildActiveComboChipLabel(p)
                : (rec.chipLabel || p.name);
            const reasons = (rec.reasonLines || []).map((line) => `<li>${esc(line)}</li>`).join('');
            const official = p.official
                ? `<span class="combo-rec-badge">${esc(uiTx('官方'))}</span>`
                : '';
            const pro = p.requiresPro
                ? `<span class="combo-rec-badge combo-rec-badge-pro">Pro</span>`
                : '';
            card.innerHTML = `
                <div class="combo-rec-card-head">
                    <div class="min-w-0">
                        <p class="combo-rec-card-kicker">${esc(uiTx('为你推荐'))}</p>
                        <h4 class="combo-rec-card-title">${esc(chip)} ${official}${pro}</h4>
                    </div>
                </div>
                <p class="combo-rec-card-name">${esc(p.name)}</p>
                <dl class="combo-rec-card-dl">
                    <div><dt>${esc(uiTx('识别'))}</dt><dd>${esc(asr)}</dd></div>
                    <div><dt>${esc(uiTx('翻译'))}</dt><dd>${esc(mt ? `${mode} · ${mt}` : mode)}</dd></div>
                    ${polish ? `<div><dt>${esc(uiTx('润色'))}</dt><dd>${esc(polish)}</dd></div>` : ''}
                    <div><dt>${esc(uiTx('硬件'))}</dt><dd>${esc(p.hardware?.label || '')}</dd></div>
                </dl>
                ${reasons ? `<ul class="combo-rec-reasons">${reasons}</ul>` : ''}
            `;
            if (applyBtn) {
                applyBtn.disabled = phase === 'downloading';
                applyBtn.textContent = phase === 'downloading'
                    ? uiTx('下载中…')
                    : uiTx('应用并补齐模型');
            }
        }

        function renderRecommendCard(probeOverride = null) {
            const card = $('comboRecCard');
            const applyBtn = $('comboPlansApplyBtn');
            if (!card) return;
            if (typeof recommendApi.recommendComboPlan !== 'function') {
                card.innerHTML = `<p class="text-sm text-red-600">${esc(uiTx('推荐模块未加载'))}</p>`;
                if (applyBtn) applyBtn.disabled = true;
                return;
            }
            const probe = probeOverride || hardwareProbeFromCache();
            lastRecommend = recommendApi.recommendComboPlan(plans, {
                ...recommendPrefs,
                entitled: getAdvancedEntitled(),
                ...probe,
            });
            const rec = lastRecommend;
            if (!rec?.plan) {
                card.innerHTML = `<p class="text-sm text-gray-600">${esc(rec?.error || uiTx('暂无匹配方案，可浏览全部配方'))}</p>`;
                selectedId = '';
                if (applyBtn) applyBtn.disabled = true;
                return;
            }
            selectedId = rec.plan.id;
            const cached = fullPlanCache.get(selectedId);
            paintRecommendCard(rec, cached || rec.plan);
            if (!cached || !cached.options?.engineAsrModel) {
                void (async () => {
                    const res = await electron?.comboPlansGet?.({ id: selectedId });
                    if (!res?.ok || !res.plan) return;
                    if (selectedId !== String(res.plan.id || '')) return;
                    const full = coreApi.normalizeComboPlan?.(res.plan) || res.plan;
                    fullPlanCache.set(selectedId, full);
                    if (lastRecommend?.plan?.id === selectedId) {
                        lastRecommend = { ...lastRecommend, plan: full, chipLabel: recommendApi.buildActiveComboChipLabel?.(full) || lastRecommend.chipLabel };
                        paintRecommendCard(lastRecommend, full);
                    }
                })();
            }
        }

        async function refreshRecommend({ forceHardware = false } = {}) {
            syncRecommendChipsDom();
            const card = $('comboRecCard');
            if (card && (!lastHardwareProbe || forceHardware)) {
                card.innerHTML = `<p class="text-sm text-gray-500">${esc(uiTx('正在检测本机显存…'))}</p>`;
            }
            const probe = await ensureHardwareProbe({ force: forceHardware });
            renderRecommendCard(probe);
        }

        function setPhase(next) {
            phase = next;
            const progressWrap = $('comboPlansProgressWrap');
            const applyBtn = $('comboPlansApplyBtn');
            const browseApply = $('comboPlansBrowseApplyBtn');
            if (progressWrap) {
                const show = next === 'downloading';
                progressWrap.classList.toggle('hidden', !show);
                progressWrap.hidden = !show;
            }
            if (applyBtn) {
                applyBtn.disabled = next === 'downloading' || !selectedId;
                applyBtn.textContent = next === 'downloading'
                    ? uiTx('下载中…')
                    : uiTx('应用并补齐模型');
            }
            if (browseApply) {
                browseApply.disabled = next === 'downloading' || !selectedId;
                browseApply.textContent = next === 'downloading'
                    ? uiTx('下载中…')
                    : uiTx('应用此方案');
            }
        }

        function setProgress(pct, message) {
            const bar = $('comboPlansProgressBar');
            const pctEl = $('comboPlansProgressPct');
            const textEl = $('comboPlansProgressText');
            const width = Math.max(0, Math.min(100, Number(pct) || 0));
            if (bar) bar.style.width = `${width}%`;
            if (pctEl) pctEl.textContent = Number.isFinite(Number(pct)) ? `${Math.round(width)}%` : '…';
            if (textEl) textEl.textContent = String(message || uiTx('正在下载模型…'));
        }

        async function ensureCatalog() {
            try {
                await refreshEngineModels({ silent: true });
            } catch { /* ignore */ }
            return getCachedEngineModels() || [];
        }

        function seedRecommendPrefsFromForm() {
            const lang = typeof recommendApi.normalizeLanguage === 'function'
                ? recommendApi.normalizeLanguage(getFormLanguage())
                : String(getFormLanguage() || 'ja');
            const tgt = typeof recommendApi.normalizeTargetLang === 'function'
                ? recommendApi.normalizeTargetLang(getFormTargetLang())
                : String(getFormTargetLang() || 'zh-Hans');
            recommendPrefs = {
                ...(typeof recommendApi.emptyRecommendPrefs === 'function'
                    ? recommendApi.emptyRecommendPrefs()
                    : recommendPrefs),
                language: lang || 'ja',
                subtitleTargetLang: tgt || 'zh-Hans',
                qualityBias: 'quality',
                translateDepth: 'auto',
            };
        }

        async function loadPlans({ forceRefresh = true } = {}) {
            const statusEl = $('comboPlansStatus');
            if (statusEl) statusEl.textContent = uiTx('正在加载方案…');
            let res = null;
            try {
                res = forceRefresh
                    ? await electron?.comboPlansRefresh?.()
                    : await electron?.comboPlansList?.({ forceRefresh: true });
                if ((!res || res.ok === false) && electron?.comboPlansList) {
                    res = await electron.comboPlansList({ forceRefresh: true });
                }
            } catch (err) {
                if (statusEl) statusEl.textContent = err?.message || String(err);
                plans = [];
                renderList();
                await refreshRecommend({ forceHardware: true });
                return;
            }
            if (!res?.plans?.length) {
                if (statusEl) statusEl.textContent = res?.error || uiTx('未获取到组合方案');
                plans = [];
                renderList();
                await refreshRecommend({ forceHardware: true });
                return;
            }
            plans = (res.plans || [])
                .map((p) => coreApi.normalizeComboPlan?.(p) || p)
                .filter(Boolean);
            if (statusEl) {
                const src = res.source === 'cdn' ? 'CDN'
                    : res.source === 'samples' ? uiTx('本地示例')
                        : res.source === 'cache' ? uiTx('缓存')
                            : '';
                const base = src
                    ? uiTf('已加载 {count} 个方案（{source}）', { count: plans.length, source: src })
                    : uiTf('已加载 {count} 个方案', { count: plans.length });
                statusEl.textContent = viewMode === 'recommend'
                    ? uiTx('按片源与本机显存给出一条推荐')
                    : base;
                if (res.error && res.source !== 'cdn') {
                    statusEl.textContent += ` · ${res.error}`;
                }
            }
            renderList();
            await refreshRecommend({ forceHardware: true });
            if (viewMode === 'browse' && selectedId) await selectPlan(selectedId, { silent: true });
            syncChipLabel();
        }

        async function selectPlan(id, { silent = false } = {}) {
            selectedId = String(id || '').trim();
            pendingPlan = null;
            if (phase !== 'downloading') setPhase('browse');
            renderList();
            let plan = fullPlanCache.get(selectedId);
            if (!plan) {
                const index = plans.find((p) => p.id === selectedId);
                renderDetail(index || null);
                const res = await electron?.comboPlansGet?.({ id: selectedId });
                if (res?.ok && res.plan) {
                    plan = coreApi.normalizeComboPlan?.(res.plan) || res.plan;
                    fullPlanCache.set(selectedId, plan);
                } else if (!silent && res?.error) {
                    showToast(res.error, 'warn');
                }
            }
            renderDetail(plan || plans.find((p) => p.id === selectedId) || null);
        }

        async function resolveFullPlan() {
            if (!selectedId) return null;
            let plan = fullPlanCache.get(selectedId);
            if (!plan) {
                const res = await electron?.comboPlansGet?.({ id: selectedId });
                if (res?.ok && res.plan) {
                    plan = coreApi.normalizeComboPlan?.(res.plan) || res.plan;
                    fullPlanCache.set(selectedId, plan);
                }
            }
            if (!plan) {
                plan = plans.find((p) => p.id === selectedId) || lastRecommend?.plan || null;
            }
            return plan || null;
        }

        function findMissing(plan, catalog) {
            const ids = typeof coreApi.collectRequiredModelIds === 'function'
                ? coreApi.collectRequiredModelIds(plan)
                : (plan.models || []);
            if (typeof missingApi.findMissingCatalogModels === 'function') {
                return missingApi.findMissingCatalogModels(ids, catalog) || [];
            }
            const installed = new Set(
                (catalog || []).filter((m) => m?.installed && !m?.incomplete).map((m) => String(m.id || '')),
            );
            return ids.filter((id) => id && !installed.has(id)).map((id) => ({ id }));
        }

        async function beginApplyFlow() {
            const plan = await resolveFullPlan();
            if (!plan) {
                showToast(uiTx('无法加载方案详情'), 'warn');
                return;
            }
            if (plan.requiresPro && !getAdvancedEntitled()) {
                await promptProUnlock({ featureLabel: uiTx('组合方案（智能/混合翻译）') });
                return;
            }
            const catalog = await ensureCatalog();
            const missing = findMissing(plan, catalog);
            const missingIds = missing.map((m) => String(m.id || m).trim()).filter(Boolean);
            const polishId = typeof coreApi.polishModelId === 'function'
                ? coreApi.polishModelId(plan)
                : '';
            let polishMissing = false;
            if (polishId) {
                try {
                    const status = await electron?.transubAdvancedManagedLlmStatus?.();
                    const row = (status?.catalog || []).find((m) => String(m?.id || '') === polishId);
                    polishMissing = !(row?.installed && !row?.incomplete && !row?.installError);
                } catch {
                    polishMissing = true;
                }
            }
            const downloadCount = missingIds.length + (polishMissing ? 1 : 0);
            const lines = typeof coreApi.buildConfirmSummaryLines === 'function'
                ? coreApi.buildConfirmSummaryLines(plan)
                : [plan.name];
            if (downloadCount) {
                lines.push('', uiTf('将下载缺失模型（{count}）：', { count: downloadCount }));
                lines.push(...missingIds.map((id) => `· ${id}`));
                if (polishMissing) lines.push(`· ${polishId}（润色）`);
            } else {
                lines.push('', uiTx('所需模型已就绪。'));
            }
            const ok = await appConfirm({
                title: uiTx('应用组合方案'),
                message: lines.join('\n'),
                primaryLabel: downloadCount ? uiTx('确定并下载') : uiTx('确定应用'),
                secondaryLabel: uiTx('取消'),
            });
            if (!ok) return;

            pendingPlan = { ...plan, _missing: missingIds, _polishMissing: polishMissing };
            if (!downloadCount) {
                await commitApply(plan);
                return;
            }
            setPhase('downloading');
            setProgress(0, uiTf('正在下载 {count} 个模型…', { count: downloadCount }));
            if (downloadUnsub) {
                try { downloadUnsub(); } catch { /* ignore */ }
                downloadUnsub = null;
            }
            if (missingIds.length && electron?.onEngineDownloadProgress) {
                downloadUnsub = electron.onEngineDownloadProgress((p) => {
                    if (phase !== 'downloading') return;
                    const sizeLine = formatApi.formatEngineDownloadSizeLine?.(p) || '';
                    const msg = [p.message || uiTx('下载中…'), sizeLine].filter(Boolean).join(' · ');
                    setProgress(p.pct ?? p.percent, msg);
                });
            }
            try {
                if (missingIds.length) {
                    const res = await downloadEngineModels({ modelIds: missingIds, force: false });
                    if (res?.ok === false) {
                        showToast(res.error || uiTx('模型下载失败'), 'err');
                        appendLog(res.error || '组合方案模型下载失败', 'err');
                        setPhase('browse');
                        return;
                    }
                    await ensureCatalog();
                    const still = findMissing(plan, getCachedEngineModels());
                    if (still.length) {
                        showToast(uiTf('仍缺模型：{ids}', { ids: still.map((m) => m.id || m).join('、') }), 'warn');
                        setPhase('browse');
                        return;
                    }
                }
                if (polishMissing && polishId) {
                    if (downloadUnsub) {
                        try { downloadUnsub(); } catch { /* ignore */ }
                        downloadUnsub = null;
                    }
                    if (electron?.onAdvancedManagedLlmProgress) {
                        downloadUnsub = electron.onAdvancedManagedLlmProgress((p) => {
                            if (phase !== 'downloading') return;
                            setProgress(p?.pct, p?.message || uiTx('正在下载润色模型…'));
                        });
                    }
                    setProgress(0, uiTf('正在下载润色模型 {id}…', { id: polishId }));
                    const pulled = await electron?.transubAdvancedManagedLlmPull?.({ modelId: polishId });
                    if (!pulled?.ok) {
                        showToast(pulled?.error || uiTx('润色模型下载失败'), 'err');
                        setPhase('browse');
                        return;
                    }
                }
                setProgress(100, uiTx('下载完成，正在应用…'));
                await commitApply(plan);
            } catch (err) {
                showToast(err?.message || String(err), 'err');
                setPhase('browse');
            } finally {
                if (downloadUnsub) {
                    try { downloadUnsub(); } catch { /* ignore */ }
                    downloadUnsub = null;
                }
            }
        }

        async function commitApply(planArg) {
            const plan = planArg || pendingPlan;
            if (!plan) return;
            if (plan.requiresPro && !getAdvancedEntitled()) {
                await promptProUnlock({ featureLabel: uiTx('组合方案（智能/混合翻译）') });
                return;
            }
            const patch = typeof coreApi.buildApplyOptionsPatch === 'function'
                ? coreApi.buildApplyOptionsPatch(plan)
                : { ...(plan.options || {}), activeComboPlanId: plan.id };
            const current = buildSavedOptionsFromForm() || {};
            const next = { ...current, ...patch };
            await applyOptionsToForm(next);
            setActiveComboPlanId(plan.id);
            const opts = {
                ...buildSavedOptionsFromForm(),
                ...patch,
                activeComboPlanId: plan.id,
            };
            const saveRes = await saveOptions(opts);
            const polishId = typeof coreApi.polishModelId === 'function'
                ? coreApi.polishModelId(plan)
                : '';
            if (polishId && electron?.transubAdvancedManagedLlmSelect) {
                const sel = await electron.transubAdvancedManagedLlmSelect({
                    modelId: polishId,
                    role: 'smartTranslate',
                });
                if (sel?.ok === false) {
                    showToast(sel.error || uiTx('无法选用润色模型'), 'warn');
                }
            }
            if (saveRes?.ok === true) {
                setSavedOptionsSnapshot(opts);
                markSettingsDirty(false);
                showToast(uiTf('已应用方案「{name}」', { name: plan.name }), 'ok');
                appendLog(`已应用组合方案：${plan.name}`, 'ok');
            } else {
                markSettingsDirty(true);
                showToast(uiTx('已应用到表单，请保存设置'), 'warn');
            }
            updateParamsSummary();
            syncParamsModeChipUi();
            syncTranslateChipUi();
            syncChipLabel();
            pendingPlan = null;
            setPhase('browse');
            closeModal();
        }

        async function openModelSelectHelp() {
            const ok = await appConfirm({
                title: uiTx('选模求助'),
                message: uiTx('是否打开 Transub 官方模型选择求助页面？可按你的需求由人工推荐模型组合。'),
                primaryLabel: uiTx('打开'),
                secondaryLabel: uiTx('取消'),
            });
            if (!ok) return;
            try {
                const res = await electron?.openExternal?.(MODEL_SELECT_HELP_URL);
                if (res?.ok === false) {
                    showToast(res?.error || uiTx('无法打开选模求助页面'), 'err');
                    return;
                }
                showToast(uiTx('已在浏览器中打开选模求助页面'), 'ok');
            } catch (err) {
                showToast(err?.message || uiTx('无法打开选模求助页面'), 'err');
            }
        }

        function openModal() {
            const modal = $('comboPlansModal');
            if (!modal) return;
            modal.classList.remove('hidden');
            modal.classList.add('flex');
            modal.hidden = false;
            modal.setAttribute('aria-hidden', 'false');
            seedRecommendPrefsFromForm();
            setViewMode('recommend');
            syncRecommendChipsDom();
            void loadPlans({ forceRefresh: true });
        }

        function closeModal() {
            const modal = $('comboPlansModal');
            if (!modal) return;
            modal.classList.add('hidden');
            modal.classList.remove('flex');
            modal.hidden = true;
            modal.setAttribute('aria-hidden', 'true');
            if (downloadUnsub) {
                try { downloadUnsub(); } catch { /* ignore */ }
                downloadUnsub = null;
            }
            if (phase === 'downloading') setPhase('browse');
        }

        function bind() {
            if (bound || typeof document === 'undefined') return;
            bound = true;
            document.addEventListener('input', (e) => {
                if (e.target?.id !== 'comboPlansSearch') return;
                renderList();
            });
            document.addEventListener('click', (e) => {
                const chip = e.target?.closest?.('#comboPlanChipBtn');
                if (!chip) return;
                e.preventDefault();
                e.stopPropagation();
                openModal();
            }, true);
            document.addEventListener('click', (e) => {
                const helpBtn = e.target?.closest?.('#modelsPickHelpBtn');
                if (!helpBtn) return;
                e.preventDefault();
                e.stopPropagation();
                void openModelSelectHelp().catch((err) => {
                    showToast(err?.message || uiTx('无法打开选模求助页面'), 'err');
                });
            }, true);
            document.addEventListener('click', (e) => {
                const apply = e.target?.closest?.('#comboPlansApplyBtn, #comboPlansBrowseApplyBtn');
                if (apply) {
                    e.preventDefault();
                    if (apply.disabled || phase === 'downloading') return;
                    apply.textContent = uiTx('准备中…') || '准备中…';
                    void beginApplyFlow().catch((err) => {
                        showToast(err?.message || String(err), 'err');
                        setPhase('browse');
                    });
                    return;
                }
                const btn = e.target?.closest?.('button');
                const id = btn?.id || '';
                if (id === 'comboPlansCloseBtn') {
                    e.preventDefault();
                    closeModal();
                    return;
                }
                if (id === 'comboPlansRefreshBtn') {
                    e.preventDefault();
                    lastHardwareProbe = null;
                    void loadPlans({ forceRefresh: true });
                    return;
                }
                if (id === 'comboPlansClearFiltersBtn') {
                    e.preventDefault();
                    resetFiltersDom();
                    renderList();
                    return;
                }
                if (id === 'comboPlansBrowseToggleBtn') {
                    e.preventDefault();
                    setViewMode('browse');
                    renderList();
                    if (selectedId) void selectPlan(selectedId, { silent: true });
                    return;
                }
                if (id === 'comboPlansBackToRecommendBtn') {
                    e.preventDefault();
                    setViewMode('recommend');
                    void refreshRecommend({ forceHardware: false });
                    return;
                }
                const recChip = e.target?.closest?.('.combo-rec-chip');
                if (recChip && recChip.closest?.('#comboPlansRecommendView')) {
                    e.preventDefault();
                    const group = recChip.closest?.('[data-rec-key]');
                    const key = group?.getAttribute?.('data-rec-key');
                    const value = recChip.getAttribute('data-rec-value') || '';
                    if (!key) return;
                    if (key === 'translateDepth' && value === 'better' && !getAdvancedEntitled()) {
                        void promptProUnlock({ featureLabel: uiTx('高质量（混合翻译）') });
                    }
                    recommendPrefs = {
                        ...recommendPrefs,
                        [key]: value,
                    };
                    if (key === 'language') {
                        recommendPrefs.language = typeof recommendApi.normalizeLanguage === 'function'
                            ? recommendApi.normalizeLanguage(value)
                            : value;
                    }
                    void refreshRecommend({ forceHardware: false });
                    return;
                }
                const filterChip = e.target?.closest?.('.combo-plan-filter-chip');
                if (filterChip && filterChip.closest?.('#comboPlansFilters')) {
                    e.preventDefault();
                    const key = filterChip.getAttribute('data-filter-key');
                    if (!key) return;
                    setFilterChip(key, filterChip.getAttribute('data-filter-value') || '');
                    renderList();
                    return;
                }
                const planBtn = e.target?.closest?.('[data-combo-plan-id]');
                if (planBtn && planBtn.closest?.('#comboPlansList')) {
                    void selectPlan(planBtn.getAttribute('data-combo-plan-id'));
                    return;
                }
                if (e.target?.id === 'comboPlansModal') closeModal();
            });
        }

        function syncFromOptions(options = {}) {
            if (Object.prototype.hasOwnProperty.call(options, 'activeComboPlanId')) {
                setActiveComboPlanId(String(options.activeComboPlanId || '').trim());
            }
            syncChipLabel();
        }

        return {
            bind,
            openModal,
            closeModal,
            loadPlans,
            syncChipLabel,
            syncFromOptions,
            getActiveComboPlanId,
            setActiveComboPlanId,
            refreshRecommend,
        };
    }

    return { createComboPlansUi };
}));
