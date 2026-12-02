/**
 * 解析 Advanced 实际调用的 LLM 配置（外接 BYOK / 软件内选模型）
 */
const entitlement = require('../src/js/advanced-entitlement-core');
const catalog = require('../src/js/advanced-managed-llm-catalog-core');
const byok = require('./advanced-byok');
const managed = require('./advanced-managed-llm');
const { asString, asPlainObject } = require('./ipc-validate');

/**
 * When 语境/原文校正位误选了句级专训（Hy-MT / Sakura…），改用润色对话模型，
 * 避免 ASR 结束后白加载翻译专用 GGUF。
 * @param {object} managedDoc
 * @param {string} probeId
 * @returns {{ modelId: string, remappedFrom: string }}
 */
function resolveChatCapableManagedModelId(managedDoc, probeId) {
    const probe = asString(probeId, 128).trim();
    if (probe && catalog.supportsAdvancedReconstruct(probe)) {
        return { modelId: probe, remappedFrom: '' };
    }
    // Same preference as smart-translate chat path: 润色模型, never invent another id.
    const smart = asString(managedDoc?.smartTranslateModelId, 128).trim();
    if (smart && catalog.supportsAdvancedReconstruct(smart)) {
        return { modelId: smart, remappedFrom: probe || 'translate_only' };
    }
    return { modelId: probe, remappedFrom: '' };
}

/**
 * @param {object} doc - normalized advanced doc
 * @param {object} [overrides]
 * @param {boolean} [overrides.requireReconstructCapable] - 语境/影片理解等需通用对话模型
 * @returns {Promise<{ ok: boolean, source?: string, apiKey?: string, baseUrl?: string, model?: string, modelId?: string, error?: string, code?: string }>}
 */
async function resolveAdvancedLlmConfig(doc, overrides = {}) {
    const patch = asPlainObject(overrides);
    // External sentence MT may pass allowByok:true; Pro chat/polish/reconstruct never use BYOK.
    let source = catalog.normalizeLlmSource(
        patch.llmSource != null ? patch.llmSource : doc?.llmSource,
    );
    if (patch.allowByok !== true) {
        source = 'managed';
    }

    let resolved;
    let remappedFrom = '';
    if (source === 'managed') {
        // Gate / remap translate-only models BEFORE ensureLlamaServer — otherwise
        // ASR→原文校正 can spend minutes loading Hy-MT / Sakura only to reject them.
        const managedDoc = catalog.normalizeManagedLlm(doc?.managedLlm);
        let probeId = asString(
            patch.activeModelId || managedDoc.activeModelId,
            128,
        ).trim();
        if (patch.requireReconstructCapable || patch.requireSmartTranslateCapable) {
            const choice = resolveChatCapableManagedModelId(managedDoc, probeId);
            if (choice.modelId && choice.modelId !== probeId) {
                remappedFrom = choice.remappedFrom || probeId;
                probeId = choice.modelId;
            }
        }
        if (patch.requireReconstructCapable) {
            const block = catalog.getReconstructModelBlock(probeId);
            if (block) return { ...block, source: 'managed' };
        }
        if (patch.requireSmartTranslateCapable) {
            const block = catalog.getSmartTranslateModelBlock(probeId);
            if (block) return { ...block, source: 'managed' };
        }
        resolved = await managed.resolveManagedEndpoint(doc, {
            activeModelId: probeId || patch.activeModelId,
            afterAsr: patch.afterAsr === true,
            parallelPurpose: patch.parallelPurpose || 'mt',
            onProgress: typeof patch.onProgress === 'function' ? patch.onProgress : undefined,
            signal: patch.signal,
        });
    } else {
        const byokCfg = entitlement.normalizeByok({
            ...doc?.byok,
            baseUrl: patch.baseUrl != null ? patch.baseUrl : doc?.byok?.baseUrl,
            model: patch.model != null ? patch.model : doc?.byok?.model,
            provider: patch.provider != null ? patch.provider : doc?.byok?.provider,
        });
        const keyFromPatch = Object.prototype.hasOwnProperty.call(patch, 'apiKey')
            ? asString(patch.apiKey, 8192).trim()
            : '';
        const keyRes = byok.getByokApiKey();
        const apiKey = keyFromPatch || keyRes.apiKey || '';

        if (!apiKey) {
            return {
                ok: false,
                source: 'byok',
                error: '请先在设置中配置大模型 API Key（BYOK）',
                code: 'byok_missing',
                baseUrl: byokCfg.baseUrl,
                model: byokCfg.model,
            };
        }

        resolved = {
            ok: true,
            source: 'byok',
            apiKey,
            baseUrl: byokCfg.baseUrl,
            model: byokCfg.model,
            provider: byokCfg.provider,
        };
    }

    if (!resolved?.ok) return resolved;

    if (patch.requireReconstructCapable) {
        const probe = resolved.modelId || resolved.model || '';
        const block = catalog.getReconstructModelBlock(probe);
        if (block) {
            return {
                ...block,
                source: resolved.source,
                baseUrl: resolved.baseUrl,
                model: resolved.model,
                modelId: resolved.modelId || block.modelId,
            };
        }
    }

    if (patch.requireSmartTranslateCapable) {
        const probe = resolved.modelId || resolved.model || '';
        const block = catalog.getSmartTranslateModelBlock(probe);
        if (block) {
            return {
                ...block,
                source: resolved.source,
                baseUrl: resolved.baseUrl,
                model: resolved.model,
                modelId: resolved.modelId || block.modelId,
            };
        }
    }

    if (remappedFrom) {
        return { ...resolved, remappedFrom };
    }
    return resolved;
}

module.exports = {
    resolveAdvancedLlmConfig,
    resolveChatCapableManagedModelId,
};
