const assert = require('assert');
const fs = require('fs');
const path = require('path');

describe('qwen asr runtime wiring', () => {
    const initPath = path.join(
        __dirname,
        '../transub-engine/runtime/Lib/site-packages/transub_engine/asr/__init__.py',
    );
    const patchInitPath = path.join(
        __dirname,
        '../transub-engine/patches/transub_engine/asr/asr__init__.py',
    );

    function assertQwenCallPassesRuntime(src, label) {
        assert.ok(fs.existsSync(src), `${label} missing: ${src}`);
        const text = fs.readFileSync(src, 'utf8');
        const marker = 'cues = qwen3_asr_transcribe(';
        const idx = text.indexOf(marker);
        assert.ok(idx >= 0, `${label}: qwen3_asr_transcribe call missing`);
        const call = text.slice(idx, text.indexOf(')', idx) + 1);
        assert.match(call, /qwen_asr_runtime\s*=\s*qwen_asr_runtime/, `${label}: runtime not forwarded`);
        assert.match(call, /qwen_llama\s*=\s*qwen_llama/, `${label}: qwen_llama not forwarded`);
        assert.match(
            call,
            /qwen_asr_fallback_hf\s*=\s*qwen_asr_fallback_hf/,
            `${label}: fallback flag not forwarded`,
        );

        const wIdx = text.indexOf('return whisper_transcribe(');
        if (wIdx >= 0) {
            const wCall = text.slice(wIdx, text.indexOf(')', wIdx) + 1);
            assert.doesNotMatch(
                wCall,
                /qwen_asr_runtime\s*=/,
                `${label}: whisper must not receive qwen runtime kwargs`,
            );
        }
    }

    it('site-packages run_asr forwards qwen runtime into qwen3_asr_transcribe', () => {
        assertQwenCallPassesRuntime(initPath, 'site-packages');
    });

    it('patch copy run_asr forwards qwen runtime into qwen3_asr_transcribe', () => {
        assertQwenCallPassesRuntime(patchInitPath, 'patches');
    });

    it('job_pipeline run_asr passes qwen runtime kwargs exactly once', () => {
        const jobPath = path.join(
            __dirname,
            '../transub-engine/runtime/Lib/site-packages/transub_engine/job_pipeline.py',
        );
        assert.ok(fs.existsSync(jobPath), 'job_pipeline.py missing');
        const text = fs.readFileSync(jobPath, 'utf8');
        const marker = 'source_cues = run_asr(';
        const idx = text.indexOf(marker);
        assert.ok(idx >= 0, 'run_asr call missing');
        const body = text.slice(idx, text.indexOf('\n                )', idx));
        const count = (body.match(/qwen_asr_runtime\s*=\s*qwen_asr_runtime/g) || []).length;
        assert.strictEqual(count, 1, `expected 1 qwen_asr_runtime kw, got ${count}`);
        assert.strictEqual(
            (body.match(/qwen_llama\s*=\s*qwen_llama/g) || []).length,
            1,
        );
    });
});
