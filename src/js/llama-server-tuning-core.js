/**
 * llama-server 并行 slot（-np）与客户端并发决策（纯逻辑，无 I/O）。
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubLlamaServerTuning = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function llamaServerTuningFactory() {
    const PARALLEL_MODES = Object.freeze(['off', 'auto', '2', '3', '4']);

    /**
     * @param {unknown} value
     * @returns {'off'|'auto'|'2'|'3'|'4'}
     */
    function normalizeLlamaParallelMode(value) {
        const v = String(value ?? '').trim().toLowerCase();
        if (v === 'off' || v === '0' || v === '1' || v === 'false' || v === 'no') return 'off';
        if (v === '2' || v === '3' || v === '4') return v;
        return 'auto';
    }

    function normalizeSmartTranslateParallel(value) {
        if (value === true || value === 1 || value === '1') return true;
        if (value === false || value === 0 || value === '0') return false;
        const v = String(value ?? '').trim().toLowerCase();
        return v === 'true' || v === 'yes' || v === 'on';
    }

    function normalizeSpeculativeEnabled(value) {
        if (value === true || value === 1 || value === '1') return true;
        if (value === false || value === 0 || value === '0') return false;
        const v = String(value ?? '').trim().toLowerCase();
        return v === 'true' || v === 'yes' || v === 'on';
    }

    /**
     * @param {number} paramBillion
     * @param {{ weightGiB?: number, sizeBytes?: number }} [opts]
     * @returns {number}
     */
    function modelWeightGiB(paramBillion, opts = {}) {
        const explicit = Number(opts.weightGiB);
        if (Number.isFinite(explicit) && explicit > 0) return explicit;
        const bytes = Number(opts.sizeBytes);
        if (Number.isFinite(bytes) && bytes > 0) {
            return Math.max(0.5, bytes / (1024 ** 3));
        }
        const b = Number(paramBillion);
        if (!Number.isFinite(b) || b <= 0) return 6;
        if (b <= 1.5) return 2.5;
        if (b <= 3) return 3.5;
        if (b <= 7) return 6;
        if (b <= 14) return 10;
        if (b <= 32) return 18;
        return 24;
    }

    /**
     * Prefer free MiB; fall back to total when free is unknown.
     * @param {object} [input]
     * @returns {number} MiB, or 0
     */
    function resolveGpuVramMiB(input = {}) {
        const free = Number(input.gpuFreeMiB);
        if (Number.isFinite(free) && free > 0) return free;
        const total = Number(input.gpuTotalMiB);
        if (Number.isFinite(total) && total > 0) return total;
        return 0;
    }

    /**
     * MoE expert CPU offload layers from catalog + VRAM / weight hints.
     * Heavier GGUF than card VRAM → raise --n-cpu-moe so first load is less likely to OOM.
     * @param {object} [input]
     * @returns {number} 0 = all experts on GPU / omit flag
     */
    function resolveNCpuMoe(input = {}) {
        const moe = input.moe === true
            || Number(input.nCpuMoe) > 0
            || Number(input.llamaServer?.nCpuMoe) > 0;
        if (!moe) return 0;
        const configured = Number(
            input.nCpuMoe
            ?? input.llamaServer?.nCpuMoe
            ?? 14,
        );
        const base = Number.isFinite(configured) && configured > 0
            ? Math.min(64, Math.round(configured))
            : 14;
        // Prefer total VRAM for offload heuristics (free fluctuates during handoff).
        const total = Number(input.gpuTotalMiB);
        const vram = (Number.isFinite(total) && total > 0)
            ? total
            : resolveGpuVramMiB(input);
        if (!(vram > 0)) return base;
        const vramGiB = vram / 1024;
        if (vramGiB >= 22) return 0;
        if (vramGiB >= 16) return Math.min(base, 8);
        const weight = modelWeightGiB(input.paramBillion, {
            weightGiB: input.weightGiB,
            sizeBytes: input.sizeBytes,
        });
        const deficit = weight - vramGiB;
        let need = base;
        // Mix-16 (~16) on 10GB → deficit≈6: need heavy expert CPU offload.
        if (deficit >= 6) need = Math.max(need, 24);
        else if (deficit > 3) need = Math.max(need, 20);
        else if (deficit > 1.5) need = Math.max(need, 18);
        // Near-fit Mini (~10.5 on 10GB): do not force ≥18 offload — that kills tok/s.
        else if (vramGiB < 8 && deficit > 0.5) need = Math.max(need, 18);
        return Math.min(64, need);
    }

    /**
     * Preferred starting -ngl from catalog + weight vs VRAM (avoid opening at 99 on tight cards).
     * @param {object} [input]
     * @returns {number}
     */
    function resolvePreferNgl(input = {}) {
        const configured = Number(
            input.nGpuLayers
            ?? input.llamaServer?.nGpuLayers,
        );
        const hasCfg = Number.isFinite(configured) && configured >= 0;
        // Card capacity (total) drives -ngl; free MiB is reserved for KV / runtime.
        const total = Number(input.gpuTotalMiB);
        const vram = (Number.isFinite(total) && total > 0)
            ? total
            : resolveGpuVramMiB(input);
        if (!(vram > 0)) return hasCfg ? Math.round(configured) : 99;
        const vramGiB = vram / 1024;
        const weight = modelWeightGiB(input.paramBillion, {
            weightGiB: input.weightGiB,
            sizeBytes: input.sizeBytes,
        });
        let cap = 99;
        // Compact~13 on ~10GB → 20; Mini~10.5 on ~10GB → 60 (fits with modest MoE offload).
        if (weight > vramGiB * 1.25) cap = 20;
        else if (weight > vramGiB * 1.08) cap = 40;
        else if (weight > vramGiB * 0.92) cap = 60;
        // Sparse MoE (Hy-MT3 ~3B active): with enough --n-cpu-moe the full GGUF is not
        // GPU-resident. Allow denser -ngl; ensureLlamaServer still steps down on OOM.
        const active = Number(input.activeParamBillion);
        const cpuMoe = (input.moe === true || Number(input.nCpuMoe) > 0
            || Number(input.llamaServer?.nCpuMoe) > 0)
            ? resolveNCpuMoe(input)
            : 0;
        if (
            cpuMoe >= 12
            && Number.isFinite(active)
            && active > 0
            && active <= 4
            && vramGiB >= 9
        ) {
            if (weight > vramGiB * 1.05) cap = Math.max(cap, 55);
            else cap = Math.max(cap, 60);
        }
        if (!hasCfg) return cap;
        if (configured === 0) return 0;
        return Math.min(Math.round(configured), cap);
    }

    /**
     * Clamp context for heavy MoE on tight VRAM (sentence MT rarely needs 8k).
     * @param {object} [input]
     * @returns {number}
     */
    function resolveLlamaContextSize(input = {}) {
        const configured = Number(input.contextSize);
        const base = Number.isFinite(configured) && configured > 0
            ? Math.round(configured)
            : 8192;
        const total = Number(input.gpuTotalMiB);
        const vram = (Number.isFinite(total) && total > 0)
            ? total
            : resolveGpuVramMiB(input);
        if (!(vram > 0)) return Math.max(512, base);
        const vramGiB = vram / 1024;
        const weight = modelWeightGiB(input.paramBillion, {
            weightGiB: input.weightGiB,
            sizeBytes: input.sizeBytes,
        });
        const active = Number(input.activeParamBillion);
        const sparseMoe = input.moe === true
            && Number.isFinite(active)
            && active > 0
            && active <= 4;
        let maxCtx = base;
        if (weight > vramGiB * 1.4) {
            // Sparse MoE on ≥10GB: keep 4k for numbered Hy-MT windows; dense stays 2k.
            maxCtx = Math.min(maxCtx, (sparseMoe && vramGiB >= 9) ? 4096 : 2048);
        } else if (weight > vramGiB * 1.15) maxCtx = Math.min(maxCtx, 4096);
        else if (weight > vramGiB * 0.95 && vramGiB < 12) maxCtx = Math.min(maxCtx, 4096);
        return Math.max(512, maxCtx);
    }

    /**
     * Parse llama.cpp nightly build number from a tag (e.g. b12032 → 12032).
     * @param {unknown} tag
     * @returns {number} 0 when unknown
     */
    function parseLlamaBuildNumber(tag) {
        const raw = String(tag || '').trim();
        if (!raw) return 0;
        const matched = raw.match(/\bb(\d{4,})\b/i);
        return matched ? Number(matched[1]) : 0;
    }

    /**
     * llama.cpp v0.7.0-era server flags (--moe-cache-mib / --spec-draft-n-ubatch).
     * Missing tag means the catalog pin (assumed new enough).
     * An older installed build must not receive flags it will reject.
     * @param {unknown} tag
     * @returns {boolean}
     */
    function runtimeSupportsLlamaV07Flags(tag) {
        const n = parseLlamaBuildNumber(tag);
        if (!n) return true;
        return n >= 11669;
    }

    /**
     * Dense FFN CPU offload (`--n-cpu-ffn`) since b10645.
     * @param {unknown} tag
     * @returns {boolean}
     */
    function runtimeSupportsNCpuFfn(tag) {
        const n = parseLlamaBuildNumber(tag);
        if (!n) return true;
        return n >= 10645;
    }

    /**
     * FP8 KV cache (`-ctk/-ctv f8_e4m3`) since ~b12274 (llama.cpp v1.0).
     * @param {unknown} tag
     * @returns {boolean}
     */
    function runtimeSupportsFp8Kv(tag) {
        const n = parseLlamaBuildNumber(tag);
        if (!n) return true;
        return n >= 12274;
    }

    /**
     * MoE host-expert CPU share (`--moe-cache-cpu-share`) in v1.0.0 era.
     * @param {unknown} tag
     * @returns {boolean}
     */
    function runtimeSupportsMoeCacheCpuShare(tag) {
        const n = parseLlamaBuildNumber(tag);
        if (!n) return true;
        return n >= 12300;
    }

    /**
     * `--sleep-idle-seconds` + Windows unbuffered load (v1.0.0 / ~b12300+).
     * @param {unknown} tag
     * @returns {boolean}
     */
    function runtimeSupportsLlamaV10Flags(tag) {
        const n = parseLlamaBuildNumber(tag);
        if (!n) return true;
        return n >= 12300;
    }

    /**
     * Unified `--load-mode` (replaces --no-mmap) since ~b10441.
     * @param {unknown} tag
     * @returns {boolean}
     */
    function runtimeSupportsLoadMode(tag) {
        const n = parseLlamaBuildNumber(tag);
        if (!n) return true;
        return n >= 10441;
    }

    /**
     * CUDA `--decode-overlap` — experimental MoE/decode path.
     * Not present on official ggml-org llama.cpp builds (incl. b12359 / v1.0.0);
     * only enable via explicit `decodeOverlap: true` when the binary is known to
     * accept the flag (e.g. a moe-cache fork). Auto-on caused #100 spawn failures.
     * @param {unknown} tag
     * @returns {boolean}
     */
    function runtimeSupportsDecodeOverlap(tag) {
        return runtimeSupportsLlamaV10Flags(tag);
    }

    /**
     * Normalize llama-server accel backend id.
     * @param {unknown} value
     * @returns {'cuda'|'vulkan'|'rocm'|'sycl'|'cpu'|''}
     */
    function normalizeLlamaBackend(value) {
        const s = String(value || '').trim().toLowerCase();
        if (!s) return '';
        if (s.includes('cuda')) return 'cuda';
        if (s.includes('rocm') || s.includes('hip')) return 'rocm';
        if (s.includes('sycl')) return 'sycl';
        if (s.includes('vulkan')) return 'vulkan';
        if (s === 'cpu' || s.includes('cpu')) return 'cpu';
        return '';
    }

    /**
     * Dense FFN layers kept in host RAM (`--n-cpu-ffn`).
     * MoE models use `--n-cpu-moe` instead — never both.
     * Explicit `nCpuFfn: 0` disables; omit for auto on heavy dense vs tight VRAM.
     * @param {object} [input]
     * @returns {number} 0 = omit flag
     */
    function resolveNCpuFfn(input = {}) {
        if (!runtimeSupportsNCpuFfn(input.runtimeTag)) return 0;
        if (input.moe === true) return 0;
        if (resolveNCpuMoe(input) > 0) return 0;
        const ngl = Number(input.nGpuLayers);
        if (Number.isFinite(ngl) && ngl <= 0) return 0;

        const hasExplicit = Object.prototype.hasOwnProperty.call(input, 'nCpuFfn')
            || Object.prototype.hasOwnProperty.call(input.llamaServer || {}, 'nCpuFfn');
        const configured = Number(
            input.nCpuFfn ?? input.llamaServer?.nCpuFfn,
        );
        if (hasExplicit && Number.isFinite(configured)) {
            if (configured <= 0) return 0;
            return Math.min(128, Math.round(configured));
        }

        const vram = resolveGpuVramMiB(input);
        if (!(vram > 0)) return 0;
        const vramGiB = vram / 1024;
        if (vramGiB >= 22) return 0;
        const weight = modelWeightGiB(input.paramBillion, {
            weightGiB: input.weightGiB,
            sizeBytes: input.sizeBytes,
        });
        const billion = Number(input.paramBillion);
        // Small dense models should stay fully on GPU.
        if (!(weight >= 10 || (Number.isFinite(billion) && billion >= 14))) return 0;
        const deficit = weight - vramGiB;
        if (!(deficit > 0.8)) return 0;
        // First-N-layer FFN offload; keep modest — too many kills tok/s on dense.
        if (deficit > 8) return 24;
        if (deficit > 4) return 16;
        if (deficit > 2) return 12;
        return 8;
    }

    /**
     * GPU LRU cache (MiB) for MoE experts kept in host memory (`--moe-cache-mib`).
     * @param {object} [input]
     * @returns {number}
     */
    function resolveMoeCacheMiB(input = {}) {
        if (!runtimeSupportsLlamaV07Flags(input.runtimeTag)) return 0;
        const ngl = Number(input.nGpuLayers);
        if (Number.isFinite(ngl) && ngl <= 0) return 0;
        if (resolveNCpuMoe(input) <= 0) return 0;
        const explicit = Number(input.moeCacheMiB);
        if (Number.isFinite(explicit)) {
            return Math.max(0, Math.min(8192, Math.round(explicit)));
        }
        const total = Number(input.gpuTotalMiB);
        const free = Number(input.gpuFreeMiB);
        const vram = Number.isFinite(free) && free > 0
            ? free
            : (Number.isFinite(total) && total > 0 ? total : 0);
        if (!(vram > 0)) return 512;
        const weight = modelWeightGiB(input.paramBillion, {
            weightGiB: input.weightGiB,
            sizeBytes: input.sizeBytes,
        });
        const vramGiB = vram / 1024;
        // Heavy MoE on mid cards: keep expert cache modest so KV + layers fit.
        if (weight > vramGiB * 1.2) {
            if (vram < 10000) return 256;
            if (vram < 14000) return 384;
        }
        if (vram < 8000) return 256;
        if (vram < 12000) return 512;
        if (vram < 16000) return 1024;
        return 2048;
    }

    /**
     * Share of MoE cache misses computed on CPU (`--moe-cache-cpu-share`).
     * 0 = omit flag (upload-only misses). Explicit 0 still omits.
     * @param {object} [input]
     * @returns {number} 0..1, or 0 to omit
     */
    function resolveMoeCacheCpuShare(input = {}) {
        if (!runtimeSupportsMoeCacheCpuShare(input.runtimeTag)) return 0;
        if (resolveMoeCacheMiB(input) <= 0) return 0;
        const hasExplicit = Object.prototype.hasOwnProperty.call(input, 'moeCacheCpuShare')
            || Object.prototype.hasOwnProperty.call(input.llamaServer || {}, 'moeCacheCpuShare');
        const raw = Number(
            input.moeCacheCpuShare ?? input.llamaServer?.moeCacheCpuShare,
        );
        if (hasExplicit && Number.isFinite(raw)) {
            if (raw <= 0) return 0;
            return Math.min(0.95, Math.max(0, raw));
        }
        const vram = resolveGpuVramMiB(input);
        if (!(vram > 0)) return 0.5;
        const vramGiB = vram / 1024;
        // Mid/low VRAM + host experts: CPU share often beats PCIe upload on misses.
        if (vramGiB >= 20) return 0;
        if (vramGiB >= 14) return 0.35;
        return 0.5;
    }

    /**
     * Resolve KV cache types. Auto FP8 (`f8_e4m3`) only on CUDA when runtime supports it
     * and VRAM / parallel / ctx heuristics say so. Vulkan/CPU keep catalog q8/q4.
     * @param {object} [input]
     * @returns {{ cacheTypeK: string, cacheTypeV: string, usedFp8: boolean }}
     */
    function resolveCacheTypes(input = {}) {
        const catalogK = String(input.cacheTypeK || '').trim();
        const catalogV = String(input.cacheTypeV || '').trim();
        const backend = normalizeLlamaBackend(input.llamaBackend || input.backend);
        const ngl = Number(input.nGpuLayers);
        const gpuOk = !Number.isFinite(ngl) || ngl > 0;
        const fp8ForcedOff = input.fp8Kv === false || input.fp8Kv === 0 || input.fp8Kv === '0';
        const fp8ForcedOn = input.fp8Kv === true || input.fp8Kv === 1 || input.fp8Kv === '1';
        const canFp8 = runtimeSupportsFp8Kv(input.runtimeTag)
            && backend === 'cuda'
            && gpuOk
            && !fp8ForcedOff;

        let wantFp8 = false;
        if (canFp8 && fp8ForcedOn) {
            wantFp8 = true;
        } else if (canFp8) {
            const vram = resolveGpuVramMiB(input);
            const vramGiB = vram > 0 ? vram / 1024 : 0;
            const slots = Math.max(1, Math.round(Number(input.parallelSlots) || 1));
            const ctx = Number(input.contextSize) || 8192;
            const forceSingle = input.forceSingleSlot === true;
            const multiSlot = !forceSingle && slots > 1;
            if (vramGiB > 0 && vramGiB < 16) wantFp8 = true;
            else if (multiSlot) wantFp8 = true;
            else if (vramGiB > 0 && vramGiB < 20 && ctx >= 8192) wantFp8 = true;
        }

        if (wantFp8) {
            return { cacheTypeK: 'f8_e4m3', cacheTypeV: 'f8_e4m3', usedFp8: true };
        }
        return { cacheTypeK: catalogK, cacheTypeV: catalogV, usedFp8: false };
    }

    /**
     * Align with desktop idle unload (~5 min). 0 = omit flag.
     * @param {object} [input]
     * @returns {number}
     */
    function resolveSleepIdleSeconds(input = {}) {
        if (!runtimeSupportsLlamaV10Flags(input.runtimeTag)) return 0;
        const hasExplicit = Object.prototype.hasOwnProperty.call(input, 'sleepIdleSeconds');
        const raw = Number(input.sleepIdleSeconds);
        if (hasExplicit && Number.isFinite(raw)) {
            if (raw <= 0) return 0;
            return Math.min(3600, Math.round(raw));
        }
        return 300;
    }

    /**
     * MoE host experts: prefer `--load-mode none` so expert-cache uploads are pinned.
     * Fall back to mmap when system RAM is too tight for the GGUF weight.
     * @param {object} [input]
     * @returns {string} '' = omit
     */
    function resolveLoadMode(input = {}) {
        if (!runtimeSupportsLoadMode(input.runtimeTag)) return '';
        const rawExplicit = input.loadMode ?? input.llamaServer?.loadMode;
        // undefined from opts flatten must not count as an explicit disable.
        if (rawExplicit != null && String(rawExplicit).trim() !== '') {
            const explicit = String(rawExplicit).trim().toLowerCase();
            if (explicit === 'auto' || explicit === 'default') return '';
            return explicit;
        }
        const nCpuMoe = resolveNCpuMoe(input);
        const moeCache = resolveMoeCacheMiB(input);
        if (nCpuMoe <= 0 && moeCache <= 0) return '';
        const weight = modelWeightGiB(input.paramBillion, {
            weightGiB: input.weightGiB,
            sizeBytes: input.sizeBytes,
        });
        const ramGiB = Number(input.systemRamGiB);
        if (Number.isFinite(ramGiB) && ramGiB > 0 && weight > ramGiB * 0.82) {
            return 'mmap';
        }
        return 'none';
    }

    /**
     * Micro-batch (`-ub`) for CUDA small-batch MT. 0 = omit.
     * @param {object} [input]
     * @returns {number}
     */
    function resolveUbatch(input = {}) {
        const rawExplicit = input.ubatch ?? input.nUbatch ?? input.llamaServer?.ubatch;
        if (rawExplicit != null && rawExplicit !== '') {
            const raw = Number(rawExplicit);
            if (Number.isFinite(raw)) {
                if (raw <= 0) return 0;
                return Math.min(2048, Math.max(32, Math.round(raw)));
            }
        }
        const backend = normalizeLlamaBackend(input.llamaBackend || input.backend);
        const ngl = Number(input.nGpuLayers);
        if (backend !== 'cuda') return 0;
        if (Number.isFinite(ngl) && ngl <= 0) return 0;
        const slots = Math.max(1, Math.round(Number(input.parallelSlots) || 1));
        if (input.forceSingleSlot === true) return 256;
        if (slots > 1) return 512;
        const b = Number(input.activeParamBillion) || Number(input.paramBillion) || 7;
        if (b <= 7) return 512;
        return 256;
    }

    /**
     * Whether CUDA MoE should enable `--decode-overlap`.
     * Default off: official Transub runtimes reject the flag (`invalid argument`).
     * Opt in only with `decodeOverlap: true` on a binary that documents the flag.
     * @param {object} [input]
     * @returns {boolean}
     */
    function resolveDecodeOverlap(input = {}) {
        if (input.decodeOverlap === false || input.decodeOverlap === 0 || input.decodeOverlap === '0') {
            return false;
        }
        if (!(input.decodeOverlap === true || input.decodeOverlap === 1 || input.decodeOverlap === '1')) {
            return false;
        }
        if (!runtimeSupportsDecodeOverlap(input.runtimeTag)) return false;
        const backend = normalizeLlamaBackend(input.llamaBackend || input.backend);
        if (backend !== 'cuda') return false;
        const ngl = Number(input.nGpuLayers);
        if (Number.isFinite(ngl) && ngl <= 0) return false;
        return resolveMoeCacheMiB(input) > 0;
    }

    /**
     * KV overhead scale vs f16 baseline (FP8 ≈ half).
     * @param {object} [input]
     * @returns {number}
     */
    function resolveKvOverheadScale(input = {}) {
        const cache = resolveCacheTypes(input);
        if (cache.usedFp8) return 0.52;
        const k = String(cache.cacheTypeK || '').toLowerCase();
        const v = String(cache.cacheTypeV || '').toLowerCase();
        if (k.includes('q4') || v.includes('q4')) return 0.45;
        if (k.includes('q8') || v.includes('q8')) return 0.58;
        return 1;
    }

    /**
     * Single-slot only for MTP / catalog force / Script-Mode ids — not every MoE.
     * @param {object} [entry]
     * @param {object} [ls]
     * @param {string} [specType]
     * @returns {boolean}
     */
    function shouldForceSingleSlot(entry = {}, ls = {}, specType = '') {
        if (ls.forceSingleSlot === true || entry?.forceSingleSlot === true) return true;
        const spec = String(specType || ls.specType || entry?.specType || '').trim().toLowerCase();
        if (spec === 'draft-mtp') return true;
        const id = String(entry?.id || entry?.promptFamily || '').toLowerCase();
        if (/murasaki/.test(id)) return true;
        return false;
    }

    /**
     * Draft-context ubatch. Smaller than the main ubatch saves VRAM during speculative decode.
     * @param {object} [input]
     * @param {boolean} [specActive]
     * @returns {number} 0 = omit flag
     */
    function resolveSpecDraftNUbatch(input = {}, specActive = false) {
        if (!specActive) return 0;
        if (!runtimeSupportsLlamaV07Flags(input.runtimeTag)) return 0;
        const explicit = Number(input.specDraftNUbatch);
        if (Number.isFinite(explicit)) {
            if (explicit <= 0) return 0;
            return Math.min(4096, Math.max(32, Math.round(explicit)));
        }
        return 256;
    }

    /**
     * Rough KV / slot overhead GiB for heuristics only.
     * @param {number} paramBillion
     * @param {number} contextSize
     * @param {{ kvScale?: number }} [opts]
     * @returns {number}
     */
    function slotOverheadGiB(paramBillion, contextSize, opts = {}) {
        const ctx = Math.max(512, Number(contextSize) || 8192);
        const ctxFactor = ctx / 4096;
        const b = Number(paramBillion) || 7;
        let base = 1.2 * ctxFactor;
        if (b <= 3) base = 0.55 * ctxFactor;
        else if (b <= 7) base = 0.85 * ctxFactor;
        const scale = Number(opts.kvScale);
        if (Number.isFinite(scale) && scale > 0 && scale < 1.5) {
            return Math.max(0.15, base * scale);
        }
        return base;
    }

    /**
     * @param {object} [input]
     * @returns {number} 1..4
     */
    function resolveParallelSlots(input = {}) {
        const mode = normalizeLlamaParallelMode(input.mode ?? input.llamaParallelMode);
        const purpose = String(input.purpose || 'mt').trim().toLowerCase();
        const smartOk = normalizeSmartTranslateParallel(
            input.smartTranslateParallel ?? input.llamaSmartTranslateParallel,
        );
        if (mode === 'off') return 1;
        if (purpose === 'smart' && !smartOk) return 1;
        if (input.afterAsr === true) return 1;
        if (input.forceSingleSlot === true) return 1;

        const nGpuLayers = Number(input.nGpuLayers);
        if (Number.isFinite(nGpuLayers) && nGpuLayers <= 0) return 1;

        const paramBillion = Number(input.paramBillion);
        const contextSize = Number(input.contextSize) || 8192;
        const gpuFreeMiB = Number(input.gpuFreeMiB);
        const gpuTotalMiB = Number(input.gpuTotalMiB);
        const freeMiB = Number.isFinite(gpuFreeMiB) && gpuFreeMiB > 0
            ? gpuFreeMiB
            : (Number.isFinite(gpuTotalMiB) && gpuTotalMiB > 0
                ? Math.round(gpuTotalMiB * 0.55)
                : null);

        const activeBillion = Number(input.activeParamBillion);
        const billionForSlots = Number.isFinite(activeBillion) && activeBillion > 0
            ? activeBillion
            : (Number.isFinite(paramBillion) ? paramBillion : 7);
        const capByModel = (() => {
            const b = billionForSlots;
            if (b <= 3) return 3;
            if (b <= 7) return 2;
            // Active-param MoE (Hy-MT / Index) can take 2 slots when KV is cheap (FP8).
            if (input.moe === true && b <= 5) return 2;
            return 1;
        })();

        const kvScale = resolveKvOverheadScale({
            ...input,
            parallelSlots: 2,
            contextSize,
            nGpuLayers: Number.isFinite(nGpuLayers) ? nGpuLayers : 99,
        });

        const maxByVram = (() => {
            if (!freeMiB) return capByModel;
            const freeGiB = freeMiB / 1024;
            const base = modelWeightGiB(paramBillion, {
                weightGiB: input.weightGiB,
                sizeBytes: input.sizeBytes,
            });
            const nCpuMoe = resolveNCpuMoe(input);
            const gpuFrac = nCpuMoe > 0
                ? Math.max(0.4, 1 - Math.min(0.55, nCpuMoe / 40))
                : 1;
            const overhead = slotOverheadGiB(billionForSlots, contextSize, { kvScale });
            const headroom = freeGiB - (base * gpuFrac);
            if (headroom < overhead * 0.5) return 1;
            const extra = Math.floor(Math.max(0, headroom) / Math.max(0.28, overhead));
            return Math.max(1, Math.min(4, 1 + extra));
        })();

        const ceiling = Math.min(capByModel, maxByVram);
        if (mode === '2' || mode === '3' || mode === '4') {
            return Math.max(1, Math.min(Number(mode), ceiling));
        }
        return Math.max(1, Math.min(ceiling, capByModel));
    }

    /**
     * After ASR, keep 1 slot until VRAM handoff is ready; then cap by model size.
     * @param {object} [input]
     * @returns {number} 1..3
     */
    function resolveMtPostAsrSlotCap(input = {}) {
        const afterAsr = input.afterAsr === true;
        const ready = input.vramHandoffReady === true;
        if (afterAsr && !ready) return 1;
        const b = Number(input.paramBillion);
        if (!Number.isFinite(b) || b <= 0) return 2;
        if (b <= 2) return 3;
        if (b <= 4.5) return 2;
        return 2;
    }

    /**
     * Extra pause after VRAM wait before spawning llama-server (ms).
     * Skip when nvidia-smi already shows enough free memory.
     * v1.0+ Windows unbuffered load shortens cold-start settle.
     * @param {object} [input]
     * @returns {number}
     */
    function resolveLlamaHandoffSettleMs(input = {}) {
        if (input.headroomOk === true) return 0;
        const fastLoad = runtimeSupportsLlamaV10Flags(input.runtimeTag);
        if (input.releasedOk === true) return fastLoad ? 200 : 400;
        return fastLoad ? 450 : 800;
    }

    /**
     * Rough minimum free VRAM (MiB) before spawning llama-server on GPU after ASR.
     * @param {object} [input]
     * @returns {number}
     */
    function estimateLlamaLoadMinFreeMiB(input = {}) {
        const paramBillion = Number(input.paramBillion) || 7;
        const activeBillion = Number(input.activeParamBillion);
        const slotBillion = Number.isFinite(activeBillion) && activeBillion > 0
            ? activeBillion
            : paramBillion;
        const contextSize = Number(input.contextSize) || 8192;
        let weight = modelWeightGiB(paramBillion, {
            weightGiB: input.weightGiB,
            sizeBytes: input.sizeBytes,
        });
        const nCpuMoe = resolveNCpuMoe(input);
        if (nCpuMoe > 0) {
            weight *= Math.max(0.4, 1 - Math.min(0.55, nCpuMoe / 40));
        }
        const kvScale = resolveKvOverheadScale(input);
        const baseGiB = weight + slotOverheadGiB(slotBillion, contextSize, { kvScale });
        const slackGiB = 0.45;
        return Math.max(2048, Math.round((baseGiB + slackGiB) * 1024));
    }

    /**
     * Candidate -ngl values: full GPU → partial. CPU (0) only when allowCpuFallback.
     * @param {number} wantGpu
     * @param {object} [opts]
     * @returns {number[]}
     */
    function buildLlamaNglAttempts(wantGpu, opts = {}) {
        const want = Math.max(0, Math.round(Number(wantGpu) || 0));
        const allowCpu = opts.allowCpuFallback === true;
        if (want <= 0) return [0];
        const steps = [
            want,
            Math.min(40, want),
            Math.min(20, want),
        ];
        if (allowCpu) steps.push(0);
        return [...new Set(steps.filter((n) => Number.isFinite(n) && n >= 0))];
    }

    /**
     * True when free VRAM looks ample — stall/timeout is not OOM; do not drop to CPU.
     * @param {object} [input]
     * @returns {boolean}
     */
    function isLlamaGpuHeadroomAmple(input = {}) {
        const free = Number(input.gpuFreeMiB);
        if (!Number.isFinite(free) || free < 0) return false;
        const minFree = Number(input.minFreeMiB);
        const need = Number.isFinite(minFree) && minFree > 0
            ? minFree
            : estimateLlamaLoadMinFreeMiB(input);
        // Slightly below estimate still means the card is not saturated.
        return free >= Math.max(1024, need * 0.75);
    }

    /**
     * Decide next step after a failed llama-server GPU bring-up.
     * Avoids silent CPU fallback when the GPU is idle / not OOM.
     *
     * @param {object} [input]
     * @returns {{ action: 'retry_same'|'lower_ngl'|'allow_cpu'|'fail', reason: string, maxSameRetries: number }}
     */
    function resolveLlamaNglFallbackAction(input = {}) {
        const code = String(input.failCode || '').trim();
        const nGpu = Math.max(0, Math.round(Number(input.nGpuLayers) || 0));
        const sameRetries = Math.max(0, Math.round(Number(input.sameNglRetries) || 0));
        const maxSame = Math.max(0, Math.round(Number(input.maxSameRetries) || 1));
        const allowCpu = input.allowCpuFallback === true;
        const ample = isLlamaGpuHeadroomAmple(input);
        const isOom = code === 'gpu_load_failed'
            || input.oomHint === true;
        const isStall = code === 'gpu_load_stalled'
            || code === 'server_timeout';

        if (nGpu <= 0) {
            return { action: 'fail', reason: 'already_cpu', maxSameRetries: maxSame };
        }

        // Real OOM / CUDA alloc failure → lower ngl; CPU only if explicitly allowed.
        if (isOom) {
            if (allowCpu) {
                return { action: 'allow_cpu', reason: 'oom', maxSameRetries: maxSame };
            }
            return { action: 'lower_ngl', reason: 'oom_gpu_only', maxSameRetries: maxSame };
        }

        // Stall / timeout with free VRAM: CUDA hang or slow load — retry same ngl, never CPU.
        if (isStall && ample) {
            if (sameRetries < maxSame) {
                return { action: 'retry_same', reason: 'stall_ample_vram', maxSameRetries: maxSame };
            }
            return { action: 'lower_ngl', reason: 'stall_ample_vram_exhausted', maxSameRetries: maxSame };
        }

        // Stall without a free-VRAM reading: still prefer GPU retry over CPU.
        if (isStall) {
            if (sameRetries < maxSame) {
                return { action: 'retry_same', reason: 'stall_retry', maxSameRetries: maxSame };
            }
            return { action: 'lower_ngl', reason: 'stall_gpu_only', maxSameRetries: maxSame };
        }

        // Process exit / spawn errors: one same-ngl retry, then lower GPU layers.
        if (sameRetries < maxSame) {
            return { action: 'retry_same', reason: 'transient_retry', maxSameRetries: maxSame };
        }
        if (allowCpu) {
            return { action: 'allow_cpu', reason: 'exhausted_allow_cpu', maxSameRetries: maxSame };
        }
        return { action: 'lower_ngl', reason: 'exhausted_gpu_only', maxSameRetries: maxSame };
    }

    /**
     * Stall budget for waitForHealthy (ms). Longer after ASR / large models.
     * @param {object} [input]
     * @returns {number}
     */
    function resolveLlamaGpuStallAfterMs(input = {}) {
        const nGpu = Number(input.nGpuLayers);
        if (!Number.isFinite(nGpu) || nGpu <= 0) return 0;
        const afterAsr = input.afterAsr === true;
        const b = Number(input.paramBillion);
        const large = Number.isFinite(b) && b >= 7;
        if (afterAsr) return large ? 240000 : 210000;
        return large ? 180000 : 150000;
    }

    /**
     * @param {object} input
     * @returns {string[]}
     */
    function buildLlamaServerSpawnArgs(input = {}) {
        const modelPath = String(input.modelPath || '').trim();
        const host = String(input.host || '127.0.0.1').trim() || '127.0.0.1';
        const port = Number(input.port);
        const contextSize = Number(input.contextSize);
        const nGpuLayers = Number(input.nGpuLayers);
        const alias = String(input.alias || input.modelId || 'model').trim() || 'model';
        const parallelSlots = Math.max(1, Math.min(4, Math.round(Number(input.parallelSlots) || 1)));
        const forceSingle = input.forceSingleSlot === true;
        const effectiveSlots = forceSingle ? 1 : parallelSlots;

        const args = [
            '-m', modelPath,
            '--host', host,
            '--port', String(Number.isFinite(port) ? port : 39281),
            '-c', String(Number.isFinite(contextSize) ? contextSize : 8192),
            '-ngl', String(Number.isFinite(nGpuLayers) ? nGpuLayers : 99),
            '-a', alias,
        ];
        // Qwen3-ASR / multimodal: audio encoder projector (required for mtmd ASR).
        const mmprojPath = String(input.mmprojPath || input.mmproj || '').trim();
        if (mmprojPath) {
            args.push('--mmproj', mmprojPath);
        }
        if (input.noMmprojOffload === true) {
            args.push('--no-mmproj-offload');
        }
        // forceSingleSlot must win: MT auto-plan may still pass parallelSlots=2 for ≤7B.
        if (forceSingle) {
            args.push('-np', '1');
        } else if (parallelSlots > 1) {
            args.push('-np', String(parallelSlots));
        }
        // Unified KV: multi-slot prefill benefits from flash_attn_ext_rows (v0.9+).
        if (effectiveSlots > 1) {
            args.push('-kvu');
        }
        if (input.llamaJinja === true) {
            args.push('--jinja');
        }
        const batchSize = Number(input.batchSize);
        if (Number.isFinite(batchSize) && batchSize >= 32) {
            args.push('-b', String(Math.min(4096, Math.round(batchSize))));
        }
        const ubatch = resolveUbatch({
            ...input,
            parallelSlots: effectiveSlots,
            forceSingleSlot: forceSingle,
            nGpuLayers: Number.isFinite(nGpuLayers) ? nGpuLayers : 99,
        });
        if (ubatch > 0) {
            args.push('-ub', String(ubatch));
        }
        const cacheTypes = resolveCacheTypes({
            ...input,
            parallelSlots: effectiveSlots,
            forceSingleSlot: forceSingle,
            contextSize: Number.isFinite(contextSize) ? contextSize : 8192,
            nGpuLayers: Number.isFinite(nGpuLayers) ? nGpuLayers : 99,
        });
        const gpuFaOk = (!Number.isFinite(nGpuLayers) || nGpuLayers > 0)
            && input.flashAttn !== false;
        const wantFa = input.flashAttn === true
            || (cacheTypes.usedFp8 && input.flashAttn !== false)
            || gpuFaOk;
        if (wantFa) {
            args.push('-fa', 'on');
        }
        const reasoning = String(input.reasoning ?? '').trim().toLowerCase();
        if (reasoning === 'off' || input.reasoning === false) {
            args.push('--reasoning', 'off');
        }
        if (cacheTypes.cacheTypeK) {
            args.push('--cache-type-k', cacheTypes.cacheTypeK);
        }
        if (cacheTypes.cacheTypeV) {
            args.push('--cache-type-v', cacheTypes.cacheTypeV);
        }
        const nCpuMoe = resolveNCpuMoe(input);
        if (nCpuMoe > 0) {
            args.push('--n-cpu-moe', String(nCpuMoe));
        }
        const moeCacheMiB = resolveMoeCacheMiB(input);
        if (moeCacheMiB > 0) {
            args.push('--moe-cache-mib', String(moeCacheMiB));
        }
        const moeCacheCpuShare = resolveMoeCacheCpuShare(input);
        if (moeCacheCpuShare > 0) {
            args.push('--moe-cache-cpu-share', String(moeCacheCpuShare));
        }
        const loadMode = resolveLoadMode(input);
        if (loadMode) {
            args.push('--load-mode', loadMode);
        }
        if (resolveDecodeOverlap(input)) {
            args.push('--decode-overlap');
        }
        const nCpuFfn = resolveNCpuFfn(input);
        if (nCpuFfn > 0) {
            args.push('--n-cpu-ffn', String(nCpuFfn));
        }
        const sleepIdle = resolveSleepIdleSeconds(input);
        if (sleepIdle > 0) {
            args.push('--sleep-idle-seconds', String(sleepIdle));
        }
        const temp = Number(input.temp ?? input.temperature);
        if (Number.isFinite(temp) && temp >= 0) {
            args.push('--temp', String(Math.min(2, temp)));
        }
        const topP = Number(input.topP ?? input.top_p);
        if (Number.isFinite(topP) && topP > 0 && topP <= 1) {
            args.push('--top-p', String(topP));
        }
        const topK = Number(input.topK ?? input.top_k);
        if (Number.isFinite(topK) && topK >= 0) {
            args.push('--top-k', String(Math.round(topK)));
        }
        const repeatLastN = Number(input.repeatLastN ?? input.repeat_last_n);
        if (Number.isFinite(repeatLastN) && repeatLastN >= 0) {
            args.push('--repeat-last-n', String(Math.round(repeatLastN)));
        }
        const repeatPenalty = Number(input.repeatPenalty ?? input.repeat_penalty);
        if (Number.isFinite(repeatPenalty) && repeatPenalty >= 1) {
            args.push('--repeat-penalty', String(Math.min(2, repeatPenalty)));
        }

        const draftModelPath = String(input.draftModelPath || '').trim();
        const specType = String(input.specType || '').trim().toLowerCase();
        const nMax = Number(input.specDraftNMax);
        const nMaxStr = String(
            Number.isFinite(nMax) && nMax >= 1 ? Math.min(8, Math.round(nMax)) : (specType === 'draft-mtp' ? 2 : 3),
        );
        const specActive = specType === 'draft-mtp' || !!(input.speculativeEnabled && draftModelPath);
        if (specType === 'draft-mtp') {
            args.push('--spec-type', 'draft-mtp');
            args.push('--spec-draft-n-max', nMaxStr);
        } else if (input.speculativeEnabled && draftModelPath) {
            args.push('-md', draftModelPath);
            args.push('--spec-type', 'draft-simple');
            args.push('--spec-draft-n-max', nMaxStr);
        }
        const specDraftNUbatch = resolveSpecDraftNUbatch(input, specActive);
        if (specDraftNUbatch > 0) {
            args.push('--spec-draft-n-ubatch', String(specDraftNUbatch));
        }
        return args;
    }

    /**
     * Flatten catalog `llamaServer` / `chatDefaults` into spawn-arg input fields.
     * @param {object} [entry]
     * @param {object} [hints]
     * @returns {object}
     */
    function resolveLlamaServerOptsFromEntry(entry = {}, hints = {}) {
        const ls = entry?.llamaServer && typeof entry.llamaServer === 'object'
            ? entry.llamaServer
            : {};
        const chat = entry?.chatDefaults && typeof entry.chatDefaults === 'object'
            ? entry.chatDefaults
            : {};
        const specType = String(ls.specType || entry?.specType || '').trim().toLowerCase();
        const backend = normalizeLlamaBackend(
            hints.llamaBackend || hints.backend || ls.backend,
        );
        const baseOpts = {
            moe: entry?.moe === true || ls.moe === true,
            weightGiB: entry?.weightGiB,
            sizeBytes: entry?.sizeBytes,
            activeParamBillion: entry?.activeParamBillion,
            paramBillion: entry?.paramBillion,
            nCpuMoe: ls.nCpuMoe ?? entry?.nCpuMoe,
            nCpuFfn: ls.nCpuFfn ?? entry?.nCpuFfn,
            nGpuLayers: ls.nGpuLayers ?? entry?.nGpuLayers,
            contextSize: entry?.contextSize,
            gpuFreeMiB: hints.gpuFreeMiB,
            gpuTotalMiB: hints.gpuTotalMiB,
            runtimeTag: hints.runtimeTag,
            llamaBackend: backend,
            moeCacheCpuShare: ls.moeCacheCpuShare ?? entry?.moeCacheCpuShare,
            fp8Kv: ls.fp8Kv ?? entry?.fp8Kv ?? hints.fp8Kv,
        };
        const preferNgl = resolvePreferNgl(baseOpts);
        return {
            moe: baseOpts.moe,
            weightGiB: baseOpts.weightGiB,
            sizeBytes: baseOpts.sizeBytes,
            activeParamBillion: baseOpts.activeParamBillion,
            paramBillion: baseOpts.paramBillion,
            nCpuMoe: ls.nCpuMoe ?? entry?.nCpuMoe,
            nCpuFfn: ls.nCpuFfn ?? entry?.nCpuFfn,
            nGpuLayers: preferNgl,
            contextSize: resolveLlamaContextSize(baseOpts),
            flashAttn: ls.flashAttn === true,
            batchSize: ls.batchSize,
            reasoning: ls.reasoning,
            cacheTypeK: ls.cacheTypeK,
            cacheTypeV: ls.cacheTypeV,
            moeCacheMiB: ls.moeCacheMiB ?? entry?.moeCacheMiB,
            moeCacheCpuShare: baseOpts.moeCacheCpuShare,
            fp8Kv: baseOpts.fp8Kv,
            loadMode: ls.loadMode ?? entry?.loadMode,
            ubatch: ls.ubatch ?? entry?.ubatch,
            decodeOverlap: ls.decodeOverlap ?? entry?.decodeOverlap,
            llamaBackend: backend,
            forceSingleSlot: shouldForceSingleSlot(entry, ls, specType),
            specType: specType === 'draft-mtp' ? 'draft-mtp' : '',
            specDraftNMax: ls.specDraftNMax,
            temp: ls.temp ?? chat.temperature,
            topP: ls.topP ?? chat.topP,
            topK: ls.topK ?? chat.topK,
            repeatLastN: ls.repeatLastN ?? chat.repeatLastN,
            repeatPenalty: ls.repeatPenalty ?? chat.repeatPenalty,
            gpuFreeMiB: hints.gpuFreeMiB,
            gpuTotalMiB: hints.gpuTotalMiB,
            runtimeTag: hints.runtimeTag,
        };
    }

    /**
     * @param {object} [managed]
     * @param {object} [input]
     * @returns {{ mode: string, smartTranslateParallel: boolean, slots: number, clientConcurrency: number }}
     */
    function resolveLlamaParallelPlan(managed = {}, input = {}) {
        const mode = normalizeLlamaParallelMode(
            input.mode ?? managed.llamaParallelMode,
        );
        const smartTranslateParallel = normalizeSmartTranslateParallel(
            input.smartTranslateParallel ?? managed.llamaSmartTranslateParallel,
        );
        const slots = resolveParallelSlots({
            mode,
            smartTranslateParallel,
            llamaSmartTranslateParallel: smartTranslateParallel,
            purpose: input.purpose || 'mt',
            afterAsr: input.afterAsr === true,
            paramBillion: input.paramBillion,
            activeParamBillion: input.activeParamBillion,
            weightGiB: input.weightGiB,
            sizeBytes: input.sizeBytes,
            moe: input.moe,
            nCpuMoe: input.nCpuMoe,
            contextSize: input.contextSize,
            nGpuLayers: input.nGpuLayers,
            gpuFreeMiB: input.gpuFreeMiB,
            gpuTotalMiB: input.gpuTotalMiB,
        });
        return {
            mode,
            smartTranslateParallel,
            slots,
            clientConcurrency: slots,
        };
    }

    return {
        PARALLEL_MODES,
        normalizeLlamaParallelMode,
        normalizeSmartTranslateParallel,
        normalizeSpeculativeEnabled,
        resolveParallelSlots,
        resolveLlamaParallelPlan,
        resolveMtPostAsrSlotCap,
        resolveLlamaHandoffSettleMs,
        estimateLlamaLoadMinFreeMiB,
        buildLlamaNglAttempts,
        isLlamaGpuHeadroomAmple,
        resolveLlamaNglFallbackAction,
        resolveLlamaGpuStallAfterMs,
        buildLlamaServerSpawnArgs,
        resolveNCpuMoe,
        resolveNCpuFfn,
        resolvePreferNgl,
        resolveLlamaContextSize,
        resolveGpuVramMiB,
        resolveMoeCacheMiB,
        resolveMoeCacheCpuShare,
        resolveCacheTypes,
        resolveSleepIdleSeconds,
        resolveLoadMode,
        resolveUbatch,
        resolveDecodeOverlap,
        resolveKvOverheadScale,
        shouldForceSingleSlot,
        resolveSpecDraftNUbatch,
        parseLlamaBuildNumber,
        normalizeLlamaBackend,
        runtimeSupportsLlamaV07Flags,
        runtimeSupportsNCpuFfn,
        runtimeSupportsFp8Kv,
        runtimeSupportsMoeCacheCpuShare,
        runtimeSupportsLlamaV10Flags,
        runtimeSupportsLoadMode,
        runtimeSupportsDecodeOverlap,
        resolveLlamaServerOptsFromEntry,
        modelWeightGiB,
        slotOverheadGiB,
    };
}));
