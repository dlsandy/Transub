/**
 * Engine mid-job ASR session refresh (spoken-minute soft/hard + throughput).
 */
const assert = require('assert');
const { spawnSync } = require('child_process');
const path = require('path');

const RUNTIME_PY = path.join(
    __dirname,
    '..',
    'transub-engine',
    'runtime',
    'python.exe',
);

function runPy(script) {
    const res = spawnSync(RUNTIME_PY, ['-c', script], {
        encoding: 'utf8',
        timeout: 60000,
        env: {
            ...process.env,
            // Keep thresholds deterministic in CI.
            TRANSUB_ENGINE_ASR_REFRESH: '1',
        },
    });
    if (res.error) throw res.error;
    if (res.status !== 0) {
        throw new Error(`python failed (${res.status}): ${res.stderr || res.stdout}`);
    }
    return String(res.stdout || '').trim();
}

describe('asr session refresh', () => {
    it('maps backends to refresh profiles and default spoken thresholds', function () {
        if (process.platform !== 'win32') this.skip();
        const out = runPy(`
import json
from transub_engine.asr.session_refresh import (
    profile_thresholds,
    resolve_refresh_profile,
)
print(json.dumps({
    'qwen': resolve_refresh_profile('qwen3-asr-1.7b-ja-anime-galgame'),
    'anime': resolve_refresh_profile('anime-whisper'),
    'kotoba': resolve_refresh_profile('kotoba-whisper-v2.0-faster'),
    'sv': resolve_refresh_profile('sensevoice-small'),
    'whisper': resolve_refresh_profile('whisper-large-v3-turbo'),
    'th_qwen': list(profile_thresholds('qwen')),
    'th_ct2': list(profile_thresholds('ct2_fragile')),
    'th_sv': list(profile_thresholds('sensevoice')),
}))
`);
        const j = JSON.parse(out);
        assert.strictEqual(j.qwen, 'qwen');
        assert.strictEqual(j.anime, 'ct2_fragile');
        assert.strictEqual(j.kotoba, 'ct2_fragile');
        assert.strictEqual(j.sv, 'sensevoice');
        assert.strictEqual(j.whisper, 'whisper');
        assert.deepStrictEqual(j.th_qwen, [1200, 43200]);
        assert.deepStrictEqual(j.th_ct2, [600, 1200]);
        assert.deepStrictEqual(j.th_sv, [1200, 2400]);
    });

    it('due() advances soft then hard by cumulative spoken seconds', function () {
        if (process.platform !== 'win32') this.skip();
        const out = runPy(`
import json
import os
os.environ['TRANSUB_ENGINE_ASR_REFRESH_DRY'] = '1'
from importlib import reload
import transub_engine.asr.session_refresh as sr
reload(sr)
r = sr.AsrSessionRefresh.for_asr('whisper-large-v3')
assert r.due() is None
r.add_spoken(1199)
assert r.due() is None
r.add_spoken(2)
assert r.due() == 'soft'
r.run('soft')
assert r.soft_count == 1
assert r.due() is None
r.add_spoken(2400)
assert r.due() == 'hard'
r.run('hard')
assert r.hard_count == 1
assert r.due() is None
print(json.dumps({'ok': True, 'soft': r.soft_count, 'hard': r.hard_count}))
`);
        const j = JSON.parse(out);
        assert.strictEqual(j.ok, true);
        assert.strictEqual(j.soft, 1);
        assert.strictEqual(j.hard, 1);
    });

    it('preserves Qwen island batch OOM caps across hard refresh snapshot', function () {
        if (process.platform !== 'win32') this.skip();
        const out = runPy(`
import json
from transub_engine.asr.qwen3_batch import (
    clear_island_batch_oom_caps,
    get_island_batch_oom_cap,
    note_island_batch_oom_cap,
)
from transub_engine.asr.session_refresh import AsrSessionRefresh

clear_island_batch_oom_caps()
note_island_batch_oom_cap('qwen3-asr-1.7b', 'cuda', 'balanced', 8)
cap = get_island_batch_oom_cap('qwen3-asr-1.7b', 'cuda', 'balanced')
r = AsrSessionRefresh.for_asr('qwen3-asr-1.7b')
caps, oks = r._snapshot_qwen_batch_caps()
clear_island_batch_oom_caps()
assert get_island_batch_oom_cap('qwen3-asr-1.7b', 'cuda', 'balanced') is None
r._restore_qwen_batch_caps(caps, oks)
restored = get_island_batch_oom_cap('qwen3-asr-1.7b', 'cuda', 'balanced')
clear_island_batch_oom_caps()
print(json.dumps({'cap': cap, 'restored': restored}))
`);
        const j = JSON.parse(out);
        assert.strictEqual(j.cap, 4);
        assert.strictEqual(j.restored, 4);
    });

    it('TRANSUB_ENGINE_ASR_REFRESH=off disables due()', function () {
        if (process.platform !== 'win32') this.skip();
        const res = spawnSync(
            RUNTIME_PY,
            [
                '-c',
                `
import json
import os
os.environ['TRANSUB_ENGINE_ASR_REFRESH'] = 'off'
from importlib import reload
import transub_engine.asr.session_refresh as sr
reload(sr)
r = sr.AsrSessionRefresh.for_asr('anime-whisper')
r.add_spoken(99999)
print(json.dumps({'enabled': r.enabled, 'due': r.due()}))
`,
            ],
            { encoding: 'utf8', timeout: 60000, env: { ...process.env, TRANSUB_ENGINE_ASR_REFRESH: 'off' } },
        );
        if (res.status !== 0) {
            throw new Error(`python failed: ${res.stderr || res.stdout}`);
        }
        const j = JSON.parse(String(res.stdout || '').trim());
        assert.strictEqual(j.enabled, false);
        assert.strictEqual(j.due, null);
    });

    it('Qwen RTFx early hard needs sustained streak + full soft cooldown', function () {
        if (process.platform !== 'win32') this.skip();
        const out = runPy(`
import json
import os
os.environ['TRANSUB_ENGINE_ASR_REFRESH_DRY'] = '1'
from importlib import reload
import transub_engine.asr.session_refresh as sr
reload(sr)
r = sr.AsrSessionRefresh.for_asr('qwen3-asr-1.7b')
assert abs(r.hard_spoken_s - 43200.0) < 1e-6  # no scheduled mid-film hard
# Seed early baseline RTFx samples (high).
for _ in range(4):
    r._rtfx_samples.append(20.0)
r.add_spoken(1200)  # full soft cooldown for qwen
# Relative-only dip must NOT trip Qwen early hard (abs floor only).
r._rtfx_samples.append(1.2)
r._rtfx_samples.append(1.2)
assert r._rtfx_early_hard_due() is False
# Absolute thrash streak trips early hard, but due() soft-first.
r._rtfx_samples.append(0.9)
assert r._rtfx_early_hard_due() is False
r._rtfx_samples.append(0.8)
assert r._rtfx_early_hard_due() is True
assert r.due() == 'soft'
r.run('soft')
assert r.soft_count == 1
assert r.hard_count == 0
# Soft just ran (since_soft~0) while still thrashing -> hard allowed.
for _ in range(4):
    r._rtfx_samples.append(20.0)
r._rtfx_samples.append(0.7)
r._rtfx_samples.append(0.6)
assert r._rtfx_early_hard_due() is True
assert r.due() == 'hard'
r.run('hard')
assert r.hard_count == 1
assert r._rtfx_samples == []  # baseline cleared after hard
print(json.dumps({'ok': True, 'hard': r.hard_count, 'soft': r.soft_count}))
`);
        const j = JSON.parse(out);
        assert.strictEqual(j.ok, true);
        assert.strictEqual(j.hard, 1);
        assert.strictEqual(j.soft, 1);
    });

    it('thrash RTFx shortens soft due and early-hard cooldown', function () {
        if (process.platform !== 'win32') this.skip();
        const out = runPy(`
import json
import os
os.environ['TRANSUB_ENGINE_ASR_REFRESH_DRY'] = '1'
from importlib import reload
import transub_engine.asr.session_refresh as sr
reload(sr)
r = sr.AsrSessionRefresh.for_asr('qwen3-asr-1.7b')
assert abs(r.soft_spoken_s - 1200.0) < 1e-6
assert abs(r._soft_due_spoken_s() - 1200.0) < 1e-6
r._rtfx_samples.extend([1.2, 1.1])
assert abs(r._soft_due_spoken_s() - 600.0) < 1e-6
r2 = sr.AsrSessionRefresh.for_asr('qwen3-asr-1.7b')
r2._rtfx_samples.extend([0.4, 0.5])
assert abs(r2._rtfx_early_cooldown_s() - 600.0) < 1e-6
print(json.dumps({'ok': True, 'soft_due': r._soft_due_spoken_s(), 'cd': r2._rtfx_early_cooldown_s()}))
`);
        const j = JSON.parse(out);
        assert.strictEqual(j.ok, true);
        assert.strictEqual(j.soft_due, 600);
        assert.strictEqual(j.cd, 600);
    });

    it('early hard is profile-gated and thrash-floor only (not mild dips)', function () {
        if (process.platform !== 'win32') this.skip();
        const out = runPy(`
import json
import os
os.environ['TRANSUB_ENGINE_ASR_REFRESH_DRY'] = '1'
from importlib import reload
import transub_engine.asr.session_refresh as sr
reload(sr)
# Mild RTFx (2.0 with baseline 3.0) must NOT trip — above 0.55× and abs floor 1.0.
r = sr.AsrSessionRefresh.for_asr('qwen3-asr-1.7b')
for _ in range(4):
    r._rtfx_samples.append(3.0)
r.add_spoken(1200)
r._rtfx_samples.append(2.0)  # 2.0 >= 3*0.55=1.65; 2.0 > 1.0
r._rtfx_samples.append(2.0)
assert r._rtfx_early_hard_due() is False
# Relative dip still above REL_CAP 1.15 (MUKD-class 2.6 vs baseline 5) must NOT hard-reload.
for _ in range(4):
    r._rtfx_samples.append(5.0)
r._rtfx_samples.append(2.6)
r._rtfx_samples.append(2.6)
assert r._rtfx_early_hard_due() is False
# True thrash: absolute < 1.0 for two consecutive heartbeats.
r._rtfx_samples.append(0.8)
r._rtfx_samples.append(0.7)
assert r._rtfx_early_hard_due() is True
r.run('hard')
# Too soon after hard even with bad samples
for _ in range(4):
    r._rtfx_samples.append(3.0)
r._rtfx_samples.append(0.5)
r._rtfx_samples.append(0.5)
assert r._rtfx_early_hard_due() is False
# CT2 fragile honors early hard after its soft cooldown (600s)
r2 = sr.AsrSessionRefresh.for_asr('anime-whisper')
for _ in range(4):
    r2._rtfx_samples.append(2.0)
r2.add_spoken(600)
r2._rtfx_samples.append(0.9)
r2._rtfx_samples.append(0.9)
assert r2._rtfx_early_hard_due() is True
# Plain whisper / sensevoice: scheduled soft/hard only — no RTFx early hard
r3 = sr.AsrSessionRefresh.for_asr('whisper-large-v3-turbo')
for _ in range(4):
    r3._rtfx_samples.append(2.0)
r3.add_spoken(1200)
r3._rtfx_samples.append(0.5)
r3._rtfx_samples.append(0.5)
assert r3._rtfx_early_hard_due() is False
r4 = sr.AsrSessionRefresh.for_asr('sensevoice-small')
for _ in range(4):
    r4._rtfx_samples.append(2.0)
r4.add_spoken(1200)
r4._rtfx_samples.append(0.5)
r4._rtfx_samples.append(0.5)
assert r4._rtfx_early_hard_due() is False
print(json.dumps({'ok': True}))
`);
        const j = JSON.parse(out);
        assert.strictEqual(j.ok, true);
    });

    it('recent_rtfx returns median of last samples', function () {
        if (process.platform !== 'win32') this.skip();
        const out = runPy(`
import json
import os
os.environ['TRANSUB_ENGINE_ASR_REFRESH_DRY'] = '1'
from importlib import reload
import transub_engine.asr.session_refresh as sr
reload(sr)
r = sr.AsrSessionRefresh.for_asr('qwen3-asr-1.7b')
assert r.recent_rtfx() is None
r._rtfx_samples.extend([9.0, 1.0, 4.0, 2.0])
# last 3 -> 1,4,2 median 2
assert abs(r.recent_rtfx(3) - 2.0) < 1e-9
print(json.dumps({'ok': True, 'rtfx': r.recent_rtfx(3)}))
`);
        const j = JSON.parse(out);
        assert.strictEqual(j.ok, true);
        assert.strictEqual(j.rtfx, 2);
    });
});