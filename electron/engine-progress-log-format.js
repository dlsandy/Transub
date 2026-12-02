/**
 * Concise [engine] progress log lines: plan keeps stage+file; heartbeats drop the
 * filename and use 听写进度 / 翻译进度 / 校正进度 / QC进度 (+ sticky RTFx when available).
 */

const ASR_RANGE_RE = /(?:TEN|FireRed)\s+\d+[–-]\d+\s*[/／]\s*\d+/i;
const ASR_TIMELINE_RE = /\d+:\d{2}\s*[/／]\s*\d+:\d{2}/;
const ASR_THROUGHPUT_RE = /ASR\s*吞吐|RTFx\s+\d/i;
const ASR_RUNNING_RE = /转写中|转写重试|分片转写|提取原文|原文提取|原文听写|听写进度|Transcribing|引擎提取原文|引擎听写/i;
const ASR_SECOND_OPINION_RE = /ASR\s*二次听写[^·]*\s+(\d+)\s*[/／]\s*(\d+)/i;
const WORK_NUM_RE = /翻译\s+(\d+)\s*[/／]\s*(\d+)/i;
const TRANSLATE_WORK_RE = /(?:^|[^a-zA-Z])翻译\s+(\d+)\s*[/／]\s*(\d+)/i;
const TRANSLATE_CHUNK_RE = /分块(?:翻译)?\s*\d+\s*[/／]\s*\d+/i;
const TRANSLATE_CUE_RANGE_RE = /第\s*\d+\s*[–-]\s*\d+\s*条/;
const QC_SPLIT_RE = /超长句静音分割\s+(\d+)\s*[/／]\s*(\d+)/i;
const MODE_PREFIX_RE = /^(?:混合句级|智能翻译|推理翻译|句级专训|分块翻译|Sakura\s*翻译|Hy-MT2?\s*翻译)\s*(?:[（(][^）)]{0,160}[）)])?\s*[：:]\s*/u;
const MILESTONE_RE = /智能翻译完成|改写\s*\d+\s*条|跳过对话模型|句级改用|确定性回填|影片简要|外部翻译\s*·|翻译后端|正在准备翻译模型|超短句|对位异常|改回对话模型|分块失败|已保留\s*\d+\s*块|提示词已启用|llama-server\s*已就绪|音轨异常已对齐|原文已定稿|翻译完成/i;
const RTFX_IN_DETAIL_RE = /RTFx\s+([0-9]+(?:\.[0-9]+)?)/i;
const ASR_PLAN_RE = /人声帧|批\s*\d+\s*[\(（]|加载识别|首次加载|回退定长|空洞补窗|Demucs\s*长岛/i;
const TRAILING_WRAPUP_RE = /\s*[·•]\s*收尾中…?\s*$/u;

const PROGRESS_HEAD_BY_STAGE = Object.freeze({
    transcribe: '听写进度',
    asr: '听写进度',
    'asr-second-opinion': '听写进度',
    translate: '翻译进度',
    mt: '翻译进度',
    cleanup: '校正进度',
    plot_polish: '校正进度',
    source_cleanup: '校正进度',
    semantic_repair: '校正进度',
    asr_semantic_repair: '校正进度',
    qc_fix: 'QC进度',
    qc: 'QC进度',
    qc_loop: 'QC进度',
    pre_mt_qc: '门闸进度',
    postprocess: '后期进度',
    finalize: '后期进度',
    save: '收尾进度',
    write: '收尾进度',
});

/**
 * @param {unknown} detail
 * @returns {number|null}
 */
function parseRtfxFromDetail(detail) {
    const m = String(detail || '').match(RTFX_IN_DETAIL_RE);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * @param {unknown} value
 * @returns {number|null}
 */
function coercePositiveRtfx(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
}

/**
 * @param {unknown} stage
 * @returns {string|null}
 */
function progressHeadForStage(stage) {
    const s = String(stage || '').toLowerCase();
    return PROGRESS_HEAD_BY_STAGE[s] || null;
}

/**
 * True when detail is a repeating ASR progress tick (not a one-shot plan line).
 * @param {unknown} detail
 */
function isAsrProgressHeartbeat(detail) {
    const d = String(detail || '').trim();
    if (!d) return false;
    if (ASR_PLAN_RE.test(d) && !ASR_RANGE_RE.test(d) && !ASR_TIMELINE_RE.test(d) && !ASR_THROUGHPUT_RE.test(d)) {
        return false;
    }
    if (ASR_RANGE_RE.test(d)) return true;
    if (ASR_TIMELINE_RE.test(d)) return true;
    if (ASR_THROUGHPUT_RE.test(d)) return true;
    if (ASR_SECOND_OPINION_RE.test(d)) return true;
    if (ASR_RUNNING_RE.test(d)) return true;
    return false;
}

/**
 * Compact ASR second-opinion / timeline ticks for 听写进度 body.
 * @param {string} detail
 */
function scrubAsrProgressDetail(detail) {
    const raw = String(detail || '').trim();
    if (!raw) return raw;
    const so = raw.match(ASR_SECOND_OPINION_RE);
    if (so) {
        const kind = String(raw.match(/ASR\s*二次听写\(([^)]+)\)/i)?.[1] || '').trim();
        const model = String(raw.match(/[（(]([^）)]+)[）)]\s*$/u)?.[1] || '').trim();
        const parts = [`二次听写 ${so[1]}/${so[2]}`];
        if (kind) parts[0] = `二次听写(${kind}) ${so[1]}/${so[2]}`;
        if (model && model !== kind) parts.push(model);
        return parts.join(' · ');
    }
    return raw;
}

