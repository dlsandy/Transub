const assert = require('assert');

const {
    normalizeGlossary,
    scanGlossaryIssues,
    applyGlossaryToCues,
    parseAliasesInput,
    upsertEntry,
    replaceTerm,
    mergeGlossaries,
    buildJaAvAsrPromptHints,
    buildAsrPromptHints,
    buildQwenAsrPromptHints,
    buildAsrGlossaryEntries,
    entryAsrReplaceEnabled,
} = require('../src/js/subtitle-glossary-core');

function testParseAliasesInput() {
    const aliases = parseAliasesInput('Harry Potter，哈利・波特; HP\n哈利点');
    assert.ok(aliases.includes('Harry Potter'));
    assert.ok(aliases.includes('哈利・波特'));
    assert.ok(aliases.includes('HP'));
}

function testScanDetectsVariants() {
    const glossary = normalizeGlossary({
        entries: [{
            id: '1',
            canonical: '哈利波特',
            aliases: ['Harry Potter', '哈利・波特'],
        }],
    });
    const cues = [
        { startMs: 0, endMs: 1000, text: 'Harry Potter 来了' },
        { startMs: 1000, endMs: 2000, text: '哈利・波特开战' },
        { startMs: 2000, endMs: 3000, text: '哈利波特获胜' },
    ];
    const { issues, summary } = scanGlossaryIssues(cues, glossary);
    assert.ok(summary.total >= 1);
    assert.ok(issues[0].formsFound.length >= 2);
    assert.strictEqual(issues[0].type, 'variant');
}

function testApplyUnifiesAliases() {
    const glossary = {
        entries: [{
            id: '1',
            canonical: '哈利波特',
            aliases: ['Harry Potter', '哈利・波特'],
        }],
    };
    const cues = [
        { startMs: 0, endMs: 1000, text: 'Harry Potter 与 哈利・波特' },
    ];
    const result = applyGlossaryToCues(cues, glossary);
    assert.ok(result.stats.replaceCount >= 2);
    assert.strictEqual(result.cues[0].text, '哈利波特 与 哈利波特');
    assert.strictEqual(cues[0].text, 'Harry Potter 与 哈利・波特', 'input unchanged');
}

function testAsciiWordBoundary() {
    const { text, count } = replaceTerm('catalog and cat', 'cat', '猫', false);
    assert.strictEqual(count, 1);
    assert.strictEqual(text, 'catalog and 猫');
}

function testUpsertEntry() {
    const doc = normalizeGlossary({ entries: [] });
    const added = upsertEntry(doc, {
        canonical: 'Transub',
        aliases: 'TransSub, transub app',
    });
    assert.ok(added.ok);
    assert.strictEqual(added.glossary.entries.length, 1);
    assert.ok(added.glossary.entries[0].aliases.includes('TransSub'));
}

function testAliasOnlyIssue() {
    const glossary = {
        entries: [{
            canonical: 'OpenAI',
            aliases: ['OAI', 'open ai'],
        }],
    };
    const cues = [{ startMs: 0, endMs: 1, text: 'OAI is cool' }];
    const { issues } = scanGlossaryIssues(cues, glossary);
    assert.strictEqual(issues.length, 1);
    assert.strictEqual(issues[0].type, 'alias_only');
}

function testMergeGlossariesProjectOverridesGlobal() {
    const merged = mergeGlossaries(
        { entries: [{ id: 'g1', canonical: 'Transub', aliases: ['TransSub'] }] },
        { entries: [{ id: 'p1', canonical: 'transub', aliases: ['TS'], note: 'project' }] },
    );
    assert.strictEqual(merged.entries.length, 1);
    assert.strictEqual(merged.entries[0].id, 'p1');
    assert.ok(merged.entries[0].aliases.includes('TS'));
}

