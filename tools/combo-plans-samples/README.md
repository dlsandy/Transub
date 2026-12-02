# Combo plans samples（组合方案上传包）

目录约定（CDN 默认 `https://www.transub.cc/combo-plans/`）：

```
combo-plans/
  manifest.json
  plans/*.json
```

## 硬件三档（非外部译法）

| 档位 key | 界面名 | 显存 |
|----------|--------|------|
| `low` | 性能 | &lt;8GB |
| `balanced` | 均衡 | 8–12GB |
| `quality` | 质量 | &gt;12GB |

主窗口「帮我选模型」会按本机显存自动判定档位；用户只选片源 / 成片取向 / 翻译深度。

润色 / 智能对话模型固定为目录现网 Huihui Abliterated：`qwen3-4b-abliterated` / `qwen3-8b-abliterated` / `qwen3-14b-abliterated`（勿再写已下架的 plain `qwen3-4b` / `8b` / `14b`）。

## 配方矩阵

推理 / 智能 / 混合：覆盖 **日 / 英 / 韩 / 华语 / 粤** × 三档 = **45** 条（ASR + MT 随档位升级）。

外部翻译：不强制三档矩阵，另附 **5** 条（CPU / 繁中 / 华语 / 访谈等）。

精选 / 官方：

| id | 说明 |
|----|------|
| `ja-llm-bal` | 免费日译中默认（官方） |
| `ja-smart-10-12` | 10–12GB GalTransl 混合（官方，非质量取向首选） |
| `ja-smart-hymt-mini` | Hy-MT2 30B Mini MoE 混合（官方，约 8–10GB） |
| `ja-smart-hymt-compact` | Hy-MT2 30B Compact MoE 混合（官方，≥10GB；Pro「质量」取向首选） |
| `ja-smart-hymt-quality` | Hy-MT2 30B Quality MoE 混合（官方，≥约 16GB；Pro「质量」取向） |
| `zh-llm-bal` | 华语官方默认 |
| `yue-llm-bal` / `yue-smart-bal` | 粤语官方默认 |

合计约 **52** 条。重新生成：

```bash
node tools/combo-plans-samples/generate-pack.js
```

## 上传步骤

1. 同步 `manifest.json` 与整个 `plans/` 到站点 `…/combo-plans/`
2. 确认 `https://www.transub.cc/combo-plans/manifest.json` 的 `updatedAt` 与条数
3. 可用 `TRANSUB_COMBO_PLANS_MANIFEST_URL` 覆盖清单地址

开发时若 CDN 不可达，Electron `combo-plans-runtime` 会回退读取本目录。
