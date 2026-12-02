const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const dual = require('../src/js/dual-subtitle-core');
const { pickPreferredSidecar } = require('../electron/subtitle-utils');
const { normalizeTransWithAiRuntimeOptions } = require('../electron/transwithai-bridge');
const { finalizeEngineDualMerge } = require('../electron/subtitle-fs-helpers');

describe('dual-subtitle-core', () => {
    it('resolves source suffix and avoids zh/zh collision', () => {
        assert.strictEqual(dual.resolveDualSourceSuffix('ja'), 'ja');
        assert.strictEqual(dual.resolveDualSourceSuffix('en'), 'en');
        assert.strictEqual(dual.resolveDualSourceSuffix('auto'), 'source');
        assert.strictEqual(dual.resolveDualSourceSuffix('zh'), 'source');
        assert.strictEqual(dual.resolveDualSourceSuffix('zh', 'zh'), 'source');
        assert.strictEqual(dual.resolveDualSourceSuffix('zh', 'zh-cn'), 'source');
        assert.strictEqual(dual.normalizeDualTargetSuffix('zh'), 'zh-cn');
        assert.strictEqual(dual.normalizeDualTargetSuffix('zh-cn'), 'zh-cn');
        assert.strictEqual(dual.normalizeDualTargetSuffix('zh-tw'), 'zh-tw');
        assert.strictEqual(dual.normalizeTargetSubtitleNaming('media'), 'media');
        assert.strictEqual(dual.normalizeTargetSubtitleNaming('lang'), 'lang');
        assert.strictEqual(dual.normalizeTargetSubtitleNaming(''), 'media');
        assert.strictEqual(dual.normalizeTargetSubtitleNaming(), 'media');
        assert.strictEqual(dual.resolveTargetFileSuffix({ targetSubtitleNaming: 'media' }), '');
        assert.strictEqual(dual.resolveTargetFileSuffix({}), '');
        assert.strictEqual(
            dual.resolveTargetFileSuffix({ targetSubtitleNaming: 'lang', dualTargetSuffix: 'en' }),
            'en',
        );
        const mediaPair = dual.buildDualPathPair('/out', 'Movie', {
            sourceSuffix: 'ja',
            targetSuffix: '',
            format: 'srt',
        });
        assert.strictEqual(mediaPair.targetPath, '/out/Movie.srt');
        assert.strictEqual(mediaPair.sourcePath, '/out/Movie.ja.srt');
    });

    it('summarizes bilingual chip / recipe labels', () => {
        assert.strictEqual(dual.summarizeBilingualChip({ task: 'translate' }), '仅双语');
        assert.strictEqual(dual.summarizeBilingualChip({ task: 'dual', merge: false }), '不合并');
        assert.strictEqual(
            dual.summarizeBilingualChip({ task: 'dual', merge: true, lineOrder: 'target-first' }),
            '合并·译上',
        );
        assert.strictEqual(
            dual.summarizeBilingualChip({
                task: 'dual',
                merge: true,
                lineOrder: 'source-first',
                deleteSources: true,
            }),
            '合并·原上·删单语',
        );
        assert.strictEqual(dual.summarizeBilingualRecipe({ task: 'dual', merge: false }), '');
        assert.strictEqual(
            dual.summarizeBilingualRecipe({ task: 'dual', merge: true, lineOrder: 'translation-first' }),
            '双语合并·译上',
        );
    });

    it('infers dual role and pair suffix', () => {
        const src = dual.inferDualRole('demo.ja', 'demo', { sourceSuffix: 'ja', targetSuffix: 'zh-cn' });
        assert.strictEqual(src.role, 'source');
        assert.strictEqual(src.pairSuffix, 'zh-cn');

        const tgt = dual.inferDualRole('demo.zh-cn', 'demo', { sourceSuffix: 'ja', targetSuffix: 'zh-cn' });
        assert.strictEqual(tgt.role, 'target');
        assert.strictEqual(tgt.pairSuffix, 'ja');

        // Same name as video → no suffix, role unknown from filename
        const bare = dual.inferDualRole('demo', 'demo');
        assert.strictEqual(bare.role, null);
    });

    it('infers language / dual role from cue text when filename has no suffix', () => {
        const ja = dual.inferLanguageFromCues([
            { text: '本日担当させていただきます' },
            { text: '皐月と申します' },
            { text: 'お客様は男士按摩店ですか' },
        ]);
        assert.strictEqual(ja.language, 'ja');
        assert.strictEqual(ja.role, 'source');
        assert.ok(ja.confidence >= 0.5);

        const zh = dual.inferLanguageFromCues([
            { text: '今天由我负责接待' },
            { text: '我叫皐月' },
            { text: '客人是男士按摩店吗' },
            { text: '哈啊…哈啊' },
        ]);
        assert.strictEqual(zh.language, 'zh');
        assert.strictEqual(zh.role, 'target');

        const roleJa = dual.inferDualRoleFromCues([
            { text: 'はじめまして、よろしくお願いします。' },
        ]);
        assert.strictEqual(roleJa.role, 'source');
        assert.strictEqual(roleJa.pairSuffix, 'zh-cn');

        const roleZh = dual.inferDualRoleFromCues([
            { text: '初次见面，请多关照。' },
            { text: '好的，没问题。' },
        ]);
        assert.strictEqual(roleZh.role, 'target');
    });

    it('finds best overlap cue', () => {
        const cues = [
            { startMs: 0, endMs: 1000, text: 'a' },
            { startMs: 900, endMs: 2000, text: 'b' },
            { startMs: 3000, endMs: 4000, text: 'c' },
        ];
        const hit = dual.findBestOverlapCue(cues, 950, 1500);
        assert.strictEqual(hit.cue.text, 'b');
        assert.ok(hit.overlapMs > 0);
        assert.strictEqual(hit.match, 'overlap');

        const near = dual.findBestOverlapCue(cues, 2500, 2800);
        assert.strictEqual(near.cue.text, 'c');
        assert.strictEqual(near.match, 'nearest');

        const miss = dual.findBestOverlapCue(cues, 2500, 2800, { maxStartGapMs: 100 });
        assert.strictEqual(miss.cue, null);
        assert.strictEqual(miss.match, 'none');
    });

    it('finds best overlap cue via sorted index', () => {
        const cues = [];
        for (let i = 0; i < 500; i += 1) {
            cues.push({ startMs: i * 1000, endMs: i * 1000 + 800, text: `t${i}` });
        }
        cues.push({ startMs: 250500, endMs: 251200, text: 'target' });
        const index = dual.buildOverlapIndex(cues);
        const hit = dual.findBestOverlapCue(cues, 250600, 251000, { index });
        assert.strictEqual(hit.cue.text, 'target');
        assert.strictEqual(hit.match, 'overlap');
        const linear = dual.findBestOverlapCue(cues, 250600, 251000);
        assert.strictEqual(linear.cue.text, hit.cue.text);
        assert.strictEqual(linear.index, hit.index);
    });

    it('lists pair suffix candidates for zh primary', () => {
        const fromTarget = dual.listPairSuffixCandidates('target', 'source');
        assert.deepStrictEqual(fromTarget, ['source', 'ja', 'en']);
        const fromJaPreferred = dual.listPairSuffixCandidates('target', 'ja');
        assert.strictEqual(fromJaPreferred[0], 'ja');
        assert.ok(fromJaPreferred.includes('source'));
    });

    it('finds complementary sidecar among language-tagged files', () => {
        const hit = dual.findComplementarySidecarPath(
            'D:/v/demo.zh.srt',
            'demo',
            [
                { path: 'D:/v/demo.zh.srt', editable: true },
                { path: 'D:/v/demo.ja.srt', editable: true },
            ],
            { primaryRole: 'target', preferredPairSuffix: 'source' },
        );
        assert.ok(String(hit).toLowerCase().endsWith('demo.ja.srt'));
    });

    it('composes overlay text by display mode', () => {
        const both = dual.composeDualOverlayText({
            primaryText: '你好',
            pairedText: 'Hello',
            primaryRole: 'target',
            displayMode: 'both',
        });
        assert.strictEqual(both.sourceText, 'Hello');
        assert.strictEqual(both.targetText, '你好');
        assert.strictEqual(both.visible, true);

        const onlySrc = dual.composeDualOverlayText({
            primaryText: '你好',
            pairedText: 'Hello',
            primaryRole: 'target',
            displayMode: 'source',
        });
        assert.strictEqual(onlySrc.targetText, '');
        assert.strictEqual(onlySrc.sourceText, 'Hello');
    });

    it('maps dual pass progress', () => {
        assert.strictEqual(dual.mapDualPassProgress(0, 0), 0);
        assert.strictEqual(dual.mapDualPassProgress(0, 100), 48);
        assert.strictEqual(dual.mapDualPassProgress(1, 0), 50);
        assert.strictEqual(dual.mapDualPassProgress(1, 100), 98);
    });

    it('builds merged bilingual cues', () => {
        const primary = [
            { startMs: 0, endMs: 1000, text: '你好' },
            { startMs: 2000, endMs: 3000, text: '世界' },
        ];
        const pair = [
            { startMs: 0, endMs: 1100, text: 'Hello' },
            { startMs: 1900, endMs: 3100, text: 'World' },
        ];
        const merged = dual.buildMergedDualCues(primary, pair, { primaryRole: 'target' });
        assert.strictEqual(merged.length, 2);
        assert.strictEqual(merged[0].text, 'Hello\n你好');
        assert.strictEqual(merged[1].text, 'World\n世界');
        assert.strictEqual(dual.suggestMergedExportName('D:/x/demo.zh.srt'), 'demo.srt');
        assert.strictEqual(dual.suggestMergedExportName('D:/x/demo.zh-cn.srt'), 'demo.srt');
        assert.strictEqual(
            dual.suggestMergedExportName('D:/x/demo.zh.srt', { asVideoName: false }),
            'demo.bilingual.srt',
        );
        assert.strictEqual(
            dual.suggestMergedExportName('D:/x/demo.zh.srt', { asVideoName: true }),
            'demo.srt',
        );

        // Media-named merge overwrites primary; must not delete the bilingual path.
        assert.deepStrictEqual(
            dual.filterSourcePathsForDeleteAfterMerge(
                ['D:/x/demo.srt', 'D:/x/demo.src.srt'],
                'D:/x/demo.srt',
            ),
            ['D:/x/demo.src.srt'],
        );
        assert.deepStrictEqual(
            dual.filterSourcePathsForDeleteAfterMerge(
                ['D:\\x\\demo.srt', 'D:\\x\\demo.src.srt'],
                'D:/x/demo.srt',
            ),
            ['D:\\x\\demo.src.srt'],
        );
        assert.deepStrictEqual(
            dual.filterSourcePathsForDeleteAfterMerge(
                ['D:/x/demo.zh.srt', 'D:/x/demo.src.srt'],
                'D:/x/demo.srt',
            ),
            ['D:/x/demo.zh.srt', 'D:/x/demo.src.srt'],
        );
        assert.deepStrictEqual(
            dual.filterSourcePathsForDeleteAfterMerge(['D:/x/demo.srt'], 'D:/x/demo.srt'),
            [],
        );

        const targetFirst = dual.buildMergedDualCues(primary, pair, {
            primaryRole: 'target',
            order: 'target-first',
        });
        assert.strictEqual(targetFirst[0].text, '你好\nHello');
    });

    it('normalizes line order and composes overlay top/bottom', () => {
        assert.strictEqual(dual.normalizeDualLineOrder('target-first'), 'target-first');
        assert.strictEqual(dual.normalizeDualLineOrder('target'), 'target-first');
        assert.strictEqual(dual.normalizeDualLineOrder(''), 'source-first');

        const composed = dual.composeDualOverlayText({
            primaryText: '你好',
            pairedText: 'Hello',
            primaryRole: 'target',
            displayMode: 'both',
            lineOrder: 'target-first',
        });
        assert.strictEqual(composed.topText, '你好');
        assert.strictEqual(composed.bottomText, 'Hello');
        assert.strictEqual(composed.sourceText, 'Hello');
        assert.strictEqual(composed.targetText, '你好');
    });
});