function testJaAvAsrPromptHints() {
    const hints = buildJaAvAsrPromptHints();
    assert.ok(hints.initial_prompt.includes('メンズエステ'));
    assert.ok(hints.hotwords.includes('オイル'));
    assert.ok(hints.hotwords.includes('指圧'));
    assert.ok(hints.hotwords.includes('施術'));
    assert.ok(hints.hotwords.includes('マッサージ'));
    assert.ok(hints.hotwords.includes('着替え'));
    assert.ok(!hints.hotwords.includes('ギリギリ'));
    assert.ok(!/人名です|用語：/.test(hints.initial_prompt));
    assert.strictEqual(hints.domain, 'mens_esthe');
    assert.strictEqual(hints.termCount, 19);

    // School / sibling soft-AV (IPZZ-745): avoid mens-esthe term spam
    const school = buildJaAvAsrPromptHints({
        hint: 'IPZZ-745 在学校超受欢迎的小恶魔妹妹',
    });
    assert.ok(school.initial_prompt.includes('自然な会話'));
    assert.ok(school.hotwords.includes('お兄ちゃん'));
    assert.ok(school.hotwords.includes('やめて'));
    assert.ok(!school.hotwords.includes('メンズエステ'));
    assert.strictEqual(school.domain, 'soft_av_general');
    assert.strictEqual(school.termCount, 10);
}

describe("subtitle-glossary", () => {
    it("parse aliases input", () => {
        testParseAliasesInput();
    });
    it("scan detects variants", () => {
        testScanDetectsVariants();
    });
    it("apply unifies aliases", () => {
        testApplyUnifiesAliases();
    });
    it("ascii word boundary", () => {
        testAsciiWordBoundary();
    });
    it("upsert entry", () => {
        testUpsertEntry();
    });
    it("alias only issue", () => {
        testAliasOnlyIssue();
    });
    it("merge glossaries with project override", () => {
        testMergeGlossariesProjectOverridesGlobal();
    });
    it("JA AV ASR prompt hints", () => {
        testJaAvAsrPromptHints();
    });
    it("buildAsrGlossaryEntries respects asrReplace", () => {
        assert.strictEqual(entryAsrReplaceEnabled({ asrReplace: true }), true);
        assert.strictEqual(entryAsrReplaceEnabled({ note: 'bad-pool' }), true);
        assert.strictEqual(entryAsrReplaceEnabled({ note: 'AniList' }), false);
        const rows = buildAsrGlossaryEntries({
            entries: [
                { canonical: '転売', aliases: ['天売'], asrReplace: true, enabled: true },
            ],
        });
        assert.deepStrictEqual(rows, [{ wrong: '天売', correct: '転売', stage: 'asr' }]);
    });
    it("buildQwenAsrPromptHints joins terms without didactic lead-in", () => {
        const glossary = {
            entries: [{
                id: '1',
                canonical: '身長',
                aliases: ['せいちょう'],
                enabled: true,
            }],
        };
        const qwen = buildQwenAsrPromptHints(glossary);
        assert.strictEqual(qwen.backend, 'qwen3');
        assert.ok(qwen.initial_prompt.includes('身長'));
        assert.ok(qwen.initial_prompt.includes('せいちょう'));
        assert.ok(!/以下专有名词/.test(qwen.initial_prompt));
        assert.strictEqual(qwen.initial_prompt, qwen.hotwords);

        const viaFlag = buildAsrPromptHints(glossary, { forQwen3: true });
        assert.strictEqual(viaFlag.backend, 'qwen3');
        assert.ok(!/以下专有名词/.test(viaFlag.initial_prompt));

        const viaModel = buildAsrPromptHints(glossary, {
            engineAsrModel: 'qwen3-asr-1.7b-ja-anime-galgame',
        });
        assert.strictEqual(viaModel.backend, 'qwen3');

        const whisper = buildAsrPromptHints(glossary);
        assert.ok(/以下专有名词请优先采用/.test(whisper.initial_prompt));
        assert.ok(!whisper.backend);
    });
});
