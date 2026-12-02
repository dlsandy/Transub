const assert = require('assert');

const {
    splitTextSmart,
    splitTextByCharCount,
    splitTextIntoNParts,
    buildCuesFromTexts,
    snapSplitIndexNearPunctuation,
    summarizeSplitCues,
    textCharCount,
    isConnectedText,
    normalizeBreakWords,
    DEFAULT_BREAK_WORDS,
    getBreakWordBreakIndices,
    getSilenceTextBreakIndices,
    buildCuesFromSilenceSplits,
    stripLeadingCuePunctuation,
    splitTextAtBreakIndices,
    collapseOrphanParticleSegments,
    isMidWordZhBreakIndex,
    isValidTextBreakIndex,
    findNearestSafeBreakIndex,
    isUnpunctuatedConnectedText,
    isEnglishLikeText,
    isBreakWordMatchAt,
    buildTextsFromTimeBoundaries,
    buildPeerCuesMatchingParts,
    splitTextAtIndex,
    findConnectorBreak,
} = require('../src/js/subtitle-split-core');

function testSplitRejectsOrphanToneParticleTail() {
    const game = '反正肯定是在玩些无聊透顶的游戏吧';
    const parts = splitTextAtBreakIndices(game, [game.length - 1]);
    assert.strictEqual(parts.length, 1, 'orphan 吧 tail should collapse to unsplit cue');
    assert.strictEqual(parts[0], game);

    const collapsed = collapseOrphanParticleSegments([
        '反正肯定是在玩些无聊透顶的游戏',
        '吧',
    ]);
    assert.strictEqual(collapsed.length, 1);
    assert.strictEqual(collapsed[0], game);
}

function testSplitRejectsMidWordCompound() {
    const text = '能进这公司光是上司的命令就得感谢了啊';
    const parts = splitTextAtBreakIndices(text, [11]);
    assert.strictEqual(parts.length, 1, 'must not split 命令 into 命|令');
    assert.strictEqual(parts[0], text);

    assert.strictEqual(splitTextAtIndex(text, 11), null);
    assert.ok(isMidWordZhBreakIndex(text, 11));
    assert.ok(!isValidTextBreakIndex(text, 11));
    assert.ok(isUnpunctuatedConnectedText(text));
    assert.strictEqual(findNearestSafeBreakIndex(text, 11, 16), null);

    const fromTime = buildTextsFromTimeBoundaries(text, 0, 6000, [3500], 16, {
        includePunctuation: true,
    });
    assert.strictEqual(fromTime, null, 'unpunctuated connected text must not be hard-split by time ratio');

    const silence = buildCuesFromSilenceSplits(
        text,
        0,
        6000,
        [3500],
        16,
        [{ startMs: 3400, endMs: 3600 }],
        { includePunctuation: true, minDurMs: 200 },
    );
    assert.strictEqual(silence, null, 'unpunctuated connected text must not silence-split mid-sentence');
}

function testEnglishDoesNotSplitAtWhitespace() {
    const text = 'Thank you very much for your help today';
    assert.ok(isEnglishLikeText(text));
    for (let i = 1; i < text.length; i += 1) {
        if (/\s/.test(text[i - 1]) || /\s/.test(text[i])) {
            assert.ok(!isValidTextBreakIndex(text, i), `must not split at space index ${i}`);
        }
    }
    assert.strictEqual(
        splitTextSmart(text, { maxChars: 12, maxLineChars: 12, breakWords: [] }).length,
        1,
        'English without punct/break words stays unsplit',
    );
    const silence = buildCuesFromSilenceSplits(
        text,
        0,
        5000,
        [2500],
        16,
        [{ startMs: 2400, endMs: 2600 }],
        { includePunctuation: true, minDurMs: 200 },
    );
    assert.strictEqual(silence, null, 'English silence split must not cut at spaces');

    const punct = 'Thank you very much. For your help today';
    const smartPunct = splitTextSmart(punct, { maxChars: 20, maxLineChars: 18, breakWords: [] });
    assert.ok(smartPunct.length >= 2, 'English may split after punctuation');
    assert.ok(smartPunct[0].endsWith('.') || smartPunct[0].includes('.'));
}