describe('normalize dual task options', () => {
    it('accepts dual task and dual display defaults', () => {
        const opts = normalizeTransWithAiRuntimeOptions({ task: 'dual', language: 'ja' });
        assert.strictEqual(opts.task, 'dual');
        assert.strictEqual(opts.dualTargetSuffix, 'zh-cn');
        assert.strictEqual(opts.dualPrimaryTrack, 'target');
        assert.strictEqual(opts.dualDisplayMode, 'both');
        assert.strictEqual(opts.dualLineOrder, 'target-first');
        assert.strictEqual(opts.mergeBilingualSubtitles, false);
        assert.strictEqual(opts.deleteSourcesAfterMergeBilingual, false);
    });

    it('normalizes dualLineOrder from translation-first alias', () => {
        const opts = normalizeTransWithAiRuntimeOptions({
            task: 'dual',
            dualLineOrder: 'translation-first',
        });
        assert.strictEqual(opts.dualLineOrder, 'target-first');
        const sourceFirst = normalizeTransWithAiRuntimeOptions({
            task: 'dual',
            dualLineOrder: 'source-first',
        });
        assert.strictEqual(sourceFirst.dualLineOrder, 'source-first');
    });

    it('preserves merge bilingual preference across tasks', () => {
        const dual = normalizeTransWithAiRuntimeOptions({
            task: 'dual',
            mergeBilingualSubtitles: true,
        });
        assert.strictEqual(dual.mergeBilingualSubtitles, true);
        assert.strictEqual(dual.deleteSourcesAfterMergeBilingual, false);
        const translate = normalizeTransWithAiRuntimeOptions({
            task: 'translate',
            mergeBilingualSubtitles: true,
            deleteSourcesAfterMergeBilingual: true,
        });
        assert.strictEqual(translate.mergeBilingualSubtitles, true);
        assert.strictEqual(translate.deleteSourcesAfterMergeBilingual, true);
        const off = normalizeTransWithAiRuntimeOptions({
            task: 'dual',
            mergeBilingualSubtitles: false,
            deleteSourcesAfterMergeBilingual: true,
        });
        assert.strictEqual(off.mergeBilingualSubtitles, false);
        assert.strictEqual(off.deleteSourcesAfterMergeBilingual, false);
    });

    it('enables delete sources after merge only when merge bilingual is on', () => {
        const withDelete = normalizeTransWithAiRuntimeOptions({
            task: 'dual',
            mergeBilingualSubtitles: true,
            deleteSourcesAfterMergeBilingual: true,
        });
        assert.strictEqual(withDelete.deleteSourcesAfterMergeBilingual, true);
        const withoutMerge = normalizeTransWithAiRuntimeOptions({
            task: 'dual',
            mergeBilingualSubtitles: false,
            deleteSourcesAfterMergeBilingual: true,
        });
        assert.strictEqual(withoutMerge.deleteSourcesAfterMergeBilingual, false);
    });
});

