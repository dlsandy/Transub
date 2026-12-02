const assert = require('assert');
const jaNames = require('../src/js/ja-person-names-core');
const sanitize = require('../src/js/mt-sanitize-core');

describe('ja-person-names-core', () => {
    it('exposes a sizable given-name lexicon', () => {
        assert.ok(jaNames.JA_GIVEN_NAME_ENTRIES.length >= 80);
        assert.ok(jaNames.POLLUTION_NAME_STEMS.size >= 120);
        assert.ok(jaNames.SOURCE_NAME_HINTS.length >= 80);
        assert.ok(jaNames.POLLUTION_NAME_STEMS.has('佳奈'));
        assert.ok(jaNames.POLLUTION_NAME_STEMS.has('美咲'));
        assert.ok(jaNames.POLLUTION_NAME_STEMS.has('结衣'));
        assert.ok(jaNames.POLLUTION_NAME_STEMS.has('佐藤'));
        assert.ok(jaNames.isPollutionNameStem('玲奈'));
        assert.ok(jaNames.isPollutionNameStem('阳菜酱'));
    });

    it('does not treat うまい as justifying 舞', () => {
        assert.ok(!jaNames.sourceJustifiesZhName('舞', 'うまい。'));
        assert.ok(!jaNames.sourceJustifiesZhName('舞', 'すごくうまいなぁ'));
    });

    it('does not treat sentence-final かな particle as 佳奈', () => {
        assert.ok(!jaNames.sourceJustifiesZhName('佳奈', 'いや…本当に大丈夫かなと思っちゃって'));
        assert.ok(!jaNames.sourceJustifiesZhName('佳奈', 'いいかな'));
        assert.ok(!jaNames.sourceJustifiesZhName('佳奈', 'どこが動かないんですか?'));
        const refs = jaNames.extractJaPersonRefs('大丈夫かなと思っちゃって');
        assert.ok(!refs.some((r) => r.stem === 'かな'), JSON.stringify(refs));
    });

    it('still justifies 佳奈/舞 with honorific, intro, or katakana name', () => {
        assert.ok(jaNames.sourceJustifiesZhName('佳奈', 'かなさん、こっち来て'));
        assert.ok(jaNames.sourceJustifiesZhName('佳奈', '私はかなです。よろしく'));
        assert.ok(jaNames.sourceJustifiesZhName('舞', 'マイマイ'));
        assert.ok(jaNames.sourceJustifiesZhName('舞', 'マイ、こっち'));
        assert.ok(!jaNames.sourceJustifiesZhName('舞', 'マイクを持って'));
    });

    it('extracts honorific, intro, and lexicon person refs', () => {
        const a = jaNames.extractJaPersonRefs('倉木さんと北野くん');
        assert.ok(a.some((r) => r.stem === '倉木' && r.via === 'honorific'), JSON.stringify(a));
        assert.ok(a.some((r) => r.stem === '北野'), JSON.stringify(a));

        const kousui = jaNames.extractJaPersonRefs('こちらは取引先の会社に勤めている香水さん。');
        assert.ok(
            kousui.some((r) => r.stem === '香水' && r.via === 'honorific'),
            JSON.stringify(kousui),
        );
        assert.ok(!kousui.some((r) => /勤/.test(r.stem)), JSON.stringify(kousui));
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('香水'), '香水纯');
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('剣丞'), '健二');
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('剣士'), '健二');
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('健二'), '健二');
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('健蔵'), '健藏');
        // さん must NOT become 小姐 (gender-neutral JA honorific)
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('美羽', { honorific: 'さん' }), '美羽');
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('北野', { honorific: 'くん' }), '北野');
        const cast = jaNames.harvestHonorificCastTerms([
            { text: '香水さんがうまくやってくれたおかげで' },
            { text: 'こちらは取引先の会社に勤めている香水さん。' },
        ]);
        assert.ok(cast.some((t) => t.term === '香水' && t.translation === '香水纯'), JSON.stringify(cast));
        const miu = jaNames.harvestHonorificCastTerms([
            { text: '美羽さん、お疲れさま' },
            { text: '美羽さんも来てるよ' },
        ]);
        assert.ok(miu.some((t) => t.term === '美羽' && t.translation === '美羽'), JSON.stringify(miu));
        assert.ok(!miu.some((t) => String(t.translation).includes('小姐')), JSON.stringify(miu));

        // Kinship / ASR glue must not enter cast glossary
        assert.ok(!jaNames.isPlausibleHonorificStem('父'));
        assert.ok(!jaNames.isPlausibleHonorificStem('兄'));
        assert.ok(!jaNames.isPlausibleHonorificStem('奥'));
        assert.ok(!jaNames.isPlausibleHonorificStem('信じたく'));
        assert.ok(!jaNames.isPlausibleHonorificStem('さあゆう'));
        const junk = jaNames.harvestHonorificCastTerms([
            { text: '信じたくさん食べなさいね。' },
            { text: 'お父さんありがとう。お母さんも。お兄さんどうぞ。' },
            { text: 'さあゆうさん丸' },
        ], { minCount: 1 });
        assert.ok(!junk.some((t) => /信じ|父|母|兄|奥|さあゆう/.test(t.term)), JSON.stringify(junk));

        const b = jaNames.extractJaPersonRefs('あたし、はるなです');
        assert.ok(b.some((r) => r.stem.includes('はるな') || r.via === 'intro' || r.via === 'lexicon'));

        const c = jaNames.extractJaPersonRefs('みさきが来たよ');
        assert.ok(c.some((r) => r.stem === 'みさき' && r.via === 'lexicon'));
    });

    it('keeps source-justified trailing names, strips pollution', () => {
        const keep = sanitize.stripTrailingOrphanName(
            '请多指教。 汤米',
            'と、と、トミーーです。',
        );
        assert.ok(keep.text.includes('汤米'), keep.text);

        const strip = sanitize.stripTrailingOrphanName(
            '门开不了了。 美咲',
            '扉が動かなくなっちゃって',
        );
        assert.ok(strip.changed);
        assert.ok(!strip.text.includes('美咲'));

        // Particle かな must NOT protect trailing 佳奈
        const particle = sanitize.stripTrailingOrphanName(
            '我真的觉得可以。 佳奈',
            'いや…本当に大丈夫かなと思っちゃって',
        );
        assert.ok(particle.changed);
        assert.ok(!particle.text.includes('佳奈'), particle.text);

        const kanaStripLong = sanitize.stripTrailingOrphanName(
            '你先到那边等我一下好吗。 佳奈',
            'かな、こっち来て',
        );
        // Bare かな without honorific is weak — strip trailing pollution
        assert.ok(!kanaStripLong.text.includes('佳奈'), kanaStripLong.text);

        // Short intro bare name may keep; trailing 美咲桑 cast-tag on dialogue strips
        const shortKeep = sanitize.stripTrailingOrphanName(
            '请多指教。 佳奈',
            'かなです。よろしく',
        );
        assert.ok(shortKeep.text.includes('佳奈'), shortKeep.text);

        const honorificStrip = sanitize.stripTrailingOrphanName(
            '看来进展得很顺利呢。 美咲桑',
            '美咲さんとは上手く行っているみたいですね',
        );
        assert.ok(!honorificStrip.text.includes('美咲'), honorificStrip.text);
    });

    it('keeps honorific; lexicon / phonetic for さん (never leftover kana+桑)', () => {
        assert.strictEqual(jaNames.formatVocativeSanZh('カキ'), '卡基桑');
        assert.strictEqual(jaNames.formatVocativeSanZh('トミー', { honorific: 'さん' }), '汤米桑');
        assert.strictEqual(jaNames.formatVocativeSanZh('ルカ', { honorific: 'さん' }), '露卡桑');
        assert.strictEqual(jaNames.formatVocativeSanZh('みさと', { honorific: 'さん' }), '美里桑');
        assert.strictEqual(jaNames.formatVocativeSanZh('みさと', { honorific: 'ちゃん' }), '美里酱');
        // Never stack honorific: 铃木桑 + さん → 铃木桑桑
        assert.strictEqual(jaNames.formatVocativeSanZh('铃木桑', { honorific: 'さん' }), '铃木桑');
        assert.strictEqual(jaNames.formatVocativeSanZh('鈴木桑', { honorific: 'さん' }), '鈴木桑');
        assert.strictEqual(jaNames.formatVocativeSanZh('铃木桑桑', { honorific: 'さん' }), '铃木桑');
        assert.strictEqual(jaNames.stripAttachedHonorificStem?.('铃木桑桑'), '铃木');
        // みりこちゃん — lexicon/phonetic ZH, never leftover「みりこ酱」
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('みりこ'), '美莉子');
        assert.strictEqual(jaNames.formatVocativeSanZh('みりこ', { honorific: 'ちゃん' }), '美莉子酱');
        assert.strictEqual(
            sanitize.sanitizeMtCueText('みりこ酱', 'みりこちゃん', { avSoft: true }).text,
            '美莉子酱',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('喂，みりこ酱', 'ねえ、みりこちゃん', { avSoft: true }).text,
            '喂，美莉子酱',
        );
        // Brand ちゃん nick still keeps kana
        assert.strictEqual(jaNames.formatVocativeSanZh('グマ', { honorific: 'ちゃん' }), 'グマ酱');
        // resolveCanonical default still keep-kana; vocative さん path phonetically localizes
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('カキ'), 'カキ');
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('ルカ'), '露卡');
        assert.strictEqual(jaNames.resolveCanonicalZhPersonName('みさと'), '美里');
        const out = sanitize.sanitizeMtCueText('カキ桑', 'カキさん', { avSoft: true });
        assert.strictEqual(out.text, '卡基桑');
        assert.strictEqual(
            sanitize.sanitizeMtCueText('ルカ桑', 'ルカさん', { avSoft: true }).text,
            '露卡桑',
        );
        // Longer kata Nameさん — peel known given-name tail サツキ→皐月 (not blind「塞布萨兹基」)
        assert.strictEqual(
            jaNames.peelKnownGivenNameSuffixZh?.('セブサツキ'),
            '塞布皐月',
        );
        assert.strictEqual(
            jaNames.formatVocativeSanZh('セブサツキ', { honorific: 'さん' }),
            '塞布皐月桑',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('セブサツキ桑', 'セブサツキさん', { avSoft: true }).text,
            '塞布皐月桑',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('メイツミ桑', 'メイツミさん', { avSoft: true }).text,
            '梅伊兹美桑',
        );
    });

    it('blanks BGM cast-name mash soup (distinct names, no grammar)', () => {
        const mash = '舞トミーーさつき真寻美咲桃子結衣結菜';
        assert.ok(jaNames.isCastNameMashSoup(mash), mash);
        const wiped = jaNames.stripAsrHallucinationLoops(mash);
        assert.ok(wiped.changed);
        assert.strictEqual(wiped.text, '');
        assert.ok(wiped.stripped.includes('cast_name_mash'));

        // Dual vocative / honorific address must NOT count as mash
        assert.ok(!jaNames.isCastNameMashSoup('美咲'));
        assert.ok(!jaNames.isCastNameMashSoup('美咲桃子'));
        assert.ok(!jaNames.isCastNameMashSoup('美咲さん、結衣さん'));
        assert.ok(!jaNames.isCastNameMashSoup('美咲が来たよ'));

        const zhMash = sanitize.sanitizeMtCueText(
            '舞汤米沙月真寻美咲桃子结衣结菜',
            mash,
            { avSoft: true },
        );
        assert.ok(!zhMash.text.trim(), zhMash.text);
        assert.ok(zhMash.flags.includes('cast_name_mash'), JSON.stringify(zhMash.flags));

        const glued = sanitize.sanitizeMtCueText(
            '美咲桃子结衣结菜',
            '美咲桃子結衣結菜',
            { avSoft: true },
        );
        assert.ok(!glued.text.trim(), glued.text);
    });

    it('strips Whisper ASR name loops and does not justify from them', () => {
        const loop = jaNames.stripAsrHallucinationLoops('あ〜玲奈玲奈玲奈玲奈');
        assert.ok(loop.changed);
        assert.ok(!loop.text.includes('玲奈'), loop.text);

        const keepHonorific = jaNames.stripAsrHallucinationLoops(
            '美咲さんとは上手く行っているみたいですね',
        );
        assert.ok(keepHonorific.text.includes('美咲さん'));

        // Single vocative cues stay (MFYD-185 理沙); only ≥2 loops strip
        const single = jaNames.stripAsrHallucinationLoops('理沙');
        assert.strictEqual(single.changed, false);
        assert.strictEqual(single.text, '理沙');
        const singleEllipsis = jaNames.stripAsrHallucinationLoops('玲奈…');
        assert.strictEqual(singleEllipsis.text, '玲奈…');
        const double = jaNames.stripAsrHallucinationLoops('理沙理沙');
        assert.ok(double.changed);
        assert.ok(!double.text.includes('理沙'), double.text);

        assert.ok(!jaNames.sourceJustifiesZhName('玲奈', 'あ〜玲奈玲奈玲奈玲奈'));
        assert.ok(!jaNames.sourceJustifiesZhName('玲奈', '嬉玲奈玲奈玲奈玲奈'));
        assert.ok(!jaNames.sourceJustifiesZhName('玲奈', '玲奈'));
        assert.ok(!jaNames.sourceJustifiesZhName('玲奈', '玲奈…'));
        assert.ok(jaNames.sourceJustifiesZhName('美咲', '美咲さんとは上手く行っているみたいですね'));

        const mid = sanitize.sanitizeMtCueText('好厉害玲奈…玲奈', '凄い玲奈玲奈玲奈玲奈');
        assert.ok(!mid.text.includes('玲奈'), mid.text);

        const unjust = sanitize.sanitizeMtCueText('嬉玲奈…玲奈', 'れば割れば割れこれはまずい');
        assert.ok(!unjust.text.includes('玲奈'), unjust.text);

        // Sole vocative may return via blank_adult_recover (MFYD-185); still not justified as cast evidence
        const nameOnly = sanitize.sanitizeMtCueText('玲奈…', '玲奈…');
        assert.ok(
            nameOnly.text === '' || /^玲奈[…⋅・.。]*$/.test(nameOnly.text.trim()),
            nameOnly.text,
        );

        const danceLoop = sanitize.sanitizeMtCueText('谁才是舞…舞', 'どっちのが');
        assert.ok(!danceLoop.text.includes('舞'), danceLoop.text);
    });

    it('keeps single JA name cue through noise removal (MFYD-185)', () => {
        const fluency = require('../src/js/subtitle-fluency-core');
        const removed = fluency.removeNoiseFromCues(
            [
                { startMs: 4614432, endMs: 4615200, text: '理沙' },
                { startMs: 4616000, endMs: 4619000, text: 'こんにちは' },
            ],
            {
                removeEmpty: true,
                removeFragments: true,
                removeSoundEffects: true,
                removeSymbolOnly: true,
                removeHallucinations: true,
                stripAsrNameLoops: true,
            },
        );
        assert.ok(removed.cues.some((c) => c.text === '理沙'), JSON.stringify(removed));
        assert.ok(removed.cues.some((c) => c.text === 'こんにちは'));
    });
});