function testUnpunctuatedConnectedOnlySplitsOnBreakWords() {
    const text = '今天天气很好然后我们去公园玩';
    assert.ok(isUnpunctuatedConnectedText(text));
    assert.strictEqual(
        splitTextSmart(text, { maxChars: 8, maxLineChars: 8, breakWords: [] }).length,
        1,
        'no break words → no split',
    );
    const withBreak = splitTextSmart(text, {
        maxChars: 8,
        maxLineChars: 8,
        breakWords: ['然后'],
    });
    assert.strictEqual(withBreak.length, 2);
    assert.ok(withBreak[0].endsWith('然后'));
}

function testSplitRejectsSingleCharPronounHead() {
    const text = '我已经记不清最后一次是什么时候了';
    const parts = splitTextAtBreakIndices(text, [1]);
    assert.strictEqual(parts.length, 1, 'single-char 我 head should collapse to unsplit cue');
    assert.strictEqual(parts[0], text);

    const breaks = getBreakWordBreakIndices(text, ['我']);
    assert.ok(!breaks.includes(1), 'break word 我 must not cut before 已经');

    const smartParts = splitTextSmart(text, {
        maxChars: 8,
        maxLineChars: 8,
        breakWords: ['我'],
    });
    assert.strictEqual(smartParts.length, 1);
    assert.strictEqual(smartParts[0], text);

    const silence = buildCuesFromSilenceSplits(
        text,
        0,
        5000,
        [2500],
        16,
        [{ startMs: 2400, endMs: 2600 }],
        { breakWords: ['我'], includePunctuation: true, minDurMs: 200 },
    );
    assert.ok(
        !silence || silence.every((c) => c.text !== '我' && textCharCount(c.text) >= 2),
        'silence split must not leave orphan 我',
    );
}

function testConnectedTextNotSplit() {
    assert.strictEqual(isConnectedText('今天天气很好我们去公园玩'), true);
    assert.strictEqual(isConnectedText('hello world'), false);
    assert.strictEqual(isConnectedText('第一行\n第二行'), false);

    const smartParts = splitTextSmart('今天天气很好我们去公园玩稍后回家吃饭', {
        maxChars: 8,
        breakWords: [],
    });
    assert.strictEqual(smartParts.length, 1, 'continuous text without punct/break words should not hard-split');

    const charParts = splitTextByCharCount('abcdefghijklmnopqrstuvwxyz', 10);
    assert.strictEqual(charParts.length, 1);

    assert.strictEqual(splitTextIntoNParts('abcdefghij', 3), null);
}

function testSplitTextSmartOnPunctuation() {
    const connected = splitTextSmart('今天天气很好，我们去公园玩。然后回家吃饭。', {
        maxChars: 12,
        maxLineChars: 12,
    });
    assert.ok(connected.length >= 2, 'continuous text with punctuation should smart-split');

    const spaced = splitTextSmart('今天天气很好， 我们去公园玩。 然后回家吃饭。', {
        maxChars: 12,
        maxLineChars: 12,
    });
    assert.ok(spaced.length >= 2, 'text with spaces should split');
    assert.ok(spaced.every((p) => p.length > 0));
}