/**
 * Strip long「混合句级（model）：」wrappers so plan/progress stay readable.
 * @param {string} detail
 */
function stripTranslateModePrefix(detail) {
    return String(detail || '').trim().replace(MODE_PREFIX_RE, '').trim();
}

/**
 * LLM / MT-style repeating ticks (also used during 译文校正 / 收尾空白重译).
 * @param {unknown} detail
 */
function isTranslateProgressHeartbeat(detail) {
    const d = String(detail || '').trim().replace(TRAILING_WRAPUP_RE, '');
    if (!d) return false;
    if (MILESTONE_RE.test(d) && !WORK_NUM_RE.test(d) && !TRANSLATE_CHUNK_RE.test(d)) {
        return false;
    }
    if (WORK_NUM_RE.test(d)) return true;
    if (TRANSLATE_CHUNK_RE.test(d)) return true;
    if (TRANSLATE_CUE_RANGE_RE.test(d) && /推理中|完成|重译|空白/.test(d)) return true;
    if (/正在加载模型|加载模型中/.test(d)) return true;
    if (/空白重译|质量重译|术语\/复读重译|省略号直译扫尾|省略号直译…?/.test(d)
        && !/失败|停止|熔断|无进展|跳过/.test(d)) {
        return true;
    }
    if (/等待\s*GPU\s*显存释放|GPU\s*显存仍偏紧/.test(d)) return true;
    return false;
}

/**
 * QC / post-task repeating ticks.
 * @param {unknown} detail
 */
function isQcProgressHeartbeat(detail) {
    const d = String(detail || '').trim();
    if (!d) return false;
    if (QC_SPLIT_RE.test(d)) return true;
    if (/QC\s*检测中|规则修复中|QC\s*智能修复/.test(d)) return false;
    return false;
}

/**
 * @param {unknown} detail
 */
function isProgressHeartbeatDetail(detail) {
    return isAsrProgressHeartbeat(detail)
        || isTranslateProgressHeartbeat(detail)
        || isQcProgressHeartbeat(detail);
}

/**
 * @param {string} detail
 * @param {number|null|undefined} rtfx
 */
function appendRtfx(detail, rtfx) {
    const raw = String(detail || '').trim();
    if (!raw) return raw;
    if (RTFX_IN_DETAIL_RE.test(raw)) return raw;
    const n = coercePositiveRtfx(rtfx);
    if (n == null) return raw;
    return `${raw} · RTFx ${n.toFixed(2)}`;
}

/**
 * @param {string} detail
 */
function scrubTranslateWorkDetail(detail) {
    const raw = String(detail || '').trim().replace(TRAILING_WRAPUP_RE, '').trim();
    const m = raw.match(/翻译\s+(\d+)\s*[/／]\s*(\d+)(.*)$/i);
    if (!m) return raw;
    let rest = String(m[3] || '')
        .replace(/^[·•\s：:]+/, '')
        .replace(/[（(]\s*推理中…?\s*[）)]/g, '')
        .replace(/\s*完成\s*$/u, '')
        .replace(TRAILING_WRAPUP_RE, '')
        .trim();
    return rest ? `${m[1]}/${m[2]} · ${rest}` : `${m[1]}/${m[2]}`;
}

