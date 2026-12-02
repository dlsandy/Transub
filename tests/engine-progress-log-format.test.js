const assert = require('assert');
const {
    formatEngineProgressLogLine,
    isAsrProgressHeartbeat,
    isTranslateProgressHeartbeat,
    createRtfxTracker,
    appendRtfx,
} = require('../electron/engine-progress-log-format');

describe('engine-progress-log-format', () => {
    it('keeps plan lines as 原文听写 + filename', () => {
        const line = formatEngineProgressLogLine({
            index: 1,
            total: 1,
            stage: 'transcribe',
            stageZh: '原文听写',
            fileName: 'SNOS-473.mp4',
            detail: 'TEN 人声帧 3102 段 · 批 10 (aggressive) | Qwen3-ASR',
        });
        assert.strictEqual(
            line,
            '[engine] #1/1 原文听写 SNOS-473.mp4 · TEN 人声帧 3102 段 · 批 10 (aggressive) | Qwen3-ASR',
        );
        assert.strictEqual(
            isAsrProgressHeartbeat('TEN 人声帧 3102 段 · 批 10 (aggressive) | Qwen3-ASR'),
            false,
        );
    });

    it('formats ASR range ticks as 听写进度 without filename + RTFx', () => {
        const line = formatEngineProgressLogLine({
            index: 1,
            total: 1,
            stage: 'transcribe',
            stageZh: '原文听写',
            fileName: 'SNOS-473.mp4',
            detail: 'TEN 1–10/3102 · 0:10',
            rtfx: 6.5,
        });
        assert.strictEqual(
            line,
            '[engine] #1/1 听写进度 · TEN 1–10/3102 · 0:10 · RTFx 6.50',
        );
        assert.strictEqual(isAsrProgressHeartbeat('TEN 1–10/3102 · 0:10'), true);
    });

    it('formats translate work ticks as 翻译进度', () => {
        assert.strictEqual(isTranslateProgressHeartbeat('翻译 40/1283'), true);
        const line = formatEngineProgressLogLine({
            index: 2,
            total: 5,
            stage: 'translate',
            stageZh: '翻译',
            fileName: 'clip.mp4',
            detail: '翻译 40/1283',
        });
        assert.strictEqual(line, '[engine] #2/5 翻译进度 · 40/1283');
    });

    it('formats hybrid chunk ticks as 翻译进度 without model/filename', () => {
        const detail = '混合句级（Hy-MT2 30B-A3B Uncensored Heretic APEX Compact）：分块 3/13 · 第 407–409 条（推理中…）';
        assert.strictEqual(isTranslateProgressHeartbeat(detail), true);
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 1,
                total: 1,
                stage: 'translate',
                stageZh: '翻译',
                fileName: 'SNOS-422.mp4',
                detail,
            }),
            '[engine] #1/1 翻译进度 · 分块 3/13 · 第 407–409 条',
        );
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 1,
                total: 1,
                stage: 'translate',
                stageZh: '翻译',
                fileName: 'SNOS-422.mp4',
                detail: '混合句级（Hy-MT2 30B-A3B Uncensored Heretic APEX Compact）：分块 3/13 · 第 407–409 条 完成',
            }),
            '[engine] #1/1 翻译进度 · 分块 3/13 · 第 407–409 条',
        );
    });

    it('formats model-load ticks as 翻译进度 · 加载模型中…', () => {
        const detail = '混合句级（Hy-MT2 30B）：正在加载模型到内存…';
        assert.strictEqual(isTranslateProgressHeartbeat(detail), true);
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 1,
                total: 1,
                stage: 'translate',
                stageZh: '翻译',
                fileName: 'a.mp4',
                detail,
            }),
            '[engine] #1/1 翻译进度 · 加载模型中…',
        );
    });

    it('keeps translate milestones with filename and shortens llama startup', () => {
        assert.strictEqual(
            isTranslateProgressHeartbeat('智能翻译：句级改用 Hy-MT2 30B'),
            false,
        );
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 1,
                total: 1,
                stage: 'translate',
                stageZh: '翻译',
                fileName: 'SNOS-422.mp4',
                detail: '智能翻译：句级改用 Hy-MT2 30B-A3B Uncensored Heretic APEX Compact',
            }),
            '[engine] #1/1 翻译 SNOS-422.mp4 · 智能翻译：句级改用 Hy-MT2 30B-A3B Uncensored Heretic APEX Compact',
        );
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 1,
                total: 1,
                stage: 'translate',
                stageZh: '翻译',
                fileName: 'SNOS-422.mp4',
                detail: '混合句级（Hy-MT2 30B）：启动 llama-server（Hy-MT2 30B · GPU ngl=20）…',
            }),
            '[engine] #1/1 翻译 SNOS-422.mp4 · 启动 llama-server（GPU ngl=20）…',
        );
    });

    it('formats timeline ASR ticks as 听写进度', () => {
        const line = formatEngineProgressLogLine({
            index: 1,
            total: 1,
            stage: 'transcribe',
            stageZh: '原文听写',
            fileName: 'a.mp4',
            detail: '0:10 / 45:00 · Qwen3',
            rtfx: 3.2,
        });
        assert.strictEqual(line, '[engine] #1/1 听写进度 · 0:10 / 45:00 · Qwen3 · RTFx 3.20');
    });

    it('does not duplicate RTFx already present in detail', () => {
        assert.strictEqual(
            appendRtfx('ASR 吞吐 Qwen3 · 节点 2.0min · RTFx 4.10', 9),
            'ASR 吞吐 Qwen3 · 节点 2.0min · RTFx 4.10',
        );
    });

    it('tracks sticky RTFx from asrThroughput and processedSec deltas', () => {
        const tracker = createRtfxTracker();
        let t = 1000;
        assert.strictEqual(tracker.observe({
            file: 'a.mp4',
            detail: 'TEN 人声帧 10 段 · 批 8 (auto) | Qwen3-ASR',
            processedSec: 0,
            asrThroughput: { rtfx: 5.25 },
        }, t), 5.25);

        t += 2000;
        const rtfx = tracker.observe({
            file: 'a.mp4',
            detail: 'TEN 1–8/10 · 0:12',
            processedSec: 12,
        }, t);
        assert.ok(rtfx != null && rtfx > 5, `expected media RTFx sample, got ${rtfx}`);
    });

    it('formats ASR second-opinion ticks as 听写进度', () => {
        assert.strictEqual(
            isAsrProgressHeartbeat('ASR二次听写(幻觉) 2/6（whisper-ja-1.5b）'),
            true,
        );
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 1,
                total: 1,
                stage: 'transcribe',
                stageZh: '原文听写',
                fileName: 'SNOS-422.mp4',
                detail: 'ASR二次听写(幻觉) 2/6（whisper-ja-1.5b）',
            }),
            '[engine] #1/1 听写进度 · 二次听写(幻觉) 2/6 · whisper-ja-1.5b',
        );
    });

    it('formats cleanup Hy-MT ticks as 校正进度', () => {
        const detail = 'Hy-MT2 翻译 7/24 · 第 435 条（推理中…）';
        assert.strictEqual(isTranslateProgressHeartbeat(detail), true);
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 2,
                total: 15,
                stage: 'cleanup',
                stageZh: '译文校正',
                fileName: 'DSOD-141.mp4',
                detail,
            }),
            '[engine] #2/15 校正进度 · 7/24 · 第 435 条',
        );
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 2,
                total: 15,
                stage: 'cleanup',
                stageZh: '译文校正',
                fileName: 'DSOD-141.mp4',
                detail: 'Hy-MT2 翻译 7/24 · 第 435 条 完成',
            }),
            '[engine] #2/15 校正进度 · 7/24 · 第 435 条',
        );
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 2,
                total: 15,
                stage: 'cleanup',
                stageZh: '译文校正',
                fileName: 'DSOD-141.mp4',
                detail: '启动 llama-server（Hy-MT2 30B-A3B Uncensored Heretic APEX Quality · GPU ngl=20）…',
            }),
            '[engine] #2/15 译文校正 DSOD-141.mp4 · 启动 llama-server（GPU ngl=20）…',
        );
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 2,
                total: 15,
                stage: 'cleanup',
                stageZh: '译文校正',
                fileName: 'DSOD-141.mp4',
                detail: '正在加载模型到内存…',
            }),
            '[engine] #2/15 校正进度 · 加载模型中…',
        );
    });

    it('formats QC split ticks as QC进度', () => {
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 2,
                total: 15,
                stage: 'qc_fix',
                stageZh: '译文校正 · QC修复',
                fileName: 'DSOD-141.mp4',
                detail: '超长句静音分割 5/48…',
            }),
            '[engine] #2/15 QC进度 · 超长句静音分割 5/48',
        );
    });

    it('formats mis-staged save wrap-up MT ticks as 收尾进度', () => {
        assert.strictEqual(
            formatEngineProgressLogLine({
                index: 1,
                total: 9,
                stage: 'save',
                stageZh: '保存',
                fileName: 'DSOD-125.mp4',
                detail: 'Hy-MT2 翻译 8/8 · 第 479 条（推理中…） · 收尾中…',
            }),
            '[engine] #1/9 收尾进度 · 8/8 · 第 479 条',
        );
    });
});