function testSplitTextSmartOnBreakWords() {
    const parts = splitTextSmart('今天天气很好然后我们去公园玩', {
        maxChars: 8,
        maxLineChars: 8,
        breakWords: ['然后'],
    });
    assert.ok(parts.length >= 2, 'custom break words should split continuous Chinese');
    assert.ok(parts.some((p) => p.includes('然后')), 'chunk should retain break word');

    const normalized = normalizeBreakWords(['然后', '然后', ' 因此 ', '', 'however']);
    assert.deepStrictEqual(normalized[0], 'however');
    assert.ok(normalized.includes('因此') && normalized.includes('然后'));
    assert.strictEqual(normalized.length, 3);
    assert.ok(DEFAULT_BREAK_WORDS.includes('但是'));

    const emptyBreak = splitTextSmart('hello world then goodbye friends', {
        maxChars: 12,
        breakWords: [],
    });
    assert.ok(emptyBreak.length >= 1);

    // All standalone Latin/Hangul break-words: whole-token only (not just "so").
    assert.strictEqual(findConnectorBreak('sorry', 20), -1, 'so inside sorry');
    assert.ok(!isValidTextBreakIndex('sorry', 2), 'sorry must not split after so');
    const soWhole = splitTextSmart('I am so sorry about everything that happened today', {
        maxChars: 12,
        maxLineChars: 12,
    });
    assert.ok(
        soWhole.every((p) => !/so\s+rry/i.test(p) && !/^rry\b/i.test(String(p || '').trim())),
        `must not cut sorry into so rry: ${JSON.stringify(soWhole)}`,
    );
    assert.ok(soWhole.some((p) => /sorry/i.test(p)), JSON.stringify(soWhole));
    assert.strictEqual(getBreakWordBreakIndices('sorry').length, 0);

    for (const [bw, host] of [
        ['so', 'sorry'],
        ['so', 'somehow'],
        ['but', 'butter'],
        ['but', 'button'],
        ['then', 'thenext'],
        ['then', 'thenardier'],
        ['because', 'becauseway'],
        ['however', 'howeverish'],
        ['although', 'althoughx'],
        ['therefore', 'thereforex'],
    ]) {
        const idx = host.toLowerCase().indexOf(bw);
        assert.ok(idx >= 0, `${bw} in ${host}`);
        assert.strictEqual(
            isBreakWordMatchAt(host.toLowerCase(), idx, bw),
            false,
            `${bw} must not match inside ${host}`,
        );
        assert.strictEqual(
            findConnectorBreak(host, 80, [bw, ...DEFAULT_BREAK_WORDS]),
            -1,
            `connector must not cut ${host} via ${bw}`,
        );
    }

    for (const bw of DEFAULT_BREAK_WORDS.filter((w) => /^[A-Za-z]/.test(w))) {
        const line = `wait ${bw} go now please friends`;
        const hits = getBreakWordBreakIndices(line, [bw]);
        assert.ok(hits.length >= 1, `whole-word "${bw}" should break: ${line} → ${hits}`);
    }

    assert.strictEqual(
        findConnectorBreak('안녕하세요', 40, ['안']),
        -1,
        'Hangul 안 must not cut 안녕하세요',
    );
    assert.ok(isBreakWordMatchAt('안 돼', 0, '안'));
    assert.ok(!isBreakWordMatchAt('안녕하세요', 0, '안'));
}

function testSplitTextSmartShortText() {
    const parts = splitTextSmart('短句', { maxChars: 20, maxLineChars: 18 });
    assert.strictEqual(parts.length, 1);
    assert.strictEqual(parts[0], '短句');
}

function testBuildCuesFromTextsCpsMode() {
    const cues = buildCuesFromTexts(0, 6000, ['一二三四五', '六七八九十'], 'cps', {
        targetCps: 2,
        minDurMs: 500,
    });
    assert.strictEqual(cues.length, 2);
    assert.strictEqual(cues[0].startMs, 0);
    assert.strictEqual(cues[1].endMs, 6000);
    const stats = summarizeSplitCues(cues);
    assert.ok(stats.cpsMax <= 3.5, `expected moderate CPS, got ${stats.cpsMax}`);
}

function testSnapSplitIndexNearPunctuation() {
    const text = 'Hello，world! More text';
    const snapped = snapSplitIndexNearPunctuation(text, 8, 6);
    const left = text.slice(0, snapped).trim();
    const right = text.slice(snapped).trim();
    assert.ok(left.endsWith('，') || left.endsWith('!') || right.length > 0);
}

