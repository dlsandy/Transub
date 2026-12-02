/**
 * Combo-plan one-click recommender: hardware tier + 3 prefs → single best plan.
 */
(function (global, factory) {
    const api = factory(global);
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubComboPlansRecommend = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function comboPlansRecommendFactory(global) {
    const TIER_ORDER = Object.freeze(['cpu', 'low', 'balanced', 'quality']);
    const QUALITY_BIAS_LABELS = Object.freeze({
        auto: '自动',
        fast: '速度',
        balanced: '平衡',
        quality: '质量',
    });
    const DEPTH_LABELS = Object.freeze({
        auto: '按授权',
        free: '免费推理',
        better: '高质量（Pro）',
    });

    function comboPlansApi() {
        return (global && global.TransubComboPlans) || {};
    }

    function clampTier(raw) {
        const t = String(raw || '').trim().toLowerCase();
        return TIER_ORDER.includes(t) ? t : 'balanced';
    }

    function tierIndex(tier) {
        const i = TIER_ORDER.indexOf(clampTier(tier));
        return i >= 0 ? i : 2;
    }

    function normalizeLanguage(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (!s || s === 'auto' || s === 'detect') return 'ja';
        if (s === 'jp' || s === 'jpn') return 'ja';
        if (s === 'eng' || s === 'en-us' || s === 'en-gb') return 'en';
        if (s === 'kor' || s === 'kr') return 'ko';
        if (s === 'zh-cn' || s === 'zh-hans' || s === 'cmn' || s === 'chinese') return 'zh';
        if (s === 'zh-yue' || s === 'yue-hk' || s === 'cantonese') return 'yue';
        if (s === 'zh-hant' || s === 'zh-tw' || s === 'zh-hk') return 'zh';
        return s;
    }

    function normalizeTargetLang(raw) {
        const s = String(raw || '').trim();
        if (!s) return 'zh-Hans';
        if (/^zh[-_]?hant/i.test(s) || /^zh[-_]?tw$/i.test(s)) return 'zh-Hant';
        if (/^zh/i.test(s)) return 'zh-Hans';
        if (/^en/i.test(s)) return 'en';
        if (/^ja/i.test(s)) return 'ja';
        if (/^ko/i.test(s)) return 'ko';
        return s;
    }

    function normalizeQualityBias(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (s === 'fast' || s === 'speed' || s === 'low' || s === 'perf') return 'fast';
        if (s === 'quality' || s === 'best' || s === 'qual') return 'quality';
        if (s === 'balanced' || s === 'bal' || s === 'stable') return 'balanced';
        return 'auto';
    }

    function normalizeTranslateDepth(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (s === 'free' || s === 'llm' || s === 'inference') return 'free';
        if (s === 'better' || s === 'pro' || s === 'smart' || s === 'hybrid') return 'better';
        return 'auto';
    }

    /**
     * Map VRAM / CUDA presence → combo hardware tier.
     * Aligns with combo-plans-samples README: low <8, balanced 8–12, quality >12.
     */
    function coerceVramGb(probe = {}) {
        const p = probe && typeof probe === 'object' ? probe : {};
        let vramGb = Number(p.vramGb);
        if (!(vramGb > 0) && Number(p.vramMb) > 0) vramGb = Number(p.vramMb) / 1024;
        if (!(vramGb > 0) && Number(p.vramMiB) > 0) vramGb = Number(p.vramMiB) / 1024;
        if (!(vramGb > 0) && Number(p.memTotalMiB) > 0) vramGb = Number(p.memTotalMiB) / 1024;
        if (!(vramGb > 0) && Number(p.gpuTotalMiB) > 0) vramGb = Number(p.gpuTotalMiB) / 1024;
        if (!(vramGb > 0) && p.gpu && typeof p.gpu === 'object') {
            if (Number(p.gpu.memTotalMiB) > 0) vramGb = Number(p.gpu.memTotalMiB) / 1024;
            else if (Number(p.gpu.vramMb) > 0) vramGb = Number(p.gpu.vramMb) / 1024;
        }
        return Number.isFinite(vramGb) && vramGb > 0 ? vramGb : 0;
    }

    function inferHardwareTierFromProbe(probe = {}) {
        const p = probe && typeof probe === 'object' ? probe : {};
        const vramGb = coerceVramGb(p);
        const deviceHint = String(p.device || '').trim().toLowerCase();
        const forceCpu = deviceHint === 'cpu' || p.preferCuda === false;
        const gpuName = String(p.gpuName || p.name || p.gpu?.name || '').trim();
        const hasGpu = !forceCpu && (
            p.hasGpu === true
            || p.hasDiscreteGpu === true
            || p.hasCuda === true
            || p.hasRocm === true
            || p.hasXpu === true
            || !!gpuName
            || vramGb > 0
        );

        if (forceCpu || !hasGpu || !(vramGb > 0)) {
            return {
                tier: 'cpu',
                vramGb: vramGb > 0 ? vramGb : 0,
                reason: forceCpu
                    ? '设备已选 CPU，按 CPU 档匹配'
                    : (gpuName && !(vramGb > 0)
                        ? `已检测到 ${gpuName}，但未读到显存容量，暂按 CPU 档；可点刷新重试`
                        : '未检测到可用独显显存，按 CPU 档匹配'),
            };
        }
        if (vramGb < 8) {
            return {
                tier: 'low',
                vramGb,
                reason: `本机约 ${formatGb(vramGb)}GB 显存 → 性能档`,
            };
        }
        if (vramGb <= 12) {
            return {
                tier: 'balanced',
                vramGb,
                reason: `本机约 ${formatGb(vramGb)}GB 显存 → 均衡档`,
            };
        }
        return {
            tier: 'quality',
            vramGb,
            reason: `本机约 ${formatGb(vramGb)}GB 显存 → 质量档`,
        };
    }

    function formatGb(n) {
        const v = Number(n);
        if (!Number.isFinite(v)) return '?';
        return v >= 10 ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '');
    }

    /**
     * Resolve the tier we will look for, given detected capacity + user quality bias.
     * Never picks a tier above what VRAM can support (except cpu→low when GPU exists).
     */
    function resolvePreferredTier(detected, qualityBias) {
        const det = clampTier(detected?.tier || 'balanced');
        const bias = normalizeQualityBias(qualityBias);
        const vramGb = Number(detected?.vramGb);
        let preferred = det;
        if (bias === 'fast') preferred = 'low';
        else if (bias === 'balanced') preferred = 'balanced';
        else if (bias === 'quality') preferred = 'quality';
        else preferred = det;

        if (det === 'cpu') {
            return {
                preferredTier: 'cpu',
                runnableMaxTier: 'cpu',
                steppedDown: bias !== 'auto' && bias !== 'fast',
                stepReason: bias !== 'auto' && preferred !== 'cpu'
                    ? '本机无独显，已改为 CPU 配方'
                    : '',
            };
        }

        // Cap preferred by detected capacity.
        let capped = preferred;
        if (tierIndex(preferred) > tierIndex(det)) {
            capped = det;
        }
        // Soft VRAM gate for quality featured plans later; tier itself follows README bands.
        const steppedDown = capped !== preferred;
        let stepReason = '';
        if (steppedDown) {
            const api = comboPlansApi();
            const want = api.hardwareTierLabel?.(preferred) || preferred;
            const got = api.hardwareTierLabel?.(capped) || capped;
            stepReason = Number.isFinite(vramGb) && vramGb > 0
                ? `显存约 ${formatGb(vramGb)}GB，无法稳定跑「${want}」，已降为「${got}」`
                : `本机能力不足「${want}」，已降为「${got}」`;
        }
        return {
            preferredTier: capped,
            runnableMaxTier: det,
            steppedDown,
            stepReason,
        };
    }

    function resolveTranslateMode(translateDepth, entitled) {
        const depth = normalizeTranslateDepth(translateDepth);
        const pro = !!entitled;
        if (depth === 'free') {
            return { mode: 'llm', depth: 'free', note: '免费推理翻译' };
        }
        if (depth === 'better') {
            if (pro) return { mode: 'smart', depth: 'better', note: '混合翻译（高质量，需 Pro）' };
            return { mode: 'llm', depth: 'free', note: '未解锁 Pro，改用免费推理' };
        }
        // auto
        if (pro) return { mode: 'smart', depth: 'better', note: '已解锁 Pro，默认混合翻译' };
        return { mode: 'llm', depth: 'free', note: '免费版默认推理翻译' };
    }

    function emptyRecommendPrefs() {
        return {
            language: 'ja',
            subtitleTargetLang: 'zh-Hans',
            qualityBias: 'quality',
            translateDepth: 'auto',
        };
    }

    function normalizeRecommendPrefs(raw = {}) {
        const base = emptyRecommendPrefs();
        const src = raw && typeof raw === 'object' ? raw : {};
        return {
            language: normalizeLanguage(src.language != null ? src.language : base.language),
            subtitleTargetLang: normalizeTargetLang(
                src.subtitleTargetLang != null ? src.subtitleTargetLang : base.subtitleTargetLang,
            ),
            qualityBias: normalizeQualityBias(src.qualityBias != null ? src.qualityBias : base.qualityBias),
            translateDepth: normalizeTranslateDepth(
                src.translateDepth != null ? src.translateDepth : base.translateDepth,
            ),
        };
    }

    function planRunnableOnVram(plan, vramGb) {
        const min = Number(plan?.hardware?.minVramGb);
        if (!(min > 0)) return true;
        if (!(Number.isFinite(vramGb) && vramGb > 0)) {
            // Unknown VRAM: allow non-extreme plans; still allow if tier is cpu/low/balanced.
            const tier = clampTier(plan?.hardware?.tier);
            return tier !== 'quality' || min <= 12;
        }
        return vramGb + 0.05 >= min;
    }

    function scorePlan(plan, ctx) {
        if (!plan || !plan.id) return -1e9;
        const tier = clampTier(plan.hardware?.tier);
        const wantTier = clampTier(ctx.preferredTier);
        const maxTier = clampTier(ctx.runnableMaxTier);
        if (tierIndex(tier) > tierIndex(maxTier) && tier !== 'cpu') return -1e9;
        if (!planRunnableOnVram(plan, ctx.vramGb)) return -1e9;

        let score = 0;
        const tierDelta = Math.abs(tierIndex(tier) - tierIndex(wantTier));
        if (tierDelta === 0) score += 100;
        else if (tierDelta === 1) score += 70;
        else if (tierDelta === 2) score += 40;
        else score += 10;

        if (String(plan.subtitleTargetLang || '') === String(ctx.subtitleTargetLang || '')) score += 25;
        else if (/^zh/i.test(String(plan.subtitleTargetLang || '')) && /^zh/i.test(String(ctx.subtitleTargetLang || ''))) {
            score += 8;
        }

        if (plan.official === true) score += 55;
        if (plan.featured === true) score += 20;

        // Prefer changelog / product official recipes when eligible.
        const id = String(plan.id || '');
        if (ctx.mode === 'smart' && ctx.language === 'ja') {
            const vram = Number(ctx.vramGb) || 0;
            const wantQuality = wantTier === 'quality';
            // Pro「质量」取向且显存 ≥10GB：优先 Hy-MT2 30B MoE（Compact / Quality），压过 GalTransl 质量档。
            if (id === 'ja-smart-hymt-quality' && vram >= 16) {
                score += wantQuality ? 130 : 95;
            } else if (id === 'ja-smart-hymt-compact' && vram >= 10) {
                score += wantQuality ? 125 : (vram < 16 ? 92 : 70);
            } else if (id === 'ja-smart-hymt-mini' && vram >= 8 && vram < 10) {
                score += 88;
            } else if (id === 'ja-smart-10-12' && vram >= 10 && vram < 14) {
                score += wantQuality ? 20 : 55;
            } else if (id === 'ja-smart-qual' && wantQuality) {
                // Fallback only when MoE is not runnable (<10GB after step-down, or missing plans).
                score += vram >= 10 ? 10 : 30;
            }
        }
        if (ctx.mode === 'llm' && ctx.language === 'ja' && id === 'ja-llm-bal' && wantTier === 'balanced') {
            score += 40;
        }
        if (ctx.language === 'yue' && id.startsWith('yue-') && plan.official) score += 35;

        // Prefer matrix row over external when depth is free/better.
        if (String(plan.translateMode) === 'external') score -= 40;

        // Slightly prefer higher minVram within same tier (more capable recipe).
        const minV = Number(plan.hardware?.minVramGb) || 0;
        score += Math.min(12, minV);

        return score;
    }

    function humanModelShort(id) {
        const chip = global && global.TransubTranslateModeChip;
        if (chip && typeof chip.shortMtModelChipLabel === 'function') {
            const label = chip.shortMtModelChipLabel(id, { auto: false });
            if (label && label !== '自动') return label;
        }
        const s = String(id || '').trim();
        if (!s) return '';
        if (/galtransl/i.test(s)) return 'GalTransl';
        if (/sakura-1\.5b/i.test(s)) return 'Sakura 1.5B';
        if (/hy-mt2-30b/i.test(s)) return 'Hy-MT2 30B';
        if (/hy-mt2/i.test(s)) return 'Hy-MT2';
        if (/anime-whisper/i.test(s)) return 'Anime Whisper';
        if (/qwen3-asr/i.test(s)) return 'Qwen3-ASR';
        if (/sensevoice/i.test(s)) return 'SenseVoice';
        if (/qwen3-14b-abliterated/i.test(s)) return 'Huihui Qwen3 14B';
        if (/qwen3-8b-abliterated/i.test(s)) return 'Huihui Qwen3 8B';
        if (/qwen3-4b-abliterated/i.test(s)) return 'Huihui Qwen3 4B';
        if (/qwen3-14b/i.test(s)) return 'Huihui Qwen3 14B';
        if (/qwen3-8b/i.test(s)) return 'Huihui Qwen3 8B';
        if (/qwen3-4b/i.test(s)) return 'Huihui Qwen3 4B';
        return s.length > 22 ? `${s.slice(0, 20)}…` : s;
    }

    function buildActiveComboChipLabel(plan) {
        const api = comboPlansApi();
        const p = typeof api.normalizeComboPlan === 'function'
            ? api.normalizeComboPlan(plan)
            : plan;
        if (!p) return '';
        const lang = api.languageLabel?.(p.language) || p.language || '';
        const tier = api.hardwareTierLabel?.(p.hardware?.tier) || p.hardware?.tier || '';
        const mode = api.translateModeLabel?.(p.translateMode, { withProMark: false }) || p.translateMode || '';
        const mt = humanModelShort(p.options?.engineLlmMtModel || '');
        const parts = [lang, tier, mode].filter(Boolean);
        if (mt && (p.translateMode === 'llm' || p.translateMode === 'smart')) {
            parts[parts.length - 1] = `${mode}（${mt}）`;
        }
        return parts.join(' · ');
    }

    function buildRecommendReasonLines(result) {
        const lines = [];
        if (!result) return lines;
        if (result.hardwareReason) lines.push(result.hardwareReason);
        if (result.stepReason) lines.push(result.stepReason);
        if (result.modeNote) lines.push(result.modeNote);
        if (result.plan?.official) lines.push('官方推荐配方');
        return lines;
    }

    /**
     * @param {object[]} plans
     * @param {object} input
     * @returns {object}
     */
    function recommendComboPlan(plans, input = {}) {
        const api = comboPlansApi();
        const prefs = normalizeRecommendPrefs(input);
        const entitled = input.entitled === true;
        const probe = {
            vramGb: input.vramGb,
            vramMb: input.vramMb,
            vramMiB: input.vramMiB,
            preferCuda: input.preferCuda,
            hasCuda: input.hasCuda,
            hasGpu: input.hasGpu,
            hasDiscreteGpu: input.hasDiscreteGpu,
            device: input.device,
        };
        const detected = inferHardwareTierFromProbe(probe);
        const tierRes = resolvePreferredTier(detected, prefs.qualityBias);
        const modeRes = resolveTranslateMode(prefs.translateDepth, entitled);

        const list = (Array.isArray(plans) ? plans : [])
            .map((p) => (typeof api.normalizeComboPlan === 'function' ? api.normalizeComboPlan(p) : p))
            .filter(Boolean)
            .filter((p) => String(p.language || '') === prefs.language)
            .filter((p) => String(p.translateMode || '') === modeRes.mode)
            .filter((p) => !p.requiresPro || entitled);

        const ctx = {
            language: prefs.language,
            subtitleTargetLang: prefs.subtitleTargetLang,
            preferredTier: tierRes.preferredTier,
            runnableMaxTier: tierRes.runnableMaxTier,
            vramGb: detected.vramGb,
            mode: modeRes.mode,
        };

        let best = null;
        let bestScore = -1e9;
        for (const plan of list) {
            // Target-lang soft preference: try exact first via score, but allow others.
            const score = scorePlan(plan, ctx);
            if (score > bestScore) {
                bestScore = score;
                best = plan;
            }
        }

        // Fallback: same language any free/pro-ok mode if empty (e.g. missing yue smart).
        if (!best) {
            const loose = (Array.isArray(plans) ? plans : [])
                .map((p) => (typeof api.normalizeComboPlan === 'function' ? api.normalizeComboPlan(p) : p))
                .filter(Boolean)
                .filter((p) => String(p.language || '') === prefs.language)
                .filter((p) => !p.requiresPro || entitled)
                .filter((p) => String(p.translateMode || '') !== 'external');
            for (const plan of loose) {
                const score = scorePlan(plan, { ...ctx, mode: plan.translateMode });
                if (score > bestScore) {
                    bestScore = score;
                    best = plan;
                }
            }
        }

        // Last resort: any entitled-ok plan for language.
        if (!best) {
            const any = (Array.isArray(plans) ? plans : [])
                .map((p) => (typeof api.normalizeComboPlan === 'function' ? api.normalizeComboPlan(p) : p))
                .filter(Boolean)
                .filter((p) => String(p.language || '') === prefs.language)
                .filter((p) => !p.requiresPro || entitled);
            best = any[0] || null;
        }

        const result = {
            ok: !!best,
            plan: best,
            prefs,
            detectedTier: detected.tier,
            preferredTier: tierRes.preferredTier,
            runnableMaxTier: tierRes.runnableMaxTier,
            steppedDown: !!tierRes.steppedDown,
            hardwareReason: detected.reason,
            stepReason: tierRes.stepReason || '',
            modeNote: modeRes.note,
            translateMode: best?.translateMode || modeRes.mode,
            chipLabel: best ? buildActiveComboChipLabel(best) : '',
            reasonLines: [],
            score: best ? bestScore : null,
        };
        result.reasonLines = buildRecommendReasonLines(result);
        if (!best) {
            result.error = '没有匹配的组合方案，请刷新或浏览全部配方';
        }
        return result;
    }

    return {
        TIER_ORDER,
        QUALITY_BIAS_LABELS,
        DEPTH_LABELS,
        normalizeLanguage,
        normalizeTargetLang,
        normalizeQualityBias,
        normalizeTranslateDepth,
        coerceVramGb,
        inferHardwareTierFromProbe,
        resolvePreferredTier,
        resolveTranslateMode,
        emptyRecommendPrefs,
        normalizeRecommendPrefs,
        planRunnableOnVram,
        scorePlan,
        humanModelShort,
        buildActiveComboChipLabel,
        buildRecommendReasonLines,
        recommendComboPlan,
    };
}));
