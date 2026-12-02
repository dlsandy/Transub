/**
 * Engine models series grouping (pure) — family/line cards + quant sibling variants.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubEngineModelsSeries = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function engineModelsSeriesFactory() {
    // q6k / q4km / q5 / iq4xs — trailing [msl] must be optional so bare `q6k` strips.
    const QUANT_ID_SUFFIX_RE = /-(?:q[2-8](?:[_-]?k[_-]?[msl]?)?|iq[2-8](?:[_-]?[a-z0-9]+)?)$/i;
    const QUANT_FILE_SUFFIX_RE = /\.(?:q[2-8][^\\/]*|iq[2-8][^\\/]*)\.gguf$/i;

    /** Explicit ASR / VAD / separate line keys (id prefix or exact). */
    const ENGINE_SERIES_RULES = Object.freeze([
        { test: (id) => /^whisperseg/i.test(id), key: 'whisperseg', label: 'WhisperSeg' },
        { test: (id) => /^(silero-vad|ten-vad|fsmn-vad|firered-vad)$/i.test(id), key: 'vad-core', label: 'VAD' },
        { test: (id) => /^qwen3-asr/i.test(id) || /^qwen3-forced-aligner/i.test(id), key: 'qwen3-asr', label: 'Qwen3-ASR' },
        { test: (id) => /^parakeet/i.test(id), key: 'parakeet', label: 'Parakeet' },
        { test: (id) => /^(whisper-|anime-whisper|kotoba-whisper)/i.test(id), key: 'whisper', label: 'Whisper' },
        { test: (id) => /^sensevoice/i.test(id), key: 'sensevoice', label: 'SenseVoice' },
        { test: (id) => /^reazonspeech/i.test(id), key: 'reazonspeech', label: 'ReazonSpeech' },
        { test: (id) => /^firered/i.test(id), key: 'firered-asr', label: 'FireRed ASR' },
        { test: (id) => /^cohere-transcribe/i.test(id), key: 'cohere-asr', label: 'Cohere Transcribe' },
        { test: (id) => id === 'demucs' || /^demucs/i.test(id), key: 'demucs', label: 'Demucs' },
        {
            test: (id) => id === 'mel-band-roformer' || /^mel-band/i.test(id),
            key: 'mel-band-roformer',
            label: 'Mel-Band-RoFormer',
        },
        { test: (id) => /^opendecider/i.test(id), key: 'opendecider', label: 'OpenDecider' },
    ]);

    /**
     * Strip trailing quant token from model id (Q4/Q5/IQ4…).
     * @param {string} id
     */
    function stripQuantIdSuffix(id) {
        const raw = String(id || '').trim().toLowerCase();
        if (!raw) return '';
        return raw.replace(QUANT_ID_SUFFIX_RE, '');
    }

    /**
     * @param {object|null|undefined} item
     * @returns {string}
     */
    function quantFamilyKey(item) {
        const id = String(item?.id || '').trim().toLowerCase();
        if (!id) return '';
        const stripped = stripQuantIdSuffix(id);
        if (stripped && stripped !== id) return stripped;
        const fn = String(item?.fileName || '').trim().toLowerCase();
        if (fn && QUANT_FILE_SUFFIX_RE.test(fn)) {
            return fn.replace(QUANT_FILE_SUFFIX_RE, '').replace(/\.gguf$/i, '') || stripped || id;
        }
        return stripped || id;
    }

    /**
     * @param {string} raw
     */
    function normalizeQuantToken(raw) {
        const t = String(raw || '').trim().toUpperCase().replace(/-/g, '_');
        if (!t) return '';
        if (/^Q4K?M$|^Q4_?K_?M$/i.test(t)) return 'Q4_K_M';
        if (/^Q5K?M$|^Q5_?K_?M$|^Q5$/i.test(t)) return 'Q5_K_M';
        if (/^Q6K$|^Q6_?K$|^Q6_?K_?M$/i.test(t)) return 'Q6_K';
        if (/^Q8$|^Q8_?0$/i.test(t)) return 'Q8_0';
        if (/^IQ4(XS)?$/i.test(t)) return t.startsWith('IQ4') ? (t.includes('XS') ? 'IQ4_XS' : 'IQ4') : t;
        if (/^IQ4_/i.test(t)) return t;
        return t;
    }

    /**
     * Human quant label for a sibling (Q4_K_M / IQ4 / …).
     * @param {object} item
     */
    function quantLabelForItem(item) {
        const id = String(item?.id || '');
        const name = String(item?.name || '');
        const file = String(item?.fileName || '');
        const fromId = id.match(/-(q[2-8](?:[_-]?k[_-]?[msl])?|iq[2-8][a-z0-9_-]*)$/i);
        if (fromId) {
            return normalizeQuantToken(fromId[1]) || '默认';
        }
        const fromName = name.match(/\b((?:UD-)?(?:Q|IQ)[2-8][A-Z0-9_]*)\b/i);
        if (fromName) return normalizeQuantToken(fromName[1].replace(/^UD-/i, '')) || fromName[1].toUpperCase();
        const fromFile = file.match(/\.((?:Q|IQ)[2-8][^.]*)\.gguf$/i);
        if (fromFile) return normalizeQuantToken(fromFile[1]) || fromFile[1].toUpperCase();
        if (/q4[_-]?k[_-]?m/i.test(id) || /q4[_-]?k[_-]?m/i.test(name)) return 'Q4_K_M';
        if (/\bq5\b/i.test(id) || /\bQ5\b/i.test(name)) return 'Q5_K_M';
        if (/q6/i.test(id) || /\bQ6\b/i.test(name)) return 'Q6_K';
        if (/q8/i.test(id) || /\bQ8\b/i.test(name)) return 'Q8_0';
        if (/iq4/i.test(id) || /iq4/i.test(name)) return 'IQ4';
        return '默认';
    }

    /**
     * LLM / MT line key finer than catalog `family` (avoid one mega Qwen card).
     * @param {object} item
     * @returns {{ key: string, label: string }}
     */
    function resolveLlmSeries(item) {
        const id = String(item?.id || '').trim().toLowerCase();
        const family = String(item?.family || '').trim().toLowerCase();
        const familyLabel = String(item?.familyLabel || '').trim();

        if (item?.lab || item?.source === 'lab' || family === 'lab') {
            return { key: `lab:${id || 'x'}`, label: familyLabel || '实验' };
        }

        if (/galtransl/i.test(id)) return { key: 'galtransl', label: 'GalTransl' };
        if (/^sakura-ln-|^sakura-ln-/i.test(id) || /ln-korean|ln-ko2ja/i.test(id)) {
            return { key: 'sakura-ln', label: 'Sakura LN' };
        }
        if (/^murasaki/i.test(id) || family === 'murasaki') {
            return { key: 'murasaki', label: familyLabel || 'Murasaki' };
        }
        if (/^orion/i.test(id) || family === 'orion') {
            return { key: 'orion', label: familyLabel || 'Orion' };
        }
        if (/translategemma|translate-?gemma/i.test(id) || family === 'translategemma') {
            return { key: 'translategemma', label: familyLabel || 'TranslateGemma' };
        }
        if (/^index-translate/i.test(id) || family === 'index') {
            return { key: 'index-translate', label: familyLabel || 'Index-Translate' };
        }
        if (/hy-mt2-30b.*heretic|heretic.*hy-mt2-30b/i.test(id) || /^hy-mt2-30b-a3b-heretic/i.test(id)) {
            return { key: 'hy-mt2-30b-heretic', label: 'Hy-MT2 30B Heretic' };
        }
        if (/hy-mt3/i.test(id)) {
            if (/abliterated/i.test(id) || /abliterated/i.test(String(item?.name || ''))) {
                return { key: 'hy-mt3-abliterated', label: 'Hy-MT3 Abliterated' };
            }
            return { key: 'hy-mt3', label: familyLabel || 'Hy-MT3' };
        }
        if (/hy-mt15|hunyuan-mt/i.test(id) || family === 'hunyuan') {
            if (/abliterated/i.test(id) || /abliterated/i.test(String(item?.name || ''))) {
                return { key: 'hunyuan-abliterated', label: 'Hunyuan MT Abliterated' };
            }
            return { key: 'hy-mt2', label: familyLabel || 'Hy-MT2' };
        }
        if (/^sakura-/i.test(id) || family === 'sakura') {
            return { key: 'sakura', label: familyLabel || 'Sakura' };
        }

        if (/abliterated/i.test(id) || /abliterated/i.test(String(item?.name || ''))) {
            if (/^qwen35|^qwen3\.5/i.test(id)) {
                return { key: 'qwen35-abliterated', label: 'Qwen3.5 Abliterated' };
            }
            if (/^qwen3|^qwen38/i.test(id)) {
                return { key: 'qwen3-abliterated', label: 'Qwen3 Abliterated' };
            }
            if (/^gemma4|^gemma-4/i.test(id)) {
                return { key: 'gemma4-abliterated', label: 'Gemma 4 Abliterated' };
            }
            if (/ornith/i.test(id)) {
                return { key: 'ornith-abliterated', label: 'Ornith Abliterated' };
            }
        }
        if (/uncensored/i.test(id)) {
            if (/^qwen35/i.test(id)) return { key: 'qwen35-uncensored', label: 'Qwen3.5 Uncensored' };
            return { key: `${family || 'llm'}-uncensored`, label: `${familyLabel || 'LLM'} Uncensored` };
        }
        if (/thinking/i.test(id)) {
            return { key: 'qwen3-thinking', label: 'Qwen3 Thinking' };
        }
        if (/^qwen38/i.test(id)) return { key: 'qwen38', label: 'Qwen3.8' };
        if (/^qwen35/i.test(id)) return { key: 'qwen35', label: 'Qwen3.5' };
        if (/^qwen25-coder/i.test(id)) return { key: 'qwen25-coder', label: 'Qwen2.5 Coder' };
        if (/^qwen25/i.test(id)) return { key: 'qwen25', label: 'Qwen2.5' };
        if (/^qwen3/i.test(id)) return { key: 'qwen3', label: 'Qwen3' };
        if (/^ornith/i.test(id) || family === 'ornith') {
            return { key: 'ornith', label: familyLabel || 'Ornith' };
        }
        if (/^gemma2/i.test(id)) return { key: 'gemma2', label: 'Gemma 2' };
        if (/^gemma3/i.test(id)) return { key: 'gemma3', label: 'Gemma 3' };
        if (/^gemma4|^gemma/i.test(id) || family === 'gemma') {
            return { key: 'gemma', label: familyLabel || 'Gemma' };
        }
        if (/^llama33/i.test(id)) return { key: 'llama33', label: 'Llama 3.3' };
        if (/^llama32/i.test(id)) return { key: 'llama32', label: 'Llama 3.2' };
        if (/^llama31|^llama/i.test(id) || family === 'llama') {
            return { key: 'llama', label: familyLabel || 'Llama' };
        }
        if (/^deepseek/i.test(id) || family === 'deepseek') {
            return { key: 'deepseek', label: familyLabel || 'DeepSeek' };
        }
        if (/^spark/i.test(id) || family === 'spark') {
            return { key: 'spark', label: familyLabel || 'Spark' };
        }
        if (/^phi/i.test(id) || family === 'phi') {
            return { key: 'phi', label: familyLabel || 'Phi' };
        }
        if (/^mistral/i.test(id) || family === 'mistral') {
            return { key: 'mistral', label: familyLabel || 'Mistral' };
        }
        if (/^glm/i.test(id) || family === 'glm') {
            return { key: 'glm', label: familyLabel || 'GLM' };
        }

        if (family) {
            return { key: `fam:${family}`, label: familyLabel || family };
        }
        return { key: `id:${id || 'unknown'}`, label: String(item?.name || item?.id || '模型') };
    }

    /**
     * @param {object} item
     * @returns {{ key: string, label: string }}
     */
    function resolveEngineModelSeries(item) {
        const id = String(item?.id || '').trim().toLowerCase();
        const group = String(item?.group || item?.kind || '').toLowerCase();

        for (const rule of ENGINE_SERIES_RULES) {
            if (rule.test(id)) return { key: rule.key, label: rule.label };
        }

        if (group === 'llm' || group === 'mt') {
            return resolveLlmSeries(item);
        }

        // Singleton fallback for unmatched ASR/VAD/etc.
        const name = String(item?.name || item?.id || '模型').trim();
        return { key: `solo:${id || name}`, label: name };
    }

    /**
     * Short chip label for a variant line (size / edition).
     * @param {object[]} items same quant family
     */
    function variantChipLabel(items) {
        const list = Array.isArray(items) ? items.filter(Boolean) : [];
        const primary = list[0] || {};
        const id = String(primary.id || '');
        const name = String(primary.name || '');

        if (/apex-?mini|-mini$/i.test(id) || /\bMini\b/i.test(name)) return 'APEX Mini';
        if (/apex-?compact|21g-ice/i.test(id) || /\bCompact\b/i.test(name)) {
            return /21g-ice/i.test(id) ? '21G-ICE' : 'APEX Compact';
        }
        if (/apex|quality/i.test(id) && /quality/i.test(id)) return 'APEX Quality';
        if (/ymq-xs/i.test(id)) return 'YMQ XS';
        if (/ymq-s(?:-|$)/i.test(id)) return 'YMQ S';
        if (/ymq-m(?:-|$)/i.test(id)) return 'YMQ M';
        if (/ymq-l(?:-|$)/i.test(id)) return 'YMQ L';
        if (/thinking/i.test(id)) return 'Thinking';
        if (/sub-e2b/i.test(id)) return 'Sub E2B';
        if (/sub-e4b/i.test(id)) return 'Sub E4B';
        if (/qwen3(?:-|$)/i.test(id) && /sakura-14b-qwen3/i.test(id)) return '14B Qwen3';
        if (/v4-4b|v4_/i.test(id)) return 'v4 4B';

        const billion = Number(primary.paramBillion);
        if (Number.isFinite(billion) && billion > 0) {
            const pretty = Number.isInteger(billion) ? String(billion) : String(billion);
            let tag = `${pretty}B`;
            if (/turbo/i.test(id) || /turbo/i.test(name)) tag += ' Turbo';
            else if (/large-v3(?!-turbo)/i.test(id)) tag = 'large-v3';
            else if (/large-v2/i.test(id)) tag = 'large-v2';
            else if (/tiny/i.test(id)) tag = 'tiny';
            else if (/anime/i.test(id) && /asr|whisper|galgame/i.test(id + name)) {
                tag += ' Anime';
            }
            return tag;
        }

        if (/large-v3-turbo/i.test(id)) return 'large-v3-turbo';
        if (/large-v3/i.test(id)) return 'large-v3';
        if (/large-v2/i.test(id)) return 'large-v2';
        if (/tiny/i.test(id)) return 'tiny';
        if (/anime-whisper/i.test(id)) return 'Anime';
        if (/kotoba/i.test(id)) return 'Kotoba v2';
        if (/whisper-ja/i.test(id)) return 'JA 1.5B';

        // Fallback: trim series-ish prefixes from name
        const trimmed = name
            .replace(/^Huihui\s+/i, '')
            .replace(/^(Sakura|GalTransl|Qwen[\d.]*|Whisper|Parakeet|Murasaki|Hy-?MT[\d.]*)\s+/i, '')
            .trim();
        return trimmed || id || '变体';
    }

    /**
     * @param {object} a
     * @param {object} b
     */
    function compareVariantItems(a, b) {
        if (!!b?.recommended !== !!a?.recommended) return b?.recommended ? 1 : -1;
        if (!!b?.installed !== !!a?.installed) return b?.installed ? 1 : -1;
        const ba = Number(a?.paramBillion) || 0;
        const bb = Number(b?.paramBillion) || 0;
        if (ba !== bb) return ba - bb;
        return String(a?.name || a?.id || '').localeCompare(String(b?.name || b?.id || ''), 'zh');
    }

    /**
     * @param {object[]} items
     * @returns {{ key: string, label: string, items: object[] }[]}
     */
    function groupQuantVariants(items) {
        const map = new Map();
        for (const item of (Array.isArray(items) ? items : [])) {
            if (!item?.id) continue;
            const key = quantFamilyKey(item) || String(item.id).toLowerCase();
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(item);
        }
        const variants = [];
        for (const [key, group] of map.entries()) {
            const sorted = group.slice().sort(compareVariantItems);
            variants.push({
                key,
                label: variantChipLabel(sorted),
                items: sorted,
            });
        }
        variants.sort((a, b) => compareVariantItems(a.items[0], b.items[0]));
        return variants;
    }

    /**
     * Prefer installed / recommended / incomplete when choosing default model id.
     * @param {object[]} items
     * @param {string} [preferredId]
     */
    function pickDefaultModelId(items, preferredId = '') {
        const list = (Array.isArray(items) ? items : []).filter((x) => x?.id);
        if (!list.length) return '';
        const pref = String(preferredId || '').trim();
        if (pref && list.some((x) => x.id === pref)) return pref;
        const score = (x) => {
            let s = 0;
            if (x.recommended && x.installed && !x.incomplete) s += 40;
            else if (x.installed && !x.incomplete) s += 30;
            else if (x.incomplete) s += 20;
            else if (x.recommended) s += 10;
            return s;
        };
        const ranked = list.slice().sort((a, b) => {
            const ds = score(b) - score(a);
            if (ds) return ds;
            return compareVariantItems(a, b);
        });
        return String(ranked[0].id);
    }

    /**
     * @param {object[]} items filtered pick items
     * @returns {object[]} series cards
     */
    function groupPickItemsIntoSeries(items) {
        const buckets = new Map();
        for (const item of (Array.isArray(items) ? items : [])) {
            if (!item?.id) continue;
            const series = resolveEngineModelSeries(item);
            const key = series.key;
            if (!buckets.has(key)) {
                buckets.set(key, {
                    key,
                    label: series.label,
                    group: String(item.group || ''),
                    items: [],
                });
            }
            buckets.get(key).items.push(item);
        }

        const seriesList = [];
        for (const series of buckets.values()) {
            const variants = groupQuantVariants(series.items);
            const installedCount = series.items.filter((x) => x.installed && !x.incomplete).length;
            const incompleteCount = series.items.filter((x) => x.incomplete).length;
            const recommended = series.items.some((x) => x.recommended);
            const experimental = series.items.some(
                (x) => x.experimental || x.lab || x.source === 'lab',
            );
            seriesList.push({
                key: series.key,
                label: series.label,
                group: series.group,
                items: series.items.slice().sort(compareVariantItems),
                variants,
                installedCount,
                incompleteCount,
                totalCount: series.items.length,
                recommended,
                experimental,
            });
        }

        seriesList.sort((a, b) => {
            if (!!b.recommended !== !!a.recommended) return b.recommended ? 1 : -1;
            const aInst = a.installedCount > 0;
            const bInst = b.installedCount > 0;
            if (aInst !== bInst) return bInst ? 1 : -1;
            const ga = String(a.group || '');
            const gb = String(b.group || '');
            if (ga !== gb) {
                const order = { asr: 0, vad: 1, mt: 2, llm: 3, decision: 4, separate: 5 };
                return (order[ga] ?? 9) - (order[gb] ?? 9);
            }
            return String(a.label).localeCompare(String(b.label), 'zh');
        });
        return seriesList;
    }

    /**
     * Compact (精简) visibility: recommended / installed / incomplete / hardware-ok|tight.
     * @param {object} series
     * @param {{ classifyHardwareFit?: Function, hardwareBudget?: object }} [opts]
     */
    function seriesMatchesCompactView(series, opts = {}) {
        if (!series) return false;
        if (series.recommended || series.installedCount > 0 || series.incompleteCount > 0) {
            return true;
        }
        const classify = opts.classifyHardwareFit;
        const budget = opts.hardwareBudget || {};
        if (typeof classify !== 'function') return false;
        for (const item of (series.items || [])) {
            try {
                const fit = classify(item, budget) || {};
                if (fit.level === 'ok' || fit.level === 'tight') return true;
            } catch (_) { /* ignore */ }
        }
        return false;
    }

    /**
     * @param {object[]} seriesList
     * @param {{ compact?: boolean, classifyHardwareFit?: Function, hardwareBudget?: object, forceAll?: boolean }} [opts]
     */
    function filterSeriesForCompactView(seriesList, opts = {}) {
        const list = Array.isArray(seriesList) ? seriesList : [];
        if (!opts.compact || opts.forceAll) {
            return { visible: list, hiddenCount: 0 };
        }
        const visible = [];
        let hiddenCount = 0;
        for (const series of list) {
            if (seriesMatchesCompactView(series, opts)) visible.push(series);
            else hiddenCount += 1;
        }
        return { visible, hiddenCount };
    }

    /**
     * Resolve selected model inside a series given persisted preference.
     * @param {object} series
     * @param {string} [preferredId]
     */
    function resolveSelectedModelForSeries(series, preferredId = '') {
        const items = series?.items || [];
        const selectedId = pickDefaultModelId(items, preferredId);
        const selected = items.find((x) => x.id === selectedId) || items[0] || null;
        const variantKey = selected ? quantFamilyKey(selected) : '';
        const variant = (series?.variants || []).find((v) => v.key === variantKey)
            || (series?.variants || [])[0]
            || null;
        return { selectedId, selected, variant };
    }

    return {
        QUANT_ID_SUFFIX_RE,
        stripQuantIdSuffix,
        quantFamilyKey,
        quantLabelForItem,
        resolveEngineModelSeries,
        resolveLlmSeries,
        variantChipLabel,
        groupQuantVariants,
        pickDefaultModelId,
        groupPickItemsIntoSeries,
        seriesMatchesCompactView,
        filterSeriesForCompactView,
        resolveSelectedModelForSeries,
        compareVariantItems,
    };
}));