function testSplitTextByCharCount() {
    const connected = splitTextByCharCount('abcdefghijklmnopqrstuvwxyz', 10);
    assert.strictEqual(connected.length, 1);

    const parts = splitTextByCharCount('abc def ghi jkl mno pqr stu vwx yz', 10);
    assert.ok(parts.length >= 2);
    assert.ok(parts.join('').replace(/\s/g, '').includes('abcdef'));

    const en = splitTextByCharCount('Sorry I am so sorry about that', 4);
    assert.ok(en.every((p) => !/^(?:rry|orry)\b/i.test(p)), `no mid-word scraps: ${JSON.stringify(en)}`);
    assert.ok(en.some((p) => /Sorry/i.test(p)));
    const morning = splitTextByCharCount("Don't worry about tomorrow morning", 6);
    assert.ok(
        morning.every((p) => !/^(?:g|ing|ning)$/i.test(p)),
        `must not shred morning: ${JSON.stringify(morning)}`,
    );
    assert.ok(morning.some((p) => /morning/i.test(p)), JSON.stringify(morning));

    const nParts = splitTextIntoNParts('I am so sorry about that day', 3);
    assert.ok(Array.isArray(nParts) && nParts.length === 3, JSON.stringify(nParts));
    assert.ok(
        nParts.every((p) => !/so\s+rry/i.test(p) && !/^rry\b/i.test(p)),
        `n-parts must not mid-cut sorry: ${JSON.stringify(nParts)}`,
    );
}

function testTextCharCountIgnoresSpaces() {
    assert.strictEqual(textCharCount('a b c'), 3);
}

function testSilenceTextBreakIndicesIncludeBreakWords() {
    const text = '今天天气很好然后我们去公园玩';
    const breaks = getBreakWordBreakIndices(text, ['然后']);
    assert.ok(breaks.length >= 1);
    assert.ok(breaks.every((idx) => idx > 0 && idx < text.length));
    assert.strictEqual(text.slice(0, breaks[0]), '今天天气很好然后');

    const merged = getSilenceTextBreakIndices('结婚了四年 然后开始工作', {
        breakWords: ['然后'],
        includePunctuation: true,
    });
    assert.ok(merged.length >= 2, `expected whitespace + break-word ideals, got ${merged.length}`);
}

function testBuildCuesFromSilenceSplitsWithBreakWords() {
    const text = '今天天气很好然后我们去公园玩';
    const cues = buildCuesFromSilenceSplits(
        text,
        0,
        8000,
        [4000],
        16,
        [{ startMs: 3800, endMs: 4200 }],
        {
            breakWords: ['然后'],
            includePunctuation: true,
            minDurMs: 400,
            minTrailingSilenceMs: 200,
            minLeadingSilenceMs: 200,
        },
    );
    assert.ok(cues && cues.length === 2, `expected 2 cues, got ${cues && cues.length}`);
    assert.ok(cues[0].text.endsWith('然后') || cues[0].text.includes('然后'), cues[0].text);
    assert.ok(cues[1].text.startsWith('我们'), cues[1].text);
}

function testStripLeadingCuePunctuation() {
    assert.strictEqual(stripLeadingCuePunctuation('，你好'), '你好');
    assert.strictEqual(stripLeadingCuePunctuation('。！下一句'), '下一句');
    assert.strictEqual(stripLeadingCuePunctuation('正常开头'), '正常开头');
    assert.strictEqual(stripLeadingCuePunctuation('...hello'), 'hello');
}

function testSilenceSplitStripsLeadingPunct() {
    // Force a mid-cue cut so the second segment would start with ，
    const text = '前面一段话，后面继续说下去啊';
    const cues = buildCuesFromSilenceSplits(
        text,
        0,
        6000,
        [3000],
        0, // snapRadius 0 → keep ratio index near mid (on/after ，)
        null,
        { includePunctuation: true, minDurMs: 200 },
    );
    assert.ok(cues && cues.length >= 2, `expected split cues, got ${cues && cues.length}`);
    for (const cue of cues) {
        assert.ok(cue.text, 'cue text present');
        assert.ok(!/^[。！？!?…．，、；：,;:]/.test(cue.text), `should not start with punct: ${cue.text}`);
    }
}

