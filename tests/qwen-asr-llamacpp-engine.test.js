/**
 * Engine-side Qwen3 llama.cpp runtime select + prompt helpers (Windows + bundled python).
 */
const assert = require('assert');
const { spawnSync } = require('child_process');
const path = require('path');

const RUNTIME_PY = path.join(__dirname, '..', 'transub-engine', 'runtime', 'python.exe');

function runPy(script) {
    const res = spawnSync(RUNTIME_PY, ['-c', script], {
        encoding: 'utf8',
        timeout: 30000,
    });
    if (res.error) throw res.error;
    if (res.status !== 0) {
        throw new Error(`python failed (${res.status}): ${res.stderr || res.stdout}`);
    }
    const text = String(res.stdout || '').trim();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
        try {
            return JSON.parse(lines[i]);
        } catch { /* keep looking */ }
    }
    return text;
}

describe('qwen3 llamacpp engine runtime', () => {
    it('normalizes runtime and builds HF-aligned prompt', function () {
        if (process.platform !== 'win32') this.skip();
        const j = runPy(`
import json
from transub_engine.asr.qwen3_runtime_select import (
    normalize_qwen_asr_runtime,
    configure_qwen_asr_runtime,
    get_qwen_asr_runtime,
    clear_qwen_asr_runtime,
)
from transub_engine.asr.qwen3_llamacpp_generate import (
    build_qwen_asr_user_prompt,
    build_qwen_asr_assistant_prefill,
    _strip_transcript,
)
configure_qwen_asr_runtime('llamacpp', llama={'baseUrl': 'http://127.0.0.1:39291'}, fallback_hf=True)
prompt = build_qwen_asr_user_prompt('Japanese', context_prompt='身長 -> height')
prefill = build_qwen_asr_assistant_prefill('Japanese')
stripped = _strip_transcript('language Japanese<asr_text>こんにちは')
print(json.dumps({
    'norm_hf': normalize_qwen_asr_runtime('hf'),
    'norm_llama': normalize_qwen_asr_runtime('llama.cpp'),
    'active': get_qwen_asr_runtime(),
    'has_lang': 'language Japanese' in prompt,
    'has_ctx': '身長' in prompt,
    'has_instr': 'Transcribe' in prompt,
    'prefill': prefill,
    'stripped': stripped,
}))
clear_qwen_asr_runtime()
`);
        assert.strictEqual(j.norm_hf, 'hf');
        assert.strictEqual(j.norm_llama, 'llamacpp');
        assert.strictEqual(j.active, 'llamacpp');
        assert.strictEqual(j.has_lang, true);
        assert.strictEqual(j.has_ctx, true);
        // Official Qwen3-ASR protocol: no English "Transcribe…" instruction.
        assert.strictEqual(j.has_instr, false);
        assert.strictEqual(j.prefill, 'language Japanese<asr_text>');
        assert.strictEqual(j.stripped, 'こんにちは');
    });

    it('run_asr accepts qwen_asr_runtime kw (signature smoke)', function () {
        if (process.platform !== 'win32') this.skip();
        const j = runPy(`
import json
import inspect
from transub_engine.asr import run_asr
from transub_engine.asr.qwen3_asr import qwen3_asr_transcribe
sig_run = inspect.signature(run_asr)
sig_q = inspect.signature(qwen3_asr_transcribe)
print(json.dumps({
    'run_has': 'qwen_asr_runtime' in sig_run.parameters,
    'run_llama': 'qwen_llama' in sig_run.parameters,
    'q_has': 'qwen_asr_runtime' in sig_q.parameters,
    'q_llama': 'qwen_llama' in sig_q.parameters,
}))
`);
        assert.strictEqual(j.run_has, true);
        assert.strictEqual(j.run_llama, true);
        assert.strictEqual(j.q_has, true);
        assert.strictEqual(j.q_llama, true);
    });
});