/**
 * Compact repeating work ticks (drop model prefix + 推理中/完成 / 收尾中 noise).
 * @param {string} detail
 */
function scrubTranslateProgressDetail(detail) {
    let raw = String(detail || '').trim().replace(TRAILING_WRAPUP_RE, '').trim();
    if (!raw) return raw;
    if (WORK_NUM_RE.test(raw)) return scrubTranslateWorkDetail(raw);

    const split = raw.match(QC_SPLIT_RE);
    if (split) return `超长句静音分割 ${split[1]}/${split[2]}`;

    raw = stripTranslateModePrefix(raw);
    if (/正在加载模型|加载模型中/.test(raw)) return '加载模型中…';
    if (/等待\s*GPU\s*显存释放/i.test(raw)) {
        const free = raw.match(/空闲约\s*([0-9.]+)\s*GB/i);
        return free ? `等待 GPU 显存（空闲约 ${free[1]} GB）…` : '等待 GPU 显存…';
    }
    if (/GPU\s*显存仍偏紧/i.test(raw)) {
        const free = raw.match(/空闲约\s*([0-9.]+)\s*GB/i);
        return free ? `GPU 显存仍偏紧（空闲约 ${free[1]} GB）` : 'GPU 显存仍偏紧';
    }

    raw = raw
        .replace(/[（(]\s*推理中…?\s*[）)]/g, '')
        .replace(/\s*完成\s*$/u, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/^[·•\s]+|[·•\s]+$/g, '')
        .trim();
    return raw;
}

/**
 * Shorten one-shot plan/milestone lines (keep meaning, drop model echo).
 * @param {string} detail
 */
function scrubTranslatePlanDetail(detail) {
    const raw = String(detail || '').trim().replace(TRAILING_WRAPUP_RE, '').trim();
    if (!raw) return raw;
    // Narrative milestones already carry the right head noun.
    if (/^(?:智能翻译|确定性回填|影片简要|外部翻译|正在准备翻译模型|原文清洗|日语\s*清理|质量清理|短句合并|译前质量门闸|插入软件信息|后处理中)/u.test(raw)) {
        return raw;
    }
    if (/启动\s*llama-server/i.test(raw)) {
        const ngl = raw.match(/ngl\s*=\s*(\d+)/i);
        return ngl ? `启动 llama-server（GPU ngl=${ngl[1]}）…` : '启动 llama-server…';
    }
    if (/引擎托管启动\s*llama-server/i.test(raw)) {
        const ngl = raw.match(/ngl\s*=\s*(\d+)/i);
        return ngl ? `引擎托管启动 llama-server（GPU ngl=${ngl[1]}）…` : '引擎托管启动 llama-server…';
    }
    if (/llama-server\s*已就绪/i.test(raw)) {
        const ngl = raw.match(/ngl\s*=\s*(\d+)/i);
        return ngl ? `llama-server 已就绪（GPU ngl=${ngl[1]}）` : 'llama-server 已就绪';
    }
    if (/本地推理已启用\s*GPU/i.test(raw)) {
        const ngl = raw.match(/ngl\s*=\s*(\d+)/i);
        return ngl ? `本地推理已启用 GPU（ngl=${ngl[1]}）` : '本地推理已启用 GPU';
    }
    if (/Hy-MT2?\s*提示词已启用/i.test(raw)) return 'Hy-MT2 提示词已启用';
    if (!MODE_PREFIX_RE.test(raw)) return raw;
    const stripped = stripTranslateModePrefix(raw);
    return stripped || raw;
}

/**
 * @param {unknown} stage
 * @param {string} detail
 */
function scrubPlanDetailForStage(stage, detail) {
    const s = String(stage || '').toLowerCase();
    if (s === 'translate' || s === 'mt' || s === 'cleanup' || s === 'plot_polish'
        || s === 'save' || s === 'write' || s === 'qc_fix' || s === 'qc' || s === 'qc_loop'
        || s === 'postprocess' || s === 'finalize') {
        return scrubTranslatePlanDetail(detail);
    }
    return String(detail || '').trim();
}

/**
 * @param {{
 *   index?: number,
 *   total?: number,
 *   stage?: string,
 *   stageZh?: string,
 *   fileName?: string,
 *   detail?: string,
 *   rtfx?: number|null,
 * }} input
 */
