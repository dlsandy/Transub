const assert = require('assert');
const artifacts = require('../src/js/asr-cleanup-artifacts-core');

describe('asr-cleanup-artifacts-core', () => {
    it('diffs removed and rewritten cues', () => {
        const before = [
            { startMs: 0, endMs: 1000, text: 'あ。' },
            { startMs: 1000, endMs: 3000, text: '今日はいい天気ですね…' },
            { startMs: 3000, endMs: 4000, text: 'はい' },
        ];
        const after = [
            { startMs: 1000, endMs: 3000, text: '今日はいい天気ですね' },
        ];
        const diff = artifacts.diffCleanupArtifacts(before, after, {
            stages: [{ stage: 'trailing_ellipsis', total: 1 }],
        });
        assert.ok(diff.removedCount >= 2);
        assert.ok(diff.changedCount >= 1);
        assert.strictEqual(diff.changed[0].after.text, '今日はいい天気ですね');
        assert.strictEqual(diff.stages[0].stage, 'trailing_ellipsis');
        assert.ok(artifacts.summarizeArtifacts(diff).includes('删除'));
    });

    it('honors explicit off for sidecar writes', () => {
        assert.strictEqual(artifacts.shouldWriteCleanupArtifacts({ asrCleanupArtifacts: 'off' }), false);
        assert.strictEqual(artifacts.shouldWriteCleanupArtifacts({ asrCleanupArtifacts: false }), false);
        assert.strictEqual(artifacts.shouldWriteCleanupArtifacts({}), true);
    });
});
