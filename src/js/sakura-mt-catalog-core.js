/**
 * Free Sakura MT catalog (GGUF + llama-server).
 * Sakura is CC-BY-NC-SA — non-commercial model license.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubSakuraMtCatalog = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function sakuraMtCatalogFactory() {
    const DEFAULT_MODEL_ID = 'sakura-1.5b';

    /** @type {ReadonlyArray<object>} */
    const CATALOG = Object.freeze([
        {
            id: 'sakura-1.5b',
            name: 'Sakura 1.5B（默认）',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'sakura-1.5b-qwen2.5-v1.0-Q5KS.gguf',
            // Official Hub only ships FP16 (~3.5GB); community Q5_K_S is the practical “light” default.
            ggufUrl: 'https://huggingface.co/shing3232/Sakura-1.5B-Qwen2.5-v1.0-GGUF-IMX/resolve/main/sakura-1.5b-qwen2.5-v1.0-Q5KS.gguf',
            sizeHint: '约 1.2 GB',
            sizeBytes: 1259173504,
            size_hint_mb: 1200,
            ramHint: '建议 ≥4 GB 内存',
            languages: ['ja', 'zh'],
            mtPair: 'ja|zh',
            note: '日→简中 · 免费推理翻译；社区 Q5 量化；CC-BY-NC-SA',
            recommended: true,
            promptFamily: 'sakura',
            translateOnly: true,
            paramBillion: 1.5,
        },
        {
            id: 'sakura-7b',
            name: 'Sakura 7B',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'sakura-7b-qwen2.5-v1.0-iq4xs.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-7B-Qwen2.5-v1.0-GGUF/resolve/main/sakura-7b-qwen2.5-v1.0-iq4xs.gguf',
            sizeHint: '约 4.3 GB',
            sizeBytes: 4250298208,
            size_hint_mb: 4250,
            ramHint: '建议 ≥8 GB 内存 / 显存',
            languages: ['ja', 'zh'],
            note: '日→简中 · 质量更好；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'sakura',
            translateOnly: true,
            paramBillion: 7,
        },
        {
            id: 'sakura-8b-qwen3',
            name: 'Sakura 8B Qwen3 v1.1（验证）',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'sakura-8b-qwen3-v1.1-iq4xs.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-8B-Qwen3-v1.1-SFT-GGUF/resolve/main/sakura-8b-qwen3-v1.1-iq4xs.gguf',
            sizeHint: '约 4.3 GB',
            sizeBytes: 4593296064,
            size_hint_mb: 4381,
            ramHint: '建议 ≥8–10 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · Qwen3 验证版（非正式 2.0）；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'sakura',
            translateOnly: true,
            paramBillion: 8,
        },
        {
            id: 'sakura-14b',
            name: 'Sakura 14B Qwen2.5 v1.0 IQ4',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'sakura-14b-qwen2.5-v1.0-iq4xs.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-14B-Qwen2.5-v1.0-GGUF/resolve/main/sakura-14b-qwen2.5-v1.0-iq4xs.gguf',
            sizeHint: '约 7.6 GB',
            sizeBytes: 8186195264,
            size_hint_mb: 7807,
            ramHint: '建议 ≥12 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · 正式大参数 IQ4；免费推理翻译；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'sakura',
            translateOnly: true,
            paramBillion: 14,
        },
        {
            id: 'sakura-14b-q4km',
            name: 'Sakura 14B Qwen2.5 v1.0 Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'sakura-14b-qwen2.5-v1.0-q4km.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-14B-Qwen2.5-v1.0-GGUF/resolve/main/sakura-14b-qwen2.5-v1.0-q4km.gguf',
            sizeHint: '约 8.4 GB',
            sizeBytes: 8988110144,
            size_hint_mb: 8572,
            ramHint: '建议 ≥12 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · 正式大参数 Q4_K_M；免费推理翻译；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'sakura',
            translateOnly: true,
            paramBillion: 14,
        },
        {
            id: 'sakura-14b-q6k',
            name: 'Sakura 14B Qwen2.5 v1.0 Q6_K',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'sakura-14b-qwen2.5-v1.0-q6k.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-14B-Qwen2.5-v1.0-GGUF/resolve/main/sakura-14b-qwen2.5-v1.0-q6k.gguf',
            sizeHint: '约 11.3 GB',
            sizeBytes: 12124683584,
            size_hint_mb: 11563,
            ramHint: '建议 ≥16 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · 正式大参数 Q6_K 更高保真；免费推理翻译；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'sakura',
            translateOnly: true,
            paramBillion: 14,
        },
        {
            id: 'sakura-14b-qwen3',
            name: 'Sakura 14B Qwen3 v1.5 IQ4（非正式）',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'sakura-14b-qwen3-v1.5-iq4xs.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-14B-Qwen3-v1.5-GGUF/resolve/main/sakura-14b-qwen3-v1.5-iq4xs.gguf',
            sizeHint: '约 7.6 GB',
            sizeBytes: 8180361440,
            size_hint_mb: 7801,
            ramHint: '建议 ≥12 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · Qwen3 最新非正式版；免费推理翻译；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'sakura',
            translateOnly: true,
            paramBillion: 14,
        },
        {
            id: 'hy-mt2-1.8b',
            name: 'Hy-MT2 1.8B Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'hunyuan',
            familyLabel: 'Hunyuan MT',
            fileName: 'Hy-MT2-1.8B-Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/tencent/Hy-MT2-1.8B-GGUF/resolve/main/Hy-MT2-1.8B-Q4_K_M.gguf',
            sizeHint: '约 1.1 GB',
            sizeBytes: 1184890880,
            size_hint_mb: 1130,
            ramHint: '建议 ≥4 GB 显存 / 内存',
            languages: ['ja', 'zh', 'yue', 'en', 'ko'],
            note: '多语→简中 · 混元 Hy-MT2 轻量 · 含粤语书面→普通话 · Apache-2.0',
            recommended: false,
            promptFamily: 'hymt',
            translateOnly: true,
            paramBillion: 1.8,
            contextSize: 8192,
            llamaJinja: true,
        },
        {
            id: 'hy-mt2-7b',
            name: 'Hy-MT2 7B Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'hunyuan',
            familyLabel: 'Hunyuan MT',
            fileName: 'Hy-MT2-7B-Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/tencent/Hy-MT2-7B-GGUF/resolve/main/Hy-MT2-7B-Q4_K_M.gguf',
            sizeHint: '约 4.6 GB',
            sizeBytes: 4967931904,
            size_hint_mb: 4620,
            ramHint: '建议 ≥8 GB 显存 / 内存',
            languages: ['ja', 'zh', 'yue', 'en', 'ko'],
            note: '多语→简中 · 混元 Hy-MT2 · 含粤语书面→普通话 · Apache-2.0',
            recommended: false,
            promptFamily: 'hymt',
            translateOnly: true,
            paramBillion: 7,
            contextSize: 8192,
            llamaJinja: true,
        },
        {
            id: 'hy-mt2-7b-abliterated',
            name: 'Hy-MT2 7B Abliterated Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'hunyuan',
            familyLabel: 'Hunyuan MT',
            fileName: 'HY-MT2-7B-Abliterated-Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/alexwkleung/Hy-MT2-7B-Abliterated-GGUF/resolve/main/HY-MT2-7B-Abliterated-Q4_K_M.gguf',
            sizeHint: '约 4.3 GB',
            sizeBytes: 4624649792,
            size_hint_mb: 4410,
            ramHint: '建议 ≥8 GB 显存 / 内存',
            languages: ['ja', 'zh', 'yue', 'en', 'ko'],
            note: '多语→简中 · Hy-MT2 消融（mlx-community → alexwkleung GGUF）· 少拒答 · Apache-2.0',
            recommended: false,
            promptFamily: 'hymt',
            translateOnly: true,
            paramBillion: 7,
            contextSize: 8192,
            llamaJinja: true,
        },
        // Hy-MT3 ≥7B abliterated: community GGUF is 30B-A3B only (no public 7B abliterated yet).
        {
            id: 'hy-mt3-30b-a3b-abliterated-mini',
            name: 'Hy-MT3 30B-A3B Abliterated Mix-12G',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'hunyuan',
            familyLabel: 'Hunyuan MT',
            fileName: 'Hy-MT3-30B-A3B-abliterated-Mix-12G.gguf',
            ggufUrl: 'https://huggingface.co/orcarouter/Hy-MT3-30B-A3B-abliterated-GGUF/resolve/main/Hy-MT3-30B-A3B-abliterated-Mix-12G.gguf',
            sizeHint: '约 12.0 GB',
            sizeBytes: 12874252288,
            size_hint_mb: 11434,
            weightGiB: 12.0,
            ramHint: '建议 ≥10–16 GB 显存；10GB 卡优先本档（Mix-16G 易低 ngl 超时）',
            languages: ['ja', 'zh', 'yue', 'en', 'ko'],
            note: '多语→简中 · Hy-MT3 MoE 30B/激活≈3B · orcarouter 消融 Mix-12G · 10–16GB 显存推荐 · 少拒答 · 需 llama.cpp 含 hy_v3 · Apache-2.0',
            recommended: true,
            promptFamily: 'hymt',
            translateOnly: true,
            paramBillion: 30,
            activeParamBillion: 3,
            moe: true,
            contextSize: 4096,
            llamaJinja: true,
            llamaServer: {
                flashAttn: true,
                nCpuMoe: 12,
                nGpuLayers: 60,
                // Host-expert LRU (~6% of Mix-12 weight): cuts PCIe thrash on 10–16GB.
                moeCacheMiB: 768,
                moeCacheCpuShare: 0.5,
            },
        },
        {
            id: 'hy-mt3-30b-a3b-abliterated',
            name: 'Hy-MT3 30B-A3B Abliterated Mix-16G',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'hunyuan',
            familyLabel: 'Hunyuan MT',
            fileName: 'Hy-MT3-30B-A3B-abliterated-Mix-16G.gguf',
            ggufUrl: 'https://huggingface.co/orcarouter/Hy-MT3-30B-A3B-abliterated-GGUF/resolve/main/Hy-MT3-30B-A3B-abliterated-Mix-16G.gguf',
            sizeHint: '约 16.0 GB',
            sizeBytes: 17158317016,
            size_hint_mb: 16365,
            weightGiB: 16.0,
            ramHint: '建议 ≥20–24 GB 显存；≤16GB 请改用 Mix-12G',
            languages: ['ja', 'zh', 'yue', 'en', 'ko'],
            note: '多语→简中 · Hy-MT3 MoE 30B/激活≈3B · orcarouter 消融 Mix-16G · 更近 BF16 · ≤16GB 易超时请用 Mix-12G · 需 llama.cpp 含 hy_v3 · Apache-2.0',
            recommended: false,
            promptFamily: 'hymt',
            translateOnly: true,
            paramBillion: 30,
            activeParamBillion: 3,
            moe: true,
            contextSize: 8192,
            llamaJinja: true,
            llamaServer: {
                flashAttn: true,
                nCpuMoe: 8,
                nGpuLayers: 99,
                moeCacheMiB: 1024,
                moeCacheCpuShare: 0.35,
            },
        },
        // Hy-MT2 30B Heretic APEX (Mini/Compact/Quality): proprietary soft-merge via
        // hy-mt2-30b-heretic-catalog-core.js / _advanced helpers (not in public CATALOG).
        {
            id: 'index-translate-2b',
            name: 'Index-Translate 2B Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'index',
            familyLabel: 'Index-Translate',
            fileName: 'Index-Translate-2B.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/IndexTeam/Index-Translate-2B-GGUF/resolve/main/Index-Translate-2B.Q4_K_M.gguf',
            sizeHint: '约 1.2 GB',
            sizeBytes: 1312164352,
            size_hint_mb: 1251,
            ramHint: '建议 ≥4 GB 显存 / 内存',
            languages: ['ja', 'zh', 'en', 'ko', 'yue'],
            note: '多语翻译 · IndexTeam Index-Translate 2B · 约 150 语 · Apache-2.0',
            recommended: false,
            promptFamily: 'index',
            translateOnly: true,
            paramBillion: 2,
            contextSize: 8192,
            llamaJinja: true,
        },
        {
            id: 'index-translate-9b',
            name: 'Index-Translate 9B Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'index',
            familyLabel: 'Index-Translate',
            fileName: 'Index-Translate-9B.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/IndexTeam/Index-Translate-9B-GGUF/resolve/main/Index-Translate-9B.Q4_K_M.gguf',
            sizeHint: '约 5.4 GB',
            sizeBytes: 5780090304,
            size_hint_mb: 5512,
            ramHint: '建议 ≥8 GB 显存 / 内存',
            languages: ['ja', 'zh', 'en', 'ko', 'yue'],
            note: '多语翻译 · IndexTeam Index-Translate 9B · 约 150 语 · Apache-2.0',
            recommended: false,
            promptFamily: 'index',
            translateOnly: true,
            paramBillion: 9,
            contextSize: 8192,
            llamaJinja: true,
        },
        {
            id: 'index-translate-35b-a3b-mini',
            name: 'Index-Translate 35B-A3B APEX Mini',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'index',
            familyLabel: 'Index-Translate',
            fileName: 'Index-Translate-35B-A3B-preview-APEX-I-Mini.gguf',
            ggufUrl: 'https://huggingface.co/alphaZimuth/Index-Translate-35B-A3B-preview-APEX-GGUF/resolve/main/Index-Translate-35B-A3B-preview-APEX-I-Mini.gguf',
            sizeHint: '约 12.9 GB',
            sizeBytes: 13869236800,
            size_hint_mb: 13227,
            weightGiB: 12.9,
            ramHint: '建议 ≥24 GB 内存；8–12GB 显存用 --n-cpu-moe 混合加载',
            languages: ['ja', 'zh', 'en', 'ko', 'yue'],
            note: '多语翻译 · MoE 35B/激活≈3B · APEX-I Mini · 需 llama.cpp ≥b9993 · 手动选用 · Apache-2.0',
            recommended: false,
            promptFamily: 'index',
            translateOnly: true,
            paramBillion: 35,
            activeParamBillion: 3,
            moe: true,
            contextSize: 4096,
            llamaJinja: true,
            llamaServer: {
                flashAttn: true,
                // 10GB: catalog ngl 60 OOMs during engine/desktop handoff; prefer CPU-moe like Hy-MT Compact.
                nCpuMoe: 18,
                nGpuLayers: 40,
            },
        },
        {
            id: 'index-translate-35b-a3b',
            name: 'Index-Translate 35B-A3B APEX Compact',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'index',
            familyLabel: 'Index-Translate',
            fileName: 'Index-Translate-35B-A3B-preview-APEX-I-Compact.gguf',
            ggufUrl: 'https://huggingface.co/alphaZimuth/Index-Translate-35B-A3B-preview-APEX-GGUF/resolve/main/Index-Translate-35B-A3B-preview-APEX-I-Compact.gguf',
            sizeHint: '约 15.9 GB',
            sizeBytes: 17085556288,
            size_hint_mb: 16294,
            weightGiB: 15.9,
            ramHint: '建议 ≥32 GB 内存；10–12GB 显存需 --n-cpu-moe',
            languages: ['ja', 'zh', 'en', 'ko', 'yue'],
            note: '多语翻译 · MoE 35B/激活≈3B · APEX-I Compact · 需 llama.cpp ≥b9993 · 手动选用 · Apache-2.0',
            recommended: false,
            promptFamily: 'index',
            translateOnly: true,
            paramBillion: 35,
            activeParamBillion: 3,
            moe: true,
            contextSize: 4096,
            llamaJinja: true,
            llamaServer: {
                flashAttn: true,
                nCpuMoe: 18,
                nGpuLayers: 40,
            },
        },
        {
            id: 'index-translate-35b-a3b-quality',
            name: 'Index-Translate 35B-A3B APEX Quality',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'index',
            familyLabel: 'Index-Translate',
            fileName: 'Index-Translate-35B-A3B-preview-APEX-I-Quality.gguf',
            ggufUrl: 'https://huggingface.co/alphaZimuth/Index-Translate-35B-A3B-preview-APEX-GGUF/resolve/main/Index-Translate-35B-A3B-preview-APEX-I-Quality.gguf',
            sizeHint: '约 21.9 GB',
            sizeBytes: 23513980480,
            size_hint_mb: 22427,
            weightGiB: 21.9,
            ramHint: '建议 ≥40 GB 内存；≥16GB 显存更稳',
            languages: ['ja', 'zh', 'en', 'ko', 'yue'],
            note: '多语翻译 · MoE 35B/激活≈3B · APEX-I Quality · 需 llama.cpp ≥b9993 · 手动选用 · Apache-2.0',
            recommended: false,
            promptFamily: 'index',
            translateOnly: true,
            paramBillion: 35,
            activeParamBillion: 3,
            moe: true,
            contextSize: 8192,
            llamaJinja: true,
            llamaServer: {
                flashAttn: true,
                nCpuMoe: 14,
                nGpuLayers: 99,
            },
        },
        {
            id: 'index-translate-35b-a3b-q4km',
            name: 'Index-Translate 35B-A3B Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'index',
            familyLabel: 'Index-Translate',
            fileName: 'Index-Translate-35B-A3B-preview.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/IndexTeam/Index-Translate-35B-A3B-preview-GGUF/resolve/main/Index-Translate-35B-A3B-preview.Q4_K_M.gguf',
            sizeHint: '约 20.2 GB',
            sizeBytes: 21713462400,
            size_hint_mb: 20708,
            weightGiB: 20.2,
            ramHint: '建议 ≥40 GB 内存；官方 Q4_K_M · 10–16GB 显存需 --n-cpu-moe',
            languages: ['ja', 'zh', 'en', 'ko', 'yue'],
            note: '多语翻译 · MoE 35B/激活≈3B · 官方 Q4_K_M · 需 llama.cpp ≥b9993 · 手动选用 · Apache-2.0',
            recommended: false,
            promptFamily: 'index',
            translateOnly: true,
            paramBillion: 35,
            activeParamBillion: 3,
            moe: true,
            contextSize: 8192,
            llamaJinja: true,
            llamaServer: {
                flashAttn: true,
                nCpuMoe: 16,
                nGpuLayers: 48,
            },
        },
        {
            id: 'sakura-galtransl-7b',
            name: 'GalTransl 7B v3.7 IQ4',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'Sakura-Galtransl-7B-v3.7-IQ4_XS.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-GalTransl-7B-v3.7/resolve/main/Sakura-Galtransl-7B-v3.7-IQ4_XS.gguf',
            sizeHint: '约 4.3 GB',
            sizeBytes: 4250296192,
            size_hint_mb: 4250,
            ramHint: '建议 ≥6–8 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · Gal/软声对白 · IQ4 轻量；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'galtransl',
            translateOnly: true,
            paramBillion: 7,
        },
        {
            id: 'sakura-galtransl-7b-q6k',
            name: 'GalTransl 7B v3.7 Q6_K',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'Sakura-Galtransl-7B-v3.7.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-GalTransl-7B-v3.7/resolve/main/Sakura-Galtransl-7B-v3.7.gguf',
            sizeHint: '约 6.3 GB',
            sizeBytes: 6254196608,
            size_hint_mb: 5965,
            ramHint: '建议 ≥8 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · Gal/软声对白 · Q6_K 更高保真；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'galtransl',
            translateOnly: true,
            paramBillion: 7,
        },
        {
            id: 'sakura-galtransl-v4-4b',
            name: 'GalTransl v4 4B (2601)',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            // Hub path uses “Galtransl” (lowercase t); keep exact filename.
            fileName: 'Galtransl-v4-4B-2601.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/GalTransl-v4-4B-2601/resolve/main/Galtransl-v4-4B-2601.gguf',
            sizeHint: '约 3.1 GB',
            sizeBytes: 3306256992,
            size_hint_mb: 3153,
            ramHint: '建议 ≥6 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · GalTransl v4（Qwen3）轻量 Q6_K；prompt 同 v3.7；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'galtransl',
            translateOnly: true,
            paramBillion: 4,
        },
        {
            id: 'sakura-galtransl-14b',
            name: 'GalTransl 14B v3.8 IQ4',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'Sakura-Galtransl-14B-v3.8-IQ4_XS.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-GalTransl-14B-v3.8/resolve/main/Sakura-Galtransl-14B-v3.8-IQ4_XS.gguf',
            sizeHint: '约 7.6 GB',
            sizeBytes: 8186193216,
            size_hint_mb: 7807,
            ramHint: '建议 ≥12 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · Gal/软声对白大参数 IQ4；免费推理翻译；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'galtransl',
            translateOnly: true,
            paramBillion: 14,
        },
        {
            id: 'sakura-galtransl-14b-q4km',
            name: 'GalTransl 14B v3.8 Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'Sakura-Galtransl-14B-v3.8-Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-GalTransl-14B-v3.8/resolve/main/Sakura-Galtransl-14B-v3.8-Q4_K_M.gguf',
            sizeHint: '约 8.4 GB',
            sizeBytes: 8988108096,
            size_hint_mb: 8572,
            ramHint: '建议 ≥12 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · Gal/软声对白大参数 Q4_K_M；免费推理翻译；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'galtransl',
            translateOnly: true,
            paramBillion: 14,
        },
        {
            id: 'sakura-galtransl-14b-q6k',
            name: 'GalTransl 14B v3.8 Q6_K',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'Sakura-Galtransl-14B-v3.8.gguf',
            ggufUrl: 'https://huggingface.co/SakuraLLM/Sakura-GalTransl-14B-v3.8/resolve/main/Sakura-Galtransl-14B-v3.8.gguf',
            sizeHint: '约 11.3 GB',
            sizeBytes: 12124681536,
            size_hint_mb: 11563,
            ramHint: '建议 ≥16 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            note: '日→简中 · Gal/软声对白大参数 Q6_K；免费推理翻译；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'galtransl',
            translateOnly: true,
            paramBillion: 14,
        },
        {
            id: 'murasaki-4b-v03',
            name: 'Murasaki 4B v0.3 Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'murasaki',
            familyLabel: 'Murasaki',
            fileName: 'Murasaki-4B-v0.3.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/mradermacher/Murasaki-4B-v0.3-GGUF/resolve/main/Murasaki-4B-v0.3.Q4_K_M.gguf',
            sizeHint: '约 2.5 GB',
            sizeBytes: 2716068864,
            size_hint_mb: 2591,
            ramHint: '建议 ≥4–6 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            mtPair: 'ja|zh',
            note: '日→简中 · v0.3 Script 剧本/字幕 · 社区 Q4_K_M；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'murasaki',
            translateOnly: true,
            paramBillion: 4,
            contextSize: 4096,
            llamaServer: { forceSingleSlot: true },
        },
        {
            id: 'murasaki-4b-v03-q6k',
            name: 'Murasaki 4B v0.3 Q6_K',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'murasaki',
            familyLabel: 'Murasaki',
            fileName: 'Murasaki-4B-v0.3-Q6_K.gguf',
            ggufUrl: 'https://huggingface.co/shoutmon/Murasaki-Backup/resolve/main/Murasaki-4B-v0.3-Q6_K.gguf',
            sizeHint: '约 3.4 GB',
            sizeBytes: 3625326688,
            size_hint_mb: 3457,
            ramHint: '建议 ≥6 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            mtPair: 'ja|zh',
            note: '日→简中 · v0.3 Script 剧本/字幕 · shoutmon 备份 Q6_K；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'murasaki',
            translateOnly: true,
            paramBillion: 4,
            contextSize: 4096,
            llamaServer: { forceSingleSlot: true },
        },
        {
            id: 'murasaki-4b-v03-q8',
            name: 'Murasaki 4B v0.3 Q8_0',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'murasaki',
            familyLabel: 'Murasaki',
            fileName: 'Murasaki-4B-v0.3.Q8_0.gguf',
            ggufUrl: 'https://huggingface.co/mradermacher/Murasaki-4B-v0.3-GGUF/resolve/main/Murasaki-4B-v0.3.Q8_0.gguf',
            sizeHint: '约 4.4 GB',
            sizeBytes: 4689999872,
            size_hint_mb: 4473,
            ramHint: '建议 ≥8 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            mtPair: 'ja|zh',
            note: '日→简中 · v0.3 Script 剧本/字幕 · Q8_0 推荐最高实用保真（F16 已退役）；CC-BY-NC-SA',
            recommended: true,
            promptFamily: 'murasaki',
            translateOnly: true,
            paramBillion: 4,
            contextSize: 4096,
            llamaServer: { forceSingleSlot: true },
        },
        {
            id: 'orion-4b-v2608',
            name: 'Orion 4B SFT v2608 Q8_0',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'orion',
            familyLabel: 'Orion',
            fileName: 'orion-qwen3-4b-sft-v2608-q8_0.gguf',
            ggufUrl: 'https://huggingface.co/shoutmon/Orion-Qwen3-4B-SFT-v2608-Q8_0-GGUF/resolve/main/orion-qwen3-4b-sft-v2608-q8_0.gguf',
            sizeHint: '约 4.0 GB',
            sizeBytes: 4280400640,
            size_hint_mb: 4082,
            ramHint: '建议 ≥8 GB 显存 / 内存',
            languages: ['ja', 'zh'],
            mtPair: 'ja|zh',
            note: '日→简中 · 轻小说/游戏/动漫 · 3tic SFT v2608 · shoutmon Q8_0 · Apache-2.0',
            recommended: false,
            promptFamily: 'orion',
            translateOnly: true,
            paramBillion: 4,
            contextSize: 4096,
        },
        {
            id: 'sakura-ln-korean-7b',
            name: 'LN-Korean 7B v0.3 Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'LN-Korean-7B-v0.3.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/mradermacher/LN-Korean-7B-v0.3-GGUF/resolve/main/LN-Korean-7B-v0.3.Q4_K_M.gguf',
            sizeHint: '约 4.4 GB',
            sizeBytes: 4683073952,
            size_hint_mb: 4466,
            ramHint: '建议 ≥8 GB 显存 / 内存',
            languages: ['ko', 'zh'],
            mtPair: 'ko|zh',
            note: '韩→简中 · SakuraLLM LN-Korean · 社区 Q4_K_M；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'ln-korean',
            translateOnly: true,
            paramBillion: 7,
        },
        {
            id: 'sakura-ln-korean-14b',
            name: 'LN-Korean 14B v0.2 Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'LN-Korean-14B-v0.2.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/mradermacher/LN-Korean-14B-v0.2-GGUF/resolve/main/LN-Korean-14B-v0.2.Q4_K_M.gguf',
            sizeHint: '约 8.6 GB',
            sizeBytes: 9191035200,
            size_hint_mb: 8764,
            ramHint: '建议 ≥12 GB 显存 / 内存',
            languages: ['ko', 'zh'],
            mtPair: 'ko|zh',
            note: '韩→简中 · SakuraLLM LN-Korean · 社区 Q4_K_M；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'ln-korean',
            translateOnly: true,
            paramBillion: 14,
        },
        {
            id: 'sakura-ln-ko2ja-14b',
            name: 'LN-ko2ja 14B v0.1 Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'sakura',
            familyLabel: 'Sakura',
            fileName: 'LN-ko2ja-14B-v0.1.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/mradermacher/LN-ko2ja-14B-v0.1-GGUF/resolve/main/LN-ko2ja-14B-v0.1.Q4_K_M.gguf',
            sizeHint: '约 8.6 GB',
            sizeBytes: 9191035200,
            size_hint_mb: 8764,
            ramHint: '建议 ≥12 GB 显存 / 内存',
            languages: ['ko', 'ja'],
            mtPair: 'ko|ja',
            note: '韩→日 · SakuraLLM LN-ko2ja · 社区 Q4_K_M；CC-BY-NC-SA',
            recommended: false,
            promptFamily: 'ln-ko2ja',
            translateOnly: true,
            paramBillion: 14,
        },
        {
            id: 'translategemma-4b',
            name: 'TranslateGemma 4B Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'translategemma',
            familyLabel: 'TranslateGemma',
            fileName: 'translategemma-4b-it.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/mradermacher/translategemma-4b-it-GGUF/resolve/main/translategemma-4b-it.Q4_K_M.gguf',
            sizeHint: '约 2.3 GB',
            sizeBytes: 2489909760,
            size_hint_mb: 2374,
            ramHint: '建议 ≥6 GB 显存 / 内存',
            languages: ['ja', 'zh', 'en', 'ko'],
            note: '多语 MT · Google TranslateGemma 轻量 · 约 55 语种 · Gemma 条款',
            recommended: false,
            promptFamily: 'translategemma',
            translateOnly: true,
            paramBillion: 4,
            contextSize: 8192,
            llamaJinja: true,
            ollamaTag: 'translategemma:4b',
        },
        {
            id: 'translategemma-4-sub-e2b',
            name: 'Translate Gemma 4 Sub E2B Q4_K_XL',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'translategemma',
            familyLabel: 'TranslateGemma',
            fileName: 'translate_gemma4_sub-E2B-Q4_K_XL.gguf',
            ggufUrl: 'https://huggingface.co/17slever17/translate-gemma-4-sub-e2b-GGUF/resolve/main/translate_gemma4_sub-E2B-Q4_K_XL.gguf',
            sizeHint: '约 3.0 GB',
            sizeBytes: 3184494816,
            size_hint_mb: 3037,
            ramHint: '建议 ≥6 GB 显存 / 内存（需较新 llama.cpp / Gemma 4）',
            languages: ['ja', 'zh', 'en', 'ko', 'ru', 'de', 'es', 'fr'],
            note: '多语字幕 MT · Gemma 4 Sub E2B 轻量 · 前后句语境 · 保留口语/脏话 · Apache-2.0',
            recommended: false,
            promptFamily: 'translategemmasub',
            translateOnly: true,
            paramBillion: 2,
            contextSize: 8192,
            llamaJinja: true,
        },
        {
            id: 'translategemma-4-sub-e4b',
            name: 'Translate Gemma 4 Sub E4B Q4_K_XL',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'translategemma',
            familyLabel: 'TranslateGemma',
            fileName: 'translate_gemma4_sub-E4B-Q4_K_XL.gguf',
            ggufUrl: 'https://huggingface.co/17slever17/translate-gemma-4-sub-e4b-GGUF/resolve/main/translate_gemma4_sub-E4B-Q4_K_XL.gguf',
            sizeHint: '约 4.8 GB',
            sizeBytes: 5126307008,
            size_hint_mb: 4889,
            ramHint: '建议 ≥8 GB 显存 / 内存（需较新 llama.cpp / Gemma 4）',
            languages: ['ja', 'zh', 'en', 'ko', 'ru', 'de', 'es', 'fr'],
            note: '多语字幕 MT · Gemma 4 Sub E4B · 前后句语境 · 保留口语/脏话 · Apache-2.0',
            recommended: false,
            promptFamily: 'translategemmasub',
            translateOnly: true,
            paramBillion: 4,
            contextSize: 8192,
            llamaJinja: true,
        },
        {
            id: 'translategemma-12b',
            name: 'TranslateGemma 12B Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'translategemma',
            familyLabel: 'TranslateGemma',
            fileName: 'translategemma-12b-it.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/mradermacher/translategemma-12b-it-GGUF/resolve/main/translategemma-12b-it.Q4_K_M.gguf',
            sizeHint: '约 6.8 GB',
            sizeBytes: 7300794112,
            size_hint_mb: 6963,
            ramHint: '建议 ≥12 GB 显存 / 内存',
            languages: ['ja', 'zh', 'en', 'ko'],
            note: '多语 MT · Google TranslateGemma 中等 · 质量更好 · Gemma 条款',
            recommended: false,
            promptFamily: 'translategemma',
            translateOnly: true,
            paramBillion: 12,
            contextSize: 8192,
            llamaJinja: true,
            ollamaTag: 'translategemma:12b',
        },
        {
            id: 'translategemma-27b',
            name: 'TranslateGemma 27B Q4_K_M',
            kind: 'mt',
            backend: 'sakura-gguf',
            family: 'translategemma',
            familyLabel: 'TranslateGemma',
            fileName: 'translategemma-27b-it.Q4_K_M.gguf',
            ggufUrl: 'https://huggingface.co/mradermacher/translategemma-27b-it-GGUF/resolve/main/translategemma-27b-it.Q4_K_M.gguf',
            sizeHint: '约 15.4 GB',
            sizeBytes: 16546704480,
            size_hint_mb: 15780,
            ramHint: '建议 ≥24 GB 显存 / 内存',
            languages: ['ja', 'zh', 'en', 'ko'],
            note: '多语 MT · Google TranslateGemma 大型 · 需较强硬件 · Gemma 条款',
            recommended: false,
            promptFamily: 'translategemma',
            translateOnly: true,
            paramBillion: 27,
            contextSize: 8192,
            llamaJinja: true,
            ollamaTag: 'translategemma:27b',
        },
    ]);

    function resolvePromptFamily(modelIdOrEntry) {
        if (modelIdOrEntry && typeof modelIdOrEntry === 'object') {
            const fam = String(modelIdOrEntry.promptFamily || '').trim().toLowerCase();
            if (fam === 'galtransl') return 'galtransl';
            if (fam === 'murasaki') return 'murasaki';
            if (fam === 'orion') return 'orion';
            if (fam === 'ln-korean' || fam === 'lnkorean' || fam === 'korean') return 'ln-korean';
            if (fam === 'ln-ko2ja' || fam === 'lnko2ja' || fam === 'ko2ja') return 'ln-ko2ja';
            if (fam === 'hymt') return 'hymt';
            if (fam === 'hunyuan' || fam === 'hunyuan-mt') return 'hunyuan';
            if (fam === 'index' || fam === 'indextranslate' || fam === 'index-translate') return 'index';
            if (fam === 'translategemmasub' || fam === 'translate-gemma-sub') return 'translategemmasub';
            if (fam === 'translategemma' || fam === 'translate-gemma') return 'translategemma';
            return 'sakura';
        }
        const entry = findCatalogEntry(modelIdOrEntry);
        if (entry?.promptFamily === 'galtransl') return 'galtransl';
        if (entry?.promptFamily === 'murasaki') return 'murasaki';
        if (entry?.promptFamily === 'orion') return 'orion';
        if (entry?.promptFamily === 'ln-korean') return 'ln-korean';
        if (entry?.promptFamily === 'ln-ko2ja') return 'ln-ko2ja';
        if (entry?.promptFamily === 'hymt') return 'hymt';
        if (entry?.promptFamily === 'hunyuan') return 'hunyuan';
        if (entry?.promptFamily === 'index') return 'index';
        if (entry?.promptFamily === 'translategemmasub') return 'translategemmasub';
        if (entry?.promptFamily === 'translategemma') return 'translategemma';
        const id = String(modelIdOrEntry || '').trim().toLowerCase();
        if (/galtransl/i.test(id)) return 'galtransl';
        if (/murasaki/i.test(id)) return 'murasaki';
        if (/orion[-_]?qwen|^orion-/i.test(id)) return 'orion';
        if (/ln[-_]?korean|sakura[-_]?ln[-_]?korean/i.test(id)) return 'ln-korean';
        if (/ln[-_]?ko2ja|sakura[-_]?ln[-_]?ko2ja|ko2ja/i.test(id)) return 'ln-ko2ja';
        if (/hunyuan.*chimera|chimera.*abliterat|^hunyuan-mt|hy-?mt1\.?5|hy-?mt15/i.test(id)) return 'hunyuan';
        if (/^hy-?mt[23]/i.test(id)) return 'hymt';

        if (/index[-_]?translate|indexteam[-_]?index[-_]?translate/i.test(id)) return 'index';
        if (/translategemma-.*-sub|translate[-_]?gemma[-_]?4[-_]?sub|translategemmasub/i.test(id)) {
            return 'translategemmasub';
        }
        if (/translategemma|translate[-_]?gemma/i.test(id)) return 'translategemma';
        return 'sakura';
    }

    /**
     * Fixed source→target for pair specialists. null = multilingual / general.
     * @param {string|object} modelIdOrEntry
     * @returns {{ source: string, target: string }|null}
     */
    function resolveMtPair(modelIdOrEntry) {
        const entry = (modelIdOrEntry && typeof modelIdOrEntry === 'object')
            ? modelIdOrEntry
            : findCatalogEntry(modelIdOrEntry);
        const raw = String(entry?.mtPair || '').trim().toLowerCase();
        if (raw.includes('|')) {
            const [source, target] = raw.split('|').map((x) => String(x || '').trim());
            if (source && target) return { source, target };
        }
        const src = String(entry?.sourceLang || '').trim().toLowerCase();
        const tgt = String(entry?.targetLang || '').trim().toLowerCase();
        if (src && tgt) return { source: src, target: tgt };
        const fam = resolvePromptFamily(entry || modelIdOrEntry);
        if (fam === 'ln-korean') return { source: 'ko', target: 'zh' };
        if (fam === 'ln-ko2ja') return { source: 'ko', target: 'ja' };
        // Hy-MT2 / Index-Translate / TG are multilingual, not a fixed ja|zh pack.
        if (fam === 'hymt' || fam === 'hunyuan' || fam === 'index'
            || fam === 'translategemma' || fam === 'translategemmasub') {
            return null;
        }
        if (fam === 'galtransl' || fam === 'sakura' || fam === 'murasaki' || fam === 'orion') {
            const id = String(
                (entry && entry.id) || (typeof modelIdOrEntry === 'string' ? modelIdOrEntry : '') || '',
            ).trim();
            if (!id && !entry) return null;
            if (/translategemma|translate[-_]?gemma|hunyuan|chimera|^hy-?mt|index[-_]?translate/i.test(id)) {
                return null;
            }
            return { source: 'ja', target: 'zh' };
        }
        return null;
    }

    /** JA→ZH specialized MT (Sakura / Gal). TranslateGemma / Hunyuan / Hy-MT2 / KO packs excluded. */
    function isJaZhOnlyMtModel(modelId) {
        const id = String(modelId || '').trim();
        if (!id) return false;
        if (/translategemma|translate[-_]?gemma/i.test(id)) return false;
        if (/hunyuan|chimera|^hy-?mt/i.test(id)) return false;
        if (/index[-_]?translate/i.test(id)) return false;
        const pair = resolveMtPair(id);
        if (pair && (pair.source !== 'ja' || pair.target !== 'zh')) return false;
        const fam = resolvePromptFamily(id);
        if (
            fam === 'translategemma' || fam === 'translategemmasub'
            || fam === 'hunyuan' || fam === 'hymt' || fam === 'index'
        ) {
            return false;
        }
        if (fam === 'ln-korean' || fam === 'ln-ko2ja') return false;
        if (fam === 'galtransl' || fam === 'sakura' || fam === 'murasaki' || fam === 'orion') {
            return !!findCatalogEntry(id)
                || /^sakura-/i.test(id)
                || /galtransl/i.test(id)
                || /murasaki/i.test(id)
                || /orion[-_]?qwen|^orion-/i.test(id);
        }
        return false;
    }

    /** Any fixed-pair specialist in the sakura-gguf catalog (JA→ZH / KO→ZH / KO→JA). */
    function isPairSpecialistMtModel(modelId) {
        const id = String(modelId || '').trim();
        if (!id) return false;
        if (isJaZhOnlyMtModel(id)) return true;
        const fam = resolvePromptFamily(id);
        return fam === 'ln-korean' || fam === 'ln-ko2ja';
    }

    /**
     * @param {string} modelId
     * @param {string} [sourceLang] normalized ja/en/ko/zh or empty
     * @param {string} [targetCode] zh/en/ja/ko
     */
    function mtModelSupportsPair(modelId, sourceLang, targetCode) {
        const id = String(modelId || '').trim();
        if (!id) return true;
        const fam = resolvePromptFamily(id);
        if (fam === 'translategemma' || fam === 'translategemmasub'
            || fam === 'hunyuan' || fam === 'index') {
            return true;
        }
        // Hy-MT2: any source → ZH 成片 (粤/日/英/韩…→简中)；非中文成片请用 TG / Index / 通用推理.
        if (fam === 'hymt') {
            const tgt = String(targetCode || '').trim().toLowerCase().split(/[-_]/)[0];
            return !tgt || tgt === 'zh';
        }
        const pair = resolveMtPair(id);
        if (!pair) return true;
        const tgt = String(targetCode || '').trim().toLowerCase().split(/[-_]/)[0];
        if (tgt && pair.target !== tgt) return false;
        const src = String(sourceLang || '').trim().toLowerCase().split(/[-_]/)[0];
        if (!src || src === 'auto' || src === 'unknown') {
            // Unknown/auto source: only default JA→ZH packs (legacy film assumption).
            return pair.source === 'ja';
        }
        return pair.source === src;
    }

    /**
     * Chunk progress verb for llama-server sentence MT logs.
     * Smart-translate hybrid wraps these with the model name — use neutral 「分块」 there.
     * @param {string} modelId
     * @param {{ engineExternalMt?: boolean }} [options]
     */
    function mtChunkProgressLabel(modelId, options = {}) {
        if (options.engineExternalMt) return '分块';
        const id = String(modelId || '').trim();
        const fam = resolvePromptFamily(id);
        if (fam === 'hymt') {
            if (/hy-?mt3/i.test(id)) return 'Hy-MT3 翻译';
            return 'Hy-MT2 翻译';
        }

        if (fam === 'hunyuan') return 'Hunyuan MT 翻译';
        if (fam === 'index') return 'Index-Translate 翻译';
        if (fam === 'galtransl') return 'GalTransl 翻译';
        if (fam === 'murasaki') return 'Murasaki 翻译';
        if (fam === 'orion') return 'Orion 翻译';
        if (fam === 'ln-korean') return 'LN-Korean 翻译';
        if (fam === 'ln-ko2ja') return 'LN-ko2ja 翻译';
        if (fam === 'translategemmasub') return 'TG Sub 翻译';
        if (fam === 'translategemma') return 'TranslateGemma 翻译';
        // Mode name is 推理翻译; do not surface the legacy Sakura brand as the feature label.
        if (fam === 'sakura') return '推理翻译';
        const entry = findCatalogEntry(id);
        if (entry?.familyLabel) return `${entry.familyLabel} 翻译`;
        return '句级翻译';
    }

    /** Summary tail after a sentence-MT run (e.g. 「Hy-MT2 已译 40 条」). */
    function mtDoneSummaryLabel(modelId, options = {}) {
        if (options.engineExternalMt) return '句级已译';
        return mtChunkProgressLabel(modelId, options).replace(/\s*翻译$/, '') + ' 已译';
    }

    /**
     * Soft-load proprietary Hy-MT2 30B Heretic APEX rows.
     * Unpackaged: gitignored hy-mt2-30b-heretic-catalog-core.js
     * Packaged: _advanced helpers via advanced-closed-api / global install
     */
    function loadHyMt230bHereticEntries() {
        const fromApi = (api) => {
            if (!api || typeof api !== 'object') return null;
            if (typeof api.listCatalogEntries === 'function') {
                const rows = api.listCatalogEntries();
                return Array.isArray(rows) ? rows : null;
            }
            if (Array.isArray(api.CATALOG)) return api.CATALOG.slice();
            return null;
        };
        try {
            if (typeof require === 'function') {
                const rows = fromApi(require('./hy-mt2-30b-heretic-catalog-core'));
                if (rows && rows.length) return rows;
            }
        } catch (_) { /* public checkout / asar-stripped */ }
        try {
            const g = typeof globalThis !== 'undefined' ? globalThis : null;
            const rows = fromApi(g?.TransubHyMt230bHereticCatalog);
            if (rows && rows.length) return rows;
        } catch (_) { /* ignore */ }
        try {
            if (typeof require === 'function') {
                const closed = require('../../electron/advanced-closed-api');
                if (typeof closed.loadClosedHyMt230bHereticCatalog === 'function') {
                    const rows = fromApi(closed.loadClosedHyMt230bHereticCatalog());
                    if (rows && rows.length) return rows;
                }
            }
        } catch (_) { /* renderer / missing closed module */ }
        return [];
    }

    function listCatalog() {
        const extras = loadHyMt230bHereticEntries();
        if (!extras.length) return CATALOG.map((m) => ({ ...m }));
        const seen = new Set(CATALOG.map((m) => String(m.id || '').toLowerCase()));
        const out = CATALOG.map((m) => ({ ...m }));
        for (const row of extras) {
            const key = String(row?.id || '').toLowerCase();
            if (!key || seen.has(key)) continue;
            seen.add(key);
            out.push({ ...row });
        }
        return out;
    }

    function findCatalogEntry(modelIdOrFile) {
        const want = String(modelIdOrFile || '').trim().toLowerCase();
        if (!want) return null;
        const hit = CATALOG.find((m) => (
            m.id.toLowerCase() === want
            || String(m.fileName || '').toLowerCase() === want
        ));
        if (hit) return hit;
        return loadHyMt230bHereticEntries().find((m) => (
            String(m.id || '').toLowerCase() === want
            || String(m.fileName || '').toLowerCase() === want
        )) || null;
    }

    /** 推测解码草稿（draftModelId 通常指向 managed catalog 中的小模型）。 */
    function resolveDraftModelEntry(modelIdOrEntry) {
        const entry = (modelIdOrEntry && typeof modelIdOrEntry === 'object')
            ? modelIdOrEntry
            : findCatalogEntry(modelIdOrEntry);
        const draftId = String(entry?.draftModelId || '').trim();
        if (!draftId) return null;
        const local = findCatalogEntry(draftId);
        if (local) return local;
        try {
            const managed = require('./advanced-managed-llm-catalog-core');
            return managed.findCatalogEntry(draftId);
        } catch (_) {
            return null;
        }
    }

    function isSakuraMtModel(modelId) {
        return !!findCatalogEntry(modelId);
    }

    /**
     * Engine Opus / classical MT model ids (not LLM inference).
     * @param {string} modelId
     * @returns {boolean}
     */
    function isEngineOpusMtModel(modelId) {
        const id = String(modelId || '').trim().toLowerCase();
        if (!id) return false;
        return /^opus[-_]?mt[-_]/i.test(id) || id.includes('opus-mt-');
    }

    /**
     * ASR / VAD / aligner ids must never count as LLM inference MT.
     * Broad prefixes like /^qwen/ would otherwise match qwen3-asr-*.
     * @param {string} modelId
     * @returns {boolean}
     */
    function isNonTranslateEngineModelId(modelId) {
        const id = String(modelId || '').trim().toLowerCase();
        if (!id) return false;
        if (/(^|[-_])asr([-_]|$)/i.test(id)) return true;
        if (/forced[-_]?aligner/i.test(id)) return true;
        if (/^(whisper|sensevoice|reazon|parakeet|anime-whisper|kotoba|cohere-transcribe|firered-asr2|firered|fsmn|silero|whisperseg)/i.test(id)) {
            return true;
        }
        if (/(^|[-_])(vad|demucs)([-_]|$)/i.test(id)) return true;
        return false;
    }

    /**
     * LLM inference MT (Sakura today; other local LLM MT ids later).
     * Anything that is not Opus classical MT counts as inference MT when selected.
     * @param {string} modelId
     * @returns {boolean}
     */
    function isLlmInferenceMtModel(modelId) {
        const id = String(modelId || '').trim();
        if (!id) return false;
        if (isEngineOpusMtModel(id)) return false;
        if (isNonTranslateEngineModelId(id)) return false;
        if (isSakuraMtModel(id)) return true;
        // Managed GGUF catalog ids (qwen25-7b, llama32-3b, …) + future backends
        if (/^(sakura|murasaki|orion|hy-?mt|hunyuan|index[-_]?translate|translategemma|qwen|llama|mistral|gemma|chatglm|glm|yi-|deepseek|phi)/i.test(id)) return true;
        if (/gguf|llm|instruct/i.test(id)) return true;
        return false;
    }

    /**
     * Normalize translate-mode tokens. Legacy UI used `sakura` for 推理翻译.
     * `engine` (Opus 机器翻译) is retired → `llm`.
     * Persisted: `smart` = 混合翻译; `dialog` = 智能翻译; `hybrid`/`advanced`/`mixed` → smart.
     * @param {string} mode
     * @returns {'smart'|'dialog'|'llm'}
     */
    function normalizeTranslateMode(mode) {
        const m = String(mode || '').trim().toLowerCase();
        if (m === 'external' || m === 'byok' || m === 'external_mt' || m === 'openai') return 'external';
        if (m === 'smart' || m === 'advanced' || m === 'hybrid' || m === 'mixed') return 'smart';
        if (m === 'dialog' || m === 'smart_dialog' || m === 'llm_line' || m === 'chat') return 'dialog';
        if (m === 'sakura' || m === 'engine' || m === 'llm') return 'llm';
        return 'llm';
    }

    function isProTranslateMode(mode) {
        const m = normalizeTranslateMode(mode);
        return m === 'smart' || m === 'dialog';
    }

    function isExternalTranslateMode(mode) {
        return normalizeTranslateMode(mode) === 'external';
    }

    /**
     * User-facing label for 设置 → 翻译方式.
     * Modes: 推理 | 外部(BYOK) | 智能(Pro) | 混合(Pro).
     * @param {string} mode
     * @returns {string}
     */
    function translateModeLabel(mode, { short = false } = {}) {
        const m = normalizeTranslateMode(mode);
        if (m === 'smart') return short ? '混合' : '混合翻译';
        if (m === 'dialog') return short ? '智能' : '智能翻译';
        if (m === 'external') return short ? '外部' : '外部翻译';
        return short ? '推理' : '推理翻译';
    }

    /**
     * Same mode mapping as 设置 → 翻译方式.
     * Prefer explicit `translateMode` when present (persisted by settings save).
     * Opus / `engine` mode is retired → always `llm` (or Pro / external modes).
     * @param {object} [options]
     * @returns {'smart'|'dialog'|'external'|'llm'}
     */
    function resolveTranslateModeFromOptions(options = {}) {
        const explicit = options?.translateMode != null && String(options.translateMode).trim() !== ''
            ? normalizeTranslateMode(options.translateMode)
            : null;
        if (explicit) return explicit;
        if (options?.smartTranslate) {
            return options?.smartTranslateHybridMt === false ? 'dialog' : 'smart';
        }
        return 'llm';
    }

    function toEngineListItem(entry, { installed = false } = {}) {
        if (!entry) return null;
        return {
            id: entry.id,
            kind: 'mt',
            name: entry.name,
            description: entry.note || '',
            hub_id: '',
            local_dirname: entry.id,
            size_hint_mb: entry.size_hint_mb || 0,
            languages: entry.languages || ['ja', 'zh'],
            backend: 'sakura-gguf',
            installed: !!installed,
            incomplete: false,
            bundled: false,
            path: '',
        };
    }

    const SMART_ENGINE_BATCH_SIZE = 40;
    const DEFAULT_SAKURA_ENGINE_BATCH_SIZE = 16;

    /**
     * Retired local-only Transub-JA test GGUFs — remap saved settings to Sakura default.
     * @param {string} modelId
     * @returns {boolean}
     */
    function isRetiredTransubJaModelId(modelId) {
        return /^transub-ja/i.test(String(modelId || '').trim());
    }

    /**
     * @param {string} modelId
     * @param {string} [fallback]
     * @returns {string}
     */
    function remapRetiredMtModelId(modelId, fallback = DEFAULT_MODEL_ID) {
        const id = String(modelId || '').trim();
        if (!id) return '';
        if (isRetiredTransubJaModelId(id)) return String(fallback || DEFAULT_MODEL_ID).trim() || DEFAULT_MODEL_ID;
        // Murasaki v0.2 (8B/14B) retired — map to current v0.3 Q6_K.
        if (/^murasaki-(?:8|14)b-v0?2(?:-q6k)?$/i.test(id)) return 'murasaki-4b-v03-q6k';
        return id;
    }

    /**
     * Engine → adapter HTTP cue batch. Larger than llama window (still ~8 lines)
     * so -np slots can run several windows per POST. Smart stays 40.
     * @param {{ smartTranslate?: boolean, mode?: string, modelId?: string, engineMtModel?: string, paramBillion?: number }} [input]
     * @returns {number}
     */
    function resolveLlmMtEngineBatchSize(input = {}) {
        const mode = String(input.mode || '').trim().toLowerCase();
        if (input.smartTranslate === true || isProTranslateMode(mode)) {
            return SMART_ENGINE_BATCH_SIZE;
        }
        let billion = Number(input.paramBillion);
        let activeBillion = Number(input.activeParamBillion);
        if (!Number.isFinite(billion) || billion <= 0
            || !Number.isFinite(activeBillion) || activeBillion <= 0) {
            const entry = findCatalogEntry(input.modelId || input.engineMtModel);
            if (!Number.isFinite(billion) || billion <= 0) billion = Number(entry?.paramBillion);
            if (!Number.isFinite(activeBillion) || activeBillion <= 0) {
                activeBillion = Number(entry?.activeParamBillion);
            }
        }
        // MoE: batch by active params (compute), not total stored experts.
        if (Number.isFinite(activeBillion) && activeBillion > 0) billion = activeBillion;
        if (Number.isFinite(billion) && billion > 0) {
            if (billion <= 2) return 32;
            if (billion <= 4.5) return 24;
            if (billion <= 8) return 16;
            return 8;
        }
        return DEFAULT_SAKURA_ENGINE_BATCH_SIZE;
    }

    return {
        DEFAULT_MODEL_ID,
        CATALOG,
        SMART_ENGINE_BATCH_SIZE,
        DEFAULT_SAKURA_ENGINE_BATCH_SIZE,
        listCatalog,
        findCatalogEntry,
        resolveDraftModelEntry,
        resolvePromptFamily,
        resolveMtPair,
        isJaZhOnlyMtModel,
        isPairSpecialistMtModel,
        mtModelSupportsPair,
        mtChunkProgressLabel,
        mtDoneSummaryLabel,
        isSakuraMtModel,
        isEngineOpusMtModel,
        isNonTranslateEngineModelId,
        isLlmInferenceMtModel,
        isRetiredTransubJaModelId,
        remapRetiredMtModelId,
        normalizeTranslateMode,
        isProTranslateMode,
        isExternalTranslateMode,
        translateModeLabel,
        resolveTranslateModeFromOptions,
        toEngineListItem,
        resolveLlmMtEngineBatchSize,
    };
}));