function formatEngineProgressLogLine(input = {}) {
    const index = Math.max(0, Number(input.index) || 0);
    const total = Math.max(0, Number(input.total) || 0);
    const stage = String(input.stage || '').toLowerCase();
    const stageZh = String(input.stageZh || '').trim() || '处理中';
    const fileName = String(input.fileName || '').trim();
    const detail = String(input.detail || '').trim();
    const prefix = index > 0 && total > 0 ? `#${index}/${total} ` : '';
    const progressHead = progressHeadForStage(stage);

    if ((stage === 'transcribe' || stage === 'asr' || stage === 'asr-second-opinion')
        && isAsrProgressHeartbeat(detail)) {
        const body = appendRtfx(scrubAsrProgressDetail(detail), input.rtfx);
        return `[engine] ${prefix}听写进度 · ${body}`;
    }

    if (progressHead && (isTranslateProgressHeartbeat(detail) || isQcProgressHeartbeat(detail))) {
        const body = scrubTranslateProgressDetail(detail);
        return `[engine] ${prefix}${progressHead} · ${body}`;
    }

    // Mis-staged MT ticks (e.g. save@收尾 carrying Hy-MT2 翻译 N/M).
    if (!progressHead && isTranslateProgressHeartbeat(detail)) {
        const body = scrubTranslateProgressDetail(detail);
        return `[engine] ${prefix}翻译进度 · ${body}`;
    }

    const planDetail = detail ? scrubPlanDetailForStage(stage, detail) : '';
    const head = `${stageZh}${fileName ? ` ${fileName}` : ''}`;
    if (!planDetail) return `[engine] ${prefix}${head}`.trim();
    return `[engine] ${prefix}${head} · ${planDetail}`;
}

/**
 * Sticky RTFx from asrThroughput / detail / processedSec wall deltas.
 * @returns {{
 *   observe: (fields: object, nowMs?: number) => number|null,
 *   reset: (fileKey?: string) => void,
 * }}
 */
function createRtfxTracker() {
    /** @type {Map<string, { processedSec: number, wallMs: number, rtfx: number|null }>} */
    const byFile = new Map();

    function fileKey(fields = {}) {
        return String(fields.file || fields.fullPath || '')
            .replace(/\//g, '\\')
            .toLowerCase() || '_';
    }

    function observe(fields = {}, nowMs = Date.now()) {
        const key = fileKey(fields);
        let state = byFile.get(key);
        if (!state) {
            state = { processedSec: 0, wallMs: 0, rtfx: null };
            byFile.set(key, state);
        }

        const fromThroughput = coercePositiveRtfx(
            fields.asrThroughput?.rtfx ?? fields.rtfx ?? fields.asrRtfx,
        );
        const fromDetail = parseRtfxFromDetail(fields.detail || fields.itemDetail);
        if (fromThroughput != null) state.rtfx = fromThroughput;
        else if (fromDetail != null) state.rtfx = fromDetail;

        const processed = Number(fields.processedSec ?? fields.videoCurrentSec);
        if (Number.isFinite(processed) && processed > 0) {
            if (state.wallMs > 0 && state.processedSec > 0) {
                const dSpoken = processed - state.processedSec;
                const dWall = (nowMs - state.wallMs) / 1000;
                if (dSpoken >= 0.5 && dWall >= 0.25) {
                    const sample = dSpoken / dWall;
                    if (Number.isFinite(sample) && sample > 0.05 && sample < 500) {
                        state.rtfx = sample;
                    }
                }
            }
            state.processedSec = processed;
            state.wallMs = nowMs;
        }

        return state.rtfx;
    }

    function reset(fileKeyArg) {
        if (fileKeyArg) byFile.delete(String(fileKeyArg).replace(/\//g, '\\').toLowerCase());
        else byFile.clear();
    }

    return { observe, reset };
}

module.exports = {
    ASR_RANGE_RE,
    TRANSLATE_CHUNK_RE,
    TRANSLATE_WORK_RE,
    PROGRESS_HEAD_BY_STAGE,
    parseRtfxFromDetail,
    coercePositiveRtfx,
    progressHeadForStage,
    isAsrProgressHeartbeat,
    isTranslateProgressHeartbeat,
    isQcProgressHeartbeat,
    isProgressHeartbeatDetail,
    appendRtfx,
    scrubAsrProgressDetail,
    scrubTranslateWorkDetail,
    scrubTranslateProgressDetail,
    scrubTranslatePlanDetail,
    scrubPlanDetailForStage,
    stripTranslateModePrefix,
    formatEngineProgressLogLine,
    createRtfxTracker,
};