function testSilenceSplitDoesNotCutCompleteSentence() {
    // One complete sentence ending with 。 — silence mid-cue must not split it
    const single = buildCuesFromSilenceSplits(
        '今天天气很好我们一起去公园玩吧。',
        0,
        8000,
        [4000],
        16,
        [{ startMs: 3800, endMs: 4200 }],
        { includePunctuation: true, minDurMs: 200 },
    );
    assert.strictEqual(single, null, 'single complete sentence should not be silence-split');

    // Two sentences — only allow a cut near the sentence boundary
    const multi = buildCuesFromSilenceSplits(
        '今天天气很好。我们一起去公园玩吧。',
        0,
        8000,
        [4000],
        16,
        [{ startMs: 3800, endMs: 4200 }],
        { includePunctuation: true, minDurMs: 200 },
    );
    assert.ok(multi && multi.length === 2, `expected 2 sentence cues, got ${multi && multi.length}`);
    assert.ok(multi[0].text.includes('天气'), multi[0].text);
    assert.ok(multi[1].text.includes('公园'), multi[1].text);
}

function testSilenceSplitAllowsWhitespaceBreak() {
    // Complete sentence but with a mid space — may split at the space
    const cues = buildCuesFromSilenceSplits(
        '结婚了四年 生完孩子之后就开始做这些事。',
        0,
        10000,
        [3200],
        16,
        [{ startMs: 3000, endMs: 3400 }],
        { includePunctuation: true, minDurMs: 200 },
    );
    assert.ok(cues && cues.length === 2, `expected 2 cues at space, got ${cues && cues.length}`);
    assert.ok(cues[0].text.includes('四年'), cues[0].text);
    assert.ok(cues[1].text.includes('生完'), cues[1].text);
}

function testSilenceSplitWhitespaceEvenWithoutSilence() {
    // No silence → do not split even when text has spaces
    const text = '不 毕竟我也是黑岩嘛 都是处男嘛 啊 没有啦 怎么可能知道嘛';
    const cues = buildCuesFromSilenceSplits(
        text,
        0,
        12000,
        [],
        16,
        null,
        { includePunctuation: true, minDurMs: 200 },
    );
    assert.strictEqual(cues, null, 'without silence, spaced text must not split');
}

function testSilenceSplitWhitespaceWhenSilenceDetected() {
    // One silence + many spaces → only one cut (nearest space that keeps both sides usable)
    const text = '不 毕竟我也是黑岩嘛 都是处男嘛 啊 没有啦 怎么可能知道嘛';
    const one = buildCuesFromSilenceSplits(
        text,
        0,
        12000,
        [2000],
        16,
        [{ startMs: 1900, endMs: 2100 }],
        { includePunctuation: true, minDurMs: 200, maxSplits: 1 },
    );
    assert.ok(one && one.length === 2, `expected 2 cues from one silence, got ${one && one.length}`);
    assert.ok(one.every((c) => textCharCount(c.text) >= 2), JSON.stringify(one.map((c) => c.text)));

    // Two silences → at most three cues (not one per space)
    const cues = buildCuesFromSilenceSplits(
        text,
        0,
        12000,
        [2000, 7000],
        16,
        [
            { startMs: 1900, endMs: 2100 },
            { startMs: 6900, endMs: 7100 },
        ],
        { includePunctuation: true, minDurMs: 200, maxSplits: 2 },
    );
    assert.ok(cues && cues.length === 3, `expected 3 cues from 2 silences, got ${cues && cues.length}`);
    assert.ok(cues.length < 6, 'must not shred into every space token');
}