describe('pickPreferredSidecar', () => {
    it('prefers zh target over ja source when both exist', () => {
        const picked = pickPreferredSidecar([
            'D:/v/demo.ja.srt',
            'D:/v/demo.zh.srt',
        ]);
        assert.ok(String(picked).toLowerCase().endsWith('demo.zh.srt'));
    });

    it('prefers unsuffixed (same as video) over zh when both exist', () => {
        const picked = pickPreferredSidecar([
            'D:/v/demo.zh.srt',
            'D:/v/demo.srt',
        ]);
        assert.ok(String(picked).toLowerCase().endsWith('demo.srt'));
    });
});

describe('finalizeEngineDualMerge', () => {
    const sampleSrt = (texts) => [
        '1',
        '00:00:00,000 --> 00:00:01,000',
        texts[0],
        '',
        '2',
        '00:00:02,000 --> 00:00:03,000',
        texts[1],
        '',
    ].join('\n');

    it('writes merged SRT when merge is on even without dual ASS / delete', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'transub-dual-merge-'));
        try {
            const sourcePath = path.join(dir, 'clip.src.srt');
            const targetPath = path.join(dir, 'clip.zh.srt');
            fs.writeFileSync(sourcePath, sampleSrt(['こんにちは', '世界']), 'utf8');
            fs.writeFileSync(targetPath, sampleSrt(['你好', '世界']), 'utf8');
            const result = finalizeEngineDualMerge(
                {
                    sourceSubtitlePath: sourcePath,
                    targetSubtitlePath: targetPath,
                    bilingualSubtitlePath: '',
                    subtitlePath: targetPath,
                },
                {
                    mergeBilingualSubtitles: true,
                    deleteSourcesAfterMergeBilingual: false,
                    dualLineOrder: 'target-first',
                },
            );
            assert.ok(result.mergedPath);
            assert.ok(result.mergedPath.toLowerCase().endsWith(`${path.sep}clip.srt`.toLowerCase())
                || path.basename(result.mergedPath).toLowerCase() === 'clip.srt');
            assert.strictEqual(result.deletedSources, false);
            assert.strictEqual(result.detail, '已合并双语');
            assert.ok(fs.existsSync(result.mergedPath));
            assert.ok(fs.existsSync(sourcePath));
            assert.ok(fs.existsSync(targetPath));
            const body = fs.readFileSync(result.mergedPath, 'utf8');
            assert.ok(body.includes('你好'));
            assert.ok(body.includes('こんにちは'));
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('deletes source tracks only when delete-after-merge is on', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'transub-dual-merge-del-'));
        try {
            const sourcePath = path.join(dir, 'clip.src.srt');
            const targetPath = path.join(dir, 'clip.zh.srt');
            fs.writeFileSync(sourcePath, sampleSrt(['A', 'B']), 'utf8');
            fs.writeFileSync(targetPath, sampleSrt(['甲', '乙']), 'utf8');
            const result = finalizeEngineDualMerge(
                {
                    sourceSubtitlePath: sourcePath,
                    targetSubtitlePath: targetPath,
                    bilingualSubtitlePath: path.join(dir, 'clip.dual.ass'),
                    subtitlePath: targetPath,
                },
                {
                    mergeBilingualSubtitles: true,
                    deleteSourcesAfterMergeBilingual: true,
                    dualLineOrder: 'target-first',
                },
            );
            assert.ok(result.mergedPath);
            assert.strictEqual(result.deletedSources, true);
            assert.strictEqual(result.detail, '已合并并清理原轨');
            assert.ok(fs.existsSync(result.mergedPath));
            assert.ok(!fs.existsSync(sourcePath));
            assert.ok(!fs.existsSync(targetPath));
            assert.strictEqual(result.outPaths.sourceSubtitlePath, '');
            assert.strictEqual(result.outPaths.targetSubtitlePath, '');
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });

    it('keeps media-named bilingual when deleting after merge overwrote the target track', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'transub-dual-merge-media-'));
        try {
            const sourcePath = path.join(dir, 'clip.src.srt');
            const targetPath = path.join(dir, 'clip.srt');
            fs.writeFileSync(sourcePath, sampleSrt(['こんにちは', '世界']), 'utf8');
            fs.writeFileSync(targetPath, sampleSrt(['你好', '世界']), 'utf8');
            const result = finalizeEngineDualMerge(
                {
                    sourceSubtitlePath: sourcePath,
                    targetSubtitlePath: targetPath,
                    bilingualSubtitlePath: '',
                    subtitlePath: targetPath,
                },
                {
                    mergeBilingualSubtitles: true,
                    deleteSourcesAfterMergeBilingual: true,
                    dualLineOrder: 'target-first',
                },
            );
            assert.ok(result.mergedPath);
            assert.strictEqual(path.basename(result.mergedPath).toLowerCase(), 'clip.srt');
            assert.strictEqual(result.deletedSources, true);
            assert.ok(fs.existsSync(result.mergedPath), 'merged bilingual must survive');
            assert.ok(!fs.existsSync(sourcePath), 'source track should be deleted');
            const body = fs.readFileSync(result.mergedPath, 'utf8');
            assert.ok(body.includes('你好'));
            assert.ok(body.includes('こんにちは'));
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});