describe("subtitle-split", () => {
    it("connected text not split", () => {
        testConnectedTextNotSplit();
    });
    it("split rejects orphan tone particle tail", () => {
        testSplitRejectsOrphanToneParticleTail();
    });
    it("split rejects mid-word compound", () => {
        testSplitRejectsMidWordCompound();
    });
    it("english does not split at whitespace", () => {
        testEnglishDoesNotSplitAtWhitespace();
    });
    it("unpunctuated connected only splits on break words", () => {
        testUnpunctuatedConnectedOnlySplitsOnBreakWords();
    });
    it("split rejects single-char pronoun head", () => {
        testSplitRejectsSingleCharPronounHead();
    });
    it("split text smart on punctuation", () => {
        testSplitTextSmartOnPunctuation();
    });
    it("split text smart on break words", () => {
        testSplitTextSmartOnBreakWords();
    });
    it("split text smart short text", () => {
        testSplitTextSmartShortText();
    });
    it("build cues from texts cps mode", () => {
        testBuildCuesFromTextsCpsMode();
    });
    it("snap split index near punctuation", () => {
        testSnapSplitIndexNearPunctuation();
    });
    it("split text by char count", () => {
        testSplitTextByCharCount();
    });
    it("text char count ignores spaces", () => {
        testTextCharCountIgnoresSpaces();
    });
    it("silence text break indices include break words", () => {
        testSilenceTextBreakIndicesIncludeBreakWords();
    });
    it("build cues from silence splits with break words", () => {
        testBuildCuesFromSilenceSplitsWithBreakWords();
    });
    it("strip leading cue punctuation", () => {
        testStripLeadingCuePunctuation();
    });
    it("silence split strips leading punctuation", () => {
        testSilenceSplitStripsLeadingPunct();
    });
    it("silence split does not cut complete sentence", () => {
        testSilenceSplitDoesNotCutCompleteSentence();
    });
    it("silence split allows whitespace break", () => {
        testSilenceSplitAllowsWhitespaceBreak();
    });
    it("silence split whitespace even without silence", () => {
        testSilenceSplitWhitespaceEvenWithoutSilence();
    });
    it("silence split whitespace when silence detected", () => {
        testSilenceSplitWhitespaceWhenSilenceDetected();
    });
    it("QC audio-ratio split cuts continuous CJK without punctuation", () => {
        const text = '这是一段超过十五个字的中文对白内容啊真的';
        assert.strictEqual(
            buildCuesFromSilenceSplits(text, 0, 6000, [3000], 16, null, {
                includePunctuation: true,
                minDurMs: 200,
            }),
            null,
            'editor path must still refuse mid-sentence continuous CJK',
        );
        const cues = buildCuesFromSilenceSplits(text, 0, 6000, [3000], 16, null, {
            allowAudioRatioSplit: true,
            maxChars: 15,
            includePunctuation: true,
            minDurMs: 200,
        });
        assert.ok(cues && cues.length >= 2);
        assert.ok(cues.every((c) => textCharCount(c.text) >= 2));
    });
    it("QC audio-ratio split JA sample at punct then mid-phrase", () => {
        const text = '今日のだって男の子であの、自立支援センターの連絡をいただきまして保護者の方とお話を、';
        const cues = buildCuesFromSilenceSplits(text, 0, 9000, [2200, 5500], 20, null, {
            allowAudioRatioSplit: true,
            maxChars: 15,
            includePunctuation: true,
            minDurMs: 200,
        });
        assert.ok(cues && cues.length >= 2);
        assert.ok(cues[0].text.includes('あの'));
        assert.ok(cues.every((c) => textCharCount(c.text) >= 2));
        assert.ok(!cues.some((c) => /^.\s.$/u.test(c.text)), 'must not invent spaced single-char shreds');
    });
    it("buildPeerCuesMatchingParts mirrors ZH spaces onto JA timings", () => {
        const zh = '今天的也是 有个男孩 我接到了自立支持中心的联络 然后和监护人谈了谈';
        const jaParts = [
            { startMs: 0, endMs: 3000, text: '今日のだって男の子であの、' },
            { startMs: 3001, endMs: 6000, text: '自立支援センターの連絡をいただ' },
            { startMs: 6001, endMs: 9000, text: 'きまして保護者の方とお話を、' },
        ];
        const peer = buildPeerCuesMatchingParts(zh, jaParts, { includePunctuation: true, maxChars: 15 });
        assert.ok(peer && peer.length === 3);
        assert.strictEqual(peer[0].startMs, 0);
        assert.strictEqual(peer[2].endMs, 9000);
        assert.ok(peer.every((c) => String(c.text || '').trim()));
    });
});
