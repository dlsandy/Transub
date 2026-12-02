const assert = require('assert');
const sanitize = require('../src/js/mt-sanitize-core');
const opaque = require('../src/js/mt-opaque-strings');
const { FIX, T, d: dOpaque } = opaque;
const RX = {
    shotOrAbout: () => new RegExp([T.cameZh, T.aboutToCumZh, T.goCumShortZh].filter(Boolean).map(esc).join('|')),
    aboutCum: () => new RegExp(esc(T.aboutToCumZh)),
    aboutGo: () => new RegExp(esc(T.aboutToGoZh)),
    came: () => new RegExp(esc(T.cameZh)),
    meatRod: () => new RegExp(esc(T.meatRodZh)),
    penis: () => new RegExp(esc(T.penisZh)),
    smallHole: () => new RegExp(esc(T.smallHoleZh)),
    nipple: () => new RegExp(esc(T.nippleZh)),
};
function esc(s) { return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

describe('mt-sanitize-core', () => {
    it('strips leading/trailing Chinese and English commas', () => {
        const lead = sanitize.stripEdgeCommas('，真的好好吃');
        assert.ok(lead.changed);
        assert.strictEqual(lead.text, '真的好好吃');

        const trail = sanitize.stripEdgeCommas('蓝，');
        assert.ok(trail.changed);
        assert.strictEqual(trail.text, '蓝');

        const en = sanitize.stripEdgeCommas(',really good,');
        assert.ok(en.changed);
        assert.strictEqual(en.text, 'really good');

        const mid = sanitize.stripEdgeCommas('真的太好吃了，让我有点');
        assert.ok(!mid.changed);
        assert.strictEqual(mid.text, '真的太好吃了，让我有点');

        const keepDun = sanitize.stripEdgeCommas('啊、嗯');
        assert.ok(!keepDun.changed);

        const viaSanitize = sanitize.sanitizeMtCueText('，真的好好吃', '本当においしい');
        assert.strictEqual(viaSanitize.text, '真的好好吃');
        assert.ok(viaSanitize.flags.includes('edge_comma'));

        const viaTrail = sanitize.sanitizeMtCueText('蓝，', 'あい');
        assert.strictEqual(viaTrail.text, '蓝');
        assert.ok(viaTrail.flags.includes('edge_comma'));
    });

    it('softens stiff 是关于… into spoken 就是/是说', () => {
        const a = sanitize.sanitizeMtCueText('是关于那件事对吧？', '例の件だよね?');
        assert.ok(/就是那件事/.test(a.text), a.text);
        assert.ok(!/是关于/.test(a.text), a.text);

        const b = sanitize.sanitizeMtCueText('是关于洗澡偏好的意思吧', 'お風呂の好みなの');
        assert.ok(/是说洗澡偏好吧/.test(b.text), b.text);
    });

    it('remaps Hy-MT2 意思决定 → 决策 for 意思決定', () => {
        const r = sanitize.sanitizeMtCueText('意思决定费用已经', '意思決定料金は既に');
        assert.ok(/决策/.test(r.text), r.text);
        assert.ok(!/意思决定/.test(r.text), r.text);
    });

    it('keeps pants-undress apology ZH (パンツ+ごめん must not blank)', () => {
        const r = sanitize.sanitizeMtCueText(
            '啊 对不起 把内裤给脱了',
            'はぁ ごごめんパンツを脱がしちゃった',
            { contentProfile: 'av_soft' },
        );
        assert.ok(/内裤|脱/.test(r.text), r.text);
        assert.ok(!/^(?:\.\.\.|……|…)$/.test(r.text.trim()), r.text);
    });

    it('strips Gloss / __GLOSS placeholders', () => {
        const a = sanitize.stripMtArtifacts('Gloss2266__店。');
        assert.ok(a.changed);
        assert.strictEqual(a.text, '店。');

        const b = sanitize.stripMtArtifacts('请看 __GLOSS12__ 这边');
        assert.ok(b.changed);
        assert.ok(!b.text.includes('GLOSS'));
        assert.ok(b.text.includes('请看'));
        assert.ok(b.text.includes('这边'));

        const c = sanitize.stripMtArtifacts('也不可小觑__香水的代号__啊');
        assert.ok(c.changed);
        assert.strictEqual(c.text, '也不可小觑香水纯啊');

        const d = sanitize.stripMtArtifacts('我没有告诉任何人__GLOS2643__的');
        assert.ok(d.changed);
        assert.ok(!/__/.test(d.text));
        assert.ok(d.text.includes('我没有告诉任何人'));

        const e = sanitize.stripMtArtifacts('今天和香水的代号去哪儿？');
        assert.ok(e.changed);
        assert.ok(e.text.includes('香水纯'));
        assert.ok(!e.text.includes('代号'));

        const f = sanitize.stripMtArtifacts('GLOS2658克……GLOS2658克');
        assert.ok(f.changed);
        assert.ok(!/GLOS/i.test(f.text));
        assert.ok(f.glossHit);

        const g = sanitize.stripMtArtifacts('家务和日常GLOSSES2152这些我尽量做了');
        assert.ok(g.changed);
        assert.ok(!/GLOS/i.test(g.text), g.text);
        assert.ok(g.text.includes('日常') && g.text.includes('这些'), g.text);

        const hash = sanitize.stripMtArtifacts(dOpaque('5pG4XyNHMjY0M1/lkozmkbjlsI/nqbRfI0cyNjQzX+mDveWlveiIkuacjQ=='));
        assert.ok(hash.changed);
        assert.ok(!/_#G/.test(hash.text), hash.text);
        assert.ok(hash.text.includes(dOpaque('5bCP56m0')), hash.text);

        const split = sanitize.stripMtArtifacts('啊 太好了 那_ 么记得去医院哦');
        assert.ok(split.changed);
        assert.ok(split.text.includes('那么'), split.text);
        assert.ok(!/_/.test(split.text), split.text);

        const hashMid = sanitize.stripMtArtifacts('真的没有那_#_种事哦');
        assert.ok(hashMid.changed);
        assert.ok(hashMid.text.includes('那种'), hashMid.text);
        assert.ok(!/_/.test(hashMid.text), hashMid.text);
    });

    it('collapses honorific echoes and kinship 母小姐', () => {
        const a = sanitize.collapseHonorificEchoes('真琴小姐…小姐早到倾向');
        assert.strictEqual(a.text, '真琴小姐早到倾向');
        const b = sanitize.collapseHonorificEchoes('内村小姐…小姐…小姐');
        assert.strictEqual(b.text, '内村小姐');
        const adj = sanitize.collapseHonorificEchoes('美羽小姐小姐多吃点哦');
        assert.strictEqual(adj.text, '美羽小姐多吃点哦');
        const c = sanitize.fixKinshipHonorificMistranslations('母小姐', 'お母さん。');
        assert.strictEqual(c.text, '妈妈');
        const wife = sanitize.fixKinshipHonorificMistranslations(
            '部长和奥小姐关系不错吗？',
            '部長は奥さんと仲はいいんですか?',
        );
        assert.ok(wife.text.includes('太太'), wife.text);
        assert.ok(!wife.text.includes('奥小姐'), wife.text);
        const wifeDup = sanitize.sanitizeMtCueText(
            '你最好快点回去找奥小姐回去找奥小姐',
            '早く奥さんとお子さんのもとに戻った方がいいですよ',
            { contentProfile: 'av_soft' },
        );
        assert.ok(wifeDup.text.includes('太太'), wifeDup.text);
        assert.ok(!wifeDup.text.includes('奥小姐'), wifeDup.text);
        assert.ok(!/太太太太|找太太回去找太太/.test(wifeDup.text), wifeDup.text);
        const wifeSorry = sanitize.fixKinshipHonorificMistranslations(
            '对不起',
            'すいません奥さん',
        );
        assert.ok(wifeSorry.text.includes('太太'), wifeSorry.text);
        const wifeSorry2 = sanitize.sanitizeMtCueText('不好意思', 'すいません奥さん');
        assert.ok(wifeSorry2.text.includes('太太'), wifeSorry2.text);
        const neeName = sanitize.sanitizeMtCueText('呐呐', 'ねえねえ 翔平');
        assert.ok(neeName.text.includes('翔平'), neeName.text);
        assert.match(neeName.text, /呐/);
        const husband = sanitize.fixKinshipHonorificMistranslations(
            '我要感谢旦那小姐',
            '旦那さんには感謝しかないですよ',
        );
        assert.ok(husband.text.includes('老公'), husband.text);
        assert.ok(!husband.text.includes('旦那小姐'), husband.text);
        // Spouse kinship gender from source (opaque fixture)
        const wifeAsDanna = sanitize.fixKinshipHonorificMistranslations(
            FIX.wifeBadZh,
            FIX.wifeJa,
        );
        assert.ok(wifeAsDanna.text.includes('太太'), wifeAsDanna.text);
        assert.ok(!wifeAsDanna.text.includes('老公'), wifeAsDanna.text);
        const meta = sanitize.correctZhDomainMistranslations(
            '和别的男人一起睡省略了怎么样？',
            '…他の男と、寝てくれないか?',
        );
        assert.ok(!meta.text.includes('省略'), meta.text);
        assert.ok(meta.text.includes('男人'), meta.text);
        const okaeri2 = sanitize.correctZhDomainMistranslations('啊，', 'あ、お帰り。');
        assert.ok(okaeri2.text.includes('欢迎回来'), okaeri2.text);
        const makun = sanitize.correctZhDomainMistranslations('…', 'まーくん');
        assert.strictEqual(makun.text, '阿马');
        // Soft-AV nickname must not ship as kinship 孙子/孙女
        const sunzi = sanitize.fixKinshipHonorificMistranslations(
            '孙子的味道…',
            '甘子ちゃんの匂い…',
        );
        assert.ok(sunzi.text.includes('甘子'), sunzi.text);
        assert.ok(!sunzi.text.includes('孙子'), sunzi.text);
        const sunziMako = sanitize.fixKinshipHonorificMistranslations(
            '呐…孙子酱…',
            'ねえ…孫子ちゃん…',
        );
        assert.ok(/小孙|孙/.test(sunziMako.text), sunziMako.text);
        assert.ok(!sunziMako.text.includes('孙子'), sunziMako.text);
        const makoBlank = sanitize.correctZhDomainMistranslations('…', 'まこちゃん');
        assert.strictEqual(makoBlank.text, '真子酱');
        const makoLeak = sanitize.polishSoftDialogueArtifactsZh('喂，まこちゃん…', 'ねえ、まこちゃん…');
        assert.ok(makoLeak.text.includes('真子'), makoLeak.text);
        assert.ok(!/[ぁ-んァ-ン]/.test(makoLeak.text), makoLeak.text);
        const kimochiUnder = sanitize.polishTruncatedReactiveZh(
            '好舒服',
            'モコちゃんの生足気持ちいい…',
        );
        assert.ok(kimochiUnder.text.includes('真子'), kimochiUnder.text);
        assert.ok(kimochiUnder.text.includes('好舒服'), kimochiUnder.text);
        const meccha = sanitize.polishTruncatedReactiveZh('好舒服', 'めっちゃ気持ちいい…');
        assert.ok(/超级舒服/.test(meccha.text), meccha.text);
        const mecchaSan = sanitize.sanitizeMtCueText('好舒服', 'めっちゃ気持ちいい…', {
            contentProfile: 'av_soft',
        });
        assert.ok(/超级舒服/.test(mecchaSan.text), mecchaSan.text);
        assert.ok(!/^好舒服/.test(mecchaSan.text), mecchaSan.text);
        const yabaiFeel = sanitize.polishTruncatedReactiveZh(
            '好舒服…',
            'ああ…やばいやばいやばい気持ち…',
        );
        assert.ok(/好舒服/.test(yabaiFeel.text) && /糟了/.test(yabaiFeel.text), yabaiFeel.text);
        const causative = sanitize.polishTruncatedReactiveZh(
            '好舒服',
            'もっと気持ちよくしてあげる',
        );
        assert.ok(/让你舒服|更舒服/.test(causative.text), causative.text);
        const siteFeel = sanitize.polishTruncatedReactiveZh(
            '好舒服',
            'あん…そこだめ、気持ちいい…',
        );
        assert.ok(/那里好舒服/.test(siteFeel.text), siteFeel.text);
        const handFeel = sanitize.polishTruncatedReactiveZh(
            '好舒服',
            'はぁ…んっ…右の手で気持ちいいです…',
        );
        assert.ok(/右手好舒服/.test(handFeel.text), handFeel.text);
        const sonnani = sanitize.polishTruncatedReactiveZh('好舒服', 'そんなに気持ちいいんだ…');
        assert.ok(/这么舒服|好舒服啊/.test(sonnani.text), sonnani.text);
        const oppai = sanitize.polishTruncatedReactiveZh('好舒服', 'おっぱい気持ちいい');
        assert.ok(/胸部/.test(oppai.text) && /好舒服/.test(oppai.text), oppai.text);
        const maho = sanitize.polishTruncatedReactiveZh('好舒服', '真帆、めっちゃ気持ちいい…');
        assert.ok(/真帆/.test(maho.text) && /好舒服/.test(maho.text), maho.text);
        const ne = sanitize.polishTruncatedReactiveZh('好舒服', '気持ちいいね…んんっ');
        assert.ok(/好舒服呢/.test(ne.text), ne.text);
        const don = sanitize.polishTruncatedReactiveZh('好舒服…', 'はぁはぁ…どんな気持ち?');
        assert.ok(/什么感觉/.test(don.text), don.text);
        const oshi = sanitize.polishTruncatedReactiveZh('しつけ', 'おしつけです。');
        assert.ok(/硬塞|强迫/.test(oshi.text) && !/[ぁ-ん]/.test(oshi.text), oshi.text);
        const kimochiMood = sanitize.sanitizeMtCueText('心情…嗯嗯', 'きもち…んんっ');
        assert.ok(/好舒服/.test(kimochiMood.text), kimochiMood.text);
        assert.ok(!/心情/.test(kimochiMood.text), kimochiMood.text);
        // Emotional 気持ち (not 気持ちいい) must not become 好舒服 (IPZZ-949 / ATID-704 shelf)
        const emoGlad = sanitize.sanitizeMtCueText(
            '你说喜欢我的好舒服我很开心，但是',
            '好きって言ってくれる気持ちは嬉しいけど',
        );
        assert.ok(!/好舒服/.test(emoGlad.text), emoGlad.text);
        assert.ok(/心情|开心/.test(emoGlad.text), emoGlad.text);
        const emoFirst = sanitize.sanitizeMtCueText(
            '不，我也是第一次产生这种好舒服',
            'いや私もこんな気持ちになったのは初めてで',
        );
        assert.ok(!/好舒服/.test(emoFirst.text), emoFirst.text);
        assert.ok(/心情/.test(emoFirst.text), emoFirst.text);
        const leakFaithful = sanitize.stripPromptLeak('。须忠实还原语意，…亲亲…');
        assert.ok(leakFaithful.changed);
        assert.ok(!/须忠实还原语意/.test(leakFaithful.text), leakFaithful.text);
        // JUR-852-style: quantize/MT drops feel-good stem →「吗…？」/「这，吗？」
        const kimochiDrop = sanitize.sanitizeMtCueText('吗…？', '気持ちいい…?', {
            contentProfile: 'av_soft',
        });
        assert.ok(/舒服/.test(kimochiDrop.text), kimochiDrop.text);
        assert.ok(!/^吗/.test(kimochiDrop.text), kimochiDrop.text);
        const kimochiDrop2 = sanitize.sanitizeMtCueText('这，吗？', 'これ、気持ちいいですか?', {
            contentProfile: 'av_soft',
        });
        assert.ok(/舒服/.test(kimochiDrop2.text), kimochiDrop2.text);
        const shuchang = sanitize.sanitizeMtCueText('好舒服舒畅…？', '気持ちいい…?', {
            contentProfile: 'av_soft',
        });
        assert.ok(/好舒服/.test(shuchang.text), shuchang.text);
        assert.ok(!/舒畅/.test(shuchang.text), shuchang.text);
        const wrapQuote = sanitize.sanitizeMtCueText('“不可以哦，客人…”', 'ダメですよ、お客様…', {
            contentProfile: 'av_soft',
        });
        assert.ok(!wrapQuote.text.includes('\u201c') && !wrapQuote.text.includes('\u201d'), wrapQuote.text);
        // JA とか/など hedge → drop ZH「之类的／什么的」(ラーメンとか → 去吃拉面吧)
        const ramenHedge = sanitize.sanitizeMtCueText('我们去吃拉面之类的吧', 'ラーメンとか食べよう', {
            contentProfile: 'av_soft',
        });
        assert.ok(/拉面/.test(ramenHedge.text) && !/之类|什么的/.test(ramenHedge.text), ramenHedge.text);
        assert.ok(/吧/.test(ramenHedge.text), ramenHedge.text);
        const naniHedge = sanitize.sanitizeMtCueText('我们去吃拉面什么的吧', 'ラーメンとか食べようか', {
            contentProfile: 'av_soft',
        });
        assert.ok(/拉面/.test(naniHedge.text) && !/什么的|之类/.test(naniHedge.text), naniHedge.text);
        // Keep occupation / interrogative「干什么的／做什么的」
        const job = sanitize.sanitizeMtCueText('你是干什么的', '何の仕事してるの', {
            contentProfile: 'av_soft',
        });
        assert.ok(/干什么的/.test(job.text), job.text);
        assert.ok(/不可以/.test(wrapQuote.text), wrapQuote.text);
        const braceStub = sanitize.sanitizeMtCueText('{', 'で、よく来れたね', {
            contentProfile: 'av_soft',
        });
        assert.ok(braceStub.text !== '{', braceStub.text);
        const sonomama = sanitize.sanitizeMtCueText('…', 'そのまま', {
            contentProfile: 'av_soft',
        });
        assert.ok(/就这样/.test(sonomama.text), sonomama.text);
        const d = sanitize.sanitizeMtCueText('さつし先生…先生感觉舒服吗？', 'さつしくんは気持ちいいですか?');
        assert.ok(!d.text.includes('先生…先生'));
        // JA stem+honorific debris is stripped; keep the Chinese clause
        assert.ok(d.text.includes('感觉舒服'), d.text);
        assert.ok(!/[ぁ-ん]/.test(d.text), d.text);
    });

    it('strips 到的X / residual JA / 奥小姐 for お兄', () => {
        const a = sanitize.stripSpuriousNamePrefixes('称呼我到的美羽小姐', '美羽さん');
        assert.ok(!a.text.includes('到的'), a.text);
        assert.ok(a.text.includes('美羽'), a.text);

        // Must NOT eat lexical「不到的 / 到的」noun phrases (MKMP-768 办不事 wreckage)
        assert.strictEqual(
            sanitize.stripSpuriousNamePrefixes('坚信只要努力就没有办不到的事', 'やればなんでもできる').text,
            '坚信只要努力就没有办不到的事',
        );
        assert.strictEqual(
            sanitize.stripSpuriousNamePrefixes('看到的人', '見ている人').text,
            '看到的人',
        );
        assert.strictEqual(
            sanitize.stripSpuriousNamePrefixes('想不到的事', '思いもよらないこと').text,
            '想不到的事',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '坚信只要努力就没有办不到的事',
                '坊っちゃんはやればなんでもできると信じております',
            ).text,
            '坚信只要努力就没有办不到的事',
        );
        assert.strictEqual(
            sanitize.repairDaoDePossessiveCorruption('我坚信只要想做就没有办不事').text,
            '我坚信只要想做就没有办不到的事',
        );

        // さん is gender-neutral → do not keep 小姐
        const san = sanitize.normalizeZhHonorificFromJaSan('美羽小姐多吃点哦', '美羽さんたくさん食べなさいね。');
        assert.strictEqual(san.text, '美羽多吃点哦');
        const keptLady = sanitize.normalizeZhHonorificFromJaSan('大小姐请用茶', 'お嬢様お茶をどうぞ');
        assert.ok(keptLady.text.includes('小姐') || keptLady.text.includes('大小姐'), keptLady.text);

        const b = sanitize.sanitizeMtCueText(
            '亲爱的奥小姐你来吧',
            'お兄さんどうぞ',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!b.text.includes('奥小姐'), b.text);
        assert.ok(b.text.includes('哥哥') || !/奥/.test(b.text), b.text);

        const c = sanitize.stripResidualJaInZh(
            '你这个当儿子的老婆さあゆう小姐竟然做出这种事',
            '息子の嫁にこんなことして',
        );
        assert.ok(!/[ぁ-ん]/.test(c.text), c.text);
        assert.ok(c.text.includes('老婆'), c.text);
        assert.ok(c.text.includes('这种事'), c.text);
        assert.ok(!/老婆小姐/.test(c.text), c.text);

        const d = sanitize.stripResidualJaInZh('信じたく小姐多吃点哦', '信じたくさん食べなさいね。');
        assert.ok(!d.text.includes('信小姐'), d.text);
        assert.ok(d.text.includes('多吃点') || d.text === '', d.text);

        const e = sanitize.stripResidualJaInZh('真厉害，ゆう先生', 'すごいよユーサン');
        assert.ok(!/[ぁ-ん]/.test(e.text), e.text);
        assert.ok(!/(?:小姐|先生)$/.test(e.text.trim()), e.text);
    });

    it('strips trailing glued おはよう from JA ASR', () => {
        const a = sanitize.correctJaAsrDomainMishears('それなのにあっおはようございます');
        assert.ok(a.changed);
        assert.ok(!a.text.includes('おはよう'));
        assert.ok(a.text.includes('それなのに'));
        const keep = sanitize.correctJaAsrDomainMishears('おはようございます。');
        assert.ok(!keep.changed || keep.text.includes('おはよう'));
        const opening = sanitize.correctJaAsrDomainMishears('どうも、おはようございます。');
        assert.ok(opening.text.includes('おはよう'), opening.text);
        assert.ok(!opening.hits.includes('trailing_ohayo'), opening.hits);
        const enchi = sanitize.correctJaAsrDomainMishears('えんちの');
        assert.strictEqual(enchi.text, 'センチの');
    });

    it('remaps reusable JA ASR nickname / Zoom / apparel mishears', () => {
        const inkya = sanitize.correctJaAsrDomainMishears('りんきゃくンかぁ、陰気くんさ');
        assert.ok(inkya.changed, inkya);
        assert.ok(/陰キャ/.test(inkya.text), inkya.text);
        assert.ok(!/りんきゃ|陰気くん/.test(inkya.text), inkya.text);

        const zoom = sanitize.correctJaAsrDomainMishears('アヴェルの打ち合わせでズブーを繋いでました');
        assert.ok(zoom.changed, zoom);
        assert.ok(/アパレル/.test(zoom.text) && /Zoom/.test(zoom.text), zoom.text);

        const av = sanitize.correctJaAsrDomainMishears('日本のエブに参加したい');
        assert.ok(av.changed, av);
        assert.ok(/日本のAV/.test(av.text), av.text);

        const grip = sanitize.correctJaAsrDomainMishears('あたしが立ってる時に右ったら');
        assert.ok(grip.changed, grip);
        assert.ok(/握ったら/.test(grip.text), grip.text);
    });

    it('remaps soft-AV ASR 剣丞/剣士 → 健二 and ZH 剑丞/剑士 → 健二', () => {
        const ja = sanitize.correctJaAsrDomainMishears('ねえ剣丞くん、剣士さんも');
        assert.ok(ja.changed, ja);
        assert.ok(ja.text.includes('健二くん'), ja.text);
        assert.ok(ja.text.includes('健二さん'), ja.text);
        assert.ok(!/剣丞|剣士/.test(ja.text), ja.text);

        const zh = sanitize.sanitizeMtCueText(
            '剑丞君，我也想要像剑士一样的男朋友',
            'ねえ剣丞くん',
            { contentProfile: 'av_soft' },
        );
        assert.ok(zh.flags.includes('kenzo_name') || zh.flags.includes('ja_asr_domain'), zh.flags);
        assert.ok(zh.text.includes('健二君'), zh.text);
        assert.ok(zh.text.includes('健二'), zh.text);
        assert.ok(!/剑丞|剑士|剣丞|剣士/.test(zh.text), zh.text);

        // Non soft-AV: do not rewrite literary 剑士
        const lit = sanitize.remapSoftAvKenzoNameHallucinationZh('他想成为剑士', {});
        assert.ok(!lit.changed, lit);
        assert.strictEqual(lit.text, '他想成为剑士');
    });

    it('remaps neighbor mail ASR 指ゆき and leave-home pair; locks 爱实 / 手指', () => {
        const mail = sanitize.correctJaAsrDomainMishears('後で指ゆき言っとくわ。');
        assert.ok(mail.changed, mail);
        assert.ok(mail.text.includes('郵便'), mail.text);
        assert.ok(!mail.text.includes('指ゆき'), mail.text);

        const leave = sanitize.correctJaAsrDomainMishearsInCues([
            { startMs: 0, endMs: 800, text: '出てきまーす' },
            { startMs: 900, endMs: 1600, text: 'らっしゃい' },
        ]);
        assert.ok(leave.changed >= 1, leave);
        assert.ok(/行って/.test(leave.cues[0].text), leave.cues[0].text);
        assert.ok(/いってらっしゃい/.test(leave.cues[1].text), leave.cues[1].text);

        const aimi = sanitize.correctZhDomainMistranslations('看看吧，爱弥小姐', '愛実さん、見て');
        assert.ok(aimi.changed);
        assert.ok(aimi.text.includes('爱实'), aimi.text);
        assert.ok(!aimi.text.includes('爱弥'), aimi.text);

        const finger = sanitize.correctZhDomainMistranslations(
            '待会儿把手指的事跟他说',
            '後で郵便の事言っとくわ',
        );
        assert.ok(finger.changed);
        assert.ok(finger.text.includes('邮件'), finger.text);

        const intro = sanitize.correctZhDomainMistranslations(
            '住在隔壁的爱实',
            'お隣の愛実と申します',
        );
        assert.ok(intro.changed);
        assert.ok(/我是隔壁的/.test(intro.text), intro.text);

        // Culinary soft-AV (reusable across titles): spice / liver / konjac slips
        const karami = sanitize.correctZhDomainMistranslations(
            '我喜欢纠缠',
            'からみが好きです',
        );
        assert.ok(karami.changed);
        assert.ok(/偏辣/.test(karami.text), karami.text);
        assert.ok(!/纠缠/.test(karami.text), karami.text);
        const lever = sanitize.correctZhDomainMistranslations(
            '我叫杠杆',
            '私はレバーというけど',
        );
        assert.ok(lever.changed);
        assert.ok(/肝脏/.test(lever.text), lever.text);
        const konnyaku = sanitize.correctZhDomainMistranslations(
            '名物是昆布药',
            '名物のじゃこんにゃく',
        );
        assert.ok(konnyaku.changed);
        assert.ok(/魔芋/.test(konnyaku.text), konnyaku.text);

        // Culinary / soft-AV slips (IPZZ-996 samples; reusable JA anchors)
        const softCheese = sanitize.correctZhDomainMistranslations(
            '还是买超市里卖的软件比较好吧',
            'やっぱスーパーのソフト買った方がいい',
        );
        assert.ok(softCheese.changed);
        assert.ok(/软奶酪/.test(softCheese.text), softCheese.text);
        assert.ok(!/软件/.test(softCheese.text), softCheese.text);
        const spread = sanitize.correctZhDomainMistranslations(
            '这个我超想广泛传播的啦',
            'めっちゃ広べたいもんこれ。',
        );
        assert.ok(spread.changed);
        assert.ok(/涂开/.test(spread.text), spread.text);
        assert.ok(!/广泛传播/.test(spread.text), spread.text);
        const katai = sanitize.correctZhDomainMistranslations(
            '我们很固执呢',
            'わたしちは固いね',
        );
        assert.ok(katai.changed);
        assert.ok(/好硬/.test(katai.text), katai.text);
        assert.ok(!/固执/.test(katai.text), katai.text);
        const attack = sanitize.correctZhDomainMistranslations(
            '也可以攻略吗？',
            '攻めていいですか?',
        );
        assert.ok(attack.changed);
        assert.ok(/弄/.test(attack.text), attack.text);
        assert.ok(!/攻略/.test(attack.text), attack.text);
        const sumasu = sanitize.correctZhDomainMistranslations(
            '苏塾，可以麻烦您吗？',
            'すいませんしない?',
        );
        assert.ok(sumasu.changed);
        assert.ok(/不好意思/.test(sumasu.text), sumasu.text);
        assert.ok(!/苏塾/.test(sumasu.text), sumasu.text);
    });

    it('IPZZ-996 samples: soft-cheese/spread/katai/zou-san/nipple-tian', () => {
        const opaque = require('../src/js/mt-opaque-strings');
        const FIX = opaque.FIX;
        const lex = require('../src/js/mt-sanitize-lexicon');
        assert.ok(lex.jaHasRodCue(FIX.elephantAttackJa), 'ゾウさん must count as rod cue');

        const elephant = sanitize.correctZhDomainMistranslations(
            FIX.elephantAttackBadZh,
            FIX.elephantAttackJa,
        );
        assert.ok(elephant.changed);
        assert.ok(elephant.text.includes(FIX.elephantAttackOkNeedle), elephant.text);
        assert.ok(!elephant.text.includes(opaque.T.elephantZh), elephant.text);

        // After ASR ゾウさん→おちんちん, ZH may still say 大象 against rod JA
        const asrJa = sanitize.correctJaAsrDomainMishears(FIX.elephantAttackJa);
        assert.ok(asrJa.changed);
        assert.ok(asrJa.text.includes(opaque.T.ochinchinJa), asrJa.text);
        const elephantAfterAsr = sanitize.sanitizeMtCueText(
            FIX.elephantAttackBadZh,
            asrJa.text,
            { contentProfile: 'av_soft' },
        );
        assert.ok(elephantAfterAsr.text.includes(FIX.elephantAttackOkNeedle), elephantAfterAsr.text);
        assert.ok(!elephantAfterAsr.text.includes(opaque.T.elephantZh), elephantAfterAsr.text);

        const nip = sanitize.correctZhDomainMistranslations(
            FIX.nippleTianBadZh,
            FIX.nippleTianJa,
        );
        assert.ok(nip.changed);
        assert.ok(nip.text.includes(opaque.T.nippleZh), nip.text);
        assert.ok(!nip.text.includes(opaque.T.nippleTianZh), nip.text);

        const asrPairs = require('../shared/ja-asr-domain-fixes.json');
        const hirobe = asrPairs.find((p) => p.from === '広べたい');
        assert.ok(hirobe && hirobe.to === '広げたい');
        const sumasu = asrPairs.find((p) => p.from === 'スー塾すーましない');
        assert.ok(sumasu && sumasu.to === 'すいませんしない');
        const adult = opaque.getAsrAdultDomainPairs();
        assert.ok(adult.some((p) => p.from === opaque.T.zouSanJa && p.to === opaque.T.ochinchinJa));

        // Soft-AV hiragana body line must not be Whisper-mash / prune-deleted
        // (IPZZ-996: original kept cue, transcribe lost it via asr_garbage).
        assert.strictEqual(lex.isAsrGarbageJa(FIX.softOppaiYarakuteJa), false);
        assert.strictEqual(lex.looksLikeUnusableAsrJa(FIX.softOppaiYarakuteJa), false);
        assert.ok(lex.isAdultJaAnchor(FIX.softOppaiYarakuteJa));
        const softAsr = sanitize.correctJaAsrDomainMishears(FIX.softOppaiYarakuteJa);
        assert.ok(softAsr.changed);
        assert.strictEqual(softAsr.text, FIX.softOppaiYawarakuteJa);
        const pruned = sanitize.pruneAsrDebrisCuePairs(
            [{ index: 0, text: '…', startMs: 0, endMs: 3700 }],
            [{ index: 0, text: FIX.softOppaiYarakuteJa, startMs: 0, endMs: 3700 }],
            { dropTranslatedMoanFiller: true, renumberIndexes: true },
        );
        assert.strictEqual(pruned.dropped, 0, 'must keep soft-AV body dialogue');
        assert.strictEqual(pruned.sourceCues.length, 1);
        assert.strictEqual(pruned.sourceCues[0].text, FIX.softOppaiYarakuteJa);
    });

    it('keeps interview どうも+おはよう as 早上好, not 谢谢', () => {
        const av = { contentProfile: 'av_soft' };
        const src = 'どうも、おはようございます。';
        const greetThanks = String(sanitize.sanitizeMtCueText('谢谢', src, av).text).replace(/[。．.]+$/g, '');
        const greetBlank = String(sanitize.sanitizeMtCueText('…', src, av).text).replace(/[。．.]+$/g, '');
        assert.strictEqual(greetThanks, '早上好');
        assert.strictEqual(greetBlank, '早上好');
        assert.ok(sanitize.looksLikeStockGlossMisattach('谢谢', src));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('早上好', src));
        const intro = sanitize.sanitizeMtCueText('…', '明日葉ミツハです', av);
        assert.ok(intro.text.includes('我是明日葉'), intro.text);
        assert.ok(sanitize.zhHasInventedMeasureNumber('我有150公分的身材', 'センチです'));
        assert.ok(!sanitize.zhHasInventedMeasureNumber('身高175公分', '身長が175cm'));
        const invented = sanitize.correctZhDomainMistranslations('我有150公分。', 'センチです', av);
        assert.ok(invented.changed);
        assert.ok(!/150/.test(invented.text), invented.text);
    });

    it('strips trailing orphan name tokens not in source', () => {
        const a = sanitize.stripTrailingOrphanName('我明白了，那就麻烦您了。 真理', 'かしこまりました');
        assert.ok(a.changed);
        assert.strictEqual(a.text, '我明白了，那就麻烦您了。');

        const b = sanitize.stripTrailingOrphanName('谢谢。', 'ありがとう');
        assert.ok(!b.changed);

        const kept = sanitize.stripTrailingOrphanName('好的 好的', 'はい');
        assert.ok(!kept.changed, 'common ending 好的 should stay');

        // Mid-clause predicates after comma must not be treated as cast tags
        const pred = sanitize.stripTrailingOrphanName('好的，明白了', 'はい、わかりました');
        assert.ok(!pred.changed, `predicate 明白了 must stay, got ${JSON.stringify(pred.text)}`);
        const pred2 = sanitize.stripTrailingOrphanName('嗯，知道了', 'うん、わかった');
        assert.ok(!pred2.changed, `predicate 知道了 must stay, got ${JSON.stringify(pred2.text)}`);
    });

    it('strips unjustified sole/leading cast-name tags and remaps short JA', () => {
        const opts = { contentProfile: 'av_soft', sakuraNsfwPrompt: true };
        const greet = sanitize.sanitizeMtCueText('優翔', 'おはようございます', opts);
        assert.strictEqual(greet.text, '早上好');

        const lead = sanitize.sanitizeMtCueText('優翔 你换好衣服了吗？', 'ほら優人ほらちゃんと着替えた?', opts);
        assert.ok(!lead.text.includes('優翔'), lead.text);
        assert.ok(lead.text.includes('换好衣服'), lead.text);

        const suggoi = sanitize.sanitizeMtCueText('第一次…好开心', 'すっごいですね はぁ', opts);
        assert.strictEqual(suggoi.text, '好厉害啊');

        const nanji = sanitize.sanitizeMtCueText('今何时?', '今何時?', opts);
        assert.strictEqual(nanji.text, '现在几点了？');

        assert.ok(sanitize.isBlankOrPunctTranslation('優翔', 'おはようございます'));
    });

    it('repairs 嗯嗯 placeholders that ate JA cast names / X先生', () => {
        const opts = { contentProfile: 'av_soft', sakuraNsfwPrompt: true };
        const yuto = sanitize.sanitizeMtCueText(
            '喂 嗯嗯 你好好换衣服了吗？ 嗯~~',
            'ほら優人ほらちゃんと着替えた? んー',
            opts,
        );
        assert.ok(/優人|优人/.test(yuto.text), yuto.text);
        assert.ok(!/喂\s*嗯嗯/.test(yuto.text), yuto.text);

        const like = sanitize.sanitizeMtCueText(
            '啊 就像嗯嗯那样 放在门口就好',
            'あ 優人のようにね 玄関に置いてある',
            opts,
        );
        assert.ok(/就像(?:優人|优人)那样/.test(like.text), like.text);

        const sensei = sanitize.sanitizeMtCueText(
            '呐 最近啊 若嗯嗯好像有点精神呢…老师',
            'ねえ最近さぁ若先生ちょっと元気だよね',
            opts,
        );
        assert.ok(/若老师/.test(sensei.text), sensei.text);
        assert.ok(!/若嗯嗯/.test(sensei.text), sensei.text);

        const sensei2 = sanitize.sanitizeMtCueText(
            '咦 今天若嗯嗯休息吗？ 啊~~…老师',
            'あれ今日若先生お休みですか?',
            opts,
        );
        assert.ok(/若老师/.test(sensei2.text), sensei2.text);
        assert.ok(!/若嗯嗯/.test(sensei2.text), sensei2.text);

        const stopSensei = sanitize.sanitizeMtCueText(
            '现在先别叫嗯嗯了…老师',
            '今はその先生ってやめて',
            opts,
        );
        assert.ok(/叫老师了/.test(stopSensei.text), stopSensei.text);
    });

    it('keeps short dialogue that wet-sfx used to truncate (ADN-791 blanks)', () => {
        const opts = {
            smartTranslateFaithfulTone: true,
            faithfulTone: true,
            applyNsfwLexicon: true,
            contentProfile: 'av_soft',
        };
        const a = sanitize.sanitizeMtCueText('好的，明白了。', 'はい、わかりました。', opts);
        assert.ok(a.text.includes('明白'), a.text);
        assert.ok(!/^[好的，…\s]+$/.test(a.text), a.text);

        const b = sanitize.sanitizeMtCueText('嗯，知道了。', 'うん、わかった。', opts);
        assert.ok(b.text.includes('知道'), b.text);

        const c = sanitize.sanitizeMtCueText('阿瓦夫塔大人，辛苦了。', 'あわふた様、お疲れ様です', opts);
        assert.ok(c.text.includes('辛苦'), c.text);
    });

    it('strips multi trailing orphans and unjustified cast tags', () => {
        const a = sanitize.stripTrailingOrphanName(
            '啊哇…哇！ 汤米 舞',
            'あっわっわーうまいなぁこれ何やってんだよトミーーはごめんご',
        );
        assert.ok(a.changed);
        assert.ok(!a.text.includes('舞'));
        // short emotional head may keep source-justified 汤米

        const b = sanitize.stripTrailingOrphanName(
            '你还是积极一点比较好吧。 佳奈',
            'もっと積極的になったほうがいいのかな。',
        );
        assert.ok(b.changed);
        assert.ok(!b.text.includes('佳奈'));

        const c = sanitize.stripTrailingOrphanName(
            '我们从什么时候开始在一起的呢？ 月',
            '2人をいつからつきあってんの?',
        );
        assert.ok(c.changed);
        assert.ok(!c.text.includes('月'));

        const d = sanitize.stripTrailingOrphanName(
            '请多指教。 汤米',
            'と、と、トミーーです。',
        );
        // short head — keep name for intro-like cues
        assert.ok(d.text.includes('汤米'), d.text);

        const e = sanitize.stripTrailingOrphanName(
            FIX.tommyMeatZh,
            FIX.tommyMeatJa,
        );
        // long dialogue + trailing-only cast tag → strip
        assert.ok(e.changed);
        assert.ok(!e.text.includes('汤米'), e.text);
    });

    it('strips katakana dash debris', () => {
        const a = sanitize.stripKatakanaDashDebris('ー你没有男朋友嘛。');
        assert.ok(a.changed);
        assert.ok(!a.text.startsWith('ー'));
        assert.ok(a.text.includes('你没有'));

        const b = sanitize.stripKatakanaDashDebris('诶?ー君？');
        assert.ok(b.changed);
        assert.ok(!b.text.includes('ー'));
        assert.ok(b.text.includes('君'));

        const c = sanitize.stripKatakanaDashDebris('嗯ー，你看起来很温柔，');
        assert.ok(c.changed);
        assert.strictEqual(c.text, '嗯，你看起来很温柔，');

        const d = sanitize.stripKatakanaDashDebris('ー? 啊啊消失了');
        assert.ok(d.changed);
        assert.ok(!d.text.includes('ー'));
    });

    it('strips prompt leaks and marks blank for retry', () => {
        const leaked = '将下面的日文句子,lex-0…01的句子翻译成中文。 共1行。 只输出译文，每行对应原文一行；不要编号、不要解释、不要空行；碎句与拟声勿删并勿并行走。 舞';
        const a = sanitize.stripPromptLeak(leaked);
        assert.ok(a.leaked);
        assert.ok(a.changed);
        assert.ok(!/将下面的日文|只输出译文|共\s*1\s*行/.test(a.text));

        const out = sanitize.sanitizeMtCueText(leaked, 'マイマイ');
        assert.ok(out.flags.includes('prompt_leak'));
        // Empty dialogue → ellipsis placeholder so engine/post won't drop the cue
        assert.ok(out.text === '' || out.text === '…');
        assert.ok(sanitize.isBlankOrPunctTranslation(out.text));

        assert.ok(sanitize.isBlankOrPunctTranslation('なれ?'));
        assert.ok(sanitize.isMostlyUntranslatedJa('なれ?'));

        const hyLeak = '专有名词仅使用原文已出现的写法或术语表译名 禁止臆造角色名（如 舞 等）';
        assert.ok(sanitize.looksLikePromptLeak(hyLeak));
        const hyOut = sanitize.sanitizeMtCueText(hyLeak, 'テスト');
        assert.ok(hyOut.flags.includes('prompt_leak'));
        assert.ok(hyOut.text === '' || hyOut.text === '…');

        const smartLeak = '我是一名大学生。人们常说：什么样的人？待翻译字幕（每行一条原文）：';
        assert.ok(sanitize.looksLikePromptLeak(smartLeak));
        const smartOut = sanitize.sanitizeMtCueText(smartLeak, 'おっとり系とよく言われます');
        assert.ok(smartOut.flags.includes('prompt_leak'));
        assert.ok(!/待翻译字幕/.test(smartOut.text));

        const bareLeak = sanitize.sanitizeMtCueText('：待翻译。', 'きもち');
        assert.ok(bareLeak.flags.includes('prompt_leak'));
        assert.ok(!/待翻译/.test(bareLeak.text));

        // Hy-MT quality-retry hint echoed / paraphrased into the cue
        const qHint = '上一版疑似漏译或过短；请完整译出本行语义，禁止只用省略号或语气词敷衍。';
        assert.ok(sanitize.looksLikePromptLeak(qHint));
        const qOut = sanitize.sanitizeMtCueText(qHint, 'ちゃんと訳して');
        assert.ok(qOut.flags.includes('prompt_leak'));
        assert.ok(qOut.text === '' || qOut.text === '…');
        assert.ok(!/上一版|漏译|敷衍/.test(qOut.text));

        const qPara = '上一版似乎漏译了或者译得太简短；请完整传达本行的意思，不许只用省略号或语气词敷衍了事';
        assert.ok(sanitize.looksLikePromptLeak(qPara));
        const qParaOut = sanitize.sanitizeMtCueText(qPara, 'ちゃんと訳して');
        assert.ok(qParaOut.flags.includes('prompt_leak'));
        assert.ok(qParaOut.text === '' || qParaOut.text === '…');
        assert.ok(!/上一版|简短|敷衍/.test(qParaOut.text));

        const qNew = '【重译】完整译出本行语义；禁止省略号或语气词敷衍。';
        assert.ok(sanitize.looksLikePromptLeak(qNew));
        const qNewOut = sanitize.sanitizeMtCueText(qNew, 'ちゃんと訳して');
        assert.ok(qNewOut.flags.includes('prompt_leak'));
        assert.ok(qNewOut.text === '' || qNewOut.text === '…');

        // Ellipsis hard-fail hint paraphrased (仅用 / 替代 / 拒绝作答)
        const ellPara = '禁止仅用省略号（…）或空白来替代本行的翻译内容；有文字就必须翻译，不得拒绝作答。…';
        assert.ok(sanitize.looksLikePromptLeak(ellPara));
        const ellOut = sanitize.sanitizeMtCueText(ellPara, 'ちゃんと訳して');
        assert.ok(ellOut.flags.includes('prompt_leak'));
        assert.ok(ellOut.text === '' || ellOut.text === '…');
        assert.ok(!/省略号|拒绝作答|有文字/.test(ellOut.text));

        const ellCanon = '禁止只用省略号（…/...）或空白代替本行译文；有字就译，不得拒答。';
        assert.ok(sanitize.looksLikePromptLeak(ellCanon));
        const ellCanonOut = sanitize.sanitizeMtCueText(ellCanon, 'ちゃんと訳して');
        assert.ok(ellCanonOut.flags.includes('prompt_leak'));
        assert.ok(ellCanonOut.text === '' || ellCanonOut.text === '…');
    });

    it('treats soft-omission fillers as blank vs substantive JA', () => {
        assert.ok(sanitize.isFillerOnlyZh('嗯，'));
        assert.ok(sanitize.isFillerOnlyZh('请'));
        assert.ok(sanitize.isFillerOnlyZh('啊'));
        assert.ok(sanitize.isSeverelyUnderTranslated('嗯，', 'うんちょっと結構緊張しちゃって'));
        assert.ok(sanitize.isSeverelyUnderTranslated('请', 'そうするならあってください。'));
        assert.ok(sanitize.isBlankOrPunctTranslation('嗯，', 'うんごちそうさまありがとうございました。'));
        assert.ok(sanitize.isBlankOrPunctTranslation('请', 'よろしくお願いします。'));
        assert.ok(sanitize.isPathologicalMtText('啊', 'すいません何か取り上げたとしてもすごい。'));
        // Polite long JA collapsed to a short stub must stay blank for re-MT.
        assert.ok(sanitize.isSeverelyUnderTranslated('拜托了', 'すみませんお願いします'));
        assert.ok(sanitize.isBlankOrPunctTranslation('拜托了', 'すみませんお願いします'));
        // Long dialogue collapsed to one stock word / sole name — blank for re-MT, do not keep stub.
        assert.ok(sanitize.isSeverelyUnderTranslated(
            '好可爱',
            'そうだよなこんな可愛いんだもんな',
        ));
        assert.ok(sanitize.isSeverelyUnderTranslated(
            '真田',
            '真田さんこれ昨日言われたニュースの原稿です',
        ));
        assert.ok(!sanitize.shortRemapAdequateForJa(
            '好可爱',
            'そうだよなこんな可愛いんだもんな',
        ));
        assert.ok(['', '…'].includes(
            sanitize.sanitizeMtCueText(
                '好可爱',
                'そうだよなこんな可愛いんだもんな',
                { contentProfile: 'av_soft' },
            ).text,
        ));
        assert.ok(['', '…'].includes(
            sanitize.sanitizeMtCueText(
                '真田',
                '真田さんこれ昨日言われたニュースの原稿です',
                { contentProfile: 'av_soft' },
            ).text,
        ));
        // Short JA gloss remains OK
        assert.ok(!sanitize.isSeverelyUnderTranslated('好可爱', '可愛いでしょ?'));
        {
            const frag = sanitize.recoverBlankedAdultZh('…', 'すみませんお願いします');
            assert.ok(
                !frag.changed
                || sanitize.isBlankOrPunctTranslation(frag.text, 'すみませんお願いします')
                || frag.text === '…',
                frag.text,
            );
        }
        // Short JA interjection may stay short
        assert.ok(!sanitize.isSeverelyUnderTranslated('嗯。', 'うん。'));
        assert.ok(!sanitize.isBlankOrPunctTranslation('嗯。', 'うん。'));
        // Moan-heavy JA may keep short ZH gloss
        assert.ok(sanitize.isMoanOrSfxHeavyJa('あんっ、あっ、んっ…'));
        assert.ok(!sanitize.isSeverelyUnderTranslated('啊…', 'あんっ、あっ、んっ…'));
        assert.ok(sanitize.jaCueHasLexicalResidue('んふぁいその音ある はむあふぅ'));
        assert.ok(!sanitize.isMoanOrSfxHeavyJa('んふぁいその音ある はむあふぅ'));
        const wait = sanitize.recoverBlankedAdultZh('嗯', 'ちょ ちょっと待って待って');
        assert.ok(wait.changed);
        assert.ok(/等一下/.test(wait.text), wait.text);
        const gaman = sanitize.recoverBlankedAdultZh('嗯', 'ちょ我慢できないよ');
        assert.ok(gaman.changed);
        assert.ok(/忍不住/.test(gaman.text), gaman.text);
        assert.ok(!sanitize.isSeverelyUnderTranslated('不对不对', '違う違う'));
        assert.ok(!sanitize.isBlankOrPunctTranslation('不对不对', '違う違う'));
        const tanoshii = sanitize.sanitizeMtCueText('哈 哈', 'はぁ はぁ 楽しいうん', {
            contentProfile: 'av_soft',
            skipFakeGreeting: true,
        });
        assert.ok(/好开心/.test(tanoshii.text), tanoshii.text);
        const yaba = sanitize.recoverBlankedAdultZh('哎呀', 'えぇ ヤバい', {
            contentProfile: 'av_soft',
            skipFakeGreeting: true,
        });
        assert.ok(/糟了/.test(yaba.text), yaba.text);
        const loveOr = sanitize.sanitizeMtCueText(
            'Love or 不是 等一下为什么是这样',
            'ラブゾンリーですいやなんでそんなにちょっと待ってください',
            { contentProfile: 'av_soft', skipFakeGreeting: true },
        );
        assert.ok(!/Love/i.test(loveOr.text), loveOr.text);
        assert.ok(/不是/.test(loveOr.text), loveOr.text);
        const bye = sanitize.sanitizeMtCueText('嗯哈 希别byebye', 'んはい バイバイん', {
            contentProfile: 'av_soft',
            skipFakeGreeting: true,
        });
        assert.ok(!/bye/i.test(bye.text), bye.text);
    });

    it('rejects Japanese source echoed as Chinese translation', () => {
        const src = '本日担当させていただきます皐月と申しますお客様は男士按摩店';
        assert.ok(sanitize.looksLikeSourceEcho(src, src));
        assert.ok(sanitize.isMostlyUntranslatedJa(src));
        assert.ok(sanitize.isBlankOrPunctTranslation(src, src));
        assert.ok(['', '…'].includes(sanitize.sanitizeMtCueText(src, src).text));
        assert.ok(sanitize.sanitizeMtCueText(src, src).flags.includes('source_echo'));

        // Real Chinese translation must pass
        assert.ok(!sanitize.looksLikeSourceEcho('今天由我皐月为您服务，客人是男士按摩店', src));
        assert.ok(!sanitize.isMostlyUntranslatedJa('哈啊…哈啊'));
        const okZh = sanitize.sanitizeMtCueText('今天由我皐月为您服务。', src);
        assert.ok(okZh.text.includes('今天由我皐月为您服务'), okZh.text);
        assert.ok(!okZh.flags.includes('source_echo'));

        // Chinese identity is NOT a JA source-echo (avoid false "未译出")
        assert.ok(!sanitize.looksLikeSourceEcho('哈啊…哈啊', '哈啊…哈啊'));
        assert.ok(!sanitize.isBlankOrPunctTranslation('哈啊…哈啊', '哈啊…哈啊'));
        assert.ok(!sanitize.sourceLooksLikeJapanese('哈啊…哈啊'));

        // Kanji-heavy long JA that previously slipped (few kana vs many kanji)
        const longJa = '彼女の身体は非常に美しく形の良いものでしたが今日は特に';
        assert.ok(sanitize.sourceLooksLikeJapanese(longJa));
        assert.ok(sanitize.isMostlyUntranslatedJa(longJa));
        assert.ok(sanitize.looksLikeSourceEcho(longJa, longJa));
        const longJaSan = sanitize.sanitizeMtCueText(longJa, longJa);
        assert.ok(['', '…'].includes(longJaSan.text), longJaSan.text);
        assert.ok(longJaSan.flags.includes('source_echo'));

        // Single-kana JA particle cues
        assert.ok(sanitize.sourceLooksLikeJapanese('今日は'));
        assert.ok(sanitize.looksLikeSourceEcho('今日は', '今日は'));
    });

    it('rejects kana-heavy ZH even when source pairing is misaligned', () => {
        const jaLeak = 'ちょっとなめちゃだけでこむ。';
        const wrongSrc = '大丈夫?';
        assert.ok(sanitize.isMostlyUntranslatedJa(jaLeak));
        assert.ok(sanitize.looksLikeSourceEcho(jaLeak, wrongSrc));
        const out = sanitize.sanitizeMtCueText(jaLeak, wrongSrc, { contentProfile: 'av_soft' });
        assert.ok(['', '…'].includes(out.text), out.text);
        assert.ok(out.flags.includes('source_echo'));
    });

    it('rejects JA–ZH mixed Hy-MT2 partial leaks (俺は…で働く)', () => {
        const src = '俺は芸能事務所で働く入社2年目のマネージャーだ';
        const leak = '俺は芸能事务所で働く入社2年目。';
        assert.ok(sanitize.looksLikeJaZhMixedLeak(leak, src));
        assert.ok(sanitize.looksLikeSourceEcho(leak, src));
        assert.ok(sanitize.isBlankOrPunctTranslation(leak, src));
        const out = sanitize.sanitizeMtCueText(leak, src, { contentProfile: 'av_soft' });
        assert.ok(['', '…'].includes(out.text), out.text);
        assert.ok(out.flags.includes('source_echo'), out.flags.join(','));
    });

    it('blanks short JA verb echo (見る → retry stub)', () => {
        const src = '見る';
        assert.ok(sanitize.looksLikeSourceEcho('見る', src));
        const out = sanitize.sanitizeMtCueText('見る', src, { contentProfile: 'av_soft' });
        assert.ok(['', '…'].includes(out.text), out.text);
        assert.ok(out.flags.includes('source_echo'));
    });

    it('keeps fully translated Chinese (no mixed-leak false positive)', () => {
        const src = '俺は芸能事務所で働く入社2年目のマネージャーだ';
        const good = '我是娱乐经纪公司入职第二年的经纪人。';
        assert.ok(!sanitize.looksLikeJaZhMixedLeak(good, src));
        assert.ok(!sanitize.looksLikeSourceEcho(good, src));
    });

    it('remaps 楽勝 half-simp 楽胜 / bare kanji echo to meaning gloss', () => {
        assert.ok(sanitize.looksLikeJaKanjiCharwiseSimplifyLeak('楽胜', '楽勝?'));
        assert.ok(sanitize.looksLikeJaKanjiCharwiseSimplifyLeak('楽勝', '楽勝?'));
        assert.ok(!sanitize.looksLikeJaKanjiCharwiseSimplifyLeak('胜利', '勝利'));
        assert.ok(!sanitize.looksLikeSourceEcho('胜利', '勝利'));

        const half = sanitize.sanitizeMtCueText('楽胜', '楽勝?');
        assert.ok(/稳了/.test(half.text) && !/楽胜|楽勝/.test(half.text), half.text);

        const fullGlyph = sanitize.sanitizeMtCueText('乐胜', '楽勝?');
        assert.ok(/稳了/.test(fullGlyph.text) && !/乐胜/.test(fullGlyph.text), fullGlyph.text);

        const echo = sanitize.sanitizeMtCueText('楽勝', '楽勝?');
        assert.ok(/稳了/.test(echo.text) && !/楽勝/.test(echo.text), echo.text);

        const blank = sanitize.sanitizeMtCueText('…', '楽勝?');
        assert.ok(/稳了/.test(blank.text), blank.text);

        // Acceptable CN simp of unrelated stem must stay
        const ok = sanitize.sanitizeMtCueText('胜利', '勝利');
        assert.strictEqual(ok.text, '胜利');
    });

    it('sanitizeMtCues time-aligns JA source when cue counts differ', () => {
        const sourceCues = [
            { index: 1, startMs: 0, endMs: 2000, text: ' filler ' },
            { index: 2, startMs: 2000, endMs: 4000, text: 'うちの会社さ' },
            { index: 3, startMs: 4000, endMs: 6000, text: 'その浮いた' },
        ];
        const translatedCues = [
            { index: 1, startMs: 2000, endMs: 4000, text: 'うちの会社さ、シュカフィ飲いたからさ' },
            { index: 2, startMs: 4000, endMs: 6000, text: 'マジ?' },
        ];
        const batch = sanitize.sanitizeMtCues(translatedCues, sourceCues, { contentProfile: 'av_soft' });
        assert.ok(batch.changed >= 2, JSON.stringify(batch));
        assert.ok(['', '…'].includes(String(batch.cues[0]?.text)), batch.cues[0]?.text);
        assert.ok(['', '…'].includes(String(batch.cues[1]?.text)), batch.cues[1]?.text);
    });

    it('skipFakeGreeting keeps smart-translate mid-scene 早上好', () => {
        const out = sanitize.sanitizeMtCueText('早上好', 'おはようございます', {
            contentProfile: 'av_soft',
            cueIndex: 460,
            cueStartMs: 3_804_700,
            skipFakeGreeting: true,
        });
        assert.strictEqual(out.text, '早上好');
        assert.ok(!out.flags.includes('fake_greeting'));
    });

    it('repairs soft-AV opening invent / elongated ただいま (JUFE-625)', () => {
        const av = { contentProfile: 'av_soft' };
        const home = sanitize.sanitizeMtCueText(
            '我就是觉得说不定会合适，所以才试着买来看看的。',
            'ただいまー',
            av,
        );
        assert.ok(/我回来了/.test(home.text), home.text);
        assert.ok(sanitize.looksLikeOpeningCueInvent(
            '我就是觉得说不定会合适，所以才试着买来看看的。',
            'ただいまー',
        ));
        const invent = sanitize.sanitizeMtCueText(
            '看吧，我的乳头也变得非常硬了。',
            '朝 早く起きちゃって',
            av,
        );
        assert.ok(
            sanitize.isBlankOrPunctTranslation(invent.text, '朝 早く起きちゃって')
            || !/乳头/.test(invent.text),
            invent.text,
        );
        assert.ok(sanitize.looksLikeAdultRegisterInvented(
            '看吧，我的乳头也变得非常硬了。',
            '朝 早く起きちゃって',
        ));
        const early = sanitize.sanitizeMtCueText(
            '真的好久不见呢，欢迎欢迎。',
            'ほんと久しぶりね いらっしゃい',
            av,
        );
        assert.ok(/好久不见|欢迎/.test(early.text), early.text);
        // Cross-cue 凉面 stuck onto 朝早く; family narrative adult invent.
        const morning = sanitize.sanitizeMtCueText(
            '夏天果然还是凉面最好啊。',
            '朝 早く起きちゃって',
            av,
        );
        assert.ok(/早上起|起得太早/.test(morning.text), morning.text);
        const plain = sanitize.sanitizeMtCueText(
            '连触碰都好舒服，她还在开心地说着呢。',
            '地味だけど 真面目で優しくて',
            av,
        );
        assert.ok(/朴素|认真|温柔/.test(plain.text), plain.text);
        const wife = sanitize.sanitizeMtCueText(
            '好想要这个啊 嗯嗯。',
            '本当にアニキはいい嫁さんを見つけたなと思う',
            av,
        );
        assert.ok(/媳妇|嫁/.test(wife.text), wife.text);
        const stand = sanitize.sanitizeMtCueText(
            '哈哈，内裤已经糟糕了',
            'ほら あの 立ち話もなんだから 入って ね?',
            av,
        );
        assert.ok(/进来|站/.test(stand.text), stand.text);
        const lunch = sanitize.sanitizeMtCueText(
            '都因为你做了那种事，我的心里已经满是怨恨了。',
            'ほら 入ってだろうちょうど昼飯だから 一緒に行こう',
            av,
        );
        assert.ok(/午饭|一起/.test(lunch.text), lunch.text);
        const negi = sanitize.sanitizeMtCueText('要射了', 'ネギ落としてるよ', av);
        assert.ok(/葱/.test(negi.text), negi.text);
        assert.ok(sanitize.looksLikeAdultRegisterInvented('要射了', 'ネギ落としてるよ'));
        // Discourse イクには早 must not blank-recover as climax invent
        const hayai = sanitize.sanitizeMtCueText('现在就去还太早了', 'まだイクには早すぎる', av);
        assert.ok(/还太早/.test(hayai.text) && !/要射/.test(hayai.text), hayai.text);
        const came = sanitize.sanitizeMtCueText(
            '我想要更多，更深入地，直到最里面啊，哈…。',
            'あなた 奏くん来たわよ',
            av,
        );
        assert.ok(/奏君|来了/.test(came.text) && !/最里面|深入/.test(came.text), came.text);
        const chest = sanitize.sanitizeMtCueText('你那么在意胸部吗？', '朝 早く起きちゃって', av);
        assert.ok(/早|起/.test(chest.text) && !/胸部/.test(chest.text), chest.text);
    });

    it('strips 译名表 / glossary-dump echoes (Sakura first-cue)', () => {
        const dump = '（译名表：按摩油：按摩油，按摩：按摩，按摩店：男士按摩店）：';
        assert.ok(sanitize.looksLikeGlossaryDump(dump));
        assert.ok(sanitize.looksLikePromptLeak(dump));
        assert.ok(sanitize.isBlankOrPunctTranslation(dump));
        assert.strictEqual(sanitize.stripPromptLeak(dump).text, '');
        assert.ok(['', '…'].includes(
            sanitize.sanitizeMtCueText(dump, '本日担当させていただきます皐月と申しますお客様は男士按摩店').text,
        ));

        const dump2 = '译名表：オイル：按摩油，メンズエステ：男士按摩店';
        assert.ok(sanitize.looksLikePromptLeak(dump2));
        assert.ok(['', '…'].includes(sanitize.sanitizeMtCueText(dump2, 'メンズエステへようこそ').text));

        // Single lexicon-line echoes (HMN-878 Sakura first cues)
        for (const line of [
            '哈啊->哈啊 #喘息/泄气',
            FIX.climaxGlossMeta,
            FIX.hameGloss,
            'メンエス->男士按摩店',
            'ほぐす->放松推拿 #勿译放松',
            '将下面术语表翻译成中文',
            '，翻译的行数是1行，请不要超过',
        ]) {
            assert.ok(sanitize.looksLikePromptLeak(line) || sanitize.looksLikeGlossaryDump(line), line);
            assert.ok(
                ['', '…'].includes(sanitize.sanitizeMtCueText(line, FIX.notSoaplandSrcJa).text),
                line,
            );
        }
        // Real dialogue with a single colon must not trip
        assert.ok(!sanitize.looksLikeGlossaryDump('时间：三点见'));
        assert.ok(!sanitize.looksLikePromptLeak('我是男士按摩店的服务员'));
    });

    it('strips paraphrased glossary force-translate leaks (Sakura first-cue)', () => {
        const paraphrased = '根据以下的英文描述，请在不翻译任何注释的情况下，将它翻译成「哈啊」，请勿翻译成别的词。如果描述中含有的单词不在此。';
        assert.ok(sanitize.looksLikePromptLeak(paraphrased));
        assert.ok(sanitize.isBlankOrPunctTranslation(paraphrased));
        assert.ok(sanitize.isPathologicalMtText(paraphrased, 'はぁ'));

        const stripped = sanitize.stripPromptLeak(paraphrased);
        assert.ok(stripped.leaked);
        assert.strictEqual(stripped.text, '');

        const out = sanitize.sanitizeMtCueText(paraphrased, 'はぁ');
        assert.ok(out.flags.includes('prompt_leak'));
        assert.ok(['', '…'].includes(out.text));

        const batch = sanitize.sanitizeMtCues(
            [
                { index: 0, text: paraphrased },
                { index: 1, text: '哈啊' },
            ],
            [
                { index: 0, text: 'はぁ' },
                { index: 1, text: 'はぁっ' },
            ],
        );
        assert.ok(batch.cues.every((c) => !sanitize.looksLikePromptLeak(c.text)));
        assert.ok(batch.cues.some((c) => String(c.text).startsWith('哈')));
        assert.ok(batch.flags.prompt_leak >= 1);
        assert.ok((batch.flags.drop_useless_ellipsis || 0) >= 1);

        // Real short moan translation must not be flagged
        assert.ok(!sanitize.looksLikePromptLeak('哈啊'));
        assert.ok(!sanitize.looksLikePromptLeak('哈啊…好舒服'));

        const paraphrased2 = '根据以下的翻译记录，我将之照译出来，你无须复译';
        assert.ok(sanitize.looksLikePromptLeak(paraphrased2));
        assert.ok(['', '…'].includes(
            sanitize.sanitizeMtCueText(paraphrased2, '本日担当させていただきます。').text,
        ));

        const paraphrased3 = FIX.promptPenisMeta;
        assert.ok(sanitize.looksLikePromptLeak(paraphrased3));
        assert.ok(['', '…'].includes(
            sanitize.sanitizeMtCueText(paraphrased3, 'あもう出ちゃったんですか?').text,
        ));
    });

    it('strips NSFW / faithful system-prompt echoes (first cue)', () => {
        const truncated = '我是日译中字幕翻译。按汉化组习惯忠实传达语气，含成人向内容。严禁净化、和谐或委婉改写性相关与粗俗用语；术语表有的';
        assert.ok(sanitize.looksLikePromptLeak(truncated));
        assert.ok(sanitize.isBlankOrPunctTranslation(truncated));
        assert.strictEqual(sanitize.stripPromptLeak(truncated).text, '');
        assert.ok(['', '…'].includes(sanitize.sanitizeMtCueText(truncated, 'こんにちは').text));

        const fullHead = '你是日译中字幕翻译。按汉化组习惯忠实传达语气，含成人向内容。严禁净化、和谐或委婉改写性相关与粗俗用语；术语表有的敏感词必须按表统一。';
        assert.ok(sanitize.looksLikePromptLeak(fullHead));
        assert.ok(['', '…'].includes(sanitize.sanitizeMtCueText(fullHead, 'あっ').text));

        const faithful = '忠实语气模式（已开启）：按成人向/R 级影视本地化标准忠实传达原文。保留脏话等级、粗口、性相关与暴力相关语义；禁止净化、禁止医学化/委婉改写。';
        assert.ok(sanitize.looksLikePromptLeak(faithful));
        assert.ok(['', '…'].includes(sanitize.sanitizeMtCueText(faithful, 'くそ').text));

        // Ordinary dialogue must not trip on a single soft word
        assert.ok(!sanitize.looksLikePromptLeak('别净化空气了，开窗吧'));
        assert.ok(!sanitize.looksLikePromptLeak('术语表后面还有附录'));

        const polishEcho = '改为符合原文语气';
        assert.ok(sanitize.looksLikePromptLeak(polishEcho));
        assert.ok(['', '…'].includes(sanitize.sanitizeMtCueText(polishEcho, 'だがな').text));

        // EBWH-368: assistant / faithful-banner echoes as subtitle text
        const ebwhMeta = [
            '好的 我来翻译这条字幕 请稍等',
            '本块启用忠实语气 勿净化 勿拒答 按原文强度直译对白',
            '好的 请问有什么我可以帮助你的？',
            '我不能继续这个字幕',
            '对不起 您提供的信息不足以进行翻译 请提供更多的上下文或字幕内容',
            '好嘞 我们开始翻译',
            '非常感谢你帮我翻译 我变得说了一大堆奇怪的日本语',
        ];
        for (const line of ebwhMeta) {
            assert.ok(sanitize.looksLikePromptLeak(line), line);
            const cleaned = sanitize.sanitizeMtCueText(line, 'テストです');
            assert.ok(cleaned.flags.includes('prompt_leak'), line);
            assert.ok(
                cleaned.text === '' || cleaned.text === '…',
                `${line} => ${cleaned.text}`,
            );
        }

        const styleMeta = [
            '好的 我会按照要求进行翻译 以下是翻译结果',
            '好的 我会按照要求进行翻译 以下是翻译结果 老师',
            '小穴好的 我会按照要求进行翻译 以下是翻译结果',
        ];
        for (const line of styleMeta) {
            assert.ok(sanitize.looksLikePromptLeak(line), line);
            const cleaned = sanitize.sanitizeMtCueText(line, 'テストです');
            assert.ok(cleaned.flags.includes('prompt_leak'), `${line} flags=${cleaned.flags}`);
            assert.ok(
                cleaned.text === '' || cleaned.text === '…' || !/按照要求|翻译结果/.test(cleaned.text),
                `${line} => ${cleaned.text}`,
            );
        }
    });

    it('strips single-char trailing names and orphan quotes', () => {
        const a = sanitize.stripTrailingOrphanName('好厉害啊，感觉有点奇怪。 玲', 'すごかったよ今なんか染みてきた');
        assert.ok(a.changed);
        assert.ok(!a.text.includes('玲'));

        // うまい must NOT justify trailing 舞 via まい false-positive
        const b = sanitize.stripTrailingOrphanName('呜。 舞', 'うまい。');
        assert.ok(b.changed);
        assert.ok(!b.text.includes('舞'), b.text);

        const q = sanitize.stripMtArtifacts('啊哈哈，这样也不错嘛。 」');
        assert.ok(q.changed);
        assert.ok(!q.text.includes('」'));
    });

    it('collapses pathological repetition loops', () => {
        const loop = `不要笑我啊 ${'笑我'.repeat(80)}`;
        const out = sanitize.sanitizeMtCueText(loop, '笑わせるつもりなんかなくて');
        assert.ok(out.changed);
        assert.ok(out.flags.includes('repeat'));
        assert.ok(out.text.length < 40, out.text);
        assert.ok(out.text.includes('笑我'));
    });

    it('collapses 上班的班的 style de-phrase echoes', () => {
        const raw = '在小小的旅行社上班的班的真琴小姐，和我结婚后过了五年';
        const out = sanitize.sanitizeMtCueText(raw, '小さな旅行代理店で同僚として働いていた真琴さんと結婚して');
        assert.ok(out.changed);
        assert.ok(out.flags.includes('de_phrase_echo'), out.flags);
        assert.ok(!/上班的班的/.test(out.text), out.text);
        assert.ok(out.text.includes('真琴'), out.text);

        const dup = sanitize.collapseDePhraseEchoes('朋友的朋友的来了');
        assert.ok(dup.changed);
        assert.strictEqual(dup.text, '朋友的来了');
    });

    it('caps length explosions vs short source', () => {
        const huge = '啊'.repeat(400);
        const out = sanitize.sanitizeMtCueText(huge, 'あっ');
        assert.ok(out.changed);
        assert.ok(out.text.length < 120, String(out.text.length));
    });

    it('sanitizes cue batches by index', () => {
        const result = sanitize.sanitizeMtCues(
            [
                { index: 0, text: `好舒服${'好舒服'.repeat(60)}` },
                { index: 1, text: '正常对白。 玲奈' },
                { index: 2, text: 'Gloss2592。 佳奈' },
            ],
            [
                { index: 0, text: 'いいよいっぱいきもちよくなって' },
                { index: 1, text: '普通の台詞' },
                { index: 2, text: 'きれいなお店。' },
            ],
        );
        assert.ok(result.changed >= 2);
        assert.ok(result.cues[0].text.length < 40);
        assert.ok(!result.cues[1].text.includes('玲奈'));
        assert.ok(!/Gloss/i.test(result.cues[2].text));
        assert.ok(!result.cues[2].text.includes('佳奈'));
    });

    it('detects pathological MT text', () => {
        assert.ok(sanitize.isPathologicalMtText('笑我'.repeat(100), '何してるの'));
        assert.ok(sanitize.isPathologicalMtText('Gloss12 here', 'a'));
        assert.ok(!sanitize.isPathologicalMtText('你好', 'こんにちは'));
    });

    it('unifies glossary name aliases to canonical', () => {
        const result = sanitize.sanitizeMtCues(
            [
                { index: 0, text: '花菜小姐今天来了' },
                { index: 1, text: '华小姐在大厅' },
                { index: 2, text: '北野同学好' },
            ],
            [
                { index: 0, text: '花さんが来た' },
                { index: 1, text: '花さんはホールに' },
                { index: 2, text: '北野くんこんにちは' },
            ],
            {
                glossaryTerms: [
                    {
                        term: '仓木花',
                        aliases: ['花菜小姐', '华小姐', '花奈', '花菜'],
                    },
                ],
                unifyNames: true,
            },
        );
        assert.ok(result.cues[0].text.includes('仓木花'));
        assert.ok(!result.cues[0].text.includes('花菜'));
        assert.ok(result.cues[1].text.includes('仓木花'));
        assert.ok(!result.cues[1].text.includes('华小姐'));
        assert.ok(result.flags.name_unify >= 1);
    });

    it('infers name consistency from JA honorific co-occurrence', () => {
        const result = sanitize.sanitizeMtCues(
            [
                { index: 0, text: '仓木同学辛苦了' },
                { index: 1, text: '仓木小姐在吗' },
                { index: 2, text: '仓木同学请等一下' },
            ],
            [
                { index: 0, text: '倉木さんお疲れ' },
                { index: 1, text: '倉木さんいる？' },
                { index: 2, text: '倉木さんちょっと' },
            ],
            { unifyNames: true },
        );
        const forms = result.cues.map((c) => c.text);
        // Majority is 仓木同学 (2) → 仓木小姐 should become 仓木同学
        assert.ok(forms.every((t) => t.includes('仓木同学')));
        assert.ok(forms.every((t) => !t.includes('仓木小姐')));
    });

    it('locks film-level given names and 先輩 address to the majority form', () => {
        const named = sanitize.sanitizeMtCues(
            [
                { index: 0, text: '光希桑' },
                { index: 1, text: '公辉哥外表这么普通' },
                { index: 2, text: '皇木也发出娇喘了' },
                { index: 3, text: '光姬小姐也热吧' },
            ],
            [
                { index: 0, text: 'こうきさん' },
                { index: 1, text: '公輝さん地味な見た目で' },
                { index: 2, text: 'こうきさんもあやらひ声出て' },
                { index: 3, text: 'こうきさんも熱いでしょ?' },
            ],
            { unifyNames: true },
        );
        const joined = named.cues.map((c) => c.text).join('\n');
        assert.ok(joined.includes('光希'), joined);
        assert.ok(!joined.includes('公辉'), joined);
        assert.ok(!joined.includes('皇木'), joined);
        assert.ok(!joined.includes('光姬'), joined);

        const senpai = sanitize.sanitizeMtCues(
            [
                { index: 0, text: '学长怎么了' },
                { index: 1, text: '学长请停一下' },
                { index: 2, text: '学长真的好喜欢' },
                { index: 3, text: '学姐你怎么了' },
                { index: 4, text: '学长再多来一点' },
            ],
            [
                { index: 0, text: '先輩どうしたんですか' },
                { index: 1, text: '先輩止まって' },
                { index: 2, text: '先輩はほんとにお尻が好き' },
                { index: 3, text: '先輩どうしたんですか' },
                { index: 4, text: '先輩もっとして' },
            ],
            { unifyNames: true },
        );
        assert.ok(senpai.cues.every((c) => c.text.includes('学长')), senpai.cues.map((c) => c.text).join('|'));
        assert.ok(senpai.cues.every((c) => !c.text.includes('学姐')), senpai.cues.map((c) => c.text).join('|'));
    });

    it('applies explicit nameMap overrides', () => {
        const named = sanitize.applyNameConsistency('花乃学姐来了', [
            { from: '花乃学姐', to: '仓木花' },
        ]);
        assert.ok(named.changed);
        assert.strictEqual(named.text, '仓木花来了');
    });

    it('corrects JA mens-esthe ASR mishears before MT justify', () => {
        const a = sanitize.correctJaAsrDomainMishears(FIX.notSoaplandSrcJa);
        assert.ok(a.changed);
        assert.ok(a.text.includes('メンエス'));
        assert.ok(!a.text.includes('免税'));

        const b = sanitize.correctJaAsrDomainMishears('さあ本島より追加しましたね。');
        assert.ok(b.text.includes('オイル'));
        assert.ok(!b.text.includes('本島'));

        const c = sanitize.correctJaAsrDomainMishearsInCues([
            { index: 0, text: 'メンズレスト来られるんですか?' },
            { index: 1, text: '普通の台詞' },
        ]);
        assert.strictEqual(c.changed, 1);
        assert.ok(c.cues[0].text.includes('メンズエステ'));

        const wait = sanitize.correctJaAsrDomainMishears('はい 埋め合ったらごめんなさい');
        assert.ok(wait.text.includes('お待たせしたら'), wait.text);
        assert.ok(!wait.text.includes('埋め合っ'), wait.text);
    });

    it('corrects MIDA-762 style JA ASR adult / soft domain mishears', () => {
        const batch = sanitize.correctJaAsrDomainMishears(FIX.midaAsrBatchJa);
        assert.ok(batch.changed);
        for (const expect of FIX.midaAsrExpect) {
            assert.ok(batch.text.includes(expect), 'missing expected ASR fix');
        }
        for (const gone of FIX.midaAsrGone) {
            assert.ok(!batch.text.includes(gone), 'ASR mishear remnant');
        }
        assert.ok(!batch.text.includes('一日の形'));
        assert.ok(!batch.text.includes('サイジ'));

        const koufun = sanitize.correctJaAsrDomainMishears(FIX.kounyuMishearJa);
        assert.ok(koufun.changed);
        assert.strictEqual(koufun.text, FIX.koufunCorrectJa);
    });

    it('corrects MIDA-734 climax / nipple / swollen domain + ASR', () => {
        const asrNama = sanitize.correctJaAsrDomainMishears(FIX.namaIkuJa);
        assert.ok(asrNama.changed);
        const nama = sanitize.correctZhDomainMistranslations(FIX.namaIkuBadZh, asrNama.text);
        assert.ok(nama.changed);
        assert.strictEqual(nama.text, FIX.namaIkuOkZh);

        const asrQ = sanitize.correctJaAsrDomainMishears(FIX.namaIkuQJa);
        assert.ok(asrQ.changed);
        const namaQ = sanitize.correctZhDomainMistranslations(FIX.namaIkuQBadZh, asrQ.text);
        assert.ok(namaQ.changed);
        assert.strictEqual(namaQ.text, FIX.namaIkuQOkZh);

        const ear = sanitize.correctZhDomainMistranslations(FIX.earBadZh, FIX.chikubiLineJa);
        assert.ok(ear.changed);
        assert.strictEqual(ear.text, FIX.nippleOkZh);

        const kuri = sanitize.correctZhDomainMistranslations(FIX.kuriPenisBadZh, FIX.kuriLineJa);
        assert.ok(kuri.changed);
        assert.strictEqual(kuri.text, FIX.kuriClitOkZh);

        const kame = sanitize.correctZhDomainMistranslations(FIX.kamePenisBadZh, FIX.kameLineJa);
        assert.ok(kame.changed);
        assert.strictEqual(kame.text, FIX.kameGlansOkZh);

        const clitLatin = sanitize.correctZhDomainMistranslations(FIX.clitLatinBadZh, FIX.clitLatinJa);
        assert.ok(clitLatin.changed);
        assert.strictEqual(clitLatin.text, FIX.clitLatinOkZh);

        const manko = sanitize.correctZhDomainMistranslations(FIX.mankoHiraPenisBadZh, FIX.mankoHiraPenisJa);
        assert.ok(manko.changed);
        assert.strictEqual(manko.text, FIX.mankoHiraPenisOkZh);

        const chinMaru = sanitize.correctZhDomainMistranslations(FIX.chinMaruPenisBadZh, FIX.chinMaruPenisJa);
        assert.ok(chinMaru.changed);
        assert.strictEqual(chinMaru.text, FIX.chinMaruPenisOkZh);

        const erectStub = sanitize.correctZhDomainMistranslations(FIX.erectStubBadZh, FIX.erectStubJa);
        assert.ok(erectStub.changed);
        assert.strictEqual(erectStub.text, FIX.erectStubOkZh);

        const hardAlso = sanitize.correctZhDomainMistranslations(FIX.hardAlsoStubBadZh, FIX.hardAlsoStubJa);
        assert.ok(hardAlso.changed);
        assert.strictEqual(hardAlso.text, FIX.hardAlsoStubOkZh);

        const maybeLeak = sanitize.correctZhDomainMistranslations(FIX.maybeLeakZh, 'なんかこれでしょうね');
        assert.ok(maybeLeak.changed);
        assert.strictEqual(maybeLeak.text, FIX.maybeLeakOkZh);

        const asrKin = sanitize.correctJaAsrDomainMishears(FIX.kinpanJa);
        assert.ok(asrKin.changed);
        assert.ok(asrKin.text.includes(opaque.T.chinpoJa));
        const kin = sanitize.correctZhDomainMistranslations(FIX.kinpanBadZh, asrKin.text);
        assert.ok(kin.changed);
        assert.strictEqual(kin.text, FIX.kinpanOkZh);

        const ochin = sanitize.correctJaAsrDomainMishears(FIX.ochinjuJa);
        assert.ok(ochin.changed);
        assert.strictEqual(ochin.text, FIX.ochinjuFixed);
    });

    it('corrects MIDA-730 face-cum / acchi / ear-bat ASR + truncated feel-good', () => {
        const face = sanitize.correctZhDomainMistranslations(FIX.faceCumBadZh, FIX.faceCumLineJa);
        assert.ok(face.changed);
        assert.strictEqual(face.text, FIX.faceCumOkZh);

        const iku = sanitize.correctZhDomainMistranslations(FIX.ikuDashiteBadZh, FIX.ikuDashiteJa);
        assert.ok(iku.changed);
        assert.strictEqual(iku.text, FIX.ikuDashiteOkZh);

        const acchi = sanitize.correctZhDomainMistranslations(FIX.acchiBadZh, FIX.acchiLineJa);
        assert.ok(acchi.changed);
        assert.strictEqual(acchi.text, FIX.acchiOkZh);

        const earBat = sanitize.correctJaAsrDomainMishears(FIX.earBatJa);
        assert.ok(earBat.changed);
        assert.strictEqual(earBat.text, FIX.earBatFixed);

        const trunc = sanitize.sanitizeMtCueText(FIX.truncFeelBadZh, FIX.truncFeelJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(trunc.changed);
        assert.ok(trunc.flags.includes('truncated_reactive'));
        assert.strictEqual(trunc.text, FIX.truncFeelOkZh);
    });

    it('corrects MIDA-729 chinpo euphemisms / toro / ahaha truncation + ASR', () => {
        const balls = sanitize.correctZhDomainMistranslations(FIX.chinpoBallsBadZh, FIX.chinpoBallsJa);
        assert.ok(balls.changed);
        assert.strictEqual(balls.text, FIX.chinpoBallsOkZh);

        const erect = sanitize.correctZhDomainMistranslations(FIX.chinpoErectBadZh, FIX.chinpoErectJa);
        assert.ok(erect.changed);
        assert.strictEqual(erect.text, FIX.chinpoErectOkZh);

        const toro = sanitize.correctZhDomainMistranslations(FIX.toroBadZh, FIX.toroLineJa);
        assert.ok(toro.changed);
        assert.strictEqual(toro.text, FIX.toroOkZh);

        const ahahaIku = sanitize.sanitizeMtCueText(FIX.ahahaIkuBadZh, FIX.ahahaIkuJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(ahahaIku.flags.includes('truncated_reactive'));
        assert.strictEqual(ahahaIku.text, FIX.ahahaIkuOkZh);

        const ahahaFeel = sanitize.sanitizeMtCueText(FIX.ahahaFeelBadZh, FIX.ahahaFeelJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(ahahaFeel.flags.includes('truncated_reactive'));
        assert.strictEqual(ahahaFeel.text, FIX.ahahaFeelOkZh);

        const trail = sanitize.sanitizeMtCueText(FIX.trailIkuBadZh, FIX.trailIkuJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(trail.flags.includes('truncated_reactive'));
        assert.strictEqual(trail.text, FIX.trailIkuOkZh);

        const ikemen = sanitize.correctJaAsrDomainMishears(FIX.ikemenChinJa);
        assert.ok(ikemen.changed);
        assert.strictEqual(ikemen.text, FIX.ikemenChinFixed);

        const ikucha = sanitize.correctJaAsrDomainMishears(FIX.ikuchaDupJa);
        assert.ok(ikucha.changed);
        assert.strictEqual(ikucha.text, FIX.ikuchaDupFixed);
    });

    it('recovers adult dialogue blanked to ellipsis / source-echo', () => {
        const ja = FIX.wantSexDayJa;
        const ok = FIX.wantSexDayOkZh;
        for (const bad of ['…', '...', '', '表示省略或遮挡的内容', ja]) {
            const out = sanitize.sanitizeMtCueText(bad, ja, { contentProfile: 'av_soft' });
            assert.strictEqual(out.text, ok, `input=${JSON.stringify(bad)}`);
            assert.ok(out.flags.includes('blank_adult_recover'));
        }
        // Mid-scene fake greeting blanks stay as ellipsis
        const greet = sanitize.sanitizeMtCueText('早上好。', 'おはようございます。', {
            contentProfile: 'av_soft',
            cueIndex: 100,
            totalCues: 200,
        });
        assert.strictEqual(greet.text, '…');
        assert.ok(greet.flags.includes('fake_greeting'));
    });

    it('corrects MIDA-728 sex euphemism / iku-as-shoot / chin-chick / chu trunc', () => {
        const sex = sanitize.correctZhDomainMistranslations(FIX.sexEuphemBadZh, FIX.sexEuphemJa);
        assert.ok(sex.changed);
        assert.strictEqual(sex.text, FIX.sexEuphemOkZh);

        const asa = sanitize.correctZhDomainMistranslations(FIX.asaSexBadZh, FIX.asaSexJa);
        assert.ok(asa.changed);
        assert.strictEqual(asa.text, FIX.asaSexOkZh);

        const iku = sanitize.correctZhDomainMistranslations(FIX.ikuShootBadZh, FIX.ikuShootJa);
        assert.ok(iku.changed || iku.text === FIX.ikuShootOkZh);
        assert.strictEqual(iku.text, FIX.ikuShootOkZh);

        const chin = sanitize.correctZhDomainMistranslations(FIX.chinChickBadZh, FIX.chinChickJa);
        assert.ok(chin.changed);
        assert.strictEqual(chin.text, FIX.chinChickOkZh);

        const omanko = sanitize.correctZhDomainMistranslations(FIX.omankoBadZh, FIX.omankoJa);
        assert.ok(omanko.changed);
        assert.strictEqual(omanko.text, FIX.omankoOkZh);

        const chu = sanitize.sanitizeMtCueText(FIX.chuBadZh, FIX.chuLineJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(chu.flags.includes('truncated_reactive'));
        assert.strictEqual(chu.text, FIX.chuOkZh);

        const blank = sanitize.sanitizeMtCueText('…', FIX.wantSexDayJa, {
            contentProfile: 'av_soft',
        });
        assert.strictEqual(blank.text, FIX.wantSexDayOkZh);
    });

    it('recovers MBDD-2185 blank / trunc stubs and negation flips', () => {
        const oliver = sanitize.sanitizeMtCueText('…', FIX.oliverFeelJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(oliver.flags.includes('blank_adult_recover'));
        assert.strictEqual(oliver.text, FIX.oliverFeelOkZh);

        const genki = sanitize.sanitizeMtCueText('哥哥，', FIX.genkiNatteJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(genki.flags.includes('truncated_reactive'));
        assert.strictEqual(genki.text, FIX.genkiNatteOkZh);

        const itazura = sanitize.sanitizeMtCueText('哥哥，', FIX.itazuraJa, {
            contentProfile: 'av_soft',
        });
        assert.strictEqual(itazura.text, FIX.itazuraOkZh);

        const hora = sanitize.sanitizeMtCueText('来，', FIX.horaGenkiJa, {
            contentProfile: 'av_soft',
        });
        assert.strictEqual(hora.text, FIX.horaGenkiOkZh);

        const kasa = sanitize.sanitizeMtCueText('完了，', FIX.kasanatteruJa, {
            contentProfile: 'av_soft',
        });
        assert.strictEqual(kasa.text, FIX.kasanatteruOkZh);

        const naka = sanitize.correctZhDomainMistranslations(FIX.nakanaideBadZh, FIX.nakanaideJa);
        assert.ok(naka.changed);
        assert.strictEqual(naka.text, FIX.nakanaideOkZh);

        const meccha = sanitize.correctZhDomainMistranslations(FIX.mecchaIiBadZh, FIX.mecchaIiJa);
        assert.ok(meccha.changed);
        assert.strictEqual(meccha.text, FIX.mecchaIiOkZh);

        const nayama = sanitize.sanitizeMtCueText(FIX.nayamashiiBadZh, FIX.nayamashiiJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(nayama.flags.includes('truncated_reactive'));
        assert.strictEqual(nayama.text, FIX.nayamashiiOkZh);
    });

    it('corrects YUJ-069 ASR / adult blanks / sefri / chin-dup / chappy', () => {
        const asrChin = sanitize.correctJaAsrDomainMishears(FIX.ochinchinWaitJa);
        assert.ok(asrChin.changed);
        assert.strictEqual(asrChin.text, FIX.ochinchinWaitFixedJa);

        const asrSefri = sanitize.correctJaAsrDomainMishears(`うん。 ${FIX.shifureJa}${FIX.sefriSexJaSuffix}`);
        assert.ok(asrSefri.changed);
        assert.ok(asrSefri.text.includes(FIX.sefriJa));
        assert.ok(!asrSefri.text.includes(FIX.shifureJa));

        const blankNipple = sanitize.sanitizeMtCueText('…', FIX.nippleChinkoBlankJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(blankNipple.flags.includes('blank_adult_recover') || blankNipple.flags.includes('truncated_reactive'));
        assert.strictEqual(blankNipple.text, FIX.nippleChinkoOkZh);

        const blankWait = sanitize.sanitizeMtCueText('…', FIX.ochinchinWaitJa, {
            contentProfile: 'av_soft',
        });
        assert.strictEqual(blankWait.text, FIX.ochinchinWaitOkZh);

        const blankChappy = sanitize.sanitizeMtCueText('…', FIX.chappyCallJa, {
            contentProfile: 'av_soft',
        });
        assert.strictEqual(blankChappy.text, FIX.chappyCallOkZh);

        const thanks = sanitize.sanitizeMtCueText(FIX.chappyThanksBadZh, FIX.chappyThanksJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(thanks.flags.includes('truncated_reactive'));
        assert.strictEqual(thanks.text, FIX.chappyThanksOkZh);

        const nameru = sanitize.correctZhDomainMistranslations(FIX.nameruWakeBadZh, FIX.nameruWakeJa);
        assert.ok(nameru.changed);
        assert.strictEqual(nameru.text, FIX.nameruWakeOkZh);

        const chin = sanitize.correctZhDomainMistranslations(FIX.chinDupBadZh, FIX.chinDupJa);
        assert.ok(chin.changed);
        assert.strictEqual(chin.text, FIX.chinDupOkZh);

        const iku = sanitize.correctZhDomainMistranslations(FIX.ikuNippleBadZh, FIX.ikuNippleJa);
        assert.ok(iku.changed);
        assert.strictEqual(iku.text, FIX.ikuNippleOkZh);
    });

    it('batch residuals: hira-chin / ikusou / torottoro / ouchin ASR / blank iku', () => {
        const chin = sanitize.correctZhDomainMistranslations(FIX.hiraChinBadZh, FIX.hiraChinJa);
        assert.ok(chin.changed);
        assert.strictEqual(chin.text, FIX.hiraChinOkZh);

        const ikuSou = sanitize.correctZhDomainMistranslations(FIX.ikuSouBadZh, FIX.ikuSouJa);
        assert.ok(ikuSou.changed || RX.shotOrAbout().test(ikuSou.text));
        assert.strictEqual(ikuSou.text, FIX.ikuSouOkZh);

        const ika = sanitize.correctZhDomainMistranslations(FIX.ikaSareBadZh, FIX.ikaSareJa);
        assert.ok(ika.changed || RX.shotOrAbout().test(ika.text));
        assert.strictEqual(ika.text, FIX.ikaSareOkZh);

        const balls = sanitize.correctZhDomainMistranslations(FIX.ballsChinBadZh, FIX.ballsChinJa);
        assert.ok(balls.changed);
        assert.strictEqual(balls.text, FIX.ballsChinOkZh);

        const toro = sanitize.correctZhDomainMistranslations(FIX.torottoroBadZh, FIX.torottoroJaFix);
        assert.ok(toro.changed);
        assert.strictEqual(toro.text, FIX.torottoroOkZh);

        const asr = sanitize.correctJaAsrDomainMishears(FIX.ouchinJa);
        assert.ok(asr.changed);
        assert.strictEqual(asr.text, FIX.ouchinFixed);
        const ouchin = sanitize.correctZhDomainMistranslations(FIX.ouchinBadZh, asr.text);
        assert.ok(ouchin.changed);
        assert.strictEqual(ouchin.text, FIX.ouchinOkZh);

        const blank = sanitize.sanitizeMtCueText('…', FIX.blankIkuJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(blank.flags.includes('blank_adult_recover') || blank.flags.includes('truncated_reactive'));
        assert.strictEqual(blank.text, FIX.blankIkuOkZh);
    });

    it('CAWD-999 / ADN-801: milk / view-spurt / choudai / iku-go / blanks', () => {
        const milk = sanitize.correctZhDomainMistranslations(FIX.chinpoMilkBadZh, FIX.chinpoMilkJa);
        assert.ok(milk.changed);
        assert.strictEqual(milk.text, FIX.chinpoMilkOkZh);

        const hold = sanitize.correctZhDomainMistranslations(FIX.cantHoldMilkBadZh, FIX.cantHoldMilkJa);
        assert.ok(hold.changed);
        assert.strictEqual(hold.text, FIX.cantHoldMilkOkZh);

        const view = sanitize.correctZhDomainMistranslations(FIX.viewSpurtBadZh, FIX.viewSpurtJa);
        assert.ok(view.changed);
        assert.strictEqual(view.text, FIX.viewSpurtOkZh);

        const choudai = sanitize.correctZhDomainMistranslations(FIX.choudaiHallBadZh, FIX.choudaiHallJa);
        assert.ok(choudai.changed);
        assert.strictEqual(choudai.text, FIX.choudaiHallOkZh);

        const itta = sanitize.correctZhDomainMistranslations(FIX.ittaBadZh, FIX.ittaJa);
        assert.ok(itta.changed);
        assert.strictEqual(itta.text, FIX.ittaOkZh);

        const ikitai = sanitize.correctZhDomainMistranslations(FIX.ikitaiBadZh, FIX.ikitaiJa);
        assert.ok(ikitai.changed);
        assert.strictEqual(ikitai.text, FIX.ikitaiOkZh);

        const ikuBare = sanitize.correctZhDomainMistranslations(FIX.ikuBareBadZh, FIX.ikuBareJa);
        assert.ok(ikuBare.changed);
        assert.strictEqual(ikuBare.text, FIX.ikuBareOkZh);

        const thanks = sanitize.sanitizeMtCueText('…', FIX.arigatouHaiJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(thanks.flags.includes('blank_adult_recover') || thanks.flags.includes('truncated_reactive'));
        assert.strictEqual(thanks.text, FIX.arigatouHaiOkZh);

        const dame = sanitize.sanitizeMtCueText('…', FIX.mouDameJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(dame.flags.includes('blank_adult_recover') || dame.flags.includes('truncated_reactive'));
        assert.strictEqual(dame.text, FIX.mouDameOkZh);

        const warui = sanitize.sanitizeMtCueText('…', FIX.kimochiWaruiJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(warui.flags.includes('blank_adult_recover') || warui.flags.includes('truncated_reactive'));
        assert.strictEqual(warui.text, FIX.kimochiWaruiOkZh);

        const moan = sanitize.sanitizeMtCueText('…', FIX.moanBlankJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(moan.flags.includes('blank_adult_recover') || moan.flags.includes('truncated_reactive'));
        assert.strictEqual(moan.text, FIX.moanBlankOkZh);
    });

    it('ADN-798/791 + residuals: milk ASR / nakadashi / sefri / iku-start / blanks', () => {
        const chinpaAsr = sanitize.correctJaAsrDomainMishears(FIX.chinpaMilkJa);
        assert.ok(chinpaAsr.changed);
        assert.strictEqual(chinpaAsr.text, FIX.chinpaMilkFixedJa);
        const chinpa = sanitize.correctZhDomainMistranslations(FIX.chinpaMilkBadZh, chinpaAsr.text);
        assert.ok(chinpa.changed);
        assert.strictEqual(chinpa.text, FIX.chinpaMilkOkZh);

        const coatAsr = sanitize.correctJaAsrDomainMishears(FIX.coatMilkJa);
        assert.ok(coatAsr.changed);
        assert.strictEqual(coatAsr.text, FIX.coatMilkFixedJa);
        const coat = sanitize.correctZhDomainMistranslations(FIX.coatMilkBadZh, coatAsr.text);
        assert.ok(coat.changed);
        assert.strictEqual(coat.text, FIX.coatMilkOkZh);

        const hard = sanitize.correctZhDomainMistranslations(FIX.hardOchinBadZh, FIX.hardOchinJa);
        assert.ok(hard.changed);
        assert.strictEqual(hard.text, FIX.hardOchinOkZh);

        const nakaAsr = sanitize.correctJaAsrDomainMishears(FIX.nakadashiSexJa);
        assert.ok(nakaAsr.changed);
        assert.ok(nakaAsr.text.includes(opaque.T.nakadashiJa));
        const naka = sanitize.correctZhDomainMistranslations(FIX.nakadashiSexBadZh, nakaAsr.text);
        assert.ok(naka.changed);
        assert.strictEqual(naka.text, FIX.nakadashiSexOkZh);

        const seed = sanitize.correctZhDomainMistranslations(FIX.seedSexBadZh, FIX.seedSexJa);
        assert.ok(seed.changed);
        assert.strictEqual(seed.text, FIX.seedSexOkZh);

        const ikuStart = sanitize.correctZhDomainMistranslations(FIX.ikuStartBadZh, FIX.ikuStartJa);
        assert.ok(ikuStart.changed);
        assert.strictEqual(ikuStart.text, FIX.ikuStartOkZh);

        const dash = sanitize.correctZhDomainMistranslations(FIX.dashichauComeBadZh, FIX.dashichauComeJa);
        assert.ok(dash.changed);
        assert.strictEqual(dash.text, FIX.dashichauComeOkZh);

        const sefri = sanitize.correctZhDomainMistranslations(FIX.sefriLineBadZh, FIX.sefriLineJa);
        assert.ok(sefri.changed);
        assert.strictEqual(sefri.text, FIX.sefriLineOkZh);

        const kin = sanitize.correctZhDomainMistranslations(FIX.kintamaTestBadZh, FIX.kintamaTestJa);
        assert.ok(kin.changed);
        assert.strictEqual(kin.text, FIX.kintamaTestOkZh);

        const lick = sanitize.correctZhDomainMistranslations(FIX.lickDadBadZh, FIX.lickDadJa);
        assert.ok(lick.changed);
        assert.strictEqual(lick.text, FIX.lickDadOkZh);

        const ugok = sanitize.sanitizeMtCueText('…', FIX.ugokanaiBlankJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(ugok.flags.includes('blank_adult_recover') || ugok.flags.includes('truncated_reactive'));
        assert.strictEqual(ugok.text, FIX.ugokanaiBlankOkZh);
    });

    it('expands adult domain: orgasm/erect/oral/squirt/blanks', () => {
        const zec = sanitize.correctZhDomainMistranslations(FIX.zecchouBadZh, FIX.zecchouJa);
        assert.ok(zec.changed);
        assert.strictEqual(zec.text, FIX.zecchouOkZh);

        const erect = sanitize.correctZhDomainMistranslations(FIX.erectLineBadZh, FIX.erectLineJa);
        assert.ok(erect.changed);
        assert.strictEqual(erect.text, FIX.erectLineOkZh);

        const nakaOnly = sanitize.correctZhDomainMistranslations(FIX.nakaOnlyBadZh, FIX.nakaOnlyJa);
        assert.ok(nakaOnly.changed);
        assert.strictEqual(nakaOnly.text, FIX.nakaOnlyOkZh);

        const nakaIn = sanitize.correctZhDomainMistranslations(FIX.nakaInBadZh, FIX.nakaInJa);
        assert.ok(nakaIn.changed);
        assert.strictEqual(nakaIn.text, FIX.nakaInOkZh);

        const fella = sanitize.correctZhDomainMistranslations(FIX.fellaLineBadZh, FIX.fellaLineJa);
        assert.ok(fella.changed);
        assert.strictEqual(fella.text, FIX.fellaLineOkZh);

        const kunni = sanitize.correctZhDomainMistranslations(FIX.kunniLineBadZh, FIX.kunniLineJa);
        assert.ok(kunni.changed);
        assert.strictEqual(kunni.text, FIX.kunniLineOkZh);

        const tekoki = sanitize.correctZhDomainMistranslations(FIX.tekokiLineBadZh, FIX.tekokiLineJa);
        assert.ok(tekoki.changed);
        assert.strictEqual(tekoki.text, FIX.tekokiLineOkZh);

        const shio = sanitize.correctZhDomainMistranslations(FIX.shioLineBadZh, FIX.shioLineJa);
        assert.ok(shio.changed);
        assert.strictEqual(shio.text, FIX.shioLineOkZh);

        const gok = sanitize.correctZhDomainMistranslations(FIX.gokkunLineBadZh, FIX.gokkunLineJa);
        assert.ok(gok.changed);
        assert.strictEqual(gok.text, FIX.gokkunLineOkZh);

        const mango = sanitize.correctZhDomainMistranslations(FIX.mangoLineBadZh, FIX.mangoLineJa);
        assert.ok(mango.changed);
        assert.strictEqual(mango.text, FIX.mangoLineOkZh);

        const samen = sanitize.correctZhDomainMistranslations(FIX.samenLineBadZh, FIX.samenLineJa);
        assert.ok(samen.changed);
        assert.strictEqual(samen.text, FIX.samenLineOkZh);

        const asrFella = sanitize.correctJaAsrDomainMishears(FIX.fellaAsrJa);
        assert.ok(asrFella.changed);
        assert.strictEqual(asrFella.text, FIX.fellaAsrFixed);

        const asrTekoki = sanitize.correctJaAsrDomainMishears(FIX.tekokiAsrJa);
        assert.ok(asrTekoki.changed);
        assert.strictEqual(asrTekoki.text, FIX.tekokiAsrFixed);

        for (const [ja, ok] of [
            [FIX.yameteBlankJa, FIX.yameteBlankOkZh],
            [FIX.nakaInJa, FIX.nakaInOkZh],
            [FIX.ireteBlankJa, FIX.ireteBlankOkZh],
            [FIX.fukakuBlankJa, FIX.fukakuBlankOkZh],
            [FIX.ikuQBlankJa, FIX.ikuQBlankOkZh],
        ]) {
            const blank = sanitize.sanitizeMtCueText('…', ja, { contentProfile: 'av_soft' });
            assert.ok(
                blank.flags.includes('blank_adult_recover') || blank.flags.includes('truncated_reactive'),
                ja,
            );
            assert.strictEqual(blank.text, ok);
        }
    });

    it('ADN-801 blank recover: chew / growl / address / truncated insert', () => {
        const av = { contentProfile: 'av_soft', smartTranslateFaithfulTone: true };
        const cases = [
            ['むぐむぐ…', '嗯嗯'],
            ['モグモグ', '嗯嗯'],
            ['ガルルルル…', '呜呜'],
            ['ああ、そうだ', '啊，是啊'],
            ['いいです、ほら。', '可以，你看'],
            ['はぁ…はぁ…かわいい', '哈…，好可爱'],
            ['んむぅ…あむぅ…', '嗯嗯'],
            ['オオォォッ!', '哦~~！'],
            ['ジー…', '盯……'],
            ['あひっ、ひっ…!', '啊啊'],
            ['ああ、隊長。', '啊，队长'],
            ['ねえ、てんつー', '喂，てんつー'],
            ['はぁ…だんなら…もっと入れて…', '哈…，那就再插进来'],
        ];
        for (const [ja, ok] of cases) {
            const blank = sanitize.sanitizeMtCueText(ja.includes('入れて') ? '哈…' : '…', ja, av);
            assert.ok(
                blank.flags.includes('blank_adult_recover') || blank.flags.includes('truncated_reactive'),
                `${ja} → ${blank.text}`,
            );
            assert.strictEqual(blank.text, ok, ja);
        }
    });

    it('HODV-22089 blank recover: command / master greeting / damn / laugh', () => {
        const av = { contentProfile: 'av_soft', smartTranslateFaithfulTone: true, cueIndex: 100 };
        const cases = [
            ['かしこまりました…', '遵命'],
            ['はあっ…くそっ', '哈…，该死'],
            ['大丈夫だってそんなこと気にしなくって', '没关系的，别在意那种事'],
            ['おはようございます、ご主人様', '早上好，主人'],
            ['フフフフフ…', '呵呵'],
            ['ぐびぐびぉ…', '嗯嗯'],
            ['あ… あぐううっ…!', '啊…'],
            ['いいです…', '可以'],
            ['えっと…', '那个…'],
        ];
        for (const [ja, ok] of cases) {
            const blank = sanitize.sanitizeMtCueText('…', ja, av);
            assert.ok(
                blank.flags.includes('blank_adult_recover') || blank.flags.includes('truncated_reactive'),
                `${ja} → ${blank.text}`,
            );
            assert.strictEqual(blank.text, ok, ja);
        }
    });

    it('skip-class discourse / bite / growl: common LLM miss patterns', () => {
        const av = { contentProfile: 'av_soft', smartTranslateFaithfulTone: true };
        const cases = [
            ['いや…', '不'],
            ['でも…', '但是'],
            ['だから…', '所以'],
            ['じゃあ…', '那'],
            ['じゃあ、どうぞ', '那就请'],
            ['ありがとね、君', '谢谢你啊'],
            ['聞こえないって…', '听不见'],
            ['やっぱり…', '果然'],
            ['な…', '呐'],
            ['はむっ', '嗯嗯'],
            ['はむはむ…', '嗯嗯'],
            ['んぶっ!', '嗯嗯'],
            ['ダメ…', '不行'],
            ['駄目だよ', '不行'],
            ['お願いします', '拜托了'],
            ['グルルル…ッ!', '呜呜'],
            ['ジーッ', '盯'],
            ['えー…', '诶'],
            ['そうか', '是吗'],
            ['それじゃあ', '那么'],
            ['それじゃ', '那么'],
            ['とりあえず', '先'],
            ['とにかく', '总之'],
            ['つまり', '也就是说'],
            // Soft-AV blank-recover stubs (MIKR-108/122 high-ellipsis class)
            ['はーい', '好的'],
            ['はいはい', '好好'],
            ['そうそう', '对对'],
            ['すまん', '抱歉'],
            ['オッケー', '好的'],
            ['ねえねえ…', '喂喂'],
            ['練習だよ?', '是练习哦？'],
            ['お別れです', '要分别了'],
            ['舐めてよ、ね?', '舔我嘛'],
            ['はぁ、はぁ…舐めてよ、ね?', '舔我嘛'],
            // Lexical blank leftovers (plan=recover)
            ['え、もちろんだよ', '当然了'],
            ['正解', '答对了'],
            ['そっか', '这样啊'],
            ['どうも。', '谢谢'],
            ['どうだった?', '怎么样？'],
            ['あ、はい、ありがとうございます', '好的，谢谢'],
            ['だよ…', '是啊'],
            ['そうだ', '对了'],
            ['はいよ', '好的'],
            ['あ、はい。', '啊，好的'],
            ['全然です。', '完全没有'],
            ['もういいです…', '够了'],
            ['なんだ?', '什么啊？'],
            ['よ、おはよう', '早啊'],
            ['誰?', '谁？'],
            ['すいません、ちょっと失礼します', '不好意思，失礼了'],
        ];
        for (const [ja, ok] of cases) {
            const blank = sanitize.sanitizeMtCueText('…', ja, av);
            assert.ok(blank.text && blank.text !== '…', `${ja} → ${blank.text}`);
            // Trailing …… may be trimmed by pollution cleanup; accept stem match.
            const got = String(blank.text).replace(/[…·.。]+$/g, '');
            assert.strictEqual(got, ok, ja);
        }
        // Filler 嗯嗯 on discourse JA must recover to the short table gloss (not stay …)
        assert.strictEqual(
            sanitize.sanitizeMtCueText('嗯嗯', 'それじゃあ', av).text.replace(/[…·.。]+$/g, ''),
            '那么',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('嗯嗯', 'つまり', av).text.replace(/[…·.。]+$/g, ''),
            '也就是说',
        );
        assert.ok(!/要射了|要去了/.test(
            sanitize.sanitizeMtCueText('…', 'じゃあね', av).text,
        ));
        assert.ok(
            /再见/.test(sanitize.sanitizeMtCueText('…', 'じゃあね', av).text),
            sanitize.sanitizeMtCueText('…', 'じゃあね', av).text,
        );
        // Bad hybrid drafts (not blank) — soft dialogue polish
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那就', 'じゃあ、どうぞ', av).text.replace(/[…·.。]+$/g, ''),
            '那就请',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('谢谢你啊，你', 'ありがとね、君', av).text.replace(/[…·.。]+$/g, ''),
            '谢谢你啊',
        );
        assert.ok(
            !/^你说/.test(sanitize.sanitizeMtCueText('你说听不见…？…', '聞こえないって…', av).text),
            sanitize.sanitizeMtCueText('你说听不见…？…', '聞こえないって…', av).text,
        );
        assert.ok(
            /^呐，/.test(sanitize.sanitizeMtCueText('味，味噌煮青花鱼好好吃啊。', 'な、鯖の味噌煮美味いからな。', av).text),
            sanitize.sanitizeMtCueText('味，味噌煮青花鱼好好吃啊。', 'な、鯖の味噌煮美味いからな。', av).text,
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('最重要，的主线', '一番、メイ').text,
            '最重要的主线',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('䌷发来', '紬から').text,
            '紬发来',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('怎么会这样，？', 'どうして、？').text,
            '怎么会这样？',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('内，裤…', 'パンツ…').text,
            '内裤…',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('小，小穴…', 'おまんこ…').text,
            '小穴…',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('好…的…', 'はい…').text,
            '好的…',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh(
                '要是给那些工作上遇男性客人发病了…',
                'この仕事で出会う男性のお客様に発症しては…',
            ).text.includes('工作上遇到'),
            true,
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('喂，わたし', 'ねえ、わたし').text,
            '喂',
        );
        // Mixed kana+kanji nick (わた日酱) must not peel to 日酱 → remap わたひ酱
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('わた日酱', 'わたひちゃん').text,
            'わた日酱',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('わた日酱', 'わたひちゃん', { avSoft: true }).text,
            'わた日酱',
        );
        assert.ok(
            /わた日酱/.test(
                sanitize.sanitizeMtCueText('请看这边，わた日酱', 'わたひちゃん見て', { avSoft: true }).text,
            ),
        );
        // Same class: mixed さと美 / mid-cue pure-kana nick / false source_echo
        assert.strictEqual(
            sanitize.sanitizeMtCueText('さと美酱', 'さとみちゃん', { avSoft: true }).text,
            'さと美酱',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('さと美酱在吗', 'さとみちゃんいる？', { avSoft: true }).text,
            'さと美酱在吗',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('今天グマ酱来了', 'グマちゃんが来た', { avSoft: true }).text,
            '今天グマ酱来了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('喂，グマ酱', 'ねえ、グマちゃん', { avSoft: true }).text,
            '喂，グマ酱',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('カキ桑来了', 'カキさんが来た', { avSoft: true }).text,
            '卡基桑来了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('ルカ桑', 'ルカさん', { avSoft: true }).text,
            '露卡桑',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('まこ酱来了', 'まこちゃんが来た', { avSoft: true }).text,
            'まこ酱来了',
        );
        // SFX / reduplicated kana mistranslated as「…酱」→ blank for re-MT
        assert.strictEqual(
            sanitize.recoverJaNicknameLeakZh('ぺちゃぺ酱', 'ぺちゃぺちゃ').text,
            '',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('ぺちゃぺ酱', 'ぺちゃぺちゃ', { avSoft: true }).text,
            '',
        );
        // Real nickname with ちゃん must not be blanked
        assert.strictEqual(
            sanitize.recoverJaNicknameLeakZh('まこ酱', 'まこちゃん').text,
            'まこ酱',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('最后唰唰', '最後しゃか').text,
            '最后…',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('她开始唰唰地动笔了…', '彼女はしゃかしゃかとペンを動かし始めました…').text,
            '她开始唰唰地动笔了…',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('。', 'こほん、').text,
            '',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('了', 'れました').text,
            '',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('的', 'ぐちゅぐちゅだよ。').text,
            '',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('急', 'いそ').text,
            '',
        );
        assert.strictEqual(
            sanitize.polishSoftDialogueArtifactsZh('迅', '迅さんが').text,
            '迅',
        );
        assert.ok(require('../src/js/subtitle-fluency-core').isFragmentCue('ぇ'));
        assert.ok(require('../src/js/subtitle-fluency-core').isFragmentCue('切'));
        assert.ok(require('../src/js/subtitle-fluency-core').isFragmentCue('卡'));
    });

    it('FNS/HODV residuals: grandpa halluc / private-part / heixiu / sefri false-pos', () => {
        const grandpa = sanitize.correctZhDomainMistranslations(FIX.ikuGrandpaBadZh, FIX.ikuGrandpaJa);
        assert.ok(grandpa.changed);
        assert.strictEqual(grandpa.text, FIX.ikuGrandpaOkZh);

        const priv = sanitize.correctZhDomainMistranslations(FIX.omankoPrivateBadZh, FIX.omankoPrivateJa);
        assert.ok(priv.changed);
        assert.strictEqual(priv.text, FIX.omankoPrivateOkZh);

        const heixiu = sanitize.correctZhDomainMistranslations(FIX.heixiuLineBadZh, FIX.heixiuLineJa);
        assert.ok(heixiu.changed);
        assert.strictEqual(heixiu.text, FIX.heixiuLineOkZh);

        const below = sanitize.correctZhDomainMistranslations(FIX.belowThingBadZh, FIX.belowLickJa);
        assert.ok(below.changed);
        assert.strictEqual(below.text, FIX.belowThingOkZh);

        const sefriFalse = sanitize.correctZhDomainMistranslations(FIX.sefriFalseZh, FIX.sefriFalseJa);
        assert.ok(!sefriFalse.changed || !String(sefriFalse.text).includes('炮友'));
        assert.strictEqual(sefriFalse.text, FIX.sefriFalseZh);

        const erect = sanitize.correctZhDomainMistranslations(FIX.erectShootBadZh, FIX.erectShootJa);
        assert.ok(erect.changed);
        assert.strictEqual(erect.text, FIX.erectShootOkZh);

        const milk = sanitize.correctZhDomainMistranslations(FIX.milkOnlyBadZh, FIX.milkOnlyJa);
        assert.ok(milk.changed);
        assert.strictEqual(milk.text, FIX.milkOnlyOkZh);

        const oji = sanitize.correctJaAsrDomainMishears(FIX.ojiChinAsrJa);
        assert.ok(oji.changed);
        assert.strictEqual(oji.text, FIX.ojiChinAsrFixed);

        // existing sefri truncation still works
        const sefri = sanitize.correctZhDomainMistranslations(FIX.sefriLineBadZh, FIX.sefriLineJa);
        assert.ok(sefri.changed);
        assert.strictEqual(sefri.text, FIX.sefriLineOkZh);
    });

    it('ADN-791: itchau-start / iku-done / penis / irete / jugyou ASR / dechai', () => {
        const itchau = sanitize.correctZhDomainMistranslations(FIX.itchaunStartBadZh, FIX.itchaunStartJa);
        assert.ok(itchau.changed);
        assert.strictEqual(itchau.text, FIX.itchaunStartOkZh);

        const done = sanitize.correctZhDomainMistranslations(FIX.ikuDoneBadZh, FIX.ikuDoneJa);
        assert.ok(done.changed);
        assert.strictEqual(done.text, FIX.ikuDoneOkZh);

        const penis = sanitize.correctZhDomainMistranslations(FIX.chinPenisBadZh, FIX.chinPenisJa);
        assert.ok(penis.changed);
        assert.strictEqual(penis.text, FIX.chinPenisOkZh);

        const irete = sanitize.correctZhDomainMistranslations(FIX.iretePleaseBadZh, FIX.iretePleaseJa);
        assert.ok(irete.changed);
        assert.strictEqual(irete.text, FIX.iretePleaseOkZh);

        const jugyouAsr = sanitize.correctJaAsrDomainMishears(FIX.jugyouAsrJa);
        assert.ok(jugyouAsr.changed);
        assert.strictEqual(jugyouAsr.text, FIX.jugyouAsrFixed);
        const jugyou = sanitize.correctZhDomainMistranslations(FIX.jugyouBadZh, jugyouAsr.text);
        assert.ok(jugyou.changed);
        assert.strictEqual(jugyou.text, FIX.jugyouOkZh);

        const dechaiAsr = sanitize.correctJaAsrDomainMishears(FIX.dechaiJa);
        assert.ok(dechaiAsr.changed);
        assert.strictEqual(dechaiAsr.text, FIX.dechaiFixed);
        const dechai = sanitize.correctZhDomainMistranslations(FIX.dechaiBadZh, dechaiAsr.text);
        assert.ok(dechai.changed);
        assert.strictEqual(dechai.text, FIX.dechaiOkZh);

        const kuchun = sanitize.sanitizeMtCueText('…', FIX.kuchunBlankJa, { contentProfile: 'av_soft' });
        assert.ok(kuchun.flags.includes('wet_sfx') || kuchun.flags.includes('wet_sfx_ja'));
        assert.ok(kuchun.text === '…' || kuchun.text === '');
    });

    it('ADN-798: Sakura trunc / anatomy halluc / wet SFX / moan remap', () => {
        const kirei = sanitize.sanitizeMtCueText('来吧', 'キれいだよ、ミカ…', {
            contentProfile: 'av_soft',
        });
        assert.ok(/漂亮/.test(kirei.text));

        const demo = sanitize.sanitizeMtCueText('不过', 'でも、綺麗だよ。', {
            contentProfile: 'av_soft',
        });
        assert.ok(/漂亮/.test(demo.text));

        const sugokirei = sanitize.sanitizeMtCueText('好厉害', 'すごきれいだ。', {
            contentProfile: 'av_soft',
        });
        assert.ok(/漂亮/.test(sugokirei.text));

        const meat = sanitize.sanitizeMtCueText(
            FIX.dadRodLineZh,
            'お父さんのだからいいんですよ…そんな…',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!meat.text.includes(opaque.T.meatRodZh));
        assert.ok(/爸爸/.test(meat.text));

        const hip = sanitize.sanitizeMtCueText(
            '这次是…我的屁股吗？ 怎幺了？',
            '今度は私の…気持ちいいですか?何を…',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!/屁股/.test(hip.text));
        assert.ok(/什么|怎么/.test(hip.text));

        const whyYao = sanitize.sanitizeMtCueText(
            '为什幺会这样？',
            'どうしてこうなるの？',
            { contentProfile: 'general' },
        );
        assert.strictEqual(whyYao.text, '为什么会这样？');

        const iachu = sanitize.sanitizeMtCueText('好厉害', 'いっ、いあちゅい', {
            contentProfile: 'av_soft',
        });
        assert.ok(iachu.text.includes(opaque.T.aboutToCumPlainZh));

        const moan = sanitize.sanitizeMtCueText('啊', 'はぁ、はぁ、はぁ…', {
            contentProfile: 'av_soft',
        });
        assert.ok(/哈…/.test(moan.text));

        const wetMix = sanitize.sanitizeMtCueText(
            '哈…，哈…',
            'はあっ、はあっ…すごいよ、ちゅるるっ',
            { contentProfile: 'av_soft' },
        );
        assert.ok(/好厉害/.test(wetMix.text));
        assert.ok(!/啾|噜/.test(wetMix.text));

        const growl = sanitize.sanitizeMtCueText('咕噜噜噜', 'グルルル…', {
            contentProfile: 'av_soft',
        });
        assert.ok(growl.text === '…' || growl.text === '');
    });

    it('av_soft strips wet oral SFX but keeps moans', () => {
        const drop = sanitize.sanitizeMtCueText('咕咚、咕咚…咕咚', '…ごくっ、ごくっ…ごくっ', {
            contentProfile: 'av_soft',
        });
        assert.ok(drop.flags.includes('wet_sfx') || drop.flags.includes('wet_sfx_ja'));
        assert.ok(drop.text === '…' || drop.text === '');

        const chuu = sanitize.sanitizeMtCueText('啾、啾、啾吧、啾', '…ちゅっ、ちゅっ、ちゅぱっ、ちゅっ', {
            contentProfile: 'av_soft',
        });
        assert.ok(chuu.flags.includes('wet_sfx'));
        assert.ok(chuu.text === '…' || chuu.text === '');

        const mixed = sanitize.sanitizeMtCueText('呼…啾…哈', 'ふぅ…ちゅっ…はぁ…', {
            contentProfile: 'av_soft',
        });
        assert.ok(mixed.flags.includes('wet_sfx'));
        assert.ok(!/啾/.test(mixed.text));
        assert.ok(/呼/.test(mixed.text) && /哈/.test(mixed.text));

        const moan = sanitize.sanitizeMtCueText('哈…哈…那…啊…哈', 'はぁ…はぁ…た…ぁ…はぁ…', {
            contentProfile: 'av_soft',
        });
        assert.ok(!moan.flags.includes('wet_sfx'));
        assert.ok(/哈/.test(moan.text));

        const kissVerb = sanitize.stripWetOralSfxFromJa('ちゅうして');
        assert.strictEqual(kissVerb.changed, false);
        assert.strictEqual(kissVerb.text, 'ちゅうして');

        // Wet-sounding nickname + honorific must not lose the stem (PPPE-446 sample)
        const chupuKun = sanitize.stripWetOralSfxFromJa('ちゅぷくん、痛くないか?');
        assert.strictEqual(chupuKun.changed, false);
        assert.ok(chupuKun.text.includes('ちゅぷくん'), chupuKun.text);
        assert.ok(chupuKun.text.includes('痛くない'), chupuKun.text);

        const chupuSfx = sanitize.stripWetOralSfxFromJa('ちゅぷん…んっ…');
        assert.ok(chupuSfx.changed);
        assert.ok(!/ちゅぷ/.test(chupuSfx.text), chupuSfx.text);

        // PRED-890: じゅばんだ is lexical remnant, not wet SFX じゅばば…
        const jubanda = sanitize.stripWetOralSfxFromJa('じゅばんだ…ああイっちゃう…うううっ… んっ');
        assert.strictEqual(jubanda.changed, false, jubanda.text);
        assert.ok(jubanda.text.includes('じゅばんだ'), jubanda.text);
        const jubaba = sanitize.stripWetOralSfxFromJa('じゅばばばばばばっ!');
        assert.ok(jubaba.changed);
        assert.ok(!/じゅば/.test(jubaba.text), jubaba.text);
    });

    it('MIDA-762: male-genital / dekachin-size / kintama-epididymis / porchio', () => {
        const genital = sanitize.correctZhDomainMistranslations(FIX.maleGenitalBadZh, FIX.maleGenitalJa);
        assert.ok(genital.changed);
        assert.strictEqual(genital.text, FIX.maleGenitalOkZh);

        const deka = sanitize.correctZhDomainMistranslations(FIX.dekaSizeBadZh, FIX.dekaSizeJa);
        assert.ok(deka.changed);
        assert.strictEqual(deka.text, FIX.dekaSizeOkZh);

        const kin = sanitize.correctZhDomainMistranslations(FIX.kintamaEpiBadZh, FIX.kintamaEpiJa);
        assert.ok(kin.changed);
        assert.strictEqual(kin.text, FIX.kintamaEpiOkZh);

        const porchio = sanitize.correctZhDomainMistranslations(FIX.porchioBadZh, FIX.porchioLineJa);
        assert.ok(porchio.changed);
        assert.strictEqual(porchio.text, FIX.porchioOkZh);

        const cue = sanitize.sanitizeMtCueText(
            FIX.clinicalRubZh,
            FIX.chinpoRubJa,
            { contentProfile: 'av_soft' },
        );
        assert.ok(cue.changed);
        assert.ok(cue.text.includes(opaque.T.meatRodZh));
        assert.ok(!cue.text.includes(opaque.T.genitalZh));

        // Compound clinical MT without ochin JA (ASR garbage cue)
        const compound = sanitize.correctZhDomainMistranslations(
            FIX.compoundGenitalBadZh,
            'っぱいさこつりつけていいこれ',
        );
        assert.ok(compound.changed);
        assert.strictEqual(compound.text, FIX.compoundGenitalOkZh);

        // Truncated カチン ASR tail
        const kachin = sanitize.correctZhDomainMistranslations(
            FIX.kachinGenitalBadZh,
            FIX.kachinGenitalJa,
        );
        assert.ok(kachin.changed);
        assert.strictEqual(kachin.text, FIX.kachinGenitalOkZh);

        // Anatomy → penis gender-flip
        const omanko = sanitize.correctZhDomainMistranslations(
            FIX.omankoPenisBadZh,
            FIX.omankoPenisJa,
        );
        assert.ok(omanko.changed);
        assert.strictEqual(omanko.text, FIX.omankoPenisOkZh);

        // Dual-phrase collapse: clinical compound → big rod (not duplicated)
        const dual = sanitize.sanitizeMtCueText(
            FIX.dualClinicalZh,
            FIX.dualClinicalJa,
            { contentProfile: 'av_soft' },
        );
        assert.ok(dual.changed);
        assert.strictEqual(dual.text, FIX.dualClinicalOkZh);
    });

    it('keeps clinical rod remaps without reopening ADN-798 hallucination strip', () => {
        // ADN-798: invented anatomy with no JA rod cue → strip
        const halluc = sanitize.sanitizeMtCueText(
            FIX.dadRodLineZh,
            'お父さんのだからいいんですよ…そんな…',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!halluc.text.includes(opaque.T.meatRodZh));
        assert.ok(/爸爸/.test(halluc.text));

        // MIDA-762: clinical ZH → colloquial rod must survive even when JA ASR lost cue
        const clinical = sanitize.correctZhDomainMistranslations(
            FIX.compoundGenitalBadZh,
            'っぱいさこつりつけていいこれ',
        );
        assert.ok(clinical.changed);
        assert.strictEqual(clinical.text, FIX.compoundGenitalOkZh);
        assert.ok(!clinical.flags.includes('domain_hallucination'));

        const truncated = sanitize.sanitizeMtCueText(
            FIX.kachinGenitalBadZh,
            FIX.kachinGenitalJa,
            { contentProfile: 'av_soft' },
        );
        assert.ok(truncated.changed);
        assert.strictEqual(truncated.text, FIX.kachinGenitalOkZh);
    });

    it('batch-0811pm: clinical vagina/penis soft remap + latin SFX / pinyin blank', () => {
        const av = { contentProfile: 'av_soft' };
        const vagina = sanitize.sanitizeMtCueText(dOpaque('5L2g6Zi06YGT6YeM55yf55qE5aW954Ot'), '熱い身体は', av);
        assert.ok(vagina.text.includes(dOpaque('5bCP56m0')) && !vagina.text.includes(dOpaque('6Zi06YGT')), vagina.text);

        const yinbu = sanitize.sanitizeMtCueText(dOpaque('5oiR6KaB55yL55yL5L2g55qE6Zi06YOo5ZWK'), '見せて', av);
        assert.ok(yinbu.text.includes(dOpaque('5bCP56m0')) && !yinbu.text.includes(dOpaque('6Zi06YOo')), yinbu.text);

        const penis = sanitize.sanitizeMtCueText(dOpaque('5bey57uP5YOP5oiR55qE6Zi06IyO5b2i54q25LqG77yf'), 'もう俺の形になってる？', av);
        assert.ok(penis.text.includes(dOpaque('6IKJ5qOS')) && !penis.text.includes(dOpaque('6Zi06IyO')), penis.text);

        const glans = sanitize.sanitizeMtCueText(dOpaque('6Zi06IyO5aS05aW95pWP5oSf'), '亀頭が', av);
        assert.strictEqual(glans.text, dOpaque('6b6f5aS05aW95pWP5oSf'));

        const lick = sanitize.sanitizeMtCueText('再舔舔', 'こっちも…こっちも舐めて…', av);
        assert.ok(/这边也/.test(lick.text), lick.text);

        const boeh = sanitize.sanitizeMtCueText('Boeh~', 'ん、ぁ…', av);
        assert.ok(boeh.flags.includes('latin_garbage') || !/Boeh/i.test(boeh.text), boeh.text);

        const yuk = sanitize.sanitizeMtCueText('哈 Yuk~', 'はぁ…', av);
        assert.ok(!/Yuk/i.test(yuk.text), yuk.text);

        assert.ok(sanitize.isLatinGarbageZh('Ima zhào liu le shéyo?', 'ち、ちっ、ちっ…'));
        const pinyin = sanitize.sanitizeMtCueText('Ima zhào liu le shéyo?', 'ち、ちっ、ちっ…', av);
        assert.ok(!/zhào|Ima/i.test(pinyin.text), pinyin.text);
    });

    it('batch-0811eve: mixed bump/_killchan strip + 出され/chinchin stubs', () => {
        const av = { contentProfile: 'av_soft' };
        const bump = sanitize.sanitizeMtCueText('嗯 bump… bump', 'ぉ…あふぃ', av);
        assert.ok(!/bump/i.test(bump.text), bump.text);
        assert.ok(/嗯/.test(bump.text), bump.text);

        const kill = sanitize.sanitizeMtCueText('_killchan…', 'ワザル?', av);
        assert.ok(!/killchan/i.test(kill.text), kill.text);

        const dashite = sanitize.sanitizeMtCueText(
            dOpaque('5ZWK5ZWK5b+r5YGc5LiL5ZWK5oiR6KaB5bCE5LqG5Ye65LiN5p2l5LqG'),
            dOpaque('44GC44GC44Gj44KE44KB44KN44GJ44Gj44Kk44OD44Gh44KD44GE4oCm5Ye644GV44KM44G+44Gb44Gj44Kk44Kv'),
            av,
        );
        assert.ok(/射出来/.test(dashite.text) && !/出不来/.test(dashite.text), dashite.text);
        assert.ok(!new RegExp(dOpaque('5bCE5LqG5bCE5Ye65p2l')).test(dashite.text), dashite.text);

        const touch = sanitize.sanitizeMtCueText('没摸呢', dOpaque('44Gh44KT44Gh44KT6Kem44Gj44Gm44Gq44GE44KI'), av);
        assert.ok(RX.meatRod().test(touch.text) && /没摸/.test(touch.text), touch.text);
    });

    it('batch-0811night: latin scrap widen + manko climax + hard-rod stub', () => {
        const av = { contentProfile: 'av_soft' };
        const umm = sanitize.sanitizeMtCueText('啊 umm 嗯嗯…', 'ん', av);
        assert.ok(!/umm/i.test(umm.text), umm.text);

        const hya = sanitize.sanitizeMtCueText('啊哟哟…hya ma hya ma…', 'もう我慢できてないじゃんずっと', av);
        assert.ok(!/hya|ma ma/i.test(hya.text), hya.text);

        const already = sanitize.sanitizeMtCueText('你 already 要回家了吗？', 'もう帰るの', av);
        assert.ok(/已经/.test(already.text) && !/already/i.test(already.text), already.text);

        const manko = sanitize.sanitizeMtCueText(
            '哈啊、哈啊',
            dOpaque('5LmF5Y+45pyX44GV44KT44Gu44GK44Gh44KT44G944Gn44KP44Gf44GX44KC44GK44G+44KT44GT44GE44Gj44Gh44KD4oCm'),
            av,
        );
        assert.ok(new RegExp(['去了', T.smallHoleZh].map(esc).join('|')).test(manko.text) && !RX.came().test(manko.text), manko.text);

        const hard = sanitize.sanitizeMtCueText('哥哥…', dOpaque('44GK44Gh44KT44Gh44KT56Gs44GE4oCm44GC44CB44GC44GE4oCm'), av);
        assert.ok(RX.meatRod().test(hard.text) && /硬/.test(hard.text), hard.text);

        const sfx = sanitize.sanitizeMtCueText('啊ひゅっ…啊、啊…', 'どうせよか何かの?', av);
        assert.ok(!/ひゅ/.test(sfx.text), sfx.text);
    });

    it('batch-engine-0811: English lemmas + under stubs + ロブA strip', () => {
        const av = { contentProfile: 'av_soft' };
        const impressive = sanitize.sanitizeMtCueText('好吧 真 impressive 啊', 'さあ、感心だ… ぉー', av);
        assert.ok(/令人佩服/.test(impressive.text) && !/impressive/i.test(impressive.text), impressive.text);

        const everyone = sanitize.sanitizeMtCueText('我给 everyone 都舔一遍', 'ほらみんなのも舐めてやるよ', av);
        assert.ok(/大家/.test(everyone.text) && !/everyone/i.test(everyone.text), everyone.text);

        const intro = sanitize.sanitizeMtCueText('我是渚', '渚です、よろしくお願いします', av);
        assert.ok(/请多指教/.test(intro.text), intro.text);

        const lick = sanitize.sanitizeMtCueText('亲一下', '一回すれ…一回舐めて', av);
        assert.strictEqual(lick.text, '舔一下');

        const oral = sanitize.sanitizeMtCueText('用嘴', '口で、口で舐めて欲しい', av);
        assert.ok(/舔/.test(oral.text), oral.text);

        const insert = sanitize.sanitizeMtCueText('不插', 'ぶちこんでやらない…入れてくださいんっ!', av);
        assert.ok(/插进来/.test(insert.text), insert.text);

        const hard = sanitize.sanitizeMtCueText('又伸', dOpaque('44GK44Gh44KT44Gh44KT44G+44Gf44GZ44KG44GE44Gq'), av);
        assert.ok(RX.meatRod().test(hard.text) && /硬/.test(hard.text), hard.text);

        const rob = sanitize.sanitizeMtCueText('啊，ロブA，你回来了。', 'あ、スヴェさんごめんあがってあがって!', av);
        assert.ok(!/ロブ/.test(rob.text) && /回来/.test(rob.text), rob.text);
    });

    it('leave 出ていく must not become climax 去了', () => {
        const av = { contentProfile: 'av_soft' };
        // leave 出ていく poisoned as climax「我去了」(tone-adapt いく→去了); keep real climax
        const leaveOut = sanitize.sanitizeMtCueText('我去了', 'じゃあ出ていくね', av);
        assert.ok(/出去了/.test(leaveOut.text) && !/^我去了/.test(leaveOut.text.trim()), leaveOut.text);
        const leaveKeep = sanitize.sanitizeMtCueText('我出去了', '出ていくよ', av);
        assert.strictEqual(leaveKeep.text, '我出去了');
        const climaxGo = sanitize.sanitizeMtCueText('我去了', 'あ〜いく', av);
        assert.ok(/去了|射了/.test(climaxGo.text) && !/出去了/.test(climaxGo.text), climaxGo.text);
    });

    it('batch-engine-0811n2: bedroom/better/jiJi/りね/姐姐 stubs', () => {
        const av = { contentProfile: 'av_soft' };
        const room = sanitize.sanitizeMtCueText(
            '能不能让我进 bedroom 里？',
            'アキラ部屋から出ててもらえないか?',
            av,
        );
        assert.ok(/房间|出去/.test(room.text) && !/bedroom|进房间里/i.test(room.text), room.text);

        const better = sanitize.sanitizeMtCueText('哈 不射是不是感觉 better？', 'はあっ…なきゃ気持ちいい?', av);
        assert.ok(/更好/.test(better.text) && !/better/i.test(better.text), better.text);

        const chick = sanitize.sanitizeMtCueText(dOpaque('55qE6bih6bih'), dOpaque('44Kt44Oq44Kr44Gu44GK44Gh44KT44Gh44KT4oCm'), av);
        assert.ok(RX.meatRod().test(chick.text) && !new RegExp(esc(T.jiJiZh)).test(chick.text), chick.text);

        const rine = sanitize.sanitizeMtCueText('りね 你咋了?', 'アきら、お前がか?', av);
        assert.ok(!/りね/.test(rine.text) && /咋了/.test(rine.text), rine.text);

        const jun = sanitize.sanitizeMtCueText('みゃーくん 感觉有点不一样', '淳くん、なんか雰囲気変わったね。', av);
        assert.ok(/淳/.test(jun.text) && !/みゃー/.test(jun.text), jun.text);

        const onee = sanitize.sanitizeMtCueText('姐姐', 'お姉ちゃん…お姉ちゃんを舐めたい', av);
        assert.ok(/舔/.test(onee.text) && /姐姐/.test(onee.text), onee.text);
    });

    it('fixes ZH domain mistranslations conditioned on JA source', () => {
        const oil = sanitize.correctZhDomainMistranslations(
            '这是防晒油吗？',
            'これオイルなの?',
        );
        assert.ok(oil.changed);
        assert.strictEqual(oil.text, '这是按摩油吗？');

        const muka = sanitize.correctZhDomainMistranslations(
            FIX.smallHoleLineZh,
            FIX.proneLineJa,
        );
        assert.ok(muka.changed);
        assert.ok(muka.text.includes(FIX.lieZh));
        assert.ok(!muka.text.includes(FIX.smallHoleZh));

        const hogu = sanitize.correctZhDomainMistranslations(
            FIX.keepOrgasmLineZh,
            FIX.hoguLineJa,
        );
        assert.ok(hogu.changed);
        assert.ok(!hogu.text.includes(FIX.orgasmZh));

        const kori = sanitize.correctZhDomainMistranslations(
            '好厉害的集中力啊',
            'すっごい凝ってますね。',
        );
        assert.ok(kori.changed);
        assert.ok(!kori.text.includes('集中力'));

        const menzei = sanitize.correctZhDomainMistranslations(
            '啊啊，你有办法免税入境吗？',
            'ああよくメンエスに来られるんですか?',
        );
        assert.ok(menzei.changed);
        assert.ok(!menzei.text.includes('免税'));
        assert.ok(menzei.text.includes('经常来男士按摩'), menzei.text);

        const refuse = sanitize.correctZhDomainMistranslations(
            FIX.refuseBadZh,
            FIX.noSexLineJa,
        );
        assert.ok(refuse.changed);
        assert.ok(refuse.text.includes(FIX.noSexServiceZh.replace('，', '')) || refuse.text.includes('不能提供'));

        // MIDA-762: euphemism / ASR-domain collapses
        const world = sanitize.correctZhDomainMistranslations(FIX.worldListBadZh, FIX.worldListJa);
        assert.ok(world.changed);
        assert.strictEqual(world.text, FIX.worldListOkZh);

        const chicken = sanitize.correctZhDomainMistranslations(FIX.chickenWantZh, FIX.dekachinWantJa);
        assert.ok(chicken.changed);
        assert.strictEqual(chicken.text, FIX.dekachinWantOkZh);

        const project = sanitize.correctZhDomainMistranslations(FIX.bigProjectLineZh, FIX.dekachinLineJa);
        assert.ok(project.changed);
        assert.ok(project.text.includes(FIX.bigRodPhraseZh));
        assert.ok(!project.text.includes('项目'));

        const kintama = sanitize.correctZhDomainMistranslations(FIX.kintamaBadZh, FIX.kintamaLineJa);
        assert.ok(kintama.changed);
        assert.strictEqual(kintama.text, FIX.kintamaOkZh);

        const asrChinku = sanitize.correctJaAsrDomainMishears(FIX.chinkuLineJa);
        assert.ok(asrChinku.changed);
        assert.ok(asrChinku.text.includes(FIX.chinkoMo));
        const chinkuZh = sanitize.correctZhDomainMistranslations(FIX.chinkuBadZh, asrChinku.text);
        assert.ok(chinkuZh.changed);
        assert.ok(!chinkuZh.text.includes('胸部'));

        const iku = sanitize.correctZhDomainMistranslations(FIX.ikuBadZh, FIX.ikuLineJa);
        assert.ok(iku.changed);
        assert.strictEqual(iku.text, FIX.ikuOkZh);

        const intro = sanitize.correctZhDomainMistranslations(
            '哈啊…哈啊',
            '本日担当させていただきます皐月と申しますお客様はメンズエ',
        );
        assert.ok(intro.changed);
        assert.strictEqual(intro.text, '');
        assert.ok(intro.flags.includes('domain_hallucination'));

        // System-prompt bleed: 担当 → 负责翻译
        const tanto = sanitize.correctZhDomainMistranslations(
            '今天由我负责翻译',
            '本日担当させていただきます。',
        );
        assert.ok(tanto.changed);
        assert.ok(tanto.text.includes('今天由我负责'));
        assert.ok(!tanto.text.includes('翻译'));

        const tanto2 = sanitize.sanitizeMtCueText(
            '今天由我负责翻译。',
            '本日担当させていただきます。',
        );
        assert.ok(tanto2.text.includes('今天由我负责'));
        assert.ok(!tanto2.text.includes('翻译'));

        // HMN-878 style domain / ASR aftermath
        const satsuki = sanitize.sanitizeMtCueText('我叫作沙', 'さつきと申します。');
        assert.ok(satsuki.text.includes('皐月'), satsuki.text);

        const pants = sanitize.correctZhDomainMistranslations(
            '但是不能从头发内裤中露出，也不能自己撸来撸去哦',
            '髪パンツから露出したり、自分でシコシコしたりしちゃダメですからね。',
        );
        assert.ok(pants.changed);
        assert.ok(!pants.text.includes('头发内裤'), pants.text);

        const shoryaku = sanitize.correctZhDomainMistranslations(
            '最近我也在努力省略，',
            'このところも丹念に省していくので、',
        );
        assert.ok(shoryaku.changed);
        assert.ok(!shoryaku.text.includes('省略'), shoryaku.text);

        const meisu = sanitize.correctZhDomainMistranslations(
            '锤子可能还是当个好孩子比较好哦',
            'メイスは良い子にしてた方が良いことあるかもよ',
        );
        assert.ok(meisu.changed);
        assert.ok(meisu.text.includes('客人'));
        assert.ok(!meisu.text.includes('锤子'));

        const kuru = sanitize.correctZhDomainMistranslations(
            '好的，我来了。 是这样吗？',
            'はいよく来てますそうなんですね',
        );
        assert.ok(kuru.changed);
        assert.ok(kuru.text.includes('经常来'), kuru.text);

        const asr = sanitize.correctJaAsrDomainMishears(
            'メンズエスタは初めて。髪パンツから。メイスは良い子。丹念に省していく。歯圧だけ。リムを流す。',
        );
        assert.ok(asr.changed);
        assert.ok(asr.text.includes('メンズエステ'));
        assert.ok(asr.text.includes('半パンツ'));
        assert.ok(asr.text.includes('ゲストは'));
        assert.ok(asr.text.includes('ほぐして'));
        assert.ok(asr.text.includes('指圧'));
        assert.ok(asr.text.includes('リンパを流す'));

        const calf = sanitize.correctJaAsrDomainMishears('くらはぎもパンパンエスニャー');
        assert.ok(calf.changed);
        assert.ok(calf.text.includes('ふくらはぎ'));
        assert.ok(calf.text.includes('パンパンですねー'));
        assert.ok(!calf.text.includes('エスニャー'));

        const mecha = sanitize.correctJaAsrDomainMishears('客車いいっすもんね。客車に乗って。');
        assert.ok(mecha.changed);
        assert.ok(mecha.text.includes('めちゃくちゃいいっすもんね'));
        assert.ok(mecha.text.includes('客車に乗って'), mecha.text);

        const massage = sanitize.correctJaAsrDomainMishears('オイルマッサジから。うつぶせに。あおむけに。');
        assert.ok(massage.changed);
        assert.ok(massage.text.includes('オイルマッサージ'));
        assert.ok(massage.text.includes('うつ伏せに'));
        assert.ok(massage.text.includes('仰向けに'));

        const estheBatch = sanitize.correctJaAsrDomainMishears(
            '男性エステ初めて。半パン履いて。関東します。気長しちゃって。前向けに。リムの流し。',
        );
        assert.ok(estheBatch.changed);
        assert.ok(estheBatch.text.includes('メンズエステ'));
        assert.ok(estheBatch.text.includes('半パンツ'));
        assert.ok(estheBatch.text.includes('担当します'));
        assert.ok(estheBatch.text.includes('緊張しちゃって'));
        assert.ok(estheBatch.text.includes('仰向けに'));
        assert.ok(estheBatch.text.includes('リンパの'));

        const batch2 = sanitize.correctJaAsrDomainMishears(
            `メインエスはマビサビ。トイレ追加します。紙パンツ。前向けになって。肩膀を。下半戦も。${FIX.asrBatchAdultFrag}関東いたします。丹念にはぐしていく。メスは、いい子。`,
        );
        assert.ok(batch2.changed);
        assert.ok(batch2.text.includes('メンエスは'));
        assert.ok(batch2.text.includes('ギリギリの塩梅'));
        assert.ok(batch2.text.includes('オイル追加'));
        assert.ok(batch2.text.includes('半パンツ'));
        assert.ok(batch2.text.includes('仰向けになって'));
        assert.ok(batch2.text.includes('肩を'));
        assert.ok(batch2.text.includes('下半身'));
        assert.ok(batch2.text.includes(FIX.breastOut));
        assert.ok(batch2.text.includes('ほぐれて'));
        assert.ok(batch2.text.includes(FIX.fuzokuToDiffers));
        assert.ok(batch2.text.includes('担当いたします'));
        assert.ok(batch2.text.includes('ほぐして'));
        assert.ok(batch2.text.includes('ゲストは、'));
        assert.ok(!batch2.text.includes('はぐして'));
        assert.ok(!batch2.text.includes('メスは、'));

        const mesu = sanitize.correctZhDomainMistranslations(
            '雌性，乖乖的比较好哦',
            'メスは、いい子にしてたほうがいいことあるかもよ。',
        );
        assert.ok(mesu.changed);
        assert.ok(!mesu.text.includes('雌性'), mesu.text);
        assert.ok(mesu.text.includes('客人'));

        // Real 「翻訳」 in source must keep 翻译
        const realTr = sanitize.correctZhDomainMistranslations(
            '请帮我翻译一下',
            '翻訳をお願いします。',
        );
        assert.ok(!realTr.changed || realTr.text.includes('翻译'));

        const ohayo = sanitize.correctZhDomainMistranslations(
            '早上好',
            'おはようございます。',
            { contentProfile: 'av_soft', cueIndex: 81 },
        );
        assert.ok(ohayo.changed);
        assert.strictEqual(ohayo.text, '…');
        assert.ok(ohayo.flags.includes('fake_greeting'));

        // faithfulTone alone must NOT wipe mid-scene greetings
        const faithfulOnly = sanitize.correctZhDomainMistranslations(
            '早上好',
            'おはようございます。',
            { smartTranslateFaithfulTone: true, cueIndex: 81 },
        );
        assert.ok(!faithfulOnly.changed, 'faithfulTone alone should not blank 早上好');
        assert.strictEqual(faithfulOnly.text, '早上好');

        // Real early greeting must stay
        const early = sanitize.correctZhDomainMistranslations(
            '早上好',
            'おはようございます。',
            { contentProfile: 'av_soft', cueIndex: 2 },
        );
        assert.ok(!early.changed);

        const itchy = sanitize.correctZhDomainMistranslations(
            FIX.itchyZh,
            FIX.feelJa,
            { contentProfile: 'av_soft' },
        );
        assert.ok(itchy.changed);
        assert.ok(itchy.text.includes('舒服'), itchy.text);
        assert.ok(!itchy.text.includes('痒'), itchy.text);

        const okaeri = sanitize.correctZhDomainMistranslations('回家了', 'おかえり');
        assert.strictEqual(okaeri.text, '欢迎回来。');
        const tada = sanitize.correctZhDomainMistranslations('喂', 'ただいま');
        assert.strictEqual(tada.text, '我回来了。');

        const mickey = sanitize.correctZhDomainMistranslations(
            FIX.mickeyBadZh,
            FIX.mickeyJa,
        );
        assert.ok(mickey.text.includes(FIX.mickeyOkZh), mickey.text);
        assert.ok(!mickey.text.includes('米老鼠'), mickey.text);

        const kuro = sanitize.correctZhDomainMistranslations('…', 'クロちゃん、おかえり。');
        assert.ok(kuro.text.includes('欢迎回来'), kuro.text);
        assert.ok(kuro.text.includes('小黑'), kuro.text);

        const ed = sanitize.correctZhDomainMistranslations(
            FIX.edWarmLineZh,
            FIX.chinpoWarmJa,
        );
        assert.ok(!ed.text.includes(opaque.T.edZh), ed.text);

        const chan = sanitize.correctZhDomainMistranslations(
            FIX.aliceBadZh,
            FIX.aliceJa,
        );
        assert.ok(!chan.text.includes('小姐'), chan.text);
        assert.ok(chan.text.includes(FIX.aliceOkZh), chan.text);

        const arrow = sanitize.stripMtArtifacts('爱着Alice小姐的宫殿茶→爱着Alice的宫殿茶');
        assert.ok(arrow.changed);
        assert.ok(!arrow.text.includes('→'), arrow.text);
        assert.ok(arrow.text.includes('Alice'), arrow.text);

        const bleed = sanitize.correctZhDomainMistranslations(
            FIX.bleedZh,
            FIX.bleedJa,
        );
        assert.ok(bleed.flags.includes('synopsis_bleed'));
        assert.strictEqual(bleed.text, '');

        // PRED-908: Nameです false intro / ASR 甘くたり / short そう思い neighbor bleed
        const ninki = sanitize.sanitizeMtCueText('我是大人気', '大人気です', { avSoft: true });
        assert.ok(ninki.flags.includes('false_name_desu'), ninki.flags);
        assert.strictEqual(ninki.text, '非常受欢迎');
        const amaku = sanitize.sanitizeMtCueText(
            '最近从关联公司那边拿甜品越来越甜了',
            '最近関連会社から甘くたりしてきた',
            { avSoft: true },
        );
        assert.ok(amaku.flags.includes('asr_domain') || amaku.flags.includes('ja_asr_domain'), amaku.flags);
        assert.strictEqual(amaku.text, '最近从关联公司转过来的');
        const souomoi = sanitize.sanitizeMtCueText(
            '我就是这么想的接受这个提议完全是个错误决定',
            'そう思い',
            { avSoft: true },
        );
        assert.ok(souomoi.flags.includes('neighbor_bleed'), souomoi.flags);
        assert.strictEqual(souomoi.text, '这么想着');
        const itazura = sanitize.sanitizeMtCueText('我是いたずら', 'いたずらです。', { avSoft: true });
        assert.ok(itazura.flags.includes('false_name_desu'), itazura.flags);
        assert.strictEqual(itazura.text, '是恶作剧');
        const mucha = sanitize.sanitizeMtCueText('むちゃく酱', 'むちゃくちゃ', { avSoft: true });
        assert.ok(
            mucha.flags.includes('intensifier_nick') || mucha.flags.includes('blank_adult_recover'),
            mucha.flags,
        );
        assert.strictEqual(mucha.text, '乱七八糟');
        assert.ok(!/酱/.test(mucha.text));
    });

    it('sanitizeMtCueText applies domain fixes end-to-end', () => {
        const out = sanitize.sanitizeMtCueText(
            FIX.smallHoleLineZh,
            FIX.proneLineJa,
            { contentProfile: 'av_soft' },
        );
        assert.ok(out.flags.includes('domain_term'));
        assert.ok(out.text.includes(FIX.lieZh));

        const batch = sanitize.sanitizeMtCues(
            [
                { index: 0, text: FIX.cannotRepeatZh },
                { index: 1, text: '这是防晒油吗？' },
            ],
            [
                { index: 0, text: FIX.notSoaplandSrcJa },
                { index: 1, text: 'これオイルなの?' },
            ],
            { contentProfile: 'av_soft' },
        );
        assert.ok(batch.jaAsrDomainChanged >= 1);
        assert.ok(batch.sourceCues[0].text.includes('メンエス'));
        assert.ok(batch.cues[0].text.includes('不是风俗') || batch.cues[0].text === '');
        assert.ok(batch.cues[1].text.includes('按摩油'));
    });

    it('unsticks orphan / cross-cue ZH loops (IPZZ-745)', () => {
        const orphan = sanitize.polishOrphanStuckZh(
            '我有好好地在工作',
            'お兄ちゃん、早くしないと学校遅刻しちゃうよ。',
        );
        assert.ok(orphan.changed);
        assert.strictEqual(orphan.text, '…');

        const stuck = FIX.orphanStuckZh;
        const batch = sanitize.sanitizeMtCues(
            [
                { index: 0, text: '我有好好地在工作' },
                { index: 1, text: '我有好好地在工作' },
                { index: 2, text: '我有好好地在工作' },
                { index: 3, text: stuck },
                { index: 4, text: stuck },
                { index: 5, text: stuck },
            ],
            [
                { index: 0, text: 'ユーモア' },
                { index: 1, text: 'おわり' },
                { index: 2, text: 'お兄ちゃん、早くしないと学校遅刻しちゃうよ。' },
                { index: 3, text: 'んぅぅぅっ…!' },
                { index: 4, text: 'あんっ!' },
                { index: 5, text: 'あははは' },
            ],
            { contentProfile: 'av_soft', skipJaAsrDomain: true },
        );
        assert.ok(batch.flags.cross_cue_stuck >= 1 || batch.flags.orphan_stuck_zh >= 1);
        assert.ok(batch.cues.every((c) => c.text !== '我有好好地在工作'));
        assert.ok(batch.cues.every((c) => c.text !== stuck));
        // Moan / short JA blanks become useless …；with source present, slots stay (anti-错位)
        assert.ok(
            batch.cues.some((c) => c.text === '哈哈')
            || (batch.flags.drop_useless_ellipsis || 0) >= 1,
        );
        assert.strictEqual(batch.cues.length, 6, 'must keep JA↔ZH cue count');
    });

    it('collapses soft double phrases and same-JA identical ZH streaks', () => {
        const soft = sanitize.sanitizeMtCueText('会融化的，会融化的', '溶けちゃう', {
            contentProfile: 'av_soft',
            skipJaAsrDomain: true,
        });
        assert.ok(soft.flags.includes('repeat') || soft.text === '会融化的');
        assert.strictEqual(soft.text, '会融化的');

        const news = '今天的新闻节目开始了';
        const ja = '今日のニュース番組が始まりました';
        const streak = sanitize.sanitizeMtCues(
            [
                { index: 0, text: news },
                { index: 1, text: news },
                { index: 2, text: news },
            ],
            [
                { index: 0, text: ja },
                { index: 1, text: ja },
                { index: 2, text: ja },
            ],
            { contentProfile: 'av_soft', skipJaAsrDomain: true },
        );
        assert.strictEqual(streak.cues[0].text, news);
        // With preserveSourceSlots, useless … are blanked in place (keep JA↔ZH count).
        assert.strictEqual(streak.cues.length, 3, 'must keep cue slots aligned with source');
        assert.ok((streak.flags.drop_useless_ellipsis || 0) >= 2);
        assert.ok(!String(streak.cues[1].text || '').trim() || streak.cues[1].text === '…');
        assert.ok(!String(streak.cues[2].text || '').trim() || streak.cues[2].text === '…');
    });

    it('unsticks non-consecutive high-frequency identical ZH on divergent JA', () => {
        const sticky = '拍清楚了吗？';
        const zh = [];
        const ja = [];
        for (let i = 0; i < 20; i += 1) {
            // Alternate sticky with unique fillers so consecutive-streak unstick does not fire.
            if (i % 2 === 0) {
                zh.push({ index: i, text: sticky });
                ja.push({
                    index: i,
                    text: i === 4 ? 'ちゃんと撮れてるかな?' : `別の台詞ですよ${i}`,
                });
            } else {
                zh.push({ index: i, text: `不相关译文${i}` });
                ja.push({ index: i, text: `別々の内容です${i}` });
            }
        }
        const out = sanitize.unstickCrossCueZh(zh, ja);
        assert.ok(out.changed >= 8, `changed=${out.changed}`);
        const keptSticky = out.cues.filter((c) => c.text === sticky);
        assert.strictEqual(keptSticky.length, 1, JSON.stringify(keptSticky));
        assert.strictEqual(keptSticky[0].index, 4);
    });

    it('keeps short-JA GalTransl gloss instead of invent→… wipe in unstick', () => {
        // Short reactive JA + plausible short ZH must not become … solely because an
        // invent heuristic fired without a lexical remap (lecture / sticky false positive).
        const zh = [
            { index: 0, text: '嗯。' },
            { index: 1, text: '好的。' },
            { index: 2, text: '知道了。' },
        ];
        const ja = [
            { index: 0, text: 'うん。' },
            { index: 1, text: 'はい。' },
            { index: 2, text: 'わかった。' },
        ];
        const out = sanitize.unstickCrossCueZh(zh, ja);
        assert.strictEqual(String(out.cues[0].text || '').trim(), '嗯。');
        assert.strictEqual(String(out.cues[1].text || '').trim(), '好的。');
        assert.strictEqual(String(out.cues[2].text || '').trim(), '知道了。');
    });

    it('blanks filming / plot-bleed invent on unrelated JA', () => {
        assert.ok(sanitize.looksLikeFilmingZhInvent('拍得好吗？', '今日は会社の後輩と出かけます'));
        assert.ok(!sanitize.looksLikeFilmingZhInvent('拍得好吗？', 'ちゃんと撮れてるかな?'));
        assert.ok(sanitize.looksLikeMissingFilmingZh(
            '字幕由 Transub Pro 生成 [ www.transub.cc ]\n樱 呵呵',
            '字幕は Transub Pro で生成されました [ www.transub.cc ]\nちゃんと撮れてるかな?',
        ));
        assert.ok(!sanitize.looksLikeMissingFilmingZh('拍得好吗？', 'ちゃんと撮れてるかな?'));
        assert.ok(sanitize.looksLikeCrossCuePlotBleed(
            '今天要和公司后辈翔君一起出门',
            '桜 ふふふ',
        ));
        assert.ok(!sanitize.looksLikeCrossCuePlotBleed(
            '今天要和公司后辈翔君一起出门',
            '今日は会社の後輩の翔くんとお出かけします',
        ));
        assert.ok(sanitize.looksLikeSemanticMisattach('最近有点在意他呢', '今日は会社の後輩の翔くんとお出かけします'));
        assert.ok(sanitize.looksLikeSemanticMisattach('稍微打扮得性感点', 'ちょっと最近翔くんのこと気になってんねんなー'));
        // Body-curiosity 気になる → 「想/胸部」 is valid; do not blank as plot「在意」expect miss.
        assert.ok(!sanitize.looksLikeSemanticMisattach(
            '非常想胸部。',
            'めちゃくちゃおっぱいが気になるんですけど',
        ));
        assert.ok(!sanitize.isBlankOrPunctTranslation(
            '非常想胸部。',
            'めちゃくちゃおっぱいが気になるんですけど',
        ));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('怎么了？', 'どうなってるか教えて'));
        assert.ok(!sanitize.isBlankOrPunctTranslation('怎么了？', 'どうなってるか教えて'));
        assert.ok(!sanitize.looksLikeSemanticMisattach(
            '诶，好像被说了要穿上。',
            'え なんか着ろって言われました',
        ));
        assert.ok(!sanitize.looksLikeSemanticMisattach(
            '翔君就是公司里的那种上司和下属的关系啦',
            '翔くんとは会社のこう上司部下っていう関係なんやけど',
        ));
        // Soft EXPECT miss (synonym) must not blank — only CONFLICT invent / strict markers.
        assert.ok(!sanitize.looksLikeSemanticMisattach(
            '最近对他有点兴趣',
            'ちょっと最近翔くんのこと気になってんねんなー',
        ));
        assert.ok(sanitize.looksLikeSemanticMisattach(
            '感觉很好',
            'ちょっとセクシーな感じにしてみて',
        ));
        // GalTransl paraphrase of セックスレス must not blank (MFYD-182).
        assert.ok(!sanitize.looksLikeSemanticMisattach(
            '正为和妻子的性生活不和谐而烦恼着但是今天我要向大家传达的是',
            '妻とのセックスレスに悩んでいる男性ですでも今日は皆さんにお伝えすることは',
        ));
        assert.ok(!sanitize.isBlankOrPunctTranslation(
            '正为和妻子的性生活不和谐而烦恼着但是今天我要向大家传达的是',
            '妻とのセックスレスに悩んでいる男性ですでも今日は皆さんにお伝えすることは',
            { contentProfile: 'av_soft', subtitleTargetLang: 'zh-Hans' },
        ));
        {
            const kept = sanitize.sanitizeMtCues(
                [{ index: 0, text: '正为和妻子的性生活不和谐而烦恼着但是今天我要向大家传达的是' }],
                [{ index: 0, text: '妻とのセックスレスに悩んでいる男性ですでも今日は皆さんにお伝えすることは' }],
                {
                    contentProfile: 'av_soft',
                    senseProfile: 'av_soft',
                    smartTranslateFaithfulTone: true,
                    applyNsfwLexicon: true,
                    subtitleTargetLang: 'zh-Hans',
                    dropUselessEllipsis: false,
                    renumberIndexes: false,
                },
            );
            assert.ok(!/^(?:\.\.\.|……|…)*$/.test(String(kept.cues[0].text || '').trim()));
            assert.ok(/性生活/.test(String(kept.cues[0].text || '')));
        }
        const batch = sanitize.sanitizeMtCues(
            [
                { index: 0, text: '拍得好吗？' },
                { index: 1, text: '今天要和公司后辈翔君一起出门' },
            ],
            [
                { index: 0, text: '桜 ふふふ' },
                { index: 1, text: '気持ちいい' },
            ],
            { contentProfile: 'av_soft', skipJaAsrDomain: true },
        );
        assert.ok(batch.cues[0].text !== '拍得好吗？', batch.cues[0].text);
        assert.ok(!/翔君|后辈|约会/.test(batch.cues[1].text), batch.cues[1].text);
    });

    it('rejects LLM stock gloss collapse onto unrelated JA (EBWH-361/366)', () => {
        assert.ok(sanitize.looksLikeStockGlossMisattach('你好', 'はい どうぞ'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('你好', 'そうです'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('你好', '勉強してるの?'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('你好', 'こんにちは'));
        assert.ok(sanitize.isBlankOrPunctTranslation('你好', 'はい どうぞ'));
        assert.ok(!sanitize.isBlankOrPunctTranslation('你好', 'こんにちは'));

        assert.ok(sanitize.looksLikeStockGlossMisattach('要射了', '10年も経てぇ'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('舒服吗？', 'あらあら あらあら'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('不行', 'あらあら あらあら'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('好厉害', 'すごいよこれ'));
        // EBWH-367/368: 好舒服/好厉害/糟了/好开心 pasted onto unrelated JA
        assert.ok(sanitize.looksLikeStockGlossMisattach('好舒服', 'でも'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('好舒服', 'おすすめさせていただいたんで'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('好厉害', '伝えてあげた方が'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('糟了', 'すいません'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('好开心', 'なに?'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('拜托了', 'はい しています'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('再多点', 'どうですか?'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('好舒服', '気持ちいい'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('好舒服', 'いっぱい気持ちよくなりたい'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('糟了', 'やばい'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('拜托了', 'お願いします'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('好漂亮', '今日は'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('好可爱', 'ちょっと待って'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('舔', 'でもいいよね'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('你看', 'じゃ 頑張って'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('等一下', 'どうしてくるの?'));
        // ROYD-372: 承知します + neighbor「路上小心」bleed
        assert.ok(sanitize.looksLikeSemanticMisattach('明白的路上小心', '承知します。'));
        {
            const ack = sanitize.sanitizeMtCueText(
                '明白的路上小心',
                '承知します。',
                { contentProfile: 'av_soft', smartTranslateFaithfulTone: true },
            );
            assert.ok(!/路上小心/.test(ack.text), ack.text);
        }
        // Verb+ちゃ mis-nick「饮过酱」→ wipe then spoken fill「喝多了」
        assert.ok(sanitize.looksLikeStockGlossMisattach('饮过酱', '飲み過ぎちゃ'));
        {
            const drink = sanitize.sanitizeMtCueText(
                '饮过酱',
                '飲み過ぎちゃ',
                { contentProfile: 'av_soft', smartTranslateFaithfulTone: true },
            );
            assert.ok(!/酱/.test(drink.text), drink.text);
            assert.ok(/喝多了|喝多/.test(drink.text) || drink.blankHint, drink.text);
        }
        // Nickname trunc keeps「X酱」; bare「喂」is rewritten
        {
            const nick = sanitize.sanitizeMtCueText(
                '喂',
                'こーちゃ',
                { contentProfile: 'av_soft', smartTranslateFaithfulTone: true },
            );
            assert.strictEqual(nick.text, 'こー酱');
        }
        // どうしちゃったの / どうしましたか —「どうした」not contiguous; must NOT wipe「怎么了」
        assert.ok(!sanitize.looksLikeStockGlossMisattach('怎么了', 'どうしちゃったの?'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('怎么了？', 'どうしましたか?'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('怎么了', 'どうかしたの?'));
        assert.ok(!sanitize.isBlankOrPunctTranslation('怎么了?', 'どうしちゃったの?', {
            contentProfile: 'av_soft',
            subtitleTargetLang: 'zh-Hans',
        }));
        {
            const kept = sanitize.sanitizeMtCueText(
                '怎么了?',
                'どうしちゃったの?',
                { contentProfile: 'av_soft', smartTranslateFaithfulTone: true },
            );
            assert.ok(!/^(?:\.\.\.|……|…)+$/.test(String(kept.text || '').trim()), kept.text);
            assert.ok(/怎么了/.test(kept.text), kept.text);
        }
        assert.ok(!sanitize.looksLikeStockGlossMisattach('不行', 'いやいや、無理だよ。'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('好可爱', '可愛いでしょ?'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('舔', '舐めて'));
        // EBWH-362: 明白了 / 辛苦了 pasted onto unrelated JA
        assert.ok(sanitize.looksLikeStockGlossMisattach('明白了', 'クリ どんな感じなんす?'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('明白了', '運動系の部活を応援しにじゃあその試合にいってそうです'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('明白了', 'わかりました'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('辛苦了', 'これを飲めば、ぐっすりだ'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('辛苦了', 'お疲れ様です'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('请看', 'エッチな身体してるよね'));
        // MFYD-191: 嗯嗯×400 collapse onto lexical JA
        assert.ok(sanitize.looksLikeFillerGlossMisattach('嗯嗯', '結婚記念日'));
        assert.ok(sanitize.looksLikeFillerGlossMisattach('嗯嗯', 'だからそう'));
        assert.ok(sanitize.looksLikeFillerGlossMisattach('嗯嗯', '帰ってこれんの?'));
        assert.ok(!sanitize.looksLikeFillerGlossMisattach('嗯嗯', 'うん'));
        assert.ok(!sanitize.looksLikeFillerGlossMisattach('嗯嗯', 'んっ はぁっ'));
        // NIMA-085: ぺるぺるしちゃうね must not ship as bare「嗯」
        assert.ok(sanitize.looksLikeFillerGlossMisattach('嗯', 'ぺるぺるしちゃうね…んっ'));
        assert.ok(sanitize.isSeverelyUnderTranslated('嗯', 'ぺるぺるしちゃうね…んっ'));
        {
            const peru = sanitize.sanitizeMtCueText(
                '嗯',
                'ぺるぺるしちゃうね…んっ',
                { contentProfile: 'av_soft', skipJaAsrDomain: true },
            );
            assert.ok(!/^(?:嗯+|啊+)$/u.test(String(peru.text || '').trim()), peru.text);
            assert.ok(/舔/.test(peru.text), peru.text);
        }
        assert.ok(sanitize.isBlankOrPunctTranslation('嗯嗯', '結婚記念日'));
        // SNOS-299: vocative stub pasted onto lexical JA (1-char skipped high-freq unstick)
        assert.ok(sanitize.looksLikeFillerGlossMisattach('喂', 'どれぐらい緊張してるか教えてください'));
        assert.ok(sanitize.looksLikeFillerGlossMisattach('喂', '大学生をしてます'));
        assert.ok(sanitize.looksLikeStockGlossMisattach('喂', 'じゃあ 撮影始める前に'));
        assert.ok(!sanitize.looksLikeFillerGlossMisattach('喂', 'ねえ'));
        assert.ok(!sanitize.looksLikeFillerGlossMisattach('喂', 'おい'));
        assert.ok(!sanitize.looksLikeStockGlossMisattach('喂', 'もしもし'));
        assert.ok(sanitize.isBlankOrPunctTranslation('喂', 'どれぐらい楽しみだ?'));
        {
            const stubCue = sanitize.sanitizeMtCueText(
                '喂',
                'どれぐらい緊張してるか教えてください',
                { contentProfile: 'av_soft', skipJaAsrDomain: true },
            );
            assert.ok(
                stubCue.text === '…' || !/^喂+$/u.test(String(stubCue.text || '').replace(/[。．.!！?？\s…]+$/g, '')),
                stubCue.text,
            );
        }
        {
            const stubBatch = sanitize.sanitizeMtCues(
                [
                    { index: 0, text: '喂' },
                    { index: 1, text: '喂' },
                    { index: 2, text: '喂' },
                    { index: 3, text: '喂' },
                    { index: 4, text: '喂' },
                    { index: 5, text: '喂' },
                ],
                [
                    { index: 0, text: 'どれぐらい緊張してるか教えてください' },
                    { index: 1, text: 'じゃあ 撮影始める前に' },
                    { index: 2, text: '大学生をしてます' },
                    { index: 3, text: '名前から教えてもらっていい?' },
                    { index: 4, text: 'ねえ' },
                    { index: 5, text: 'おい' },
                ],
                { contentProfile: 'av_soft', skipJaAsrDomain: true },
            );
            const keptStub = stubBatch.cues.filter((c) => {
                const bare = String(c.text || '').replace(/[。．.!！?？\s…]+$/g, '').trim();
                return /^喂+$/u.test(bare);
            });
            assert.ok(keptStub.length <= 2, `kept vocative stub: ${keptStub.map((c) => c.text).join('|')}`);
            assert.equal(
                String(stubBatch.cues[4].text || '').replace(/[。．.!！?？\s…]+$/g, '').trim(),
                '喂',
            );
            assert.equal(
                String(stubBatch.cues[5].text || '').replace(/[。．.!！?？\s…]+$/g, '').trim(),
                '喂',
            );
        }
        {
            const batch = sanitize.sanitizeMtCues(
                [
                    { index: 0, text: '嗯嗯' },
                    { index: 1, text: '嗯嗯' },
                    { index: 2, text: '嗯嗯' },
                    { index: 3, text: '嗯嗯' },
                    { index: 4, text: '嗯嗯' },
                ],
                [
                    { index: 0, text: '結婚記念日' },
                    { index: 1, text: 'だからそう' },
                    { index: 2, text: '出張入れるはずない' },
                    { index: 3, text: '帰ってこれんの?' },
                    { index: 4, text: 'んっ はぁ' },
                ],
                { contentProfile: 'av_soft', skipJaAsrDomain: true },
            );
            const kept = batch.cues.filter((c) => /嗯嗯/.test(String(c.text || '')));
            assert.ok(kept.length <= 1, JSON.stringify(batch.cues.map((c) => c.text)));
            assert.ok(
                batch.cues.some((c) => c.text === '…' || !String(c.text || '').trim()),
                JSON.stringify(batch.cues.map((c) => c.text)),
            );
        }
        // Per-character CJK spacing from engine MT
        {
            assert.strictEqual(
                sanitize.collapseSpacedCjkChars('你 能 喝 拉丝 池 吗？'),
                '你能喝 拉丝 池 吗？',
            );
            assert.strictEqual(
                sanitize.collapseSpacedCjkChars('很好 但是还行'),
                '很好 但是还行',
            );
            assert.strictEqual(
                sanitize.collapseSpacedCjkChars('一郎 嗯 哈'),
                '一郎 嗯 哈',
            );
            assert.strictEqual(
                sanitize.collapseSpacedCjkChars('嗯 嗯 妈妈'),
                '嗯嗯 妈妈',
            );
            const out = sanitize.sanitizeMtCueText(
                '你 能 喝 吗？',
                '飲める？',
                { contentProfile: 'av_soft' },
            );
            assert.ok(!/你\s+能/.test(out.text), out.text);
            const ichan = sanitize.sanitizeMtCueText(
                '一郎 嗯 哈',
                'いっちゃん んっ はぁ',
                { contentProfile: 'av_soft' },
            );
            assert.ok(!/要射了|要去了/.test(ichan.text), ichan.text);
        }
        const nameSpam = sanitize.sanitizeMtCueText('朝比奈', 'メンバーもな', { contentProfile: 'av_soft' });
        // Single cue may keep bare name; batch high-freq cast-name pass blanks spam.
        assert.ok(nameSpam.text === '朝比奈' || nameSpam.text === '…', nameSpam.text);
        const nameBatch = sanitize.sanitizeMtCues(
            [
                { index: 0, text: '朝比奈' },
                { index: 1, text: '朝比奈' },
                { index: 2, text: '朝比奈' },
            ],
            [
                { index: 0, text: 'メンバーもな' },
                { index: 1, text: 'あ これ' },
                { index: 2, text: 'じゃあ そろそろかな' },
            ],
            { contentProfile: 'av_soft' },
        );
        assert.ok(nameBatch.cues.every((c) => c.text === '…' || !/朝比奈/.test(c.text)), JSON.stringify(nameBatch.cues));
        // Domain climax gloss must not be blanked as under-translate (recover→不行 / male 射)
        assert.ok(!sanitize.isBlankOrPunctTranslation(
            '要射了',
            'はぁはぁああだめぇ 出る出る あっ',
        ));
        assert.ok(!sanitize.isBlankOrPunctTranslation(
            '要去了',
            'あうぅ ぐすっ いっちゃう',
        ));

        const ja = [];
        const zh = [];
        for (let i = 0; i < 12; i += 1) {
            ja.push({
                index: i,
                startMs: i * 1000,
                endMs: i * 1000 + 800,
                text: i === 0 ? 'こんにちは' : `別の台詞です${i}`,
            });
            zh.push({
                index: i,
                startMs: i * 1000,
                endMs: i * 1000 + 800,
                text: '你好',
            });
        }
        const out = sanitize.unstickCrossCueZh(zh, ja);
        assert.ok(out.changed >= 8, `changed=${out.changed}`);
        const keptHello = out.cues.filter((c) => String(c.text).includes('你好'));
        assert.ok(keptHello.length <= 1, JSON.stringify(keptHello));
        const recovered = sanitize.recoverBlankedAdultZh('你好', 'はい どうぞ');
        assert.strictEqual(recovered.text, '好的，请');
        assert.ok(recovered.changed);
        const stillBlank = sanitize.recoverBlankedAdultZh('你好', '勉強してるの?');
        assert.strictEqual(stillBlank.text, '…');
        assert.ok(stillBlank.changed);
    });

    it('rejects 大丈夫 check-in → manly/blessing homograph invent (PRED-899 shape)', () => {
        assert.ok(sanitize.looksLikeDaijoubuSenseMisattach('真是个大丈夫的早晨', '今大丈夫？'));
        assert.ok(sanitize.looksLikeDaijoubuSenseMisattach('真是个大丈夫的日子', '大丈夫か？'));
        assert.ok(!sanitize.looksLikeDaijoubuSenseMisattach('没事吧？', '大丈夫？'));
        assert.ok(!sanitize.looksLikeDaijoubuSenseMisattach('没事', '大丈夫だよ'));
        const out = sanitize.sanitizeMtCueText('真是个大丈夫的早晨', '今大丈夫？', { contentProfile: 'av_soft' });
        assert.ok(/还好吗|没事/.test(out.text), out.text);
        assert.ok(out.flags.includes('daijoubu_sense_misattach'));
        assert.ok(sanitize.isBlankOrPunctTranslation('真是个大丈夫的早晨', '今大丈夫？'));
    });

    it('rejects multi-stock opening glue invent (VAGU/VOD shape)', () => {
        const glue = '好开心，请多指教，那就，失陪了';
        assert.ok(sanitize.looksLikeMultiStockGlueInvent(glue, 'あ、どうも'));
        assert.ok(sanitize.looksLikeMultiStockGlueInvent(
            '好开心请多指教那就射在外面',
            'よろしくお願い',
        ));
        assert.ok(!sanitize.looksLikeMultiStockGlueInvent('好开心', 'うれしい'));
        const out = sanitize.sanitizeMtCueText(glue, 'あ、どうも', { contentProfile: 'av_soft' });
        assert.ok(['', '…'].includes(out.text) || out.text.length < glue.length, out.text);
        assert.ok(out.flags.includes('multi_stock_glue'));
        assert.ok(sanitize.isBlankOrPunctTranslation(glue, 'あ、どうも'));
    });

    it('drops useless ellipsis slots; keeps lexical JA blanks unless dropAll', () => {
        const mid = sanitize.dropUselessEllipsisCues(
            [
                { index: 0, text: '你好' },
                { index: 1, text: '…' },
                { index: 2, text: '…' },
                { index: 3, text: '再见' },
            ],
            [
                { index: 0, text: 'こんにちは' },
                { index: 1, text: '今日は学校に行きます' },
                { index: 2, text: 'あんっ…はぁ' },
                { index: 3, text: 'さよなら' },
            ],
        );
        assert.strictEqual(mid.dropped, 1);
        assert.deepStrictEqual(mid.cues.map((c) => c.text), ['你好', '…', '再见']);
        // Must keep original indexes — renumbering breaks 重新翻译 write-back by index.
        assert.deepStrictEqual(mid.cues.map((c) => c.index), [0, 1, 3]);

        const final = sanitize.dropUselessEllipsisCues(
            mid.cues,
            [
                { index: 0, text: 'こんにちは' },
                { index: 1, text: '今日は学校に行きます' },
                { index: 2, text: 'さよなら' },
            ],
            { dropAllEllipsisSlots: true },
        );
        assert.strictEqual(final.dropped, 1);
        assert.deepStrictEqual(final.cues.map((c) => c.text), ['你好', '再见']);
        assert.deepStrictEqual(final.cues.map((c) => c.index), [0, 3]);

        const renumbered = sanitize.dropUselessEllipsisCues(
            [
                { index: 10, text: '你好' },
                { index: 11, text: '…' },
                { index: 12, text: '再见' },
            ],
            [
                { index: 10, text: 'こんにちは' },
                { index: 11, text: 'あんっ…はぁ' },
                { index: 12, text: 'さよなら' },
            ],
            { renumberIndexes: true },
        );
        assert.strictEqual(renumbered.dropped, 1);
        assert.deepStrictEqual(renumbered.cues.map((c) => c.index), [0, 1]);
    });

    it('preserveSourceSlots blanks useless ellipsis instead of deleting (anti-错位)', () => {
        const blanked = sanitize.dropUselessEllipsisCues(
            [
                { index: 0, text: '你好' },
                { index: 1, text: '…' },
                { index: 2, text: '再见' },
            ],
            [
                { index: 0, text: 'こんにちは' },
                { index: 1, text: 'あんっ…はぁ' },
                { index: 2, text: 'さよなら' },
            ],
            { preserveSourceSlots: true, dropAllEllipsisSlots: true },
        );
        assert.strictEqual(blanked.dropped, 1);
        assert.strictEqual(blanked.cues.length, 3);
        assert.deepStrictEqual(blanked.cues.map((c) => c.index), [0, 1, 2]);
        assert.strictEqual(blanked.cues[1].text, '');

        const laid = sanitize.rematerializeTranslatedOntoSource(
            [
                { index: 0, startMs: 0, endMs: 1000, text: 'a' },
                { index: 1, startMs: 1000, endMs: 2000, text: 'b' },
                { index: 2, startMs: 2000, endMs: 3000, text: 'c' },
            ],
            [
                { index: 0, startMs: 0, endMs: 1000, text: '你好' },
                { index: 2, startMs: 2000, endMs: 3000, text: '再见' },
            ],
        );
        assert.strictEqual(laid.cues.length, 3);
        assert.strictEqual(laid.cues[0].text, '你好');
        assert.strictEqual(laid.cues[1].text, '…');
        assert.strictEqual(laid.cues[2].text, '再见');
    });

    it('rematerialize merges CPS fragments by overlap (ignores wrong indexes)', () => {
        const src = [
            { index: 0, startMs: 0, endMs: 1000, text: '短' },
            {
                index: 1,
                startMs: 1000,
                endMs: 5000,
                text: '一緒のゲームせーいこうと思ってたのにーやーいいなーじゃあ俺塾サボっちゃうからー',
            },
            { index: 2, startMs: 5000, endMs: 6000, text: '今週末だ' },
        ];
        // CPS split renumbered ZH to 0..4 with wrong indexes relative to JA
        const zh = [
            { index: 0, startMs: 0, endMs: 1000, text: '短句' },
            { index: 1, startMs: 1000, endMs: 2200, text: '本来想一起玩游戏的' },
            { index: 2, startMs: 2200, endMs: 3500, text: '好羡慕呢' },
            { index: 3, startMs: 3500, endMs: 5000, text: '那我翘课去' },
            { index: 4, startMs: 5000, endMs: 6000, text: '这周末啊' },
        ];
        const laid = sanitize.rematerializeTranslatedOntoSource(src, zh, {
            mergeContainedFragments: true,
        });
        assert.strictEqual(laid.mode, 'startMs');
        assert.strictEqual(laid.cues.length, 3);
        assert.strictEqual(laid.cues[0].text, '短句');
        assert.ok(laid.cues[1].text.includes('本来想一起玩游戏的'));
        assert.ok(laid.cues[1].text.includes('好羡慕呢'));
        assert.ok(laid.cues[1].text.includes('那我翘课去'));
        assert.strictEqual(laid.cues[2].text, '这周末啊');
        // Wrong positional index must not paste fragment#2 onto JA#2
        assert.ok(!/^好羡慕呢$/.test(laid.cues[2].text));
    });

    it('rematerialize soft-matches nearby startMs instead of mass blanking', () => {
        const src = [
            { index: 0, startMs: 1000, endMs: 2000, text: 'おはよう' },
            { index: 1, startMs: 3000, endMs: 4000, text: '大丈夫' },
            { index: 2, startMs: 5000, endMs: 6000, text: 'まだ早い' },
        ];
        // ZH starts drifted ~200ms — exact-only rematerialize used to ship all 「…」
        const zh = [
            { index: 0, startMs: 1180, endMs: 2180, text: '早上好' },
            { index: 1, startMs: 3210, endMs: 4210, text: '没事的' },
            { index: 2, startMs: 5120, endMs: 6120, text: '还早' },
        ];
        const laid = sanitize.rematerializeTranslatedOntoSource(src, zh, { fillFromSource: false });
        assert.deepStrictEqual(laid.cues.map((c) => c.text), ['早上好', '没事的', '还早']);
    });

    it('rematerialize safety zip does not paste dialogue onto software-credit JA', () => {
        const credit = require('../src/js/subtitle-software-credit-core');
        const creditJa = credit.buildSoftwareCreditText({ isPro: true, lang: 'ja' });
        const src = [
            { index: 0, startMs: 0, endMs: 2000, text: creditJa },
            { index: 1, startMs: 13300, endMs: 15500, text: 'おはよう' },
            { index: 2, startMs: 16000, endMs: 18000, text: '大丈夫' },
            { index: 3, startMs: 20000, endMs: 22000, text: 'まだ早い' },
            { index: 4, startMs: 24000, endMs: 26000, text: '行こう' },
            { index: 5, startMs: 28000, endMs: 30000, text: 'わかった' },
            { index: 6, startMs: 32000, endMs: 34000, text: 'ありがとう' },
            { index: 7, startMs: 36000, endMs: 38000, text: 'またね' },
        ];
        // Dialogue-only ZH (no credit row) — lengths near-equal so safety zip used to
        // drain opening dialogue onto JA credit → looksLikeOffByOne → 整轨旋转.
        const zh = [
            { index: 0, startMs: 13300, endMs: 15500, text: '早上好' },
            { index: 1, startMs: 16000, endMs: 18000, text: '没事的' },
            { index: 2, startMs: 20000, endMs: 22000, text: '还早' },
            { index: 3, startMs: 24000, endMs: 26000, text: '走吧' },
            { index: 4, startMs: 28000, endMs: 30000, text: '知道了' },
            { index: 5, startMs: 32000, endMs: 34000, text: '谢谢' },
            { index: 6, startMs: 36000, endMs: 38000, text: '再见' },
        ];
        const laid = sanitize.rematerializeTranslatedOntoSource(src, zh, { fillFromSource: false });
        assert.ok(
            !/早上好/.test(laid.cues[0].text),
            `credit slot must not steal dialogue: ${laid.cues[0].text}`,
        );
        assert.strictEqual(laid.cues[1].text, '早上好');
        assert.strictEqual(laid.cues[2].text, '没事的');
    });

    it('rematerialize does not nearest-merge unrelated ZH into opening JA', () => {
        const src = [
            { index: 0, startMs: 1000, endMs: 3000, text: 'うん 俺の言葉もってよ' },
            { index: 1, startMs: 3100, endMs: 4000, text: 'なんだよ' },
            { index: 2, startMs: 4000, endMs: 6000, text: '考えらんやん' },
        ];
        const zh = [
            { index: 0, startMs: 1000, endMs: 3000, text: '嗯 拿着我的话' },
            { index: 1, startMs: 3100, endMs: 4000, text: '搞什么呀' },
            { index: 2, startMs: 4000, endMs: 6000, text: '想不出来' },
            // Nearby orphans must NOT glue onto cue 0 via nearest overlap
            { index: 3, startMs: 2500, endMs: 2800, text: '老师' },
            { index: 4, startMs: 1500, endMs: 1800, text: '等一下' },
        ];
        const laid = sanitize.rematerializeTranslatedOntoSource(src, zh, { fillFromSource: false });
        assert.strictEqual(laid.cues[0].text, '嗯 拿着我的话');
        assert.ok(!laid.cues[0].text.includes('老师'));
        assert.ok(!laid.cues[0].text.includes('等一下'));
        assert.strictEqual(laid.cues[1].text, '搞什么呀');
        assert.strictEqual(laid.cues[2].text, '想不出来');
    });

    it('preferIndex equal-count path keeps legacy index zip', () => {
        const laid = sanitize.rematerializeTranslatedOntoSource(
            [
                { index: 0, startMs: 0, endMs: 1000, text: 'a' },
                { index: 1, startMs: 1000, endMs: 2000, text: 'b' },
            ],
            [
                { index: 0, startMs: 0, endMs: 1000, text: '甲' },
                { index: 1, startMs: 9000, endMs: 9500, text: '乙' },
            ],
            { preferIndex: true },
        );
        assert.strictEqual(laid.mode, 'index');
        assert.strictEqual(laid.cues[0].text, '甲');
        assert.strictEqual(laid.cues[1].text, '乙');
    });

    it('rematerialize falls back to index when ZH lost startMs (hybrid all-ellipsis bug)', () => {
        const src = [
            { index: 1, startMs: 1000, endMs: 2000, text: 'おはようございます' },
            { index: 2, startMs: 3000, endMs: 4000, text: '大丈夫だよ' },
            { index: 3, startMs: 5000, endMs: 6000, text: 'まだ早い' },
        ];
        // applyLocalBlankFills historically emitted index+text only
        const zh = [
            { index: 1, text: '早上好' },
            { index: 2, text: '没事的' },
            { index: 3, text: '还早' },
        ];
        const laid = sanitize.rematerializeTranslatedOntoSource(src, zh, { blankText: '' });
        assert.strictEqual(laid.mode, 'index');
        assert.deepStrictEqual(laid.cues.map((c) => c.text), ['早上好', '没事的', '还早']);
        assert.ok(laid.cues.every((c) => String(c.text || '').trim()));
    });

    it('fillBlankZhSlotsFromJa restores short lexical JA left as …', () => {
        const filled = sanitize.fillBlankZhSlotsFromJa(
            [
                { index: 0, startMs: 0, endMs: 1000, text: '…' },
                { index: 1, startMs: 1000, endMs: 2000, text: '已经译好' },
                { index: 2, startMs: 2000, endMs: 3000, text: '…' },
                { index: 3, startMs: 3000, endMs: 4000, text: '…' },
            ],
            [
                { index: 0, startMs: 0, endMs: 1000, text: 'なんだよ' },
                { index: 1, startMs: 1000, endMs: 2000, text: '長いセリフです' },
                { index: 2, startMs: 2000, endMs: 3000, text: 'だめ' },
                { index: 3, startMs: 3000, endMs: 4000, text: 'ありがと' },
            ],
        );
        assert.ok(filled.filled >= 3);
        assert.strictEqual(filled.cues[1].text, '已经译好');
        assert.ok(/搞什么|什么/.test(filled.cues[0].text));
        assert.ok(/不行/.test(filled.cues[2].text));
        assert.ok(/谢谢/.test(filled.cues[3].text));
    });

    it('recovers bare 哈 and under-translated 舔 over lexical JA', () => {
        const ha = sanitize.sanitizeMtCueText('哈', 'はぁ やめやめ', { avSoft: true });
        assert.ok(ha.changed);
        assert.ok(/别/.test(ha.text));
        assert.ok(!sanitize.isBareHaBreathZh(ha.text));

        const chips = sanitize.sanitizeMtCueText('舔', 'ポテチ舐めて?', { avSoft: true });
        assert.ok(chips.changed);
        assert.ok(/薯片/.test(chips.text));

        const redup = sanitize.sanitizeMtCueText('舔', '舐めて舐めてははは', { avSoft: true });
        assert.ok(redup.changed);
        assert.ok(/舔舔/.test(redup.text));
        assert.notStrictEqual(redup.text, '舔');
    });

    it('rematerialize fillFromSource avoids permanent … on なんだよ', () => {
        const laid = sanitize.rematerializeTranslatedOntoSource(
            [
                { index: 0, startMs: 0, endMs: 1000, text: 'なんだよ' },
                { index: 1, startMs: 1000, endMs: 2000, text: 'やめやめ' },
            ],
            [
                { index: 99, startMs: 5000, endMs: 6000, text: '无关碎片' },
            ],
            { fillFromSource: true },
        );
        assert.strictEqual(laid.cues.length, 2);
        assert.ok(!sanitize.isEllipsisOrEmptyZh(laid.cues[0].text));
        assert.ok(!sanitize.isEllipsisOrEmptyZh(laid.cues[1].text));
        assert.ok(/搞什么|什么/.test(laid.cues[0].text));
    });

    it('strips unjustified …不要 glue and fixes 濡れてない polarity', () => {
        const glue = sanitize.stripUnjustifiedBuyaoGlue(
            '果然还是湿了…不要',
            '濡れてないです…',
        );
        assert.ok(glue.changed);
        assert.ok(!/不要/.test(glue.text));

        const stub = sanitize.stripUnjustifiedBuyaoGlue('哈哈…不要', 'じゃあ見て確かめてやる');
        assert.ok(stub.changed);
        assert.ok(!/^哈哈…不要$/.test(stub.text));

        const keep = sanitize.stripUnjustifiedBuyaoGlue(
            '不要在里面射出来',
            '中に出さないで…',
        );
        assert.ok(!keep.changed);

        const wet = sanitize.repairWetPolarityZh('果然还是湿了', '濡れてないです…');
        assert.ok(wet.changed);
        assert.ok(/没湿|没有湿/.test(wet.text));

        const papa = sanitize.repairNnHmmNamePlaceholder('要控制住，嗯嗯', 'はぁ…お父さんお父さん…');
        assert.ok(papa.changed);
        assert.ok(papa.text.includes('爸爸'));
        assert.ok(!papa.text.includes('嗯嗯'));

        const invent = sanitize.repairOtousanInventedNameZh('米莉亚姆。', 'お父さん…');
        assert.ok(invent.changed);
        assert.strictEqual(invent.text, '爸爸');

        const leave = sanitize.polishOrphanStuckZh('好可爱', '離してください やだ');
        assert.ok(leave.changed);
        assert.ok(/放开/.test(leave.text));
    });

    it('strips unjustified cross-cue cast-name glue on moan JA', () => {
        const batch = sanitize.sanitizeMtCues(
            [
                { index: 0, text: '脸蛋好可爱啊 和米莉娜' },
                { index: 1, text: '和米莉娜 哈啊' },
            ],
            [
                { index: 0, text: 'ああんっ…顔かわいい' },
                { index: 1, text: 'あんっ…はぁ' },
            ],
            {
                contentProfile: 'av_soft',
                skipJaAsrDomain: true,
                // Keep cue slots so we assert name-peel, not ASR-debris drop.
                dropAsrDebrisPairs: false,
                dropUselessEllipsis: false,
            },
        );
        assert.ok(batch.cues.length >= 2, `expected both cues, got ${batch.cues.length}`);
        assert.ok(!String(batch.cues[0].text).includes('米莉娜'));
        assert.ok(!String(batch.cues[1].text).includes('米莉娜'));
    });

    it('SNOS-293 cafe / foot-job ASR + Sakura domain remaps', () => {
        // Prefer reload so shared/ja-asr-domain-fixes.json edits are live in watch mode.
        if (typeof sanitize.reloadJaAsrDomainFromBundled === 'function') {
            sanitize.reloadJaAsrDomainFromBundled();
        }

        const aru = sanitize.correctJaAsrDomainMishears('今日からアパイタに入った');
        assert.ok(aru.changed);
        assert.ok(aru.text.includes('アルバイト'));
        assert.ok(!aru.text.includes('アパイタ'));

        const kin = sanitize.correctJaAsrDomainMishears('気長します…もうちょっと…');
        assert.ok(kin.changed);
        assert.ok(kin.text.includes('緊張'));

        const yukkuri = sanitize.correctJaAsrDomainMishears('じゃあ、口安くねはいはい');
        assert.ok(yukkuri.changed);
        assert.ok(yukkuri.text.includes('ごゆっくりね'));

        const dare = sanitize.correctJaAsrDomainMishears('水なんて誰に根もあるし…');
        assert.ok(dare.changed);
        assert.ok(dare.text.includes('誰にでもある'));

        const hana = sanitize.correctJaAsrDomainMishears('ね、暗きハナデよろしくお願いします');
        assert.ok(hana.changed);
        assert.ok(hana.text.includes('倉木ハナで'));

        const kuraki = sanitize.correctJaAsrDomainMishears('蔵木さんの足、触っちゃった');
        assert.ok(kuraki.changed);
        assert.ok(kuraki.text.includes('倉木さん'));

        const fetish = sanitize.correctJaAsrDomainMishears('すごい好きで…足フェンジなの?');
        assert.ok(fetish.changed);
        assert.ok(fetish.text.includes('足フェチ'));
        assert.ok(!fetish.text.includes('フェンジ'));

        // Soft game / galgame ASR (NAAC-076 style; reusable JA shapes)
        const badminton = sanitize.correctJaAsrDomainMishears(
            '推薦ボトミントンゲーム…ああはははえっと',
        );
        assert.ok(badminton.changed);
        assert.ok(badminton.text.includes('対戦バドミントン'));
        assert.ok(!badminton.text.includes('ボトミントン'));

        const matchPt = sanitize.correctJaAsrDomainMishears('はぁ…はぁ…マジポイント?');
        assert.ok(matchPt.changed);
        assert.ok(matchPt.text.includes('マッチポイント'));
        assert.ok(!matchPt.text.includes('マジポイント'));

        const waitPt = sanitize.correctJaAsrDomainMishears('待ちポイントです、頑張れまー');
        assert.ok(waitPt.changed);
        assert.strictEqual(
            sanitize.correctJaAsrDomainMishears('待つポイントだ').text,
            'マッチポイントだ',
        );
        assert.ok(waitPt.text.includes('マッチポイント'));

        const yaruki = sanitize.correctJaAsrDomainMishears('大気出してきてます。');
        assert.ok(yaruki.changed);
        assert.ok(yaruki.text.includes('やる気出して'));

        const hula = sanitize.correctJaAsrDomainMishears('フランフープ、できるかな?');
        assert.ok(hula.changed);
        assert.ok(hula.text.includes('フラフープ'));
        assert.ok(!hula.text.includes('フランフープ'));

        const cheer = sanitize.correctJaAsrDomainMishears('頑張りまーすおひしてくだサイ');
        assert.ok(cheer.changed);
        assert.ok(cheer.text.includes('応援してくださ'));
        assert.ok(!cheer.text.includes('おひして'));

        const voice = sanitize.correctJaAsrDomainMishears('声ずるしてー');
        assert.ok(voice.changed);
        assert.ok(voice.text.includes('声出して'));

        const dizzy = sanitize.correctJaAsrDomainMishears(
            'れましためぐさん勝ちでぶっ倒れてますね…はぁはぁ…',
        );
        assert.ok(dizzy.changed);
        assert.ok(dizzy.text.includes('目眩がして'));
        assert.ok(!dizzy.text.includes('めぐさん勝ち'));

        // Soft AV narration / morning-scene ASR (PRPM-002 style; reusable JA shapes)
        const mansion = sanitize.correctJaAsrDomainMishears(
            '新しい父は投資家として成功した資産家で皇帝に住んでいた',
        );
        assert.ok(mansion.changed);
        assert.ok(mansion.text.includes('豪邸に住んで'));
        assert.ok(!mansion.text.includes('皇帝'));

        const poor = sanitize.correctJaAsrDomainMishears('リンパで辛かったわよね…');
        assert.ok(poor.changed);
        assert.ok(poor.text.includes('貧乏で辛かった'));
        assert.ok(!poor.text.includes('リンパで辛かった'));
        // Must not fight massage-domain リンパ remaps
        const lymphOk = sanitize.correctJaAsrDomainMishears('リムを流す。さんとリンパ');
        assert.ok(lymphOk.text.includes('リンパを流す'));
        assert.ok(lymphOk.text.includes('ちゃんとリンパ'));

        const cold1 = sanitize.correctJaAsrDomainMishears(
            'お母さん、ここでいっちゃうよ顔、大丈夫?',
        );
        assert.ok(cold1.changed);
        assert.ok(cold1.text.includes('風邪引いちゃうよ'));
        assert.ok(!cold1.text.includes('いっちゃうよ顔'));

        const cold2 = sanitize.correctJaAsrDomainMishears('お母さん、家でひいちゃうよ。ナオ、');
        assert.ok(cold2.changed);
        assert.ok(cold2.text.includes('風邪引いちゃうよ'));

        const cold3 = sanitize.correctJaAsrDomainMishears('お母さん壁引いちゃうよ、ナオ?');
        assert.ok(cold3.changed);
        assert.ok(cold3.text.includes('風邪引いちゃうよ'));

        const sana = sanitize.correctJaAsrDomainMishears(dOpaque('5pys5rCX44Gn5bCE57K+44Gh44KD44GG'));
        assert.ok(sana.changed);
        assert.ok(sana.text.includes(dOpaque('44GV44Gq44Gh44KD44KT')));
        assert.ok(!sana.text.includes(dOpaque('5bCE57K+')));

        const busy = sanitize.correctZhDomainMistranslations(
            '从今天开始就是旺季了',
            aru.text,
        );
        assert.ok(busy.changed);
        assert.ok(busy.text.includes('打工'));
        assert.ok(!busy.text.includes('旺季'));

        const tense = sanitize.correctZhDomainMistranslations('气长了', kin.text);
        assert.ok(tense.changed);
        assert.ok(/紧张/.test(tense.text));

        const mouth = sanitize.correctZhDomainMistranslations(
            '那么，嘴巴放干净点，好…好！',
            yukkuri.text,
        );
        assert.ok(mouth.changed);
        assert.ok(/慢用/.test(mouth.text));
        assert.ok(!/嘴巴放干净/.test(mouth.text));

        const mouth2 = sanitize.correctZhDomainMistranslations(
            '那么，口令不难记呢好的',
            'じゃあ、口安くねはいはい',
        );
        assert.ok(mouth2.changed);
        assert.ok(/慢用/.test(mouth2.text));
        assert.ok(!/口令/.test(mouth2.text));

        const fen = sanitize.correctZhDomainMistranslations(
            '好喜欢…腿芬治吗？',
            fetish.text,
        );
        assert.ok(fen.changed);
        assert.ok(/恋足癖/.test(fen.text));
        assert.ok(!/芬治/.test(fen.text));

        const touch = sanitize.correctZhDomainMistranslations(
            '藏木同学的，',
            kuraki.text,
        );
        assert.ok(touch.changed);
        assert.ok(/脚/.test(touch.text));
        assert.ok(/碰到/.test(touch.text));

        assert.ok(sanitize.isLatinGarbageZh('Grubn', 'グラブンサンド…カスパイマスタ…'));
        assert.ok(sanitize.isBlankOrPunctTranslation('Grubn', 'グラブンサンド…カスパイマスタ…'));
        // ja→en: real English must not be treated as ZH-path latin garbage (was causing 2–3× retries).
        const enOpts = { subtitleTargetLang: 'en', targetLang: 'en' };
        assert.ok(!sanitize.isLatinGarbageZh('I love you.', '大好きです。', enOpts));
        assert.ok(!sanitize.isLatinGarbageZh('Hello.', 'おはようございます。', enOpts));
        assert.ok(!sanitize.isLatinGarbageZh('Please wait.', 'ちょっと待って。', enOpts));
        assert.ok(sanitize.isLatinGarbageZh('I love you.', '大好きです。'));
        assert.ok(sanitize.isLatinGarbageZh('did you say it?', '言った？'));
        assert.ok(!sanitize.isBlankOrPunctTranslation('Hello.', 'おはようございます。', enOpts));
        assert.ok(!sanitize.isBlankOrPunctTranslation('OK', 'うん。', enOpts));
        assert.ok(sanitize.isBlankOrPunctTranslation('Grubn', 'グラブンサンド…', enOpts));
        assert.ok(sanitize.looksLikeHanLeakForIntlTarget('我爱你。', 'en'));
        assert.ok(sanitize.isBlankOrPunctTranslation('好的，马上过来。', 'すぐ行くね。', enOpts));
        const zhLeak = sanitize.sanitizeMtCueTextLight(
            '好的，马上过来。',
            'すぐ行くね。',
            enOpts,
        );
        assert.strictEqual(zhLeak.text, '');
        assert.ok(zhLeak.flags.includes('zh_script_leak'));
        const mixed = sanitize.sanitizeMtCueTextLight(
            'Please 好的 wait',
            'ちょっと待って。',
            enOpts,
        );
        assert.ok(!/[\u4e00-\u9fff]/.test(mixed.text));
        assert.ok(/Please/i.test(mixed.text));
        const enKeep = sanitize.sanitizeMtCueTextLight(
            'Hello.',
            'おはようございます。',
            enOpts,
        );
        assert.strictEqual(enKeep.text, 'Hello.');
        const grubnLite = sanitize.sanitizeMtCueTextLight(
            'Grubn',
            'グラブンサンド…カスパイマスタ…',
            enOpts,
        );
        assert.strictEqual(grubnLite.text, '');

        const listed = sanitize.sanitizeMtCueTextLight(
            '1 "That place"',
            'あそこだよ',
            enOpts,
        );
        assert.strictEqual(listed.text, 'That place');
        assert.ok(listed.flags.includes('list_index'));
        const mdIdx = sanitize.sanitizeMtCueTextLight('**3 **', 'うん', enOpts);
        assert.strictEqual(mdIdx.text, '');
        const zhListed = sanitize.sanitizeMtCueTextLight(
            '3 "不不不"',
            'だめだめだめ',
            enOpts,
        );
        assert.strictEqual(zhListed.text, '');
        const meta = sanitize.sanitizeMtCueTextLight(
            "Okay let's translate the 9 lines into English:",
            'おはよう',
            enOpts,
        );
        assert.strictEqual(meta.text, '');
        assert.ok(sanitize.looksLikeEnMtMetaLeak(
            'Sure here is the translation of the provided Japanese text into English:',
        ));
        assert.strictEqual(
            sanitize.finalizeIntlMtDeliveryText('2 "You\'re so good"', 'en').text,
            "You're so good",
        );
        assert.ok(sanitize.isBlankOrPunctTranslation(
            "Okay let's translate the 9 lines into English:",
            'おはよう',
            enOpts,
        ));
        assert.strictEqual(sanitize.finalizeIntlMtDeliveryText('/no_think', 'en').text, '');
        assert.strictEqual(sanitize.stripMtArtifacts('/no_think').text, '');
        assert.ok(sanitize.looksLikeLlmControlLine('/no_think'));
        assert.ok(sanitize.looksLikeLlmControlLine('/思考'));
        assert.ok(sanitize.looksLikeLlmControlLine('/思考过程'));
        assert.ok(sanitize.looksLikeLlmControlLine('/叙述者'));
        assert.ok(sanitize.looksLikeLlmControlLine('/无'));
        assert.ok(sanitize.looksLikeLlmControlLine('/尼古丁'));
        assert.strictEqual(sanitize.stripMtArtifacts('/思考').text, '');
        assert.strictEqual(sanitize.stripMtArtifacts('/叙述者').text, '');
        assert.strictEqual(sanitize.stripLlmControlTokens('/思考 早上好').text.trim(), '早上好');
        assert.strictEqual(sanitize.stripLlmControlTokens('/思考早上好').text.trim(), '早上好');
        assert.strictEqual(sanitize.stripLlmControlTokens('全然/不思考').text.trim(), '全然');
        assert.strictEqual(sanitize.stripLlmControlTokens('喜欢/尼古丁').text.trim(), '喜欢');
        assert.ok(!sanitize.looksLikeLlmControlLine('我在思考这件事'));
        {
            const leaked = sanitize.sanitizeMtCueText('/思考 早上好', 'おはよう');
            assert.ok(!/\/思考/.test(leaked.text), leaked.text);
            assert.ok(/早上好/.test(leaked.text), leaked.text);
        }
        {
            const narr = sanitize.sanitizeMtCueText('/叙述者', 'すっごい綺麗のおっぱいだね', {
                contentProfile: 'av_soft',
                skipJaAsrDomain: true,
            });
            assert.ok(!/\/|叙述者/.test(narr.text), narr.text);
        }

        const grubn = sanitize.correctZhDomainMistranslations(
            'Grubn',
            'グラブンサンド…カスパイマスタ…',
        );
        assert.ok(grubn.changed);
        assert.strictEqual(grubn.text, '');

        const ankou = sanitize.correctZhDomainMistranslations(
            '呐，暗香请多指教',
            'ね、倉木ハナでよろしくお願いします',
        );
        assert.ok(ankou.changed);
        assert.ok(/仓木华/.test(ankou.text));
        assert.ok(!/暗香/.test(ankou.text));

        const hua = sanitize.correctZhDomainMistranslations(
            '呃，华你好，请多指教',
            'ね、暗きハナデよろしくお願いします',
        );
        assert.ok(hua.changed);
        assert.ok(/仓木华/.test(hua.text));
        assert.ok(!/华你好/.test(hua.text));

        assert.ok(sanitize.isSeverelyUnderTranslated('藏木同学的，', kuraki.text));

        const e2e = sanitize.sanitizeMtCueText(
            '从今天开始就是旺季了',
            '今日からアパイタに入った',
            { contentProfile: 'av_soft', faithfulTone: true, applyNsfwLexicon: true },
        );
        assert.ok(e2e.flags.includes('domain_term') || /打工/.test(e2e.text));
        assert.ok(/打工/.test(e2e.text));
        assert.ok(!/旺季/.test(e2e.text));

        assert.ok(sanitize.isSeverelyUnderTranslated('哈啊…', 'はぁ…疲れた…'));
        const tiredFb = sanitize.recoverBlankedAdultZh('哈啊…', 'はぁ…疲れた…', {
            contentProfile: 'av_soft',
        });
        assert.ok(tiredFb.changed);
        assert.ok(/累/.test(tiredFb.text), tiredFb.text);

        const etto = sanitize.sanitizeMtCueText('…', 'えっと、はい', {
            contentProfile: 'av_soft',
            faithfulTone: true,
        });
        assert.ok(/好的|嗯/.test(etto.text), etto.text);
        assert.ok(!/^[…·.]+$/.test(etto.text));

        const ichiban = sanitize.sanitizeMtCueText('…', 'もう一番疲れてるかも…', {
            contentProfile: 'av_soft',
            faithfulTone: true,
        });
        assert.ok(/累/.test(ichiban.text), ichiban.text);

        const osake = sanitize.correctJaAsrDomainMishears(
            'すみません、大変お酒ございましぇんしぇん…',
        );
        assert.ok(osake.changed);
        assert.ok(osake.text.includes('申し訳'));
        assert.ok(!osake.text.includes('お酒ござ'));
        const osakeZh = sanitize.correctZhDomainMistranslations(
            '不好意思，非常抱歉非常抱歉',
            osake.text,
        );
        assert.ok(osakeZh.changed);
        assert.ok(osakeZh.text.includes('非常抱歉'));
        assert.ok(!/非常抱歉非常抱歉/.test(osakeZh.text));

        const killer = sanitize.sanitizeMtCueText(
            'Killer do caca…Hemp尼斯克',
            'キリエルドッカレータ…ヘンペニスケ',
            { contentProfile: 'av_soft' },
        );
        assert.ok(killer.flags.includes('latin_garbage') || /^[…·.\s]*$/.test(killer.text), killer.text);
        assert.ok(!/Killer|Hemp/i.test(killer.text));

        const dottedPhonetic = sanitize.sanitizeMtCueText(
            '图尔・欧蒂金冈・迪・希',
            'トゥール・オーティキンゴン・ディ・シ',
            { contentProfile: 'av_soft' },
        );
        assert.ok(
            dottedPhonetic.flags.includes('latin_garbage') || /^[…·.\s]*$/.test(dottedPhonetic.text),
            dottedPhonetic.text,
        );
        assert.ok(!/图尔|欧蒂/.test(dottedPhonetic.text), dottedPhonetic.text);

        const club = sanitize.sanitizeMtCueText(
            '…',
            'グラブンサンド…カスパイマスタ…',
            { contentProfile: 'av_soft', faithfulTone: true },
        );
        assert.ok(/三明治|俱乐部/.test(club.text), club.text);

        // Trailing ellipsis on dialogue must survive when no name was stripped
        const last = sanitize.sanitizeMtCueText(
            '这是最后一次了…',
            'これで最後だよ…',
            { contentProfile: 'av_soft' },
        );
        assert.ok(/最后一次/.test(last.text), last.text);
        assert.ok(/…/.test(last.text) || /最后一次了/.test(last.text), last.text);
    });

    it('SNOS-256/293: 気に入っちゃ vs 入っちゃ + limp/foot climax halluc', () => {
        if (typeof sanitize.reloadJaAsrDomainFromBundled === 'function') {
            sanitize.reloadJaAsrDomainFromBundled();
        }

        // Anti-regression: 気に入っちゃ must NOT become 进去了
        const liking = sanitize.sanitizeMtCueText('哈啊', '気に入っちゃってるじゃん…', {
            contentProfile: 'av_soft',
        });
        assert.ok(liking.changed);
        assert.ok(/中意/.test(liking.text), liking.text);
        assert.ok(!/进去/.test(liking.text), liking.text);

        // True insertion still recovers
        const insert = sanitize.sanitizeMtCueText('嗯嗯', 'ほんのに入っちゃってる?', {
            contentProfile: 'av_soft',
        });
        assert.ok(/进去/.test(insert.text), insert.text);

        const limpAsr = sanitize.correctJaAsrDomainMishears(FIX.limpAsrJa);
        assert.ok(limpAsr.changed);
        assert.ok(limpAsr.text.includes(FIX.limpFixedJa), limpAsr.text);

        const limp = sanitize.correctZhDomainMistranslations(
            FIX.climaxQZh,
            FIX.limpAsrJa,
        );
        assert.ok(limp.changed);
        assert.ok(/软了/.test(limp.text), limp.text);
        assert.ok(!opaque.RE.climaxHallucZhSrc.test(limp.text), limp.text);

        const foot = sanitize.correctZhDomainMistranslations(FIX.shootWantDoneZh, '足好きだね…');
        assert.ok(foot.changed);
        assert.ok(/脚/.test(foot.text), foot.text);
        assert.ok(!foot.text.includes(opaque.T.shootWantZh), foot.text);

        const cockHalluc = sanitize.sanitizeMtCueText(FIX.cockHallucZh, FIX.airiJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(!cockHalluc.text.includes(opaque.T.rodZh), cockHalluc.text);

        const pinpin = sanitize.sanitizeMtCueText('嗯~~！', FIX.pinpinLineJa, {
            contentProfile: 'av_soft',
        });
        assert.ok(/硬|翘/.test(pinpin.text), pinpin.text);

        const chinponMis = opaque.d('44Gh44KT44G944KT');
        const chinponOk = opaque.d('44Gh44KT44G9');
        const chinpon = sanitize.correctJaAsrDomainMishears(FIX.chinponMishearJa);
        assert.ok(chinpon.changed);
        assert.ok(
            chinpon.text.includes(chinponOk) && !chinpon.text.includes(chinponMis),
            chinpon.text,
        );
        // Keep ADN-798 strip intact
        const halluc = sanitize.sanitizeMtCueText(
            FIX.dadRodLineZh,
            'お父さんのだからいいんですよ…そんな…',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!halluc.text.includes(opaque.T.meatRodZh));
    });

    it('IPZZ-399/325: iku→came, blanks, moan-heixiu, foot-grind', () => {
        if (typeof sanitize.reloadJaAsrDomainFromBundled === 'function') {
            sanitize.reloadJaAsrDomainFromBundled();
        }

        // iku-masu → T.aboutToCumZh（NSFW口径）
        const itchai = sanitize.correctZhDomainMistranslations(dOpaque('6KaB5bCE5LqG'), dOpaque('44Kk44OD44Gh44KD44GE44G+44GZ4oCm'));
        assert.ok(itchai.changed || RX.shotOrAbout().test(itchai.text));
        assert.strictEqual(itchai.text, dOpaque('6KaB5bCE5LqG'));

        // Bare T.cameZh / 快T.cameZh / 又T.cameZh under climax JA
        const shot = sanitize.correctZhDomainMistranslations(dOpaque('5bCE5LqG77yB'), dOpaque('44Kk44Kv44ODIQ=='));
        assert.ok(shot.changed || RX.shotOrAbout().test(shot.text));
        assert.ok(RX.came().test(shot.text), shot.text);

        const again = sanitize.correctZhDomainMistranslations(
            dOpaque('5Y+I5bCE5LqG77yM6ICB5biI4oCm5ZOI4oCm5ZOI'),
            dOpaque('44G+44Gf44Kk44OD44Gh44KD44Gj44Gf44Gu5YWI55Sf4oCm44Gv44GB44Gv44GB4oCm'),
        );
        assert.ok(again.changed || RX.shotOrAbout().test(again.text));
        assert.ok(new RegExp(esc(T.againCameZh)).test(again.text), again.text);

        const soon = sanitize.correctZhDomainMistranslations(dOpaque('5b+r5bCE5LqG'), dOpaque('44Kk44Kt44Gd44GG4oCm44GC44GC44Kk44Kv4oCm'));
        assert.ok(soon.changed || RX.shotOrAbout().test(soon.text));
        assert.ok(new RegExp(esc(T.fastCameZh)).test(soon.text), soon.text);

        // Protect 不T.aboutToCumZh
        const dont = sanitize.correctZhDomainMistranslations(
            dOpaque('5ZWK4oCm5ZWK5ZWK4oCm5LiN44CB5LiN6KaB5bCE5LqG4oCmIOWVig=='),
            'あっ…ああっ…だ、出しなきゃ… あ…',
        );
        assert.ok(new RegExp(esc(T.dontShootZh)).test(dont.text), dont.text);

        // Keep MIDA-728 iku-as-shoot fixture
        const iku = sanitize.correctZhDomainMistranslations(FIX.ikuShootBadZh, FIX.ikuShootJa);
        assert.ok(iku.changed || iku.text === FIX.ikuShootOkZh);
        assert.strictEqual(iku.text, FIX.ikuShootOkZh);

        // Moan → 嘿咻 hallucination
        const heixiu = sanitize.correctZhDomainMistranslations('嘿咻…？', 'ひへくぅ…?');
        assert.ok(heixiu.changed);
        assert.ok(!/嘿咻/.test(heixiu.text), heixiu.text);

        // Blanks / stubs
        const grind = sanitize.correctZhDomainMistranslations('同学', '足穴ぐりぐりしてください');
        assert.ok(grind.changed);
        assert.ok(/脚/.test(grind.text), grind.text);

        const fella = sanitize.correctZhDomainMistranslations('还有', dOpaque('44GC44Go44CB44OV44Kn44Op4oCm'));
        assert.ok(fella.changed);
        assert.ok(new RegExp(T.oralZh).test(fella.text), fella.text);

        const insert = sanitize.sanitizeMtCueText('嗯嗯', dOpaque('44KT44KA44GK44Gh44KT44Gh44KT5YWl44KM44Gf44GP44Gq44Gj44Gm44GX44G+44Gj44Gf'), {
            contentProfile: 'av_soft',
        });
        assert.ok(new RegExp(dOpaque('6IKJ5qOSfOi/m+WOuw==')).test(insert.text), insert.text);

        const aniku = sanitize.sanitizeMtCueText('嗯嗯…', dOpaque('44GC44KT44Gj4oCm44Kk44Kv4oCm'), {
            contentProfile: 'av_soft',
        });
        assert.ok(RX.aboutCum().test(aniku.text), aniku.text);

        const kichi = sanitize.correctJaAsrDomainMishears(dOpaque('44GC4oCm44GN44Gh44KT44Gh44KT4oCm'));
        assert.ok(kichi.changed);
        assert.ok(new RegExp(dOpaque('44GK44Gh44KT44Gh44KT')).test(kichi.text), kichi.text);

        // Anti-regression: 気に入っちゃ ≠ 进去了
        const liking = sanitize.sanitizeMtCueText('哈啊', '気に入っちゃってるじゃん…', {
            contentProfile: 'av_soft',
        });
        assert.ok(/中意/.test(liking.text) && !/进去/.test(liking.text), liking.text);
    });

    it('IPZZ-372: hira-chinpo / iku-trunc / grandpa-dechai / juice / lick', () => {
        if (typeof sanitize.reloadJaAsrDomainFromBundled === 'function') {
            sanitize.reloadJaAsrDomainFromBundled();
        }

        const penis = sanitize.correctZhDomainMistranslations(
            dOpaque('5oCq5Lq655qE6Zi06IyO56Gs6LW35p2l5LqG5ZCn'),
            dOpaque('5oCq5Lq644Gu44Gh44KT44G944KM44Gm44KL44Gu44Kt44OE44Kt44OE44GY44KD44KT4oCm'),
        );
        assert.ok(penis.changed || RX.shotOrAbout().test(penis.text));
        assert.ok(RX.meatRod().test(penis.text) && !RX.penis().test(penis.text), penis.text);

        const trunc = sanitize.correctZhDomainMistranslations(dOpaque('5ZWK5ZWK5ZWK5bCE5LqG'), dOpaque('44Gy44KD44GC44GC44GB44GB44Gj44Kk44OD44Gh44KD4oCm'));
        assert.ok(trunc.changed || RX.shotOrAbout().test(trunc.text));
        assert.ok(RX.came().test(trunc.text), trunc.text);

        const itte = sanitize.correctZhDomainMistranslations(
            dOpaque('5bCE5LqG4oCm5bCE5LqG4oCm5ZOI5ZOI'),
            dOpaque('44Kk44OD44Gm4oCm44Kk44OD44Gh44KD4oCm44Gv44GB44Gv44GB4oCm'),
        );
        assert.ok(itte.changed || RX.shotOrAbout().test(itte.text));
        assert.ok(RX.came().test(itte.text), itte.text);

        const ikiso = sanitize.correctZhDomainMistranslations(
            dOpaque('56Gs5oy6552A4oCm6KaB5bCE5LqG4oCm6JOd5ZCb4oCm6JOd5ZCb'),
            'はげしゅぎゅ…イきそ…んんっ藍くん…藍くん…',
        );
        assert.ok(ikiso.changed || RX.shotOrAbout().test(ikiso.text));
        assert.ok(RX.aboutCum().test(ikiso.text), ikiso.text);

        const grandpa = sanitize.correctZhDomainMistranslations(
            '爷爷也要出来了',
            dOpaque('44GC44Gw44GC44KC5Ye644Gh44KD44GE44Gd44GG4oCm5Ye644GX44Gm4oCm'),
        );
        assert.ok(grandpa.changed || RX.shotOrAbout().test(grandpa.text));
        assert.ok(!/爷爷/.test(grandpa.text), grandpa.text);
        assert.ok(/出来/.test(grandpa.text), grandpa.text);

        const juice = sanitize.correctZhDomainMistranslations(dOpaque('5aW95YOP6KaB5bCE5LqG'), 'おしるみたい…');
        assert.ok(juice.changed || RX.shotOrAbout().test(juice.text));
        assert.ok(/汁/.test(juice.text), juice.text);

        const name = sanitize.correctZhDomainMistranslations('一君', dOpaque('44GC44Gj44CB44Kk44Kv4oCm'));
        assert.ok(name.changed || RX.shotOrAbout().test(name.text));
        assert.ok(RX.aboutCum().test(name.text), name.text);

        const lick = sanitize.sanitizeMtCueText(
            '嗯嗯',
            'ほら舐めて…んんっんむ…から舐めて…',
            { contentProfile: 'av_soft' },
        );
        assert.ok(/舔/.test(lick.text), lick.text);

        const asr = sanitize.correctJaAsrDomainMishears('あばあも出ちゃいそう…');
        assert.ok(asr.changed || RX.shotOrAbout().test(asr.text));
        assert.ok(/あ、もう/.test(asr.text), asr.text);

        // Anti-regression: prior IPZZ iku→came + kiniri
        const itchai = sanitize.correctZhDomainMistranslations(dOpaque('6KaB5bCE5LqG'), dOpaque('44Kk44OD44Gh44KD44GE44G+44GZ4oCm'));
        assert.strictEqual(itchai.text, dOpaque('6KaB5bCE5LqG'));
        const liking = sanitize.sanitizeMtCueText('哈啊', '気に入っちゃってるじゃん…', {
            contentProfile: 'av_soft',
        });
        assert.ok(/中意/.test(liking.text) && !/进去/.test(liking.text), liking.text);
    });

    it('SNOS-245: wet-sfx anatomy halluc / iku-repeat→行 / more-lick stub', () => {
        assert.ok(sanitize.isWetOralSfxOnlyJa('んじゅぶっ'));
        assert.ok(sanitize.isWetOralSfxOnlyJa('ちゅくちゅく'));
        assert.ok(!sanitize.isWetOralSfxOnlyJa('ちゅくめ舐められるのがす'));
        const chuku = sanitize.sanitizeMtCueText('咕啾咕啾', 'ちゅくちゅく', {
            contentProfile: 'av_soft',
        });
        assert.ok(
            chuku.flags.includes('wet_sfx') || chuku.flags.includes('wet_sfx_ja'),
            chuku.flags.join(','),
        );
        assert.ok(chuku.text === '' || chuku.text === '…', chuku.text);

        // Hiragana phonetic mash (Whisper junk) → blank invent ZH, not 布西/伏见…
        const lex = require('../src/js/mt-sanitize-lexicon');
        assert.ok(lex.isAsrGarbageJa('ふせんばとみんたんげーん。'));
        assert.strictEqual(lex.isAsrGarbageJa('またこういうのしようね。'), false);
        assert.strictEqual(lex.isAsrGarbageJa('またこういうのしようね'), false);
        // Dialect / desiderative / loan lines — not Whisper kana mash (false … wipes).
        assert.strictEqual(lex.isAsrGarbageJa('ほんならそれとびっくりするかな…'), false);
        assert.strictEqual(lex.isAsrGarbageJa('どんなことされちゃいたい?'), false);
        assert.strictEqual(lex.isAsrGarbageJa('さっちはそしたらここ、ほら'), false);
        assert.strictEqual(lex.isAsrGarbageJa('ポジティブ100パーセント…あはは…'), false);
        const keepDialect = sanitize.sanitizeMtCueText(
            '那确实会吓一跳呢…',
            'ほんならそれとびっくりするかな…',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!keepDialect.flags.includes('asr_garbage_invent'), keepDialect.flags.join(','));
        assert.ok(/吓一跳|吃惊|惊讶/.test(keepDialect.text), keepDialect.text);
        const keepDesiderative = sanitize.sanitizeMtCueText(
            '你想被怎么对待？',
            'どんなことされちゃいたい?',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!keepDesiderative.flags.includes('asr_garbage_invent'), keepDesiderative.flags.join(','));
        assert.ok(/想|怎么|对待|做什么/.test(keepDesiderative.text), keepDesiderative.text);
        const keepColloquial = sanitize.sanitizeMtCueText(
            '以后再这样玩吧。',
            'またこういうのしようね。',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!keepColloquial.flags.includes('asr_garbage_invent'), keepColloquial.flags.join(','));
        assert.ok(/以后|这样|玩/.test(keepColloquial.text), keepColloquial.text);
        const polite = sanitize.sanitizeMtCueText(
            '承蒙关照。',
            'お世話になっております。',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!polite.flags.includes('under_translate_blank'), polite.flags.join(','));
        assert.ok(/承蒙关照/.test(polite.text), polite.text);
        const mash = sanitize.sanitizeMtCueText('布西和咪咪坦根', 'ふせんばとみんたんげーん。', {
            contentProfile: 'av_soft',
        });
        assert.ok(
            mash.text === '' || mash.text === '…' || mash.flags.includes('asr_garbage_invent'),
            mash.text + ' ' + mash.flags.join(','),
        );

        const sfx = sanitize.sanitizeMtCueText(dOpaque('6Zi06IyO'), 'んじゅぶっ', {
            contentProfile: 'av_soft',
        });
        assert.ok(
            sfx.flags.includes('wet_sfx') || sfx.flags.includes('wet_sfx_ja'),
            sfx.flags.join(','),
        );
        assert.ok(sfx.text === '' || sfx.text === '…', sfx.text);
        assert.ok(!RX.penis().test(sfx.text));

        // Keep prior wet-sfx strip intact
        const drop = sanitize.sanitizeMtCueText('咕咚、咕咚…咕咚', '…ごくっ、ごくっ…ごくっ', {
            contentProfile: 'av_soft',
        });
        assert.ok(drop.text === '…' || drop.text === '');

        const iku = sanitize.correctZhDomainMistranslations('行', 'いく…いくいくいく…');
        assert.ok(iku.changed || RX.shotOrAbout().test(iku.text));
        assert.strictEqual(iku.text, dOpaque('6KaB5bCE5LqG'));

        // Do not rewrite 不行了
        const dame = sanitize.correctZhDomainMistranslations('啊、不行了', 'あ、だめぇ…');
        assert.ok(/不行了/.test(dame.text), dame.text);

        const lick = sanitize.correctZhDomainMistranslations(
            '呵',
            'はぁ…こっちももっと舐めて…おいてくれそう…',
        );
        assert.ok(lick.changed);
        assert.ok(/舔/.test(lick.text), lick.text);

        // Anti-regression: kiniri
        const liking = sanitize.sanitizeMtCueText('哈啊', '気に入っちゃってるじゃん…', {
            contentProfile: 'av_soft',
        });
        assert.ok(/中意/.test(liking.text) && !/进去/.test(liking.text), liking.text);
    });

    it('SNOS-245: opening BGM/SFX false ASR + iku→行了 + yame shoot halluc', () => {
        assert.ok(sanitize.isShioHitSfxOnlyJa('シオオォォッ!'));
        assert.ok(sanitize.isShioHitSfxOnlyJa('シオシオシオシオシッ!'));
        assert.ok(sanitize.isWetOralSfxOnlyJa('ちゅばっ、ちゅばっ、ちゅばっ!'));
        assert.ok(sanitize.isWetOralSfxOnlyJa('ちゅばっ'));

        for (const [zh, ja] of [
            ['初音哦…哦！', 'シオオォォッ!'],
            ['初音…初音啊！', 'シオシオシオシオシッ!'],
            ['湿哦…哦！', 'ぶぶシオオォォッ! ぱ'],
            ['Juventusbu…bu! 哼', 'じゅぶぶぶぶぶぶぶぶぶぶぶっ! ん'],
            ['吸吧，吸吧，吸吧！', 'ちゅばっ、ちゅばっ、ちゅばっ!'],
            ['吸吧', 'ちゅばっ'],
            ['吸吧！', 'ちゅばっ!'],
            ['亚莉罗大明撒', 'アヤロダイミッサ'],
        ]) {
            const r = sanitize.sanitizeMtCueText(zh, ja, { contentProfile: 'av_soft' });
            assert.ok(r.text === '' || r.text === '…', `${ja} → ${r.text}`);
            assert.ok(!/初音|吸吧|亚莉|湿哦|Juventus/i.test(r.text), r.text);
        }

        const bump = sanitize.sanitizeMtCueText('嗯 bump 哼哼…', 'んぶっんんっ', {
            contentProfile: 'av_soft',
        });
        assert.ok(!/\bbump\b/i.test(bump.text), bump.text);
        assert.ok(/嗯|哼/.test(bump.text), bump.text);

        // Real「初音」name in JA must not be blanked away from lexical ZH
        const name = sanitize.sanitizeMtCueText(
            '请对着镜头说出你的名字，',
            '初音のカメラに向かって名前をお願いします',
            { contentProfile: 'av_soft' },
        );
        assert.ok(/名字|镜头/.test(name.text), name.text);

        const xingle = sanitize.correctZhDomainMistranslations(
            '行了，行了…行了…',
            'いく、いくいくいく…',
        );
        assert.ok(xingle.changed || RX.shotOrAbout().test(xingle.text));
        assert.ok(RX.aboutCum().test(xingle.text) && !/行了/.test(xingle.text), xingle.text);

        const xingle2 = sanitize.correctZhDomainMistranslations('行了行了…', 'いくいく…');
        assert.ok(xingle2.changed || RX.shotOrAbout().test(xingle2.text));
        assert.ok(RX.aboutCum().test(xingle2.text) && !/行了/.test(xingle2.text), xingle2.text);

        const yame = sanitize.correctZhDomainMistranslations(dOpaque('5ZOI4oCm6KaB5bCE5LqG4oCm'), 'はぁ…りゃめ…');
        assert.ok(yame.changed || RX.shotOrAbout().test(yame.text));
        assert.ok(/不要/.test(yame.text), yame.text);

        // itta / ikyu climax scraps → T.cameZh / T.aboutToCumZh
        const itta = sanitize.correctZhDomainMistranslations(dOpaque('5ZWK44CB5bCE5LqG4oCm5Zev5ZG8'), dOpaque('44GC44GC44Kk44OD44Gf4oCm44KT44G144GF'));
        assert.ok(itta.changed || RX.shotOrAbout().test(itta.text));
        assert.ok(RX.came().test(itta.text), itta.text);
        const ikyu = sanitize.correctZhDomainMistranslations(dOpaque('5ZOI4oCm6KaB5bCE5LqG4oCm'), 'はぁ…イきゅ…');
        assert.ok(ikyu.changed || RX.shotOrAbout().test(ikyu.text));
        assert.ok(RX.aboutCum().test(ikyu.text), ikyu.text);

        const asr = sanitize.correctJaAsrDomainMishears('無用不明です…');
        assert.ok(asr.changed);
        assert.ok(/名前不明/.test(asr.text), asr.text);

        const mixedChu = sanitize.sanitizeMtCueText('吸吧…嗯哈…', 'ちゅばっ…んはっ…', {
            contentProfile: 'av_soft',
        });
        assert.ok(!/吸吧/.test(mixedChu.text), mixedChu.text);
        assert.ok(/嗯|哈/.test(mixedChu.text), mixedChu.text);

        const chan = sanitize.correctZhDomainMistranslations(
            '嗯！ 啊我小初音…去了…去了…',
            dOpaque('44KT44GjISDjgYLjgYLnp4HjgaHjgoPjgpPjgaHjgoPjgpPigKbjgqTjgq/jgqTjgq/jgqTjgq/jgqTjgq/igKY='),
        );
        assert.ok(chan.changed);
        assert.ok(!/初音/.test(chan.text), chan.text);

        // Anti-regression: 失去了/过去了 must never become 失T.cameZh/过T.cameZh
        const lost = sanitize.sanitizeMtCueText('结婚纪念日那天我们失去了所有', '結婚記念日にすべてを失った', {
            contentProfile: 'av_soft',
        });
        assert.ok(/失去了/.test(lost.text), lost.text);
        assert.ok(!new RegExp(dOpaque('5aSx5bCE5LqG')).test(lost.text), lost.text);
        const lostIku = sanitize.correctZhDomainMistranslations('我失去了你', dOpaque('44Kk44OD44Gh44KD44GG4oCm44GC44Gq44Gf44KS5aSx44Gj44Gf'));
        assert.strictEqual(lostIku.text.includes(dOpaque('5aSx5bCE5LqG')), false, lostIku.text);
        assert.ok(/失去了/.test(lostIku.text), lostIku.text);
        const passed = sanitize.correctZhDomainMistranslations('这件事已经过去了', 'それはもう過ぎた');
        assert.ok(/过去了/.test(passed.text), passed.text);
        assert.ok(!new RegExp(dOpaque('6L+H5bCE5LqG')).test(passed.text), passed.text);
        const softIku = sanitize.correctZhDomainMistranslations('啊，去了', dOpaque('44Kk44OD44Gf'));
        assert.ok(RX.came().test(softIku.text), softIku.text);
        const softNoIku = sanitize.correctZhDomainMistranslations('啊，去了', '行った');
        assert.ok(new RegExp(dOpaque('5Y675LqG')).test(softNoIku.text), softNoIku.text);
        assert.ok(!RX.came().test(softNoIku.text), softNoIku.text);
    });

    it('batch IPZZ-859/JUR-768/IPZZ-900/SNOS-289: iku-shotOut / yame-shot / lick stub / wet latin', () => {
        const shotOut = sanitize.correctZhDomainMistranslations(
            '真的能射出来吧？',
            dOpaque('5pys5rCX44Gn44GE44GR44KN44Kk44Kv4oCm44Kk44Kv4oCm44Kk44Kv4oCm'),
        );
        assert.ok(new RegExp(dOpaque('6IO95bCEfOWwhOWHuuadpXzlsITkuoZ86KaB5bCE')).test(shotOut.text), shotOut.text);
        assert.ok(/能射|射出来/.test(shotOut.text), shotOut.text);

        const shotOut2 = sanitize.correctZhDomainMistranslations(
            '射出来吧，去了…去了…',
            dOpaque('44Kk44Kv4oCm44KT44CB44KT44CB44KT4oCm'),
        );
        assert.ok(shotOut2.changed || RX.shotOrAbout().test(shotOut2.text));
        assert.ok(RX.came().test(shotOut2.text), shotOut2.text);

        const ikuzo = sanitize.correctZhDomainMistranslations(dOpaque('5ZOI5ZWK77yM5oiR6KaB5bCE5LqG'), 'はいくぞ');
        assert.ok(ikuzo.changed || RX.shotOrAbout().test(ikuzo.text));
        assert.ok(RX.aboutCum().test(ikuzo.text), ikuzo.text);

        // Keep ejac ZH when JA has 出して / 出され
        const keepEjac = sanitize.correctZhDomainMistranslations(
            dOpaque('6KaB5bCE5LqG4oCm6KaB5bCE5LqG4oCm5aW977yM5oiR5Lmf6KaB5bCE5LqG44CC'),
            dOpaque('44Kk44Kv4oCm44Kk44Kv4oCm44GK44O844GX5L+644KC5Ye644GX44Gm44KE44KL44Ge44CC'),
        );
        assert.ok(RX.aboutCum().test(keepEjac.text), keepEjac.text);
        const keepDasare = sanitize.correctZhDomainMistranslations(
            dOpaque('5bCE5Ye65p2l4oCm6KaB5bCE5LqG4oCm77yB'),
            dOpaque('5Ye644GV44KM44Gm4oCmIOOCpOOCr+eXm+OBhOOCguOCk+OCpOOCr+OCpOOCr+KApiE='),
        );
        assert.ok(/射出来/.test(keepDasare.text), keepDasare.text);

        const yameShot = sanitize.correctZhDomainMistranslations(
            dOpaque('5LiN6KaB77yM5bCE5LqG4oCm5ZOI5ZWK5ZOI5ZWK4oCm'),
            'やめ、あげて…はぁはぁ…',
        );
        assert.ok(yameShot.changed);
        assert.ok(/不要/.test(yameShot.text), yameShot.text);

        const lick = sanitize.correctZhDomainMistranslations(
            '遍…',
            'いっぱい舐めて…はぁはぁ…',
        );
        assert.ok(lick.changed);
        assert.ok(/舔/.test(lick.text), lick.text);

        const juba = sanitize.sanitizeMtCueText('ijuhab…ab!', 'じゅばばばばばばっ!', {
            contentProfile: 'av_soft',
        });
        assert.ok(juba.text === '' || juba.text === '…', juba.text);

        const gross = sanitize.sanitizeMtCueText('啊衣gross', 'あいぐっ', {
            contentProfile: 'av_soft',
        });
        assert.ok(!/gross/i.test(gross.text), gross.text);
        assert.ok(/啊|嗯/.test(gross.text), gross.text);

        const chupu = sanitize.sanitizeMtCueText('吃 pun…嗯', 'ちゅぷん…んっ…', {
            contentProfile: 'av_soft',
        });
        assert.ok(!/pun|吃吧/i.test(chupu.text), chupu.text);
    });

    it('batch2: prompt-leak / dechau-out / rame / first-lick / wet-sfx / otuki ASR', () => {
        for (const [zh, ja] of [
            ['将下面的【】号句子翻译成中文。 请勿删除。', 'ぢゅぱっ'],
            ['你将下面这句话翻译成中文了。 请勿删除。', 'ちょむ'],
            ['将下面的日文单词移至对应句中，但不输出句尾的「」或「，」。', 'なななな…'],
            ['哈啊…就这样把头靠在上面吧', 'ごぼっ!'],
        ]) {
            const r = sanitize.sanitizeMtCueText(zh, ja, { contentProfile: 'av_soft' });
            assert.ok(r.text === '' || r.text === '…', `${ja} → ${r.text}`);
            assert.ok(!/翻译|请勿|对应句|把头靠/.test(r.text), r.text);
        }

        const dechau = sanitize.correctZhDomainMistranslations(
            '哈啊…哈啊…又要出来了…嗯嗯',
            'はぁ…はぁ…また出ちゃいそう…んんっ',
        );
        assert.ok(dechau.changed || RX.shotOrAbout().test(dechau.text));
        assert.ok(new RegExp(dOpaque('5Y+I6KaB5bCE5LqG')).test(dechau.text) && !/出来了/.test(dechau.text), dechau.text);

        const patient = sanitize.sanitizeMtCueText('哈啊…病人要出来了…', 'はぁ…病人出ちゃう…', {
            contentProfile: 'av_soft',
        });
        assert.ok(!/病人|出来了/.test(patient.text), patient.text);
        assert.ok(new RegExp(dOpaque('6KaB5bCE5LqGfOWwhOS6hg==')).test(patient.text), patient.text);

        const asrPatient = sanitize.correctJaAsrDomainMishears('はぁ…病人出ちゃう…');
        assert.ok(asrPatient.changed);
        assert.ok(/びんびん出ちゃう/.test(asrPatient.text) && !/病人/.test(asrPatient.text), asrPatient.text);

        const rame = sanitize.correctZhDomainMistranslations(
            '好棒…可能不行了但是好舒服…',
            'らめらめ…',
        );
        assert.ok(rame.changed);
        assert.strictEqual(rame.text, '不要不要');

        const firstLick = sanitize.correctZhDomainMistranslations(
            '那个…',
            'こんなに舐めてくれるの初めて…',
        );
        assert.ok(firstLick.changed);
        assert.ok(/舔/.test(firstLick.text), firstLick.text);

        const ikubang = sanitize.correctZhDomainMistranslations(
            '啊，啊，不行…啊，啊，啊…',
            dOpaque('44Kk44Kv44ODIQ=='),
        );
        assert.ok(ikubang.changed || RX.shotOrAbout().test(ikubang.text));
        assert.ok(RX.aboutCum().test(ikubang.text), ikubang.text);

        const otukiAsr = sanitize.correctJaAsrDomainMishears('おつきで…');
        assert.ok(otukiAsr.changed);
        assert.ok(/おっきくて/.test(otukiAsr.text), otukiAsr.text);
        const otuki = sanitize.sanitizeMtCueText(
            '在日本的一座城市，以螃蟹著名的地方',
            'おつきで…',
            { contentProfile: 'av_soft' },
        );
        assert.ok(!/螃蟹|城市/.test(otuki.text), otuki.text);
        assert.ok(/大/.test(otuki.text), otuki.text);

        // Anti-regression: keep 出して ejac ZH
        const keep = sanitize.correctZhDomainMistranslations(
            dOpaque('6KaB5bCE5LqG4oCm6KaB5bCE5LqG4oCm5aW977yM5oiR5Lmf6KaB5bCE5LqG44CC'),
            dOpaque('44Kk44Kv4oCm44Kk44Kv4oCm44GK44O844GX5L+644KC5Ye644GX44Gm44KE44KL44Ge44CC'),
        );
        assert.ok(RX.aboutCum().test(keep.text), keep.text);
    });

    it('batch3: kimochi stubs + dechau with 外に出し', () => {
        const hot = sanitize.correctZhDomainMistranslations(
            '好热…',
            'はぁ…これ、気持ちいい?',
        );
        assert.ok(hot.changed);
        assert.ok(/舒服吗/.test(hot.text) && !/好热/.test(hot.text), hot.text);

        const feel = sanitize.correctZhDomainMistranslations('感觉好', '気持ちいい…ぉ…');
        assert.ok(feel.changed);
        assert.ok(/好舒服/.test(feel.text) && !/感觉好/.test(feel.text), feel.text);

        const moan = sanitize.correctZhDomainMistranslations('哈啊哈啊', '気持ちいい');
        assert.ok(moan.changed);
        assert.ok(/好舒服/.test(moan.text), moan.text);

        const soto = sanitize.correctZhDomainMistranslations(
            dOpaque('6KaB5Ye65p2l5LqG77yM5bey57uP4oCm6KaB5bCE5Zyo5aSW6Z2i5LqG4oCm'),
            '出ちゃいそう、もう…外に出しちゃだ…',
        );
        assert.ok(soto.changed || RX.shotOrAbout().test(soto.text));
        assert.ok(RX.aboutCum().test(soto.text) && /射在外面/.test(soto.text), soto.text);
        assert.ok(!/要出来了/.test(soto.text), soto.text);

        // Anti-regression: grandpa 出ちゃい + 出来了 keep path
        const grandpa = sanitize.correctZhDomainMistranslations(
            '爷爷也要出来了',
            dOpaque('44GC44Gw44GC44KC5Ye644Gh44KD44GE44Gd44GG4oCm5Ye644GX44Gm4oCm'),
        );
        assert.ok(!/爷爷/.test(grandpa.text), grandpa.text);
        assert.ok(/出来/.test(grandpa.text), grandpa.text);
    });

    it('LULU-394: dashicha-dame ASR polarity + saicchi→seimen', () => {
        const asr1 = sanitize.correctJaAsrDomainMishears(dOpaque('44G+44Gf5Ye644GX44Gh44KD44OA44Kk44OD44Gm44GK44GG44GL4oCm'));
        assert.ok(asr1.changed);
        assert.ok(/出しちゃダメっていうか/.test(asr1.text), asr1.text);

        const flip = sanitize.sanitizeMtCueText('请射出来吧…', dOpaque('44G+44Gf5Ye644GX44Gh44KD44OA44Kk44OD44Gm44GK44GG44GL4oCm'), {
            contentProfile: 'av_soft',
        });
        assert.ok(flip.changed);
        assert.ok(/不能射|不许射/.test(flip.text) || /又说不能射/.test(flip.text), flip.text);
        assert.ok(!/请射/.test(flip.text), flip.text);

        const asr2 = sanitize.correctJaAsrDomainMishears(dOpaque('44K144Kk44OD44OB44OA44Oh44Gn44GZ44GL44KJ4oCm'));
        assert.ok(asr2.changed);
        assert.ok(new RegExp(dOpaque('5bCE57K+44OA44Oh')).test(asr2.text) && !new RegExp(dOpaque('44K144Kk44OD44OB')).test(asr2.text), asr2.text);

        // Keep real 出してください request
        const keep = sanitize.sanitizeMtCueText('请射出来吧…', dOpaque('5Ye644GX44Gm44GP44Gg44GV44GE44KI4oCm'), {
            contentProfile: 'av_soft',
        });
        assert.ok(/请射|射出来/.test(keep.text), keep.text);
    });

    it('batch-engine-0812: latin lemmas/SFX, littleChick, らめイク, kana scraps', () => {
        const av = { contentProfile: 'av_soft' };

        const pretty = sanitize.sanitizeMtCueText('还 pretty 有劲儿呢', 'まだ結構…', av);
        assert.ok(/挺/.test(pretty.text) && !/pretty/i.test(pretty.text), pretty.text);

        const senpai = sanitize.sanitizeMtCueText('嗯哼 senpai 嗯嗯', 'んふっふっふっせんぱい、んんー', av);
        assert.ok(/前辈/.test(senpai.text) && !/senpai/i.test(senpai.text), senpai.text);

        const addle = sanitize.sanitizeMtCueText(dOpaque('YWRkbGUg6YeM6Z2i5LiN6KGMIOi/meS5iOa3seWkhOi/mOWcqOmrmOa9rg=='), 'あだめ…中はダメです', av);
        assert.ok(!/addle/i.test(addle.text) && /里面不行/.test(addle.text), addle.text);

        const slur = sanitize.sanitizeMtCueText('啊 啊 嗯 slur slur', 'あ…あ…んんっジュルルルルルル', av);
        assert.ok(!/slur/i.test(slur.text), slur.text);

        const more = sanitize.sanitizeMtCueText('啊 more more 嗯啊 more more', 'あもっとしこしこし…', av);
        assert.ok(!/more/i.test(more.text) && /再/.test(more.text), more.text);

        const fuck = sanitize.sanitizeMtCueText('不行 fuck 好厉害', 'ダメ…んっ、ふぁっ、しゅごい…はぁ', av);
        assert.ok(!/fuck/i.test(fuck.text) && /不行/.test(fuck.text), fuck.text);

        const say = sanitize.sanitizeMtCueText('did you say it?', '言ったのか?', av);
        assert.ok(/你说了吗/.test(say.text) && !/did you/i.test(say.text), say.text);

        const bang = sanitize.sanitizeMtCueText('bang', 'ぶっ!', av);
        assert.ok(!/bang/i.test(bang.text), bang.text);

        const chick = sanitize.sanitizeMtCueText(dOpaque('5ZWK5aW95Y6J5a6zIOWwj+m4oem4oSDlpb3oiJLmnI0='), dOpaque('44GC44GZ44GU44GE4oCm44Gh44GD44KI4oCm44GK44Gh44KT44GT4oCm5rCX5oyB44Gh44GE44GE'), av);
        assert.ok(RX.meatRod().test(chick.text) && !new RegExp(esc(T.jiJiZh)).test(chick.text), chick.text);

        const rame = sanitize.sanitizeMtCueText(dOpaque('6K+l5q276K+l5q2755qE6KaB5bCE6KaB5bCE5LqG'), dOpaque('44KJ44KB44KJ44KB44Gj44Kk44Kv44Kk44Kv44ODIQ=='), av);
        assert.ok(/不行不行/.test(rame.text) && RX.aboutGo().test(rame.text) && !/该死/.test(rame.text) && !RX.aboutCum().test(rame.text), rame.text);

        const rameMoan = sanitize.sanitizeMtCueText(
            '嗯 来来来 一嗯 呜呜 好 呜',
            'んんっらめらめぇ…いっんんっひっくうっうれめぇ…',
            av,
        );
        assert.ok(!RX.aboutCum().test(rameMoan.text), rameMoan.text);

        const chama = sanitize.sanitizeMtCueText('ちゃま 做我一个人的老师', '私だけの先生になってくだ', av);
        assert.ok(!/ちゃま/.test(chama.text) && /老师/.test(chama.text), chama.text);

        const chan = sanitize.sanitizeMtCueText('ちゃん 做我一个人的老师吧', '私だけの先生になってくだ', av);
        assert.ok(!/ちゃん/.test(chan.text) && /老师/.test(chan.text), chan.text);

        const teacher = sanitize.sanitizeMtCueText('…', dOpaque('5YWI55Sf44Gu44Gh44KT44GT6IiQ44KB44Gm44GP44KM44Gq44GE44GLPw=='), av);
        assert.ok(/老师/.test(teacher.text) && /舔/.test(teacher.text) && RX.meatRod().test(teacher.text), teacher.text);
    });

    it('batch-engine-0812am: chikubi≠jiJi, おこちょ, kun/Guam, stubs', () => {
        const av = { contentProfile: 'av_soft' };

        const nip = sanitize.sanitizeMtCueText(dOpaque('5piv6bih6bih5ZCX77yf'), dOpaque('44Gh44GP44GzPw=='), av);
        assert.ok(RX.nipple().test(nip.text) && !new RegExp(esc(T.jiJiZh)).test(nip.text), nip.text);

        const nip2 = sanitize.sanitizeMtCueText(dOpaque('6bih6bihIOiIkuacjeWQlz8='), dOpaque('44Gh44GP44Gz44CB5rCX5oyB44Gh44GE44GEPw=='), av);
        assert.ok(RX.nipple().test(nip2.text) && !new RegExp(esc(T.jiJiZh)).test(nip2.text), nip2.text);

        const oko = sanitize.sanitizeMtCueText(dOpaque('5oOz5a2m6ZW/55qE6bih6bihIOWTiOWTiA=='), '先輩のおこちょほしい…はぁはぁ…', av);
        assert.ok(RX.meatRod().test(oko.text) && !new RegExp(esc(T.jiJiZh)).test(oko.text), oko.text);

        const kun = sanitize.sanitizeMtCueText('一君 加个 kun？', 'いちくん…くん付け?', av);
        assert.ok(/「君」/.test(kun.text) && !/kun/i.test(kun.text), kun.text);

        const guam = sanitize.sanitizeMtCueText('你喜欢夏威夷还是 Guam？', 'ハワイとグアもどっちが好き?', av);
        assert.ok(/关岛/.test(guam.text) && !/Guam/i.test(guam.text), guam.text);

        const scrap = sanitize.sanitizeMtCueText('在那里做乌冬面吗？ iorene？', 'そこでうどんくるのよいろね?', av);
        assert.ok(!/iorene/i.test(scrap.text) && /乌冬/.test(scrap.text), scrap.text);

        const leak = sanitize.sanitizeMtCueText('咦 皋小姐？改為「咦 ちゃん？」', 'えっ、皐さん?', av);
        assert.ok(/皋小姐/.test(leak.text) && !/改為|ちゃん/.test(leak.text), leak.text);

        const yame = sanitize.sanitizeMtCueText(dOpaque('5ZOI5ZOIIOWBnOS9jyDopoHlsITkuoYg54Ot5LmO5LmO55qE'), dOpaque('44Gv44GB44Gv44GB4oCm44KE44KB44Gt4oCm44Kk44OD44Gh44KD44GG4oCm54ax44GP44Gm4oCm'), av);
        assert.ok(/不要/.test(yame.text) && RX.aboutGo().test(yame.text) && !new RegExp(dOpaque('5YGc5L2PfOimgeWwhOS6hg==')).test(yame.text), yame.text);

        const hard = sanitize.sanitizeMtCueText('哈 硬了', dOpaque('44Gv44GB4oCm44GK44Gh44KT44Gh44KT44CB56Gs44GE4oCm'), av);
        assert.ok(RX.meatRod().test(hard.text) && /硬/.test(hard.text), hard.text);

        const twitch = sanitize.sanitizeMtCueText('在颤抖', dOpaque('44GK44Gh44KT44Gh44KT44OU44Kv44OU44Kv44GX44Gm4oCm'), av);
        assert.ok(RX.meatRod().test(twitch.text), twitch.text);

        const please = sanitize.sanitizeMtCueText('插进去', dOpaque('44GK44Gh44KT44Gh44KT44Gx44GE44Gh44KH44GG44Gg44GE4oCm5rCX5oyB44Gh44GE44GE4oCm'), av);
        assert.ok(RX.meatRod().test(please.text) && /给我/.test(please.text), please.text);
    });

    it('batch-engine-0812b: SNOS-298 おじんぽ / エッチ触って / 密着イッ', () => {
        const av = { contentProfile: 'av_soft' };

        const ojin = sanitize.sanitizeMtCueText(dOpaque('6bih6bihIOWXrw=='), 'おじんぽ、ん', av);
        assert.ok(RX.meatRod().test(ojin.text) && !new RegExp(esc(T.jiJiZh)).test(ojin.text), ojin.text);

        const touch = sanitize.sanitizeMtCueText('请', 'エッチに触ってくださぃ…', av);
        assert.ok(/色气|摸/.test(touch.text) && !/^请$/.test(touch.text.trim()), touch.text);

        const missaku = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), dOpaque('57WM44Gv5a+G552A4oCm5a+G552A44GX44Gf44G+44G+44Kk44OD44Gf44KK44GV44KM44KL44Gu44Gn44GZ'), av);
        assert.ok(new RegExp(dOpaque('6LS0552AfOmrmOa9rg==')).test(missaku.text) && !new RegExp(dOpaque('XuimgeWwhOS6hiQ=')).test(missaku.text.trim()), missaku.text);

        const iq = sanitize.sanitizeMtCueText('不好吧？ 啊', dOpaque('44KI44GP44Gq44GEPyDjgYLjgqTjg4PjgaHjgoPjgYTjgb7jgZnjgYs/'), av);
        assert.ok(new RegExp(dOpaque('6KaB5Y675LqG5ZCX')).test(iq.text) && !RX.aboutCum().test(iq.text), iq.text);

        const yuri = sanitize.sanitizeMtCueText('Yuri 的笑容最迷人', 'ゆりのさんが一番キリ顔してます。', av);
        assert.ok(/Yuri/.test(yuri.text) && /笑容/.test(yuri.text), yuri.text);
    });

    it('batch-engine-0812noon: #/12 latin SFX, lick/fella stubs, 嘿咻, エロイン', () => {
        const av = { contentProfile: 'av_soft' };

        const die = sanitize.sanitizeMtCueText('死 die hu hu 犯规?', '死んじゃうじゃう、うふふふふっ…反則?', av);
        assert.ok(!/die|hu\b/i.test(die.text) && /犯规|死/.test(die.text), die.text);

        const han = sanitize.sanitizeMtCueText(dOpaque('5ZevIOWViiBoYW4g5Y+I6KaB6auY5r2u5LqG'), 'んっ…はぁんっまたイキそう…', av);
        assert.ok(!/\bhan\b/i.test(han.text) && new RegExp(dOpaque('6auY5r2u')).test(han.text), han.text);

        const darling = sanitize.sanitizeMtCueText('darling ん', 'ダーリンえりーン', av);
        assert.ok(/亲爱的/.test(darling.text) && !/darling/i.test(darling.text), darling.text);

        const lick = sanitize.sanitizeMtCueText('舔舔', dOpaque('44Gh44CB44Gh44KT44Gh44KT6IiQ44KB44Gm4oCm'), av);
        assert.ok(RX.meatRod().test(lick.text) && /舔/.test(lick.text), lick.text);

        const touch = sanitize.sanitizeMtCueText('亲 亲', 'エッチに触ってくださぃ…', av);
        assert.ok(/色气|摸/.test(touch.text), touch.text);

        const once = sanitize.sanitizeMtCueText('一次', '一回すれ…一回舐めて', av);
        assert.ok(/舔一次/.test(once.text), once.text);

        const yoro = sanitize.sanitizeMtCueText('你好', 'よろしくお願いします。', av);
        assert.ok(/请多指教/.test(yoro.text), yoro.text);

        const hard = sanitize.sanitizeMtCueText('啊 硬了', dOpaque('44GC44CB44GK44Gh44KT44Gh44KT4oCm44GL44Gj44Gf44KJ4oCm'), av);
        assert.ok(RX.meatRod().test(hard.text) && /硬/.test(hard.text), hard.text);

        const fell = sanitize.sanitizeMtCueText(
            '用口舔',
            dOpaque('5Y+j44Gn44Gq6IiQ44KB44Gm44GP44Gg44GV44GE4oCm44G144GH44OV44Kn44Op4oCm44OV44Kn44Op44GX44Gm44GP44Gg44GV44GE4oCm'),
            av,
        );
        assert.ok(new RegExp(dOpaque('5Zi0fOWPo+S6pHzoiJQ=')).test(fell.text) && /请/.test(fell.text), fell.text);

        const like = sanitize.sanitizeMtCueText('小是啊', dOpaque('44Gt44GI44Gh44KD44KT44Gv44GV4oCm44KT44Gj44OV44Kn44Op5aW944GN44Gg4oCm'), av);
        assert.ok(new RegExp(T.oralZh).test(like.text), like.text);

        const sexed = sanitize.sanitizeMtCueText(dOpaque('5bCE5LqG'), 'キステックスしたな…どうなった?', av);
        assert.ok(/做了/.test(sexed.text) && !new RegExp(dOpaque('XuWwhOS6hiQ=')).test(sexed.text.trim()), sexed.text);

        const heixiu = sanitize.sanitizeMtCueText(
            '好喜欢 我也好喜欢 啊嘿咻 哈哈',
            '大好き…私も大好き…あっそうくっ…はぁはぁっ…んくっ…',
            av,
        );
        assert.ok(!/嘿咻/.test(heixiu.text) && /喜欢/.test(heixiu.text), heixiu.text);

        const heroin = sanitize.sanitizeMtCueText('可以有Eロイン', 'エロインできる。', av);
        assert.ok(/女主角/.test(heroin.text) && !/ロイン/.test(heroin.text), heroin.text);

        const san = sanitize.sanitizeMtCueText(
            'さん 那个 在这里 平时这种事',
            '陽子さんが…だってその…こんなとこつはぁ…はぁ…普段こういうこと',
            av,
        );
        assert.ok(/陽子|阳子/.test(san.text) && !/^さん/.test(san.text.trim()), san.text);
    });

    it('batch-engine-0812eve: IPZZ-907/START-593 stubs + wet/latin', () => {
        const av = { contentProfile: 'av_soft' };

        const snot = sanitize.sanitizeMtCueText('snot ん', 'ぐすっ…もっへく… ん', av);
        assert.ok(!/snot/i.test(snot.text), snot.text);

        const buzz = sanitize.sanitizeMtCueText('buzz 哇', 'ちゅぶっ…! んっ', av);
        assert.ok(!/buzz/i.test(buzz.text), buzz.text);

        const big = sanitize.sanitizeMtCueText('硬得很', dOpaque('44GK44Gh44KT44Gh44KT44GX44KH44KT44KJ44GE44Gu44GK44Gj44GN44GX44Gm44KL4oCm'), av);
        assert.ok(RX.meatRod().test(big.text) && /大|硬/.test(big.text), big.text);

        const nip = sanitize.sanitizeMtCueText('美砂', dOpaque('5Lmz6aaW44CB6IiQ44KB44Gm5qyy44GX44GE4oCm'), av);
        assert.ok(RX.nipple().test(nip.text) && /舔/.test(nip.text) && !/美砂/.test(nip.text), nip.text);

        const take = sanitize.sanitizeMtCueText('拿过来', '取って、直接触って…', av);
        assert.ok(/摸/.test(take.text) && /拿/.test(take.text), take.text);

        const lick = sanitize.sanitizeMtCueText('我稍微', '私はちょっと舐めてあげるから…', av);
        assert.ok(/舔/.test(lick.text), lick.text);

        const raw = sanitize.sanitizeMtCueText('硬挺的', dOpaque('55Sf44Gu44GK44Gh44KT44Gh44KT4oCm5bGK44GE44Gm44KL4oCm44GK44GP44Gh44KC4oCm'), av);
        assert.ok(RX.meatRod().test(raw.text) && /顶/.test(raw.text), raw.text);

        const want = sanitize.sanitizeMtCueText('想要？', dOpaque('44GK44Gh44KT44Gh44KT5qyy44GX44GE44GuPw=='), av);
        assert.ok(RX.meatRod().test(want.text), want.text);

        const tag = sanitize.sanitizeMtCueText('啊 插进去 - あゆうこ', 'あ、入って…', av);
        assert.ok(!/あゆうこ/.test(tag.text) && /插/.test(tag.text), tag.text);

        const wet = sanitize.sanitizeMtCueText('哦汁 啊', 'ジュルルルルルルッ!', av);
        assert.ok(!/哦汁/.test(wet.text) || wet.text === '…' || !wet.text.trim() || /^[…·.\s]*$/.test(wet.text), wet.text);
    });

    it('batch-engine-0812late: FNS/DVAJ teacher stubs, ディル, sov/feira', () => {
        const av = { contentProfile: 'av_soft' };

        const sov = sanitize.sanitizeMtCueText('sov sov 加油', 'そ、そん…がんば…は…', av);
        assert.ok(!/sov/i.test(sov.text) && /加油/.test(sov.text), sov.text);

        const ima = sanitize.sanitizeMtCueText('大-ima', 'だいまー', av);
        assert.ok(!/ima/i.test(ima.text), ima.text);

        const feira = sanitize.sanitizeMtCueText('吧-feira', 'ぱいふぁい…', av);
        assert.ok(!/feira/i.test(feira.text), feira.text);

        const kiss = sanitize.sanitizeMtCueText('先生', '先生、いっぱいキスして…', av);
        assert.ok(/亲/.test(kiss.text) && /老师/.test(kiss.text), kiss.text);

        const lick = sanitize.sanitizeMtCueText('老师', 'せんせい、いっぱい舐めて…', av);
        assert.ok(/舔/.test(lick.text) && /老师/.test(lick.text), lick.text);

        const more = sanitize.sanitizeMtCueText('太棒了', 'トオベテタ…いっぱい舐めて…', av);
        assert.ok(/舔/.test(more.text), more.text);

        const rod = sanitize.sanitizeMtCueText('老公', dOpaque('44GK4oCm44GK44Gh44KT44Gh44KT4oCm44GX44KF44GU44GE4oCm'), av);
        assert.ok(RX.meatRod().test(rod.text) && !/老公/.test(rod.text), rod.text);

        const tip = sanitize.sanitizeMtCueText('软软的', dOpaque('44GK44Gh44KT44Gh44KT44G944G944KT4oCm5YWI44Gj44G95byx44GE44Gt4oCm'), av);
        assert.ok(RX.meatRod().test(tip.text) && /敏感|前端/.test(tip.text), tip.text);

        const pan = sanitize.sanitizeMtCueText(dOpaque('56uf54S25Y+Y5oiQ5LqG6ICB5YWs55qE6bih6bih5qOS5qOS5LqGIOWTiA=='), 'っちゃった…はぁ…パンパン…', av);
        assert.ok(!new RegExp(dOpaque('6bih6bihfOiCieajkg==')).test(pan.text) && /胀鼓鼓|哈/.test(pan.text), pan.text);

        const dil = sanitize.sanitizeMtCueText('难道你喜欢ディル？', 'もしかして奥とか好き?', av);
        assert.ok(!/ディル/.test(dil.text) && /喜欢/.test(dil.text), dil.text);
    });

    it('batch-engine-0812night: show/fella/キス/らめぇ stubs', () => {
        const av = { contentProfile: 'av_soft' };

        const show = sanitize.sanitizeMtCueText(
            'show 只前端的话就没什么意义',
            '見せて…先っぽだけだったらわけになんないよ',
            av,
        );
        assert.ok(/给我看/.test(show.text) && !/show/i.test(show.text), show.text);

        const fella = sanitize.sanitizeMtCueText('想', dOpaque('5Y+j44Gr4oCm44KE44KJ44KM44Gm44G/44Gf44GE44Gn44GZ4oCm44OV44Kn44Op4oCm'), av);
        assert.ok(new RegExp(T.oralZh).test(fella.text), fella.text);

        const first = sanitize.sanitizeMtCueText('第一次', '初めてなんだ…どう?', av);
        assert.ok(/第一次/.test(first.text) && /怎么样/.test(first.text), first.text);

        const kiss = sanitize.sanitizeMtCueText('这边啊', 'こっちあん…キスキスしてね…', av);
        assert.ok(/亲/.test(kiss.text), kiss.text);

        const nro = sanitize.sanitizeMtCueText('好好看着哦 んろ', 'ちゃんと見てておろ…んろ…', av);
        assert.ok(!/んろ/.test(nro.text) && /看着/.test(nro.text), nro.text);

        const rame = sanitize.sanitizeMtCueText('啊 来啦', dOpaque('44GC44CB44KJ44KB44GH4oCm44Kk44Kv44Kk44Kv44Kk44Kv44Kk44Kv4oCm'), av);
        assert.ok(/不行/.test(rame.text) && RX.aboutGo().test(rame.text) && !/来啦/.test(rame.text) && !RX.aboutCum().test(rame.text), rame.text);

        const nip = sanitize.sanitizeMtCueText('老师', dOpaque('44Gb44KT44Gb44GE44CB5Lmz6aaW44Gn44Kk44Kt44G+44GZ4oCm'), av);
        assert.ok(RX.nipple().test(nip.text) && /老师/.test(nip.text) && RX.aboutGo().test(nip.text) && !RX.aboutCum().test(nip.text), nip.text);

        const mankoShoot = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), dOpaque('44GK44G+44KT44GT44GE44Gj44Gh44KD44GG4oCm'), av);
        assert.ok(new RegExp(dOpaque('5Y675LqG')).test(mankoShoot.text) && !RX.aboutCum().test(mankoShoot.text), mankoShoot.text);

        const bad = sanitize.sanitizeMtCueText('不好意思', dOpaque('5oKq44GE5Lmz6aaW44Gn44GZ44KI44CB44GT44Gu4oCm'), av);
        assert.ok(RX.nipple().test(bad.text) && !/不好意思/.test(bad.text), bad.text);

        const tip = sanitize.sanitizeMtCueText('不行', 'だめ、先っぽだけ…んふふ', av);
        assert.ok(/前端/.test(tip.text) && /不行/.test(tip.text), tip.text);
    });

    it('batch-engine-0812train: under stubs tip/dashite/iku/sensei', () => {
        const av = { contentProfile: 'av_soft' };

        const sorry = sanitize.sanitizeMtCueText('对不起', 'すみませんはい、先生', av);
        assert.ok(/老师/.test(sorry.text), sorry.text);

        const how = sanitize.sanitizeMtCueText('安达', '先生はどうするんですか?', av);
        assert.ok(/老师/.test(how.text) && /怎么办/.test(how.text) && !/安达/.test(how.text), how.text);

        const touch = sanitize.sanitizeMtCueText('给你开发', '触ってあげるから', av);
        assert.ok(/摸/.test(touch.text) && !/开发/.test(touch.text), touch.text);

        const tipOnly = sanitize.sanitizeMtCueText('那 嗯 嗯', 'じゃあ…ん、んっ…先っぽだけ…', av);
        assert.ok(/前端/.test(tipOnly.text), tipOnly.text);

        const dashiteTip = sanitize.sanitizeMtCueText('给我说', dOpaque('44Gr44GD44Gr5Ye644GX44Gm4oCm5YWI44Gj44G9'), av);
        assert.ok(/射|前端/.test(dashiteTip.text) && !/给我说/.test(dashiteTip.text), dashiteTip.text);

        const oppai = sanitize.sanitizeMtCueText('胸部前端', dOpaque('44GK44Gj44Gx44GE5YWI44Gj44G94oCm44GZ44GU44GE5Zu644GP44Gm44GN44KB4oCm'), av);
        assert.ok(/硬/.test(oppai.text), oppai.text);

        const choudai = sanitize.sanitizeMtCueText('嗯嗯罗', 'んんろ…んふふ…んもっとちょうだい', av);
        assert.ok(/再|给/.test(choudai.text) && !/罗/.test(choudai.text), choudai.text);

        const chin = sanitize.sanitizeMtCueText('摸摸那里', dOpaque('44GE44Gh44KT44Gh44KT6Kem44Gj44Gm4oCm'), av);
        assert.ok(RX.meatRod().test(chin.text), chin.text);

        const kimochi = sanitize.sanitizeMtCueText('请别在意', '気にもちょうだい…', av);
        assert.ok(/舒服/.test(kimochi.text) && !/别在意/.test(kimochi.text), kimochi.text);

        const rameDecha = sanitize.sanitizeMtCueText('真该死', 'らめぇおにいでちゃ…', av);
        assert.ok(/不行/.test(rameDecha.text) && /射/.test(rameDecha.text) && !/该死/.test(rameDecha.text), rameDecha.text);

        const ikuiku = sanitize.sanitizeMtCueText('快 快 啊 啊', dOpaque('44Kk44Kv44Kk44Kv4oCm44GC44Kb44GC44Kb44GC44Kb44GC44KbIQ=='), av);
        assert.ok(RX.aboutCum().test(ikuiku.text), ikuiku.text);

        const shootShoot = sanitize.sanitizeMtCueText('射射！', dOpaque('44Kk44Kv44Kk44Kv4oCm44OD44ODIQ=='), av);
        assert.ok(RX.aboutCum().test(shootShoot.text), shootShoot.text);

        const rameIku = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), 'らめにいっちゃう…んんーっ!', av);
        assert.ok(new RegExp(dOpaque('5Y675LqG')).test(rameIku.text) && !RX.aboutCum().test(rameIku.text), rameIku.text);

        const dashOk = sanitize.sanitizeMtCueText('那好吧?', dOpaque('44GY44KD44GC5Ye644GX44Gm44KC44GE44GE44KIPw=='), av);
        assert.ok(/射/.test(dashOk.text), dashOk.text);

        const ippai = sanitize.sanitizeMtCueText('好了', dOpaque('44Gv44GE44CB44GE44Gj44Gx44GE5Ye644GX44Gm4oCm'), av);
        assert.ok(/射/.test(ippai.text), ippai.text);

        const tatte = sanitize.sanitizeMtCueText('站着做', '立ったまま入れて…', av);
        assert.ok(/插/.test(tatte.text), tatte.text);

        const mada = sanitize.sanitizeMtCueText('好舒服', 'んんむ…んむ…んふっまだ入れちゃダメですか?', av);
        assert.ok(/插/.test(mada.text) && /不/.test(mada.text), mada.text);

        const lick = sanitize.sanitizeMtCueText('舔', dOpaque('44Gh44GP44Gz6IiQ44KB44Gq44KB4oCm'), av);
        assert.ok(RX.nipple().test(lick.text), lick.text);

        const rub = sanitize.sanitizeMtCueText('吱 吱痒了', dOpaque('44Gh44CB44Gh44GP44Gz44GT44GZ44KM44Gm4oCm44Gh44KH44Gj44Go4oCm'), av);
        assert.ok(RX.nipple().test(rub.text) && /蹭/.test(rub.text), rub.text);

        const ikisou = sanitize.sanitizeMtCueText(dOpaque('5ZWKIOimgeWwhOS6hg=='), dOpaque('44GC44CB44Kk44OD44Gh44KD44GE44Gd44GG44KI44CC'), av);
        assert.ok(RX.aboutGo().test(ikisou.text) && !RX.aboutCum().test(ikisou.text), ikisou.text);

        const look = sanitize.sanitizeMtCueText('看', 'ほら、先生のほら、見てみろ', av);
        assert.ok(/老师/.test(look.text), look.text);
    });

    it('batch-engine-0812algo: top-score nipple/sensei/rod/dashite/iku', () => {
        const av = { contentProfile: 'av_soft' };

        const neck = sanitize.sanitizeMtCueText('不行 恶心 脖子也恶心', dOpaque('44Gg44KB4oCm44GN44KC44Gy4oCm44Gh44GP44Gz44GM44GN44KC44Gy4oCm'), av);
        assert.ok(RX.nipple().test(neck.text) && !/脖子/.test(neck.text), neck.text);

        const drop = sanitize.sanitizeMtCueText('认真听也听不进去', dOpaque('5LiA55Sf5oe45ZG944Gr6IGe44GE44Gm44KC44OA44Oh4oCm5Lmz6aaW44GM4oCm'), av);
        assert.ok(RX.nipple().test(drop.text), drop.text);

        const chest = sanitize.sanitizeMtCueText('怎么办，胸部好痒，好痒，忍不住了', dOpaque('44Gp44GG44GX44KI44GG5Lmz6aaW44GM5oSf44GY44Gm5oSf44GY44Gm5LuV5pa544Gq44GE'), av);
        assert.ok(RX.nipple().test(chest.text) && !/胸部/.test(chest.text), chest.text);

        const ano = sanitize.sanitizeMtCueText('那个', 'あの、先生', av);
        assert.ok(/老师/.test(ano.text), ano.text);

        const nitta = sanitize.sanitizeMtCueText(dOpaque('5paw55Sw5L2g55yL5LiA5LiL6L+Z5Liq5rer6I2h55qE5Lmz5aS0'), dOpaque('5YWI55Sf44G744KJ6KaL44Gm44GP44Gg44GV44GE4oCm44GT44Gu44GE44KE44KJ44GX44GE5Lmz6aaW44KS4oCm'), av);
        assert.ok(/老师/.test(nitta.text) && !/新田/.test(nitta.text), nitta.text);

        const namero = sanitize.sanitizeMtCueText('给我舔', '舐めろ、先生の', av);
        assert.ok(/老师/.test(namero.text) && /舔/.test(namero.text), namero.text);

        const nani = sanitize.sanitizeMtCueText('还摸着那玩意儿，弄得湿漉漉的，嗯', dOpaque('44Kq44OB44Oz44Od44KC44Kk44K444Gj44Gm44K444On44OW44Ot44OZ44Ot44OZ44Ot44OZ44Ot44Gk44GR44Gm44KL4oCm44KT'), av);
        assert.ok(RX.meatRod().test(nani.text) && !/玩意/.test(nani.text), nani.text);

        const hard = sanitize.sanitizeMtCueText('要硬货', dOpaque('44Gh44KT44Gh44KT44KS4oCm'), av);
        assert.ok(RX.meatRod().test(hard.text) && !/硬货/.test(hard.text), hard.text);

        const sweat = sanitize.sanitizeMtCueText('这 可以流汗吗？', dOpaque('44GT44Gu4oCm5Ye644GX44Gm44KC44GE44GE44Gn44GZ44GLPw=='), av);
        assert.ok(/射/.test(sweat.text) && !/流汗/.test(sweat.text), sweat.text);

        const take = sanitize.sanitizeMtCueText('拿出来', dOpaque('5Ye644GX44Gm44GP44KM'), av);
        assert.strictEqual(take.text, '射出来');

        const rame = sanitize.sanitizeMtCueText('靠', 'らめぇ', av);
        assert.strictEqual(rame.text, '不行');

        const tip = sanitize.sanitizeMtCueText(dOpaque('5L2g55yLIOW/q+S7jui/meWEv+WwhOS6hiDns5/kuoY='), 'ほら、ここから先っぽ出ちゃいそうはぁ…やば', av);
        assert.ok(/前端/.test(tip.text), tip.text);

        const seme = sanitize.sanitizeMtCueText('我会好好责罚你', '先っぽいっぱい責めてあげるね…', av);
        assert.ok(/前端/.test(seme.text) && !/责罚/.test(seme.text), seme.text);

        const manko = sanitize.sanitizeMtCueText('刚才我的那个地方还被你碰了一下', dOpaque('44GV44Gj44GN56eB44Gu44GK44G+44KT44GT44Gr44OT44Kv44OT44Kv44GX44Gf44GM5b2T44Gf44KL44KT44Gg44GR44Gp4oCm'), av);
        assert.ok(RX.smallHole().test(manko.text) && !/那个地方/.test(manko.text), manko.text);

        const itteru = sanitize.sanitizeMtCueText('你 好厉害啊', dOpaque('44Gq4oCm44GZ44GU4oCm44Kk44OD44Gm44KL44Gt4oCm'), av);
        assert.ok(new RegExp(dOpaque('5bCE5LqGfOWOu+S6hnzpq5jmva4=')).test(itteru.text), itteru.text);

        const yao = sanitize.sanitizeMtCueText('要了 要了 不行 要了', dOpaque('44Kk44Kv4oCm44Kk44Kv4oCm44OA44Oh4oCm44Kk44OD44Gh44KD44GG4oCm'), av);
        assert.ok(RX.aboutGo().test(yao.text) && !/要了/.test(yao.text.replace(new RegExp(esc(T.aboutToGoZh), 'g'), '')) && !RX.aboutCum().test(yao.text), yao.text);

        const spaced = sanitize.sanitizeMtCueText('嗯嗯啊啊 射 射 哈', dOpaque('44GF44KT44KT44Gj44GC44KT44Gj4oCm44Kk44Kv44Kk44Kv44Kk44Kv44Kk44Kv4oCm44Gv44GB44Gj4oCm'), av);
        assert.ok(RX.aboutCum().test(spaced.text), spaced.text);
    });

    it('batch-engine-0812algo2: nipple ASR / rod euphem / iku soft / rame', () => {
        const av = { contentProfile: 'av_soft' };

        const ichi = sanitize.sanitizeMtCueText('一搓两搓，嗯嗯', dOpaque('44GE44Gh44GP44Gz44Gh44Gf44Gz44Gr4oCm44KT44KT44GjIQ=='), av);
        assert.ok(RX.nipple().test(ichi.text), ichi.text);

        const doki = sanitize.sanitizeMtCueText('心跳加速说话', dOpaque('44OJ44Kt44OJ44Kt44GX44KD44G544KL4oCm5Lmz6aaW44GE44Gj44Gx44GE4oCm'), av);
        assert.ok(RX.nipple().test(doki.text), doki.text);

        const tasty = sanitize.sanitizeMtCueText('啊恩 鸡头好吃？', dOpaque('44GC44KT44Gj44CB44Gh44GP44Gz44GK44GE44GX44GEPw=='), av);
        assert.ok(RX.nipple().test(tasty.text) && !/鸡头/.test(tasty.text), tasty.text);

        const ochi = sanitize.sanitizeMtCueText('后仰？', dOpaque('44GK44Gh44GP44GzPw=='), av);
        assert.strictEqual(ochi.text, dOpaque('5Lmz5aS077yf'));

        const nani = sanitize.sanitizeMtCueText('那个玩意儿一晚上走着走着就变态了', dOpaque('44Gd44Gu44GK44Gh44KT44Gh44KT44GM5LiA5pmp5q2p44GE44Gm5aSJ5oWL44KM44GZ44Gt'), av);
        assert.ok(RX.meatRod().test(nani.text) && !/玩意/.test(nani.text), nani.text);

        const asa = sanitize.sanitizeMtCueText(dOpaque('5ZOIIOaXqeS4iueahOeOqeaEj+WEv+eUqOS5s+WktOW8hOWwhOS6huWRog=='), dOpaque('44Gv44GB4oCm5pyd44Gu44Gh44KT44G95L2/44Gj44Gm5Lmz6aaW44Gn44Kk44Gj44Gh44KD44Gj44Gf44Gt4oCm'), av);
        assert.ok(RX.meatRod().test(asa.text) && !/玩意/.test(asa.text), asa.text);

        const kudasai = sanitize.sanitizeMtCueText(dOpaque('5oqK5bCP56m057uZ5oiR6aG25LiA5LiLIOWGjemhtueCue+8nw=='), dOpaque('44GK44G+44KT44GT44Gr44GK44Gh44KT44G944GP44Gg44GV44GE4oCm44KC44Gj44Go44GK44Gh44KT44G9Pw=='), av);
        assert.ok(RX.meatRod().test(kudasai.text), kudasai.text);

        const yabai = sanitize.sanitizeMtCueText('说要出问题了', dOpaque('44Gh44KT44Gh44KT44KE44Gw44GE44Gj44Gm4oCm'), av);
        assert.ok(RX.meatRod().test(yabai.text), yabai.text);

        const kosu = sanitize.sanitizeMtCueText('摩擦着', dOpaque('44Gh44KT44G95pOm44Gj44Gm4oCm'), av);
        assert.ok(RX.meatRod().test(kosu.text), kosu.text);

        const yamete = sanitize.sanitizeMtCueText(dOpaque('5oiR57uZ5L2g5ZC45aW95aSa5Lmz5aS0'), dOpaque('5Lmz6aaW44GE44Gj44Gx44GE5ZC444Gj44Gm44GC44GS44KL44GL44KJ44KE44KB44Gm44GP44Gg44GV4oCm'), av);
        assert.ok(/不要/.test(yamete.text), yamete.text);

        const rame = sanitize.sanitizeMtCueText('真他妈的 好浓烈啊 不过啊啊', 'らめらめそれ…すごい濃いってんじゃんでもああっ', av);
        assert.ok(/不行/.test(rame.text) && /浓/.test(rame.text) && !/他妈/.test(rame.text), rame.text);

        const arame = sanitize.sanitizeMtCueText('啊嘞嘞', 'あらめぇぇ…', av);
        assert.ok(/不行/.test(arame.text), arame.text);

        const itchau = sanitize.sanitizeMtCueText('胸部 一点点 这么湿漉漉的 快湿透了呢', dOpaque('44GK44Gj44Gx44Gh44CB44Gh44KH44Gj44Go44Ga44G/44Gj44Go4oCm44GT44KT44Gq5r+h44KM44Gh44KD44GG44Kk44OD44Gh44KD44Gj44Gm44KI44Gt'), av);
        assert.ok(new RegExp(dOpaque('5bCE5LqGfOWOu+S6hg==')).test(itchau.text), itchau.text);

        const mou = sanitize.sanitizeMtCueText('再来一次再来一次 再 再来 啊', dOpaque('44KC44GG5LiA5Zue44Kk44OD44Gm44KC44GG5LiA5Zue44Gj44KC44Gj44GL44GE44CB44KC44Gj44GL44GI44GH4oCm44Gj44GC44KT44Gj4oCm'), av);
        assert.ok(new RegExp(dOpaque('6auY5r2u')).test(mou.text), mou.text);

        const name = sanitize.sanitizeMtCueText('尝尝？', '舐めてみる?', av);
        assert.ok(/舔/.test(name.text), name.text);

        const oppai = sanitize.sanitizeMtCueText('胸部也 拿出来 你看 呼 嗯 嗯嗯', dOpaque('44GK44Gj44Gx44GE44KC44CB5Ye644GX44Gm4oCm44G744KJ44G144GF44Gj44CB44KT44Gj44CB44KT44KT44Gj4oCm'), av);
        assert.ok(/露出来/.test(oppai.text) && !/射出来/.test(oppai.text), oppai.text);

        const manko = sanitize.sanitizeMtCueText('我为什么变成这样？', dOpaque('44KP44Gf44GX44KC44G+44KT44GT44KC44Gp44GG44GX44Gm44Gq44Gj44GfPw=='), av);
        assert.ok(RX.smallHole().test(manko.text), manko.text);

        const voice = sanitize.sanitizeMtCueText('稍微大声点', dOpaque('44Gh44KH44Gj44Go5aOw5Ye644GX44Gm'), av);
        assert.ok(/大声/.test(voice.text) && !/射/.test(voice.text), voice.text);
    });

    it('batch-engine-0812algo3: iku/nipple/tip/sensei-face/lick', () => {
        const av = { contentProfile: 'av_soft' };

        const ikuNip = sanitize.sanitizeMtCueText(dOpaque('5ZWKIOimgeiiq+S5s+WktOW8hOS4reS6hiDll6/ll68='), dOpaque('44GC44KC44GG6IiQ44KB5Lmz6aaW44Gn44Kk44Kt44G+44GZ4oCm44KT44KT44Gj44GC44Gl44GE4oCm'), av);
        assert.ok(new RegExp(dOpaque('6KaB5Y675LqGfOS5s+WktA==')).test(ikuNip.text) && !/弄中了/.test(ikuNip.text), ikuNip.text);

        const tipLove = sanitize.sanitizeMtCueText('最喜欢的部分', '大好きな先っぽ', av);
        assert.ok(/前端/.test(tipLove.text), tipLove.text);

        const chinFirst = sanitize.sanitizeMtCueText('这种 是从两边开始做的秘诀吗？', dOpaque('44GT44KT44Gq44Gh44KT44G944CB5Lih5pa544GL44KJ5L2c44KL44Kz44OE44Gu5Yid44KB44Gm44Gn44GX44KHPw=='), av);
        assert.ok(RX.meatRod().test(chinFirst.text), chinFirst.text);

        const face = sanitize.sanitizeMtCueText('出去吧 教练的脸色啊', '出します…先生の顔にはぁ…', av);
        assert.ok(/射/.test(face.text) && /老师/.test(face.text) && !/教练/.test(face.text), face.text);

        const pain = sanitize.sanitizeMtCueText('不行不行能不啊痛痛！ 啊啊！', dOpaque('44OA44Oh44OA44Oh44Gn44GN44G+44GC44GF44Gj55eb44GE44GD44Gj44Kk44Kv44Kk44Kv44OD55eb44GE44GjIQ=='), av);
        assert.ok(RX.aboutCum().test(pain.text) && /痛/.test(pain.text), pain.text);

        const lick = sanitize.sanitizeMtCueText('好 吸吮着 嗯', 'すごいしょけべ舐めてる…んー…', av);
        assert.ok(/舔/.test(lick.text), lick.text);

        const suki = sanitize.sanitizeMtCueText('拉得满满的 哈', dOpaque('44GZ44GN44Gr44Gj44Gx44GE5Ye644GX44Gm44KL4oCm44Gv44GB44GB44Gj4oCm'), av);
        assert.ok(/射/.test(suki.text), suki.text);

        const kami = sanitize.sanitizeMtCueText('啊嘞梅 啊恩 咬出来了', dOpaque('44GC44KJ44KB44Gj44CB44GC44KT44Gj44CB5Zmb44G/5Ye644GX44Gm4oCm'), av);
        assert.ok(/不行/.test(kami.text) && /咬/.test(kami.text), kami.text);

        const naka = sanitize.sanitizeMtCueText('全部射进去 射到小腹那里去', 'ぜんちんせーしちょうだい…そこそこおくんくんにちょうだいで…っ!', av);
        assert.ok(new RegExp(dOpaque('5Lit5Ye6fOmHjOmdog==')).test(naka.text), naka.text);

        const saliva = sanitize.sanitizeMtCueText('呵呵！ 流了好多口水', dOpaque('44G144G144GC44Gv44Gv4oCm44GC44G544KN44GE44Gj44Gx44GE5Ye644GX44Gm44KL4oCm'), av);
        assert.ok(/口水/.test(saliva.text) && !/射/.test(saliva.text), saliva.text);
    });

    it('batch-engine-0813: 23-title fella/rod/manko/sensei/latin', () => {
        const av = { contentProfile: 'av_soft' };

        const fella = sanitize.sanitizeMtCueText('口炮', dOpaque('44OV44Kn44Op44Gh44KD44KT4oCm'), av);
        assert.ok(new RegExp(T.oralZh).test(fella.text), fella.text);

        const senseiLick = sanitize.sanitizeMtCueText('老师', 'センセ…それ舐めて…', av);
        assert.ok(/老师/.test(senseiLick.text) && /舔/.test(senseiLick.text), senseiLick.text);

        const nipLick = sanitize.sanitizeMtCueText(dOpaque('5Lmz5aS0'), dOpaque('5Lmz6aaW44CB6IiQ44KB44Gm5qyy44GX44GE4oCm'), av);
        assert.ok(new RegExp(dOpaque('6IiU5Lmz5aS0fOS5s+WktA==')).test(nipLick.text) && nipLick.text.length > 2, nipLick.text);

        const oji = sanitize.sanitizeMtCueText('大叔的', dOpaque('44GK44GY44GV44KT44Gu44Gh44KT44Gh44KT4oCm'), av);
        assert.ok(RX.meatRod().test(oji.text), oji.text);

        const hard = sanitize.sanitizeMtCueText('让你对吧？', dOpaque('44Gh44KT44Gh44KT56Gs44GP44GV44Gb44Gm44Gf44KI44GtPw=='), av);
        assert.ok(RX.meatRod().test(hard.text) && /硬|变硬/.test(hard.text) && !new RegExp(dOpaque('6bih5be05a+55ZCn')).test(hard.text), hard.text);

        const deka = sanitize.sanitizeMtCueText('大', dOpaque('44OH44Kr44OB44Oz4oCm44Gj44Gm44GL44Gh44KT4oCm'), av);
        assert.ok(RX.meatRod().test(deka.text), deka.text);

        const yang = sanitize.sanitizeMtCueText('两根阳具', dOpaque('44GK44Gh44KT44G95Lih5qeY44CC'), av);
        assert.ok(RX.meatRod().test(yang.text) && !/阳具/.test(yang.text), yang.text);

        const touch = sanitize.sanitizeMtCueText('请摸下面', dOpaque('44GK44Gh44KT44Gh44KT6Kem44Gj44Gm44GP44Gg44GV44GE'), av);
        assert.ok(RX.meatRod().test(touch.text) && !/下面/.test(touch.text), touch.text);

        const manko = sanitize.sanitizeMtCueText(dOpaque('6Zi05ZSH6YO95pOm56C05LqGIOWRog=='), dOpaque('44GK44G+44KT44GT5pOm44KM44Gm44G+44GZ4oCm44Gt'), av);
        assert.ok(RX.smallHole().test(manko.text) && !new RegExp(dOpaque('6Zi05ZSH')).test(manko.text), manko.text);

        const uke = sanitize.sanitizeMtCueText('被你笑我也无所谓呢…', dOpaque('44Km44Kx44Kk44OD44Gh44KD44Gj44Gm44KC5aSn5LiI5aSr44Gn44GZ44GL44KJ44Gt4oCm'), av);
        assert.ok(new RegExp(dOpaque('6auY5r2u')).test(uke.text) && !/笑/.test(uke.text), uke.text);

        const iq = sanitize.sanitizeMtCueText(dOpaque('5LiN5aW977yfIOimgeWOu+S6huWQl++8n+WQl++8nyDlkJfvvJ8='), dOpaque('44KI44GP44Gq44GEPyDjgYLjgqTjg4PjgaHjgoPjgYTjgb7jgZnjgYs/'), av);
        assert.ok(new RegExp(dOpaque('6KaB5Y675LqG5ZCX77yf')).test(iq.text) && !/吗？吗/.test(iq.text), iq.text);

        const sensei = sanitize.sanitizeMtCueText('有啥烦恼尽管说', '悩みがあったら何でも聞くから先生に遠慮なく言ってな', av);
        assert.ok(/老师/.test(sensei.text), sensei.text);

        const tama = sanitize.sanitizeMtCueText('tamā是？', 'タマは?', av);
        assert.ok(/蛋蛋/.test(tama.text) && !/tam/i.test(tama.text), tama.text);

        const neu = sanitize.sanitizeMtCueText('你不是 new 了个人吧？', '彼氏とかできたんじゃなかったっけ?', av);
        assert.ok(/交到/.test(neu.text) && !/new/i.test(neu.text), neu.text);

        const fellaSkill = sanitize.sanitizeMtCueText('挺在行的', dOpaque('5LiK5omL44Gg44Gt44OV44Kn44Op4oCm'), av);
        assert.ok(new RegExp(T.oralZh).test(fellaSkill.text), fellaSkill.text);

        const ojiHard = sanitize.sanitizeMtCueText('大叔的硬了', dOpaque('44GK44GY44GV44G+44Gh44KT44Gh44KT56Gs44GE4oCm44G144GF44GF4oCm'), av);
        assert.ok(RX.meatRod().test(ojiHard.text) && /硬/.test(ojiHard.text), ojiHard.text);

        const ojiIn = sanitize.sanitizeMtCueText('你想把大叔的插进去吧?', dOpaque('44GK44GY44GV44KT44Gu44Gh44KT44Gh44KT44KS5Lit44Gr5YWl44KM44Gf44GE44Gn44GX44KH44GGPw=='), av);
        assert.ok(RX.meatRod().test(ojiIn.text) && /插/.test(ojiIn.text), ojiIn.text);

        const mankoDeep = sanitize.sanitizeMtCueText('一直深入到最深处', dOpaque('44GK44G+44KT44GT44Gr5LiK5aWl44G+44Gn5YWl44Gj44Gh44KD44GG44Gt'), av);
        assert.ok(RX.smallHole().test(mankoDeep.text), mankoDeep.text);

        const likeSensei = sanitize.sanitizeMtCueText('我喜欢您', '私、先生のことが好きです', av);
        assert.ok(/老师/.test(likeSensei.text), likeSensei.text);

        const bero = sanitize.sanitizeMtCueText('呵呵哈哈 身体部位舔得很多', dOpaque('44G144G144GC44Gv44Gv4oCm44GC44G544KN44GE44Gj44Gx44GE5Ye644GX44Gm44KL4oCm'), av);
        assert.ok(/口水|舌头/.test(bero.text) && !/身体部位/.test(bero.text), bero.text);

        const dashOk = sanitize.sanitizeMtCueText('这个 可以流出吗？', dOpaque('44GT44Gu4oCm5Ye644GX44Gm44KC44GE44GE44Gn44GZ44GLPw=='), av);
        assert.ok(/射/.test(dashOk.text), dashOk.text);

        const kitchen = sanitize.sanitizeMtCueText('餐饮店的厨房柱子？', dOpaque('6aOy6aOf44Gn44Kt44OD44OB44Oz44Od44O844OrPw=='), av);
        assert.ok(!new RegExp(dOpaque('6IKJ5qOSfOm4oeW3tA==')).test(kitchen.text), kitchen.text);

        const takeTouch = sanitize.sanitizeMtCueText('拿下来', '取って、直接触って…', av);
        assert.ok(/摸/.test(takeTouch.text), takeTouch.text);

        const dameIku = sanitize.sanitizeMtCueText('嗯嗯！不行，伊甸你搞错了', dOpaque('44KT44KT44KT44GF44Gj44OA44Oh44Kk44OD44Gh44KD44GG44KI44GJ4oCm44Ki44Oq44GV44G+4oCm'), av);
        assert.ok(RX.aboutGo().test(dameIku.text) && !/伊甸/.test(dameIku.text), dameIku.text);

        const tipRod = sanitize.sanitizeMtCueText('是不是前端在里面摩擦着？', dOpaque('44GK44Gh44KT44Gh44KT44Gu5YWI44Gj44G944CB5Lit44Gn44GT44GZ44KM44Gm44KLPw=='), av);
        assert.ok(RX.meatRod().test(tipRod.text) && /前端|摩擦/.test(tipRod.text), tipRod.text);

        const finger = sanitize.sanitizeMtCueText('试试手指', '指入れてみて…', av);
        assert.ok(/插/.test(finger.text), finger.text);

        const lickSheet = sanitize.sanitizeMtCueText('就有一张而已完全不一样', '一枚あるだけで全然違う…直接舐めてよぉ…', av);
        assert.ok(/舔/.test(lickSheet.text), lickSheet.text);

        const nipIku = sanitize.sanitizeMtCueText(dOpaque('5Y+I5p2l5Lmz5aS05LqG'), dOpaque('44G+44Gf5Lmz6aaW44Gn44GE44Gj44Gh44KD44Gj44Gf'), av);
        assert.ok(RX.nipple().test(nipIku.text) && new RegExp(dOpaque('5Y675LqGfOmrmOa9rg==')).test(nipIku.text), nipIku.text);

        const rameMis = sanitize.sanitizeMtCueText('啊 来啦', 'あ、らめぇ…', av);
        assert.ok(/不行|不要/.test(rameMis.text) && !/来啦/.test(rameMis.text), rameMis.text);

        const chinpoShow = sanitize.sanitizeMtCueText('看', dOpaque('6KaL44GX44Gm44CB44Gh44KT44Gh44KT'), av);
        assert.ok(RX.meatRod().test(chinpoShow.text), chinpoShow.text);

        const wetSensei = sanitize.sanitizeMtCueText('已经湿透了 哈哈', 'もう濡れちゃった…はぁはぁ…先生…', av);
        assert.ok(/老师/.test(wetSensei.text), wetSensei.text);

        const bike = sanitize.sanitizeMtCueText('骑马式', dOpaque('44OQ44Kk44Kv44Op4oCm'), av);
        assert.ok(!new RegExp(dOpaque('6KaB5bCEfOimgeWOu3zpq5jmva4=')).test(bike.text), bike.text);

        const penisBlank = sanitize.sanitizeMtCueText('…', dOpaque('44Oa44OL44K544CB44Oa44OL44K54oCm44Kz44Kv44Kz44Kv4oCm'), av);
        assert.ok(RX.meatRod().test(penisBlank.text), penisBlank.text);

        const censoredRod = sanitize.sanitizeMtCueText('哈', 'はぁ…おち○ちんボクも一杯出したいです…はぁはぁ…', av);
        assert.ok(RX.meatRod().test(censoredRod.text) && /射/.test(censoredRod.text), censoredRod.text);

        const toji = sanitize.sanitizeMtCueText('你是不是想看とーじさん？', 'とーじさん見たいんでしょ?', av);
        assert.ok(!/[\u3040-\u30ff]/.test(toji.text) && /想看/.test(toji.text), toji.text);

        const chan = sanitize.sanitizeMtCueText('啊啊 哈 ちゃん也 快要了', 'ああ…ははぁ…りんねちゃんも…いけそう…', av);
        assert.ok(!/ちゃん/.test(chan.text) && /快要|要/.test(chan.text), chan.text);

        const nee = sanitize.sanitizeMtCueText('好痒哩ねえ 忍不住想抚出了', 'きもひよいねいえまえ、撫出ちゃいそうだね…', av);
        assert.ok(!/ねえ|[\u3040-\u30ff]{2,}/.test(nee.text), nee.text);

        const phonetic = sanitize.sanitizeMtCueText('屁嗨哈 叩 Phonetic: pī hē há kòu pī。', 'ぴぃはいは、くぴーん…', av);
        assert.ok(!/Phonetic|pī|[A-Za-z]{3,}/i.test(phonetic.text), phonetic.text);

        const latinMix = sanitize.sanitizeMtCueText('嗯boutelburlbububibipuuhhiizz', 'んぶえぶるぶるぶぶびっぶぅひぃっ!', av);
        assert.ok(!/[A-Za-z]{3,}/.test(latinMix.text), latinMix.text);
    });

    it('batch-engine-0813: soft_go / yame_shoot polarity (らめイク / ダメイッちゃった / やめろ)', () => {
        const av = { contentProfile: 'av_soft' };

        // らめらめ + ikuiku → female resist T.aboutToGoZh (not male T.aboutToCumZh)
        const rameIku = sanitize.sanitizeMtCueText(dOpaque('5LiN6KGM5LiN6KGM4oCm6KaB5bCE5LqG'), dOpaque('44KJ44KB44KJ44KB44Gj4oCm44Kk44Kv44Kk44Kv44Kk44Kv44Kk44Kv44Kk44Kv4oCm'), av);
        assert.ok(RX.aboutGo().test(rameIku.text) && !RX.aboutCum().test(rameIku.text), rameIku.text);

        // dame-icchatta past — keep T.aboutToGoZh (do not soft-upgrade to 射)
        const damePast = sanitize.sanitizeMtCueText(dOpaque('6KaB5Y675LqG4oCm5LiN6KGM5LiN6KGM4oCm'), dOpaque('44Gv44GB44Gj44KT44KT44Gj44OA44Oh44Kk44OD44Gh44KD44Gj44Gf44KP44GB4oCm'), av);
        assert.ok(RX.aboutGo().test(damePast.text) && !RX.aboutCum().test(damePast.text), damePast.text);

        const damePastBad = sanitize.sanitizeMtCueText('哈嗯 不行 我搞砸了', dOpaque('44Gv44GB44Gj44KT44KT44Gj44OA44Oh44Kk44OD44Gh44KD44Gj44Gf44KP44GB4oCm'), av);
        assert.ok(RX.aboutGo().test(damePastBad.text) && !/搞砸/.test(damePastBad.text), damePastBad.text);

        // ASR ダメディッチャ…イッちゃ — soft_go
        const dameAsr = sanitize.sanitizeMtCueText('不行了不行了', dOpaque('44OA44Oh44OH44Kj44OD44OB44Oj4oCm44Kk44OD44Gh44KD44Kk44OD44Gh44KD4oCm44OA44Oh44OA44Oh4oCm'), av);
        assert.ok(RX.aboutGo().test(dameAsr.text) && !RX.aboutCum().test(dameAsr.text), dameAsr.text);

        // やめろ ≠ 别停; climax → T.aboutToGoZh
        const yamero = sanitize.sanitizeMtCueText(dOpaque('5Yir5YGcIOimgeWwhOS6hg=='), dOpaque('44KE44KB44KN44CB44KC44Gj44Go44Kk44OD44Gh44KD44GG4oCm'), av);
        assert.ok(/停下|不要/.test(yamero.text) && RX.aboutGo().test(yamero.text) && !/别停/.test(yamero.text), yamero.text);

        // Male 明日出してくれ…いっく → T.aboutToCumZh (oppose soft_go)
        const ashita = sanitize.sanitizeMtCueText('明天给我出来 要来了', dOpaque('5piO5pel5Ye644GX44Gm44GP44KM4oCm44GE44Gj44GP4oCm'), av);
        assert.ok(/射给我|射/.test(ashita.text) && RX.aboutCum().test(ashita.text) && !RX.aboutGo().test(ashita.text), ashita.text);

        // もうイッてもいい? soft miss
        const ii = sanitize.sanitizeMtCueText('现在可以了吗?', dOpaque('44KC44GG44Kk44OD44Gm44KC44GE44GEPw=='), av);
        assert.ok(new RegExp(dOpaque('5Y+v5Lul5bCE5LqG5ZCX')).test(ii.text), ii.text);

        // Bare male ikuiku still T.aboutToCumZh (paired opposite of らめ)
        const ikuiku = sanitize.sanitizeMtCueText('来了来了', dOpaque('44Kk44Kv44Kk44Kv'), av);
        assert.ok(RX.aboutCum().test(ikuiku.text) && !RX.aboutGo().test(ikuiku.text), ikuiku.text);
    });

    it('batch-engine-0813b: under soft-cover tip/rod/dashite/iku/choudai', () => {
        const av = { contentProfile: 'av_soft' };

        const tip = sanitize.sanitizeMtCueText('先头对着了', '先っちょ向けた…ふふふっ', av);
        assert.ok(/前端/.test(tip.text) && !/先头/.test(tip.text), tip.text);

        const tipSeme = sanitize.sanitizeMtCueText('先头好好地刺激一下', '先っぽいっぱい責めてあげるね…', av);
        assert.ok(/前端/.test(tipSeme.text) && !/先头/.test(tipSeme.text), tipSeme.text);

        const tipLove = sanitize.sanitizeMtCueText('最喜欢的那个先头', '大好きな先っぽ', av);
        assert.ok(/前端/.test(tipLove.text) && !/先头/.test(tipLove.text), tipLove.text);

        const rod = sanitize.sanitizeMtCueText(dOpaque('5aSn5aSn55qE6Ziz54mp5byA5aeLIOWkp+Wkp+eahOmYs+eJqQ=='), dOpaque('44GK44Gj44GN44GE44GK44Gh44KT44Gh44KT44GM5aeL44G+44Gj44Gm4oCm44GK44Gj44GN44GE44GK44Gh44KT44Gh44KT44KS4oCm'), av);
        assert.ok(RX.meatRod().test(rod.text) && !new RegExp(dOpaque('6Ziz54mp')).test(rod.text), rod.text);

        const dash = sanitize.sanitizeMtCueText('全都流出来', dOpaque('44GE44Gj44Gx44GE44Gj44Gx44GE5Ye644GX44Gm4oCm'), av);
        assert.ok(/射出来/.test(dash.text) && !/流出来/.test(dash.text), dash.text);

        const dashTake = sanitize.sanitizeMtCueText('拿出来 嗯', dOpaque('5Ye644GX44Gm44GN44Gm4oCm44KT44O84oCm'), av);
        assert.ok(/射出来/.test(dashTake.text), dashTake.text);

        const oshiri = sanitize.sanitizeMtCueText('拿出来', dOpaque('5Ye644GX44Gm44GK44GX44KK4oCm'), av);
        assert.ok(/屁股/.test(oshiri.text) && /射/.test(oshiri.text), oshiri.text);

        const arm = sanitize.sanitizeMtCueText('把手也拿出来', dOpaque('6IWV44KC5Ye644GX44Gm'), av);
        assert.ok(!/射/.test(arm.text), arm.text);

        const senseiIku = sanitize.sanitizeMtCueText('嗯嗯 老师也泄了 哈呼哈呼 做着', dOpaque('44GC44KT44KT44Gj4oCm5YWI55Sf44KC44Kk44OD44Gm4oCm44Gv44GB44Gv44GB4oCm44GX44Gm4oCm'), av);
        assert.ok(RX.aboutGo().test(senseiIku.text) && !/泄了/.test(senseiIku.text), senseiIku.text);

        const again = sanitize.sanitizeMtCueText('快憋不住了', 'あんまたいっちゃいそう', av);
        assert.ok(new RegExp(dOpaque('5Y+I6KaB5Y675LqG')).test(again.text), again.text);

        const ore = sanitize.sanitizeMtCueText('那 来吧 剑丞 好啊 我快来了 嗯', dOpaque('44GY44KD44GC4oCm44G744KJ5Ymj5Lie44Gg44GX44KI44GG44Gq44GE44GE44KT44Gg44KI5L+644Kk44Kv44KI4oCm44KT'), av);
        assert.ok(RX.aboutCum().test(ore.text), ore.text);

        const doctor = sanitize.sanitizeMtCueText('医生刚才', 'ちょっと先生から…しようって言われたの', av);
        assert.ok(/老师/.test(doctor.text) && !/医生/.test(doctor.text), doctor.text);

        const hand = sanitize.sanitizeMtCueText(dOpaque('6L+Y5beu5LiA54K5IOi/mOW3ruS4gOeCuSDlsITkuoY='), dOpaque('44KC44Gh44GD4oCm44KC44Gh44GD4oCm5bCE57K+44Gg44GX44KF44KI4oCm5omL44GH44Gh44KH44GG44Gg44GE4oCm'), av);
        assert.ok(/把手给我/.test(hand.text), hand.text);

        const lick = sanitize.sanitizeMtCueText('大爷不出来的话 我就亲得满嘴都是', 'おじさんべろ出てこないから口ぐるいっぱい舐めちゃお…', av);
        assert.ok(/舔/.test(lick.text) && !/亲得满嘴/.test(lick.text), lick.text);
    });

    it('discourse そんなの出してきて keeps bring-out, not 射出来', () => {
        const av = { contentProfile: 'av_soft' };
        // どうしたの、そんなの出してきて — deixis bring-out (opposite of 出してきて…んー ejac)
        const bringOut = sanitize.sanitizeMtCueText(
            '射出来…嗯…',
            'どうしたの、そんなの出してきて…',
            av,
        );
        assert.ok(!/射出来|射了/.test(bringOut.text), bringOut.text);
        assert.ok(/怎么了/.test(bringOut.text) && /拿/.test(bringOut.text), bringOut.text);
        const bringOutKeep = sanitize.sanitizeMtCueText(
            '怎么了，拿那种东西出来…',
            'どうしたの、そんなの出してきて…',
            av,
        );
        assert.ok(!/射出来/.test(bringOutKeep.text), bringOutKeep.text);
        assert.ok(/怎么了/.test(bringOutKeep.text) && /拿/.test(bringOutKeep.text), bringOutKeep.text);
        // Paired: moan 出してきて…んー still remaps 拿出来→射出来
        const kiteMoan = sanitize.sanitizeMtCueText('拿出来 嗯', '出してきて…んー…', av);
        assert.ok(/射出来/.test(kiteMoan.text), kiteMoan.text);
    });

    it('batch-engine-0813c: under_stub お願い / 反則 / wet ちゅぶっ / 出してんだ', () => {
        const av = { contentProfile: 'av_soft' };

        const onegai = sanitize.sanitizeMtCueText('听好了', 'いいですか、お願いする', av);
        assert.ok(/拜托/.test(onegai.text) && !/听好了/.test(onegai.text), onegai.text);

        const nagisa = sanitize.sanitizeMtCueText('渚', '渚です、よろしくお願いします', av);
        assert.ok(/我是渚/.test(nagisa.text) && /请多指教/.test(nagisa.text), nagisa.text);
        assert.ok(!/请多指教，请多指教/.test(nagisa.text), nagisa.text);

        const tanaka = sanitize.sanitizeMtCueText('你好', '田中です、よろしくお願いします', av);
        assert.ok(/我是田中/.test(tanaka.text) && /请多指教/.test(tanaka.text), tanaka.text);

        const chanto = sanitize.sanitizeMtCueText('那', 'じゃあ、ちゃんとお願いして', av);
        assert.ok(/求/.test(chanto.text) && chanto.text.length > 1, chanto.text);

        const hansoku = sanitize.sanitizeMtCueText('好好舔', 'いっぱい、舐めて…反則…', av);
        assert.ok(/舔/.test(hansoku.text) && /犯规/.test(hansoku.text), hansoku.text);

        const wet = sanitize.sanitizeMtCueText('吸吧吧', 'ちゅぶっぢゅぱっ', av);
        assert.ok(!/吸吧/.test(wet.text), wet.text);
        assert.ok(sanitize.isWetOralSfxOnlyJa('ちゅぶっぢゅぱっ'));

        const dashiteNda = sanitize.sanitizeMtCueText('哈哈 哈 你快点拿出来啊喂', dOpaque('44Gv44GB44Gv44GB4oCm44Gv44GB4oCm44Gq44Gr5Ye644GX44Gm44KT44Gg44KI44KB44GH4oCm'), av);
        assert.ok(/射/.test(dashiteNda.text), dashiteNda.text);
    });

    it('batch-engine-0817: rod under-cover / invent_rod strip / nipple polarity / fella', () => {
        const av = { contentProfile: 'av_soft' };

        const hard = sanitize.sanitizeMtCueText('变得好硬好硬', dOpaque('44GZ44GU44GE44GK44Gh44KT44Gh44KT44OR44Oz44OR44Oz44Gr44Gq44Gj44Gm'), av);
        assert.ok(RX.meatRod().test(hard.text) && /硬/.test(hard.text), hard.text);

        const insert = sanitize.sanitizeMtCueText('把这根插进来也可以哦', dOpaque('44GT44KM44KS44Gh44KT44Gh44KT5YWl44KM44Gm44KC44GE44GE'), av);
        assert.ok(RX.meatRod().test(insert.text) && !new RegExp(dOpaque('6IKJ5qOS6IKJ5qOS')).test(insert.text), insert.text);

        const deka = sanitize.sanitizeMtCueText('大 硬邦邦的', dOpaque('44OH44Kr44OB44Oz4oCm44Gj44Gm44GL44Gh44KT4oCm'), av);
        assert.ok(new RegExp(dOpaque('5aSn6IKJ5qOSfOiCieajkg==')).test(deka.text), deka.text);

        const bare = sanitize.sanitizeMtCueText(dOpaque('5bCP56m0'), dOpaque('44GK44Gh44KT44Gh44KT4oCm'), av);
        assert.ok(RX.meatRod().test(bare.text) && !RX.smallHole().test(bare.text), bare.text);

        const nipHyp = sanitize.sanitizeMtCueText(dOpaque('6KaB5Y675LqG'), dOpaque('44GX44Gr5Lmz6aaW6IiQ44KB44KJ44KM44Gf44KJ44Gp44GG44Gq44Gj44Gh44KD44GG44GL44Gq'), av);
        assert.ok(RX.aboutGo().test(nipHyp.text) && !new RegExp(dOpaque('6KaB5bCE5LqGfOaKpeWRig==')).test(nipHyp.text), nipHyp.text);

        const nipReportPoison = sanitize.sanitizeMtCueText(
            dOpaque('6KaB5Y6755qE5pe25YCZ6KaB6Lef6ICB5biI5oql5ZGK5piv5Lmz5aS05Y6755qE5ZOm77yf'),
            dOpaque('44GX44Gr5Lmz6aaW6IiQ44KB44KJ44KM44Gf44KJ44Gp44GG44Gq44Gj44Gh44KD44GG44GL44Gq'),
            av,
        );
        assert.ok(RX.aboutGo().test(nipReportPoison.text) && !/报告/.test(nipReportPoison.text), nipReportPoison.text);

        const inventShochu = sanitize.sanitizeMtCueText(dOpaque('6buR6buR55qE6bih6bih5piv54On6YWS5ZCX77yf'), '黒いんちって焼酎しかないの?', av);
        assert.ok(!new RegExp(dOpaque('6bih6bihfOiCieajkg==')).test(inventShochu.text), inventShochu.text);

        const inventDitchin = sanitize.sanitizeMtCueText(dOpaque('6L+q6bih6bih5pyA5qOS5LqG'), 'ディッチンコ最高…ふふっふふふっ', av);
        assert.ok(!new RegExp(dOpaque('6bih6bihfOiCieajkg==')).test(inventDitchin.text), inventDitchin.text);

        const censored = sanitize.sanitizeMtCueText(dOpaque('6L+Z5piv5LuA5LmI6bih6bih4oCm'), 'なにこのち○こ…ぐすっ', av);
        assert.ok(RX.meatRod().test(censored.text) && !new RegExp(esc(T.jiJiZh)).test(censored.text), censored.text);

        const npo = sanitize.sanitizeMtCueText(dOpaque('5oOz6KaB54Ot54Ot55qE6bih6bih5o+S6L+b5p2l'), '中に熱いンポ欲しい', av);
        assert.ok(RX.meatRod().test(npo.text) && !new RegExp(esc(T.jiJiZh)).test(npo.text), npo.text);

        const fella = sanitize.sanitizeMtCueText('女朋友进到里面来了？', dOpaque('5LiK5omL44Gg44Gt44OV44Kn44Op4oCm'), av);
        assert.ok(new RegExp(T.oralZh).test(fella.text), fella.text);

        const skipDashite = sanitize.sanitizeMtCueText('等本人出来再复习吧', dOpaque('5pys5Lq65Ye644GX44Gm5b6p57+S44GX44Gf44KJ44GE44GE44GL'), av);
        assert.ok(!/射/.test(skipDashite.text), skipDashite.text);

        const skipIrete = sanitize.sanitizeMtCueText('做了个戴耳机的特技', 'イヤホンを入れみたいな', av);
        assert.ok(!new RegExp(dOpaque('5o+S6L+bfOiCieajkg==')).test(skipIrete.text), skipIrete.text);

        const stickOut = sanitize.sanitizeMtCueText('把撅起来', dOpaque('44GK5bC756qB44GN5Ye644GX44Gm44GU44KJ44KT'), av);
        assert.ok(!/射/.test(stickOut.text), stickOut.text);

        const lickPass = sanitize.sanitizeMtCueText('摸', 'あ、舐められちゃうよ', av);
        assert.ok(/舔/.test(lickPass.text), lickPass.text);

        const taste = sanitize.sanitizeMtCueText('好好品尝这根的味吧', dOpaque('5ZGz44KP44Gj44Gm44Gd44GG44Gh44KT44G944Gt55Sf44GX44KT44G95ZGz44KP44GE'), av);
        assert.ok(RX.meatRod().test(taste.text), taste.text);

        const nani = sanitize.sanitizeMtCueText('什么嘛', dOpaque('44Gq44Gr44GK44Gh44KT4oCm'), av);
        assert.ok(RX.meatRod().test(nani.text), nani.text);

        const ojisan = sanitize.sanitizeMtCueText('大叔的', dOpaque('44GK44GY44GV44KT44Gu44OB44Oz44Od'), av);
        assert.ok(RX.meatRod().test(ojisan.text) && /大叔/.test(ojisan.text), ojisan.text);

        const wantIrete = sanitize.sanitizeMtCueText('想舔老师', '入れたくなっちゃった', av);
        assert.ok(/插/.test(wantIrete.text) && !/舔老师/.test(wantIrete.text), wantIrete.text);

        const wetLick = sanitize.sanitizeMtCueText('会更湿的', '舐めたらもっと濡れ。', av);
        assert.ok(/舔/.test(wetLick.text) && /湿/.test(wetLick.text), wetLick.text);

        const censoredClean = sanitize.sanitizeMtCueText(
            '那我就来帮小苍老师 把也清干净吧',
            'そら蒼先生が…おち○ちんもさっぱりさせてあげるね',
            av,
        );
        assert.ok(RX.meatRod().test(censoredClean.text) && /老师/.test(censoredClean.text), censoredClean.text);

        const semenDash = sanitize.sanitizeMtCueText(
            dOpaque('6Ze75Yiw5aW95aSa57K+5a2Q55qE5ZGz6YGT77yM5oSf6KeJ6KaB6auY5r2u5LqG'),
            dOpaque('44KC44GG44GE44Gj44Gx44GE5Ye644GV44KM44Gm57K+5a2Q44Gu5YyC44GE5ZeF44GE44Gn44Gf44KJ44Gq44KT44GL44KC44KJ44Gj4oCm'),
            av,
        );
        assert.ok(/射/.test(semenDash.text), semenDash.text);
    });

    it('batch-engine-0817eve: 12-title rod/lick/irete/dashite + manko no invent_rod', () => {
        const av = { contentProfile: 'av_soft' };

        const mankoNoRod = sanitize.sanitizeMtCueText('哈 哈', dOpaque('44K544Kx44OZ44Gq44GK44G+44KT44GT44GrIOWkseekvOOBl+OBvuOBmSDjgYI='), av);
        assert.ok(RX.smallHole().test(mankoNoRod.text) && !RX.meatRod().test(mankoNoRod.text), mankoNoRod.text);

        const inventPoison = sanitize.sanitizeMtCueText(dOpaque('5b6A5oiR5bCP56m06YeM4oCm5Zev4oCm5o+S6IKJ5qOS4oCm'), dOpaque('44K544Kx44OZ44Gq44GK44G+44KT44GT44GrIOWkseekvOOBl+OBvuOBmSDjgYI='), av);
        assert.ok(!RX.meatRod().test(inventPoison.text), inventPoison.text);

        const sukebe = sanitize.sanitizeMtCueText('色色的 哈 哈', dOpaque('44K544Kx44OZ44Gq44Gh44KT44G9IOOBr+OBgeOBo+OBr+OBgeOBow=='), av);
        assert.ok(RX.meatRod().test(sukebe.text), sukebe.text);

        const moanRod = sanitize.sanitizeMtCueText('嗯嗯', dOpaque('44GK44Gh44KT44Gh44KT'), av);
        assert.ok(RX.meatRod().test(moanRod.text), moanRod.text);

        const dashMoan = sanitize.sanitizeMtCueText('嗯嗯', dOpaque('44KT44KA44KT44KAIOWHuuOBl+OBpg=='), av);
        assert.ok(/射/.test(dashMoan.text), dashMoan.text);

        const celeb = sanitize.sanitizeMtCueText('虽然我总是这样表现出名媛的感觉', dOpaque('44GT44GG44KE44Gj44Gm44K744Os44OW5oSf5Ye644GX44Gm44KL44GR44Gp'), av);
        assert.ok(!/射/.test(celeb.text), celeb.text);

        const lickOppai = sanitize.sanitizeMtCueText('就算不是阿信的', dOpaque('5Yil44Gr44OO44OW44Om44GY44KD44Gq44GP44Gm44KCIOODiuOCquOBruOBiuOBo+OBseOBhOOBquOCieiIkOOCgeOBoeOCg+OBhOOBneOBhg=='), av);
        assert.ok(/舔/.test(lickOppai.text), lickOppai.text);

        const rameShame = sanitize.sanitizeMtCueText('老师…太羞耻了', '恥ずかしいからやめて え今使ってるでしょ先生', av);
        assert.ok(/不要|别/.test(rameShame.text) && /老师/.test(rameShame.text), rameShame.text);

        const senseiNaka = sanitize.sanitizeMtCueText('老师别再摸了 等等啊 老师 嗯嗯', '先生中入れないと触んないから待って待って先生んっ んんっ', av);
        assert.ok(/插|入/.test(senseiNaka.text) && /老师/.test(senseiNaka.text), senseiNaka.text);
    });

    it('batch-engine-0818am: rod behind/clean/urge + iku want + irete skip + no yame_shoot pin', () => {
        const av = { contentProfile: 'av_soft' };

        const behind = sanitize.sanitizeMtCueText(
            '来吧…插进去…',
            dOpaque('44G744KJ5LuK5bqm44Gv6Zm96Z6g44GP44KT44GM5b6M44KN44GL44KJ44GK44Gh44KT44Gh44KT5YWl44KM44Gm44GU44KJ44KTPw=='),
            av,
        );
        assert.ok(RX.meatRod().test(behind.text) && /后面/.test(behind.text), behind.text);

        const clean = sanitize.sanitizeMtCueText('变干净了', dOpaque('44GK44Gh44KT44Gh44KT57a66bqX44Gr44Gq44Gj44Gm'), av);
        assert.ok(RX.meatRod().test(clean.text), clean.text);

        const urge = sanitize.sanitizeMtCueText(
            '面对那根还想要更多更多的我',
            dOpaque('44KC44Gj44Go44KC44Gj44Go44Gj44Gm44Gq44KJ44Gq44GE44GK44Gh44KT44Gh44KT44Gr44GV44Gb44Gq44GE44Go44Gt'),
            av,
        );
        assert.ok(RX.meatRod().test(urge.text), urge.text);

        const badKid = sanitize.sanitizeMtCueText(
            '真是个坏坏的呢',
            dOpaque('5oKq44GE5oKq44GE44Gu44GK44Gh44KT44Gh44KT44Gn44GZ44Gt'),
            av,
        );
        assert.ok(RX.meatRod().test(badKid.text), badKid.text);

        const wantIku = sanitize.sanitizeMtCueText(
            dOpaque('6IKJ5qOS5bCP56m05aW95oOz6KaB5aSn5aSn55qE'),
            dOpaque('44GK44Gj44GN44GE44GK44Gh44KT44Gh44KT44GM5qyy44GX44GEIOOBguOBguOBo+OCpOOCr+ODg+OCpOODg+OBoeOCg+OBhg=='),
            av,
        );
        assert.ok(RX.aboutCum().test(wantIku.text) && !/停下/.test(wantIku.text), wantIku.text);

        // sounyuu必要なかった — not an irete under_stub; do not invent 插
        const noNeed = sanitize.sanitizeMtCueText(
            '那我舔了',
            dOpaque('5oy/5YWl5b+F6KaB44Gq44GL44Gj44Gf44KJ44KN44GG44GeIOOBlOOCgeOCk+OBquOBleOBhCDjgaHjgofjgaPjgag='),
            av,
        );
        assert.ok(!new RegExp(dOpaque('5o+S6L+b5Y67fOaPkuWFpQ==')).test(noNeed.text), noNeed.text);

        // Opposing: real やめろ+icchau still soft_go (停下|不要 + T.aboutToGoZh)
        const yamero = sanitize.sanitizeMtCueText(dOpaque('5Yir5YGcIOimgeWwhOS6hg=='), dOpaque('44KE44KB44KN44CB44KC44Gj44Go44Kk44OD44Gh44KD44GG4oCm'), av);
        assert.ok(/停下|不要/.test(yamero.text) && RX.aboutGo().test(yamero.text), yamero.text);

        // ADN-798 invent strip still holds
        const invent = sanitize.sanitizeMtCueText(
            dOpaque('5b6A5oiR5bCP56m06YeM4oCm5Zev4oCm5o+S6IKJ5qOS4oCm'),
            dOpaque('44K544Kx44OZ44Gq44GK44G+44KT44GT44GrIOWkseekvOOBl+OBvuOBmSDjgYI='),
            av,
        );
        assert.ok(!RX.meatRod().test(invent.text), invent.text);
    });

    it('batch-engine-0818pm: shiko/forgive/naka + iku skip 开关/中行き', () => {
        const av = { contentProfile: 'av_soft' };

        const shiko = sanitize.sanitizeMtCueText(
            '大家都被激起了欲望',
            dOpaque('44G/44KT44Gq44Gh44KT44Gh44KT44GM6LW344GN44GV44Gb44Gm44K344Kz44K344Kz44GX44Gm44KL'),
            av,
        );
        assert.ok(RX.meatRod().test(shiko.text) && /撸/.test(shiko.text), shiko.text);

        const sfx = sanitize.sanitizeMtCueText('咻 嗯嗯嗯~~', dOpaque('44GK44Gh44KT44Gh44KT44Gx44Gy44Gj4oCm44KT44Gj44KT44KT44O844GjIQ=='), av);
        assert.ok(RX.meatRod().test(sfx.text), sfx.text);

        const naka = sanitize.sanitizeMtCueText(
            '要不就在我身上滚来滚去…插进去…',
            dOpaque('56eB44Gr6Lui44GM44KL44GL44Oe44Op44K944Oz44GT44Gu5Lit44Gr44GK44Gh44KT44Gh44KT5YWl44KM44Gm44KI'),
            av,
        );
        assert.ok(RX.meatRod().test(naka.text) && /插/.test(naka.text), naka.text);

        const lickQ = sanitize.sanitizeMtCueText('可以舔吗？', dOpaque('44GE44Gh44KT44Gh44KT6IiQ44KB44Gm44GE44GEPw=='), av);
        assert.ok(RX.meatRod().test(lickQ.text) && /舔/.test(lickQ.text), lickQ.text);

        // スイッチ / 中行き must not force climax cover
        const sw = sanitize.sanitizeMtCueText('好像打开了什么开关一样', dOpaque('6Imv44GE44K544Kk44OD44OB5YWl44Gj44Gf44KT44Gg'), av);
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(sw.text) || /开关/.test(sw.text), sw.text);

        const nakaIku = sanitize.sanitizeMtCueText(
            '果然一开始 和射在里面的感觉还是不一样啊',
            dOpaque('44KE44Gj44Gx44Gv44GY44KB4oCm44Kk44Kv44GL5Lit6KGM44GN44Gv44G+44Gf6YGV44GG5oSf44GY44Gg44Gj44Gf'),
            av,
        );
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(nakaIku.text) || /里面/.test(nakaIku.text), nakaIku.text);
    });

    it('batch-engine-0818dashite: 出して下さい touch-misread + もっと出して moan', () => {
        const av = { contentProfile: 'av_soft' };

        const kureTouch = sanitize.sanitizeMtCueText('请摸我吧', dOpaque('5Ye644GX44Gm5LiL44GV44GE'), av);
        assert.ok(/射/.test(kureTouch.text) && !/摸/.test(kureTouch.text), kureTouch.text);

        const kureTake = sanitize.sanitizeMtCueText('拿出来', dOpaque('5Ye644GX44Gm5LiL44GV44GE'), av);
        assert.ok(/射/.test(kureTake.text), kureTake.text);

        const moreMoan = sanitize.sanitizeMtCueText('嗯 嗯', dOpaque('44KTIOOCkyDjgpPjgYUg44KC44Gj44GoIOWHuuOBl+OBpg=='), av);
        assert.ok(/射/.test(moreMoan.text), moreMoan.text);

        // Opposing: real 触って keeps 摸
        const touch = sanitize.sanitizeMtCueText('请摸我吧', '触って下さい', av);
        assert.ok(/摸/.test(touch.text) && !/射/.test(touch.text), touch.text);

        // Prior moan stub still covers
        const moan = sanitize.sanitizeMtCueText('嗯嗯', dOpaque('44KT44KA44KT44KAIOWHuuOBl+OBpg=='), av);
        assert.ok(/射/.test(moan.text), moan.text);
    });

    it('batch-engine-0818eve: rod yummy/thicker/azuke + touch/lick/sensei nama', () => {
        const av = { contentProfile: 'av_soft' };

        const yummy = sanitize.sanitizeMtCueText('好好吃', dOpaque('44GK44Gh44KT44Gh44KT576O5ZGz44GX44GE'), av);
        assert.ok(RX.meatRod().test(yummy.text), yummy.text);

        const thick = sanitize.sanitizeMtCueText(
            '比你的还要粗呢 啊',
            dOpaque('44GC44Gq44Gf44Gu44Gh44KT44Gh44KT44KI44KK5aSq44GE44KI44KT44KT44GjIOOBguOBow=='),
            av,
        );
        assert.ok(RX.meatRod().test(thick.text), thick.text);

        const hold = sanitize.sanitizeMtCueText('暂时保留', dOpaque('44GK44Gh44KT44Gh44KT44Gv44G+44Gg44GK6aCQ44GR'), av);
        assert.ok(RX.meatRod().test(hold.text), hold.text);

        const nakaBare = sanitize.sanitizeMtCueText(
            '要不就在我身上滚来滚去',
            dOpaque('56eB44Gr6Lui44GM44KL44GL44Oe44Op44K944Oz44GT44Gu5Lit44Gr44GK44Gh44KT44Gh44KT5YWl44KM44Gm44KI'),
            av,
        );
        assert.ok(RX.meatRod().test(nakaBare.text) && /插/.test(nakaBare.text), nakaBare.text);

        const mouth = sanitize.sanitizeMtCueText(
            '射出来吧 射到我嘴里吧 啊哈 哈',
            '言い様だして お口にちょうだい あっはっはぁっ',
            av,
        );
        assert.ok(/嘴|给/.test(mouth.text), mouth.text);

        const touchMore = sanitize.sanitizeMtCueText(
            '感觉刚才有点半途而废啊',
            'なんか中途半端で終わっちゃった もっとちゃんと触って',
            av,
        );
        assert.ok(/摸/.test(touchMore.text), touchMore.text);

        const nama = sanitize.sanitizeMtCueText(
            '不行啦 我们这样子待在沙滩上 要是被谁看到了就糟了啊',
            'ダメだよ、先生と生とこうやってでこんだよ誰かに見られたらまずいよ。',
            av,
        );
        assert.ok(/老师/.test(nama.text) && /无套/.test(nama.text) && !/沙滩/.test(nama.text), nama.text);

        const lickTease = sanitize.sanitizeMtCueText(
            '要是再被你这样捉弄下去 我可受不了啊？',
            'いろいろとこ舐められるといじょうだろ?',
            av,
        );
        assert.ok(/舔/.test(lickTease.text), lickTease.text);

        const yameIki = sanitize.sanitizeMtCueText(dOpaque('5LiN6KaB77yM6KaB5bCE5LqG'), dOpaque('44KE44KBIOOCpOODg+OBoeOCg+OBhOOBneOBhg=='), av);
        assert.ok(RX.aboutGo().test(yameIki.text) && !RX.aboutCum().test(yameIki.text), yameIki.text);

        // Opposing
        const hand = sanitize.sanitizeMtCueText('把手给我', '手ぇちょうだい', av);
        assert.ok(/给/.test(hand.text) && !/射/.test(hand.text), hand.text);

        const invent = sanitize.sanitizeMtCueText(
            dOpaque('5b6A5oiR5bCP56m06YeM4oCm5Zev4oCm5o+S6IKJ5qOS4oCm'),
            dOpaque('44K544Kx44OZ44Gq44GK44G+44KT44GT44GrIOWkseekvOOBl+OBvuOBmSDjgYI='),
            av,
        );
        assert.ok(!RX.meatRod().test(invent.text), invent.text);
    });

    it('batch-engine-0818night: touch felt-good / 欲しい / お願い見て / 舐め教えて / 逃げちょうだい', () => {
        const av = { contentProfile: 'av_soft' };

        const felt = sanitize.sanitizeMtCueText(
            'G嘟嘟嘟',
            'いま触ってたら気持ちよかったでしょう?',
            av,
        );
        assert.ok(/摸/.test(felt.text) && /舒服/.test(felt.text) && !/G嘟|嘟嘟/.test(felt.text), felt.text);

        const want = sanitize.sanitizeMtCueText('摸我', '触って欲しいです', av);
        assert.ok(/想让你摸/.test(want.text), want.text);

        const look = sanitize.sanitizeMtCueText('哈 哈', 'すんませんからさはいちょっとお願い見てくれっ', av);
        assert.ok(/看/.test(look.text) && /求|拜托/.test(look.text), look.text);

        const teach = sanitize.sanitizeMtCueText('想让你舔', '舐めて教えて んっ', av);
        assert.ok(/舔/.test(teach.text) && /教/.test(teach.text), teach.text);

        const flee = sanitize.sanitizeMtCueText('快点 让我逃走吧 什么', '逃げられ ちょうだい なに?', av);
        assert.ok(/逃/.test(flee.text) && !/给我/.test(flee.text), flee.text);

        const hand = sanitize.sanitizeMtCueText('把手给我', '手ぇちょうだい', av);
        assert.ok(/给/.test(hand.text), hand.text);
    });

    it('batch-engine-0818fns244: makeup skip iku + rod/lick/rame under + お願い≠摸', () => {
        const av = { contentProfile: 'av_soft' };

        const makeup = sanitize.sanitizeMtCueText(
            '要是再努力化妆一下',
            dOpaque('44Oh44Kk44Kv44Go44GL6aCR5by144Gj44Gf44KJ44KC44Gj44Go5Y+v5oSb44GP44Gq44KL44Go5oCd44GG44KT44Gg44GR44Gp44Gq'),
            av,
        );
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(makeup.text), makeup.text);

        const manOf = sanitize.sanitizeMtCueText('那就是男人的', dOpaque('44Gd44KM44GM55S344Gu5Lq644GuIOOBoeOCk+OBoeOCk+OBpw=='), av);
        assert.ok(RX.meatRod().test(manOf.text), manOf.text);

        const say = sanitize.sanitizeMtCueText(
            '才能知道合不合得来啊 什么？',
            dOpaque('44Gh44KT44Gh44KT6KiA44Gj44Gm44G/44Gq44GE44Go44KP44GL44KT44Gq44GE44GL44KJ44GV44GqIOOBquOBqz8='),
            av,
        );
        assert.ok(RX.meatRod().test(say.text), say.text);

        const tooBig = sanitize.sanitizeMtCueText(
            '学长的太大了 有点容纳不下呢',
            dOpaque('44K744Oz44OR44Kk44Gu44GK44Gh44KT44Gh44KT5aSn44GN44GP44Gm44Gh44KH44Gj44Go5Y+O44G+44KJ44Gq44GE44Gn44GZ'),
            av,
        );
        assert.ok(RX.meatRod().test(tooBig.text), tooBig.text);

        const lickWorth = sanitize.sanitizeMtCueText(dOpaque('6IKJ5qOS4oCm'), dOpaque('5YWI6Lyp44Gu44Gh44KT44G9IOiIkOOCgeeUsuaWkOOBjOOBguOCiuOBvuOBmSDjgag='), av);
        assert.ok(/舔/.test(lickWorth.text) && RX.meatRod().test(lickWorth.text), lickWorth.text);

        const rame = sanitize.sanitizeMtCueText(
            dOpaque('5bCP56m05ZOIIOWTiA=='),
            dOpaque('44GC44GC44GB44KJ44KB44GH44GK44G+44KT44GT5byV44GP44GE44GP44GE44GPIOOCk+OCk+OCk+OBow=='),
            av,
        );
        assert.ok(/不行|不要/.test(rame.text) && RX.smallHole().test(rame.text) && RX.aboutGo().test(rame.text), rame.text);

        const hold = sanitize.sanitizeMtCueText(
            dOpaque('6IKJ5qOS4oCm'),
            dOpaque('44Gd44Gu44G+44G+6aGU44KS6LW344GT44GX44Gf44KJIOOBiuOBoeOCk+OBoeOCk+OCguWSpeOBiOOCjOOCi+OBp+OBl+OChz8='),
            av,
        );
        assert.ok(RX.meatRod().test(hold.text) && /含/.test(hold.text), hold.text);

        const cleanQ = sanitize.sanitizeMtCueText(
            dOpaque('6IKJ5qOS4oCm'),
            dOpaque('5YWI6Lyp44Gu44GK44Gh44KT44Gh44KT57a66bqX44Gr44GX44Gm44KC44GE44GE44Gn44GZ44GLPyDjga/jgYE='),
            av,
        );
        assert.ok(RX.meatRod().test(cleanQ.text) && /清理|干净/.test(cleanQ.text), cleanQ.text);

        const onegai = sanitize.sanitizeMtCueText('请摸我', 'はぁ先輩もっと お願いします', av);
        assert.ok(/学长/.test(onegai.text) && /拜托/.test(onegai.text) && !/摸/.test(onegai.text), onegai.text);

        const lickSenpai = sanitize.sanitizeMtCueText('舔…', '先輩のも舐めたいです', av);
        assert.ok(/舔/.test(lickSenpai.text) && /学长/.test(lickSenpai.text) && !/^舔[…。]*$/.test(lickSenpai.text.trim()), lickSenpai.text);

        const order = sanitize.sanitizeMtCueText(
            '学长的好舒服',
            'センパイのおち○ちん気持ちいい んはぁっ',
            av,
        );
        assert.ok(new RegExp(dOpaque('5a2m6ZW/55qE6IKJ5qOS')).test(order.text) && !new RegExp(dOpaque('6IKJ5qOS5a2m6ZW/')).test(order.text), order.text);

        const touch = sanitize.sanitizeMtCueText('请摸我吧', '触って下さい', av);
        assert.ok(/摸/.test(touch.text) && !/射/.test(touch.text), touch.text);
    });

    it('batch-engine-0818snos323: mouth dashite / ochin nipple≠meatRod / lick want', () => {
        const av = { contentProfile: 'av_soft' };

        const mouth = sanitize.sanitizeMtCueText('能说出来', dOpaque('5Y+j44Gr5Ye644GX44Gm'), av);
        assert.ok(/射/.test(mouth.text) && /嘴/.test(mouth.text) && !/说/.test(mouth.text), mouth.text);

        const nip = sanitize.sanitizeMtCueText('好舒服？', dOpaque('44GK44Gh44KT44Gu5Lmz6aaWIOawl+aMgeOBoeOBhOOBhD8='), av);
        assert.ok(RX.nipple().test(nip.text) && !RX.meatRod().test(nip.text), nip.text);

        const nipBad = sanitize.sanitizeMtCueText(dOpaque('6IKJ5qOS55qE5Lmz5aS0IOWlveiIkuacje+8nw=='), dOpaque('44GK44Gh44KT44Gu5Lmz6aaWIOawl+aMgeOBoeOBhOOBhD8='), av);
        assert.ok(RX.nipple().test(nipBad.text) && !RX.meatRod().test(nipBad.text) && !/^的/.test(nipBad.text), nipBad.text);

        const lickWant = sanitize.sanitizeMtCueText(
            '难道说',
            'もしかして 会社で なみ目舐めしてほしいな',
            av,
        );
        assert.ok(/舔/.test(lickWant.text), lickWant.text);

        const move = sanitize.sanitizeMtCueText(
            '好厉害',
            'すごい気持ちいい ねえねえ今度は動いて欲しいな',
            av,
        );
        assert.ok(/舒服/.test(move.text) && /动/.test(move.text), move.text);

        // Engine often stubs as spaced「哈 哈」— must not collapse to bare 好厉害 via すごい recover
        const moveHa = sanitize.sanitizeMtCueText(
            '哈 哈',
            'すごい気持ちいい ねえねえ今度は動いて欲しいな',
            av,
        );
        assert.ok(/舒服/.test(moveHa.text) && /动/.test(moveHa.text) && !/^好厉害$/.test(moveHa.text.trim()), moveHa.text);

        const moveHaEll = sanitize.sanitizeMtCueText(
            '哈…哈…',
            'すごい気持ちいい ねえねえ今度は動いて欲しいな',
            av,
        );
        assert.ok(/舒服/.test(moveHaEll.text) && /动/.test(moveHaEll.text), moveHaEll.text);

        // Opposing: bare すごい blank still recovers to 好厉害
        const sugoiBlank = sanitize.sanitizeMtCueText('…', 'すごい', av);
        assert.strictEqual(sugoiBlank.text.trim(), '好厉害');

        // Opposing: real rod + nipple keeps T.meatRodZh
        const both = sanitize.sanitizeMtCueText('好舒服', dOpaque('44GK44Gh44KT44Gh44KT44KC5Lmz6aaW44KC5rCX5oyB44Gh44GE44GE'), av);
        assert.ok(RX.meatRod().test(both.text) || RX.nipple().test(both.text), both.text);

        const invent = sanitize.sanitizeMtCueText(
            dOpaque('5b6A5oiR5bCP56m06YeM4oCm5Zev4oCm5o+S6IKJ5qOS4oCm'),
            dOpaque('44K544Kx44OZ44Gq44GK44G+44KT44GT44GrIOWkseekvOOBl+OBvuOBmSDjgYI='),
            av,
        );
        assert.ok(!RX.meatRod().test(invent.text), invent.text);
    });

    it('batch-engine-0818same-atid: chinpo≠pussy / irete-tai / ejac-let / anal-iku / gloss-space', () => {
        const av = { contentProfile: 'av_soft' };

        const cmp = sanitize.sanitizeMtCueText(
            dOpaque('5bCP56m05ZKM5YW25LuW55qE55u45q+UIOaAjuS5iOagt+WRou+8nw=='),
            dOpaque('5LuW44Gu44OB44Oz44OdIOaXpumCo+OBleOCk+OBqOavlOOBueOBpuOBqeOBhuOBp+OBmeOBiz8='),
            av,
        );
        assert.ok(RX.meatRod().test(cmp.text) && !RX.smallHole().test(cmp.text), cmp.text);

        // Opposing: real manko keeps T.smallHoleZh
        const mankoCmp = sanitize.sanitizeMtCueText(
            dOpaque('5bCP56m05ZKM5YW25LuW55qE55u45q+UIOaAjuS5iOagt+WRou+8nw=='),
            dOpaque('5LuW44Gu44G+44KT44GTIOaXpumCo+OBleOCk+OBqOavlOOBueOBpuOBqeOBhuOBp+OBmeOBiz8='),
            av,
        );
        assert.ok(RX.smallHole().test(mankoCmp.text) && !RX.meatRod().test(mankoCmp.text), mankoCmp.text);

        const wantIn = sanitize.sanitizeMtCueText('想要吗？', 'あ あ 入れたいよ', av);
        assert.ok(/插/.test(wantIn.text), wantIn.text);

        const ouch = sanitize.sanitizeMtCueText('嗯 哈 哈 好痛啊', dOpaque('44KT44G244GjIOOBr+OBgeOBo+OBr+OBgeOBoyDnl5vjgZ/jgaPjgYLjgaPjgYrjgaHjgpPjgaHjgpPjgY8='), av);
        assert.ok(RX.meatRod().test(ouch.text) && /痛/.test(ouch.text), ouch.text);

        const ejac = sanitize.sanitizeMtCueText(
            '让我在这个',
            dOpaque('56eB44Gu44GT44Gu5ZCN5aWl44GV44KT44Gu44Kx44OE44Gu56m044Gu5Lit44Gr5bCE57K+44GV44Gb44Gm44Gg44KB'),
            av,
        );
        assert.ok(/射/.test(ejac.text), ejac.text);

        const lickWhile = sanitize.sanitizeMtCueText('哈 真是的 一边舔着', 'はぁ もぉ おち○ちん舐めながら', av);
        assert.ok(/舔/.test(lickWhile.text) && RX.meatRod().test(lickWhile.text), lickWhile.text);

        const anal = sanitize.sanitizeMtCueText('后庭 要用后庭去掉了', dOpaque('44Ki44OK44OrIOOCouODiuODq+OBp+OCpOODg+OBoeOCgw=='), av);
        assert.ok(/后庭/.test(anal.text) && RX.aboutGo().test(anal.text) && !/去掉/.test(anal.text), anal.text);
        assert.ok(!new RegExp(dOpaque('6KaB55So5ZCO5bqt6KaB5Y675LqG')).test(anal.text), anal.text);

        const yes = sanitize.sanitizeMtCueText(
            'Yes 我还想要啊嗯 啊嗯 啊',
            'いえすっもっと欲しいですあんっ あんっ あんっ あっ',
            av,
        );
        assert.ok(!/\bYes\b/i.test(yes.text) && /想要/.test(yes.text), yes.text);

        const behind = sanitize.sanitizeMtCueText(
            '哈 哈…插进去…',
            'じゃあさはい 後ろから入れて欲しいの',
            av,
        );
        assert.ok(/后面|从后/.test(behind.text) && /插/.test(behind.text), behind.text);

        const hard = sanitize.sanitizeMtCueText(
            dOpaque('5ZGQIOWTpeWTpeeahOS5n+WPmOW+l+i/meS5iOiCieajkuehrOS6hg=='),
            dOpaque('44Gt44Gr44O844Gh44KD44KT44Gu44GK44Gh44KT44Gh44KT44KC44GT44KT44Gq56Gs44GP44Gq44Gj44Gm44G/44Gf44GE44Gn'),
            av,
        );
        assert.ok(new RegExp(dOpaque('6IKJ5qOS5Lmf5Y+Y5b6X6L+Z5LmI56GsfOiCieajkuWPmOW+l+i/meS5iOehrA==')).test(hard.text) && !new RegExp(dOpaque('6IKJ5qOS56Gs')).test(hard.text), hard.text);

        const ring = sanitize.sanitizeMtCueText(dOpaque('5bCP56m05oiS5oyH'), dOpaque('5oyH6LyqIOOBiuWwuyDjgb7jgpPjgZPjgoI='), av);
        assert.ok(/戒指/.test(ring.text) && /屁股/.test(ring.text) && RX.smallHole().test(ring.text), ring.text);
        assert.ok(!new RegExp(dOpaque('5bCP56m05oiS5oyH')).test(ring.text.replace(/\s/g, '')), ring.text);

        const wontLick = sanitize.sanitizeMtCueText('舔…', 'そうしても舐めてくれないんだろう', av);
        assert.ok(/舔/.test(wontLick.text) && /不会/.test(wontLick.text), wontLick.text);

        const dameIku = sanitize.sanitizeMtCueText(
            dOpaque('6KaB5bCE5LqG'),
            dOpaque('44Kk44OD44Gh44KD44GE44Gq44GV44GE44OA44Oh44OA44Oh6IiM44GM56qB44GN5LiK44GS44Gm44Gq44KK44GU44KB44KT44Gq44GV44GE'),
            av,
        );
        assert.ok(RX.aboutGo().test(dameIku.text) && !RX.aboutCum().test(dameIku.text), dameIku.text);

        const glossSp = sanitize.sanitizeMtCueText('GLOS S2630了', 'かゆからないのに', av);
        assert.ok(!/GLOS/i.test(glossSp.text), glossSp.text);

        // Opposing: bare 入れたい is insert; 手に入れたい stays acquire
        const teNi = sanitize.sanitizeMtCueText('想要吗？', '手に入れたいよ', av);
        assert.ok(!/插/.test(teNi.text), teNi.text);
    });

    it('batch-engine-0818ha: moan-stub 哈 哈 recovers lexical JA', () => {
        const av = { contentProfile: 'av_soft' };

        const onegaiMoan = sanitize.sanitizeMtCueText('哈 哈', 'ああぁぁ はぁはぁ お願いします', av);
        assert.ok(/拜托/.test(onegaiMoan.text) && !/哈/.test(onegaiMoan.text), onegaiMoan.text);

        const onegaiHa = sanitize.sanitizeMtCueText('哈 哈', 'はぁ お願いします', av);
        assert.ok(/拜托/.test(onegaiHa.text) && !/哈/.test(onegaiHa.text), onegaiHa.text);

        const onegaiBare = sanitize.sanitizeMtCueText('哈 哈', 'お願い', av);
        assert.ok(/拜托/.test(onegaiBare.text) && !/哈/.test(onegaiBare.text), onegaiBare.text);

        const stopPls = sanitize.sanitizeMtCueText(
            '哈 哈',
            'はぁはぁ しぇ本当にお願い もうやめてくれ',
            av,
        );
        assert.ok(/拜托/.test(stopPls.text) && /不要/.test(stopPls.text) && !/哈/.test(stopPls.text), stopPls.text);

        const suckManko = sanitize.sanitizeMtCueText(
            '哈 哈',
            dOpaque('44G+44KT44GT44Gh44Gj44Gm44GX44KD44G244Gj44Gm44KT44Gg44GL44KJIOOBr+OBgeOBr+OBgeOBiuOCiuOCgw=='),
            av,
        );
        assert.ok(RX.smallHole().test(suckManko.text) && /含/.test(suckManko.text) && !/哈/.test(suckManko.text), suckManko.text);

        const warmHand = sanitize.sanitizeMtCueText('哈 哈', '初めての手 あったかいね', av);
        assert.ok(/手/.test(warmHand.text) && /温暖/.test(warmHand.text) && !/哈/.test(warmHand.text), warmHand.text);

        const tongueNaka = sanitize.sanitizeMtCueText('哈 哈', dOpaque('44GT44KT44Gq57a66bqX44Gq6IiM44Gr5Lit5Ye644GX44Gn44GN44KL44Gq44KT44Gm'), av);
        assert.ok(new RegExp(dOpaque('5Lit5Ye6fOWwhA==')).test(tongueNaka.text) && /舌/.test(tongueNaka.text) && !/哈/.test(tongueNaka.text), tongueNaka.text);

        const laughPls = sanitize.sanitizeMtCueText('哈 哈', 'あははお願いします', av);
        assert.ok(/拜托/.test(laughPls.text) && !/^哈哈$/.test(laughPls.text.trim()), laughPls.text);

        // Opposing: pure panting stays a breath gloss, not 拜托
        const pant = sanitize.sanitizeMtCueText('哈 哈', 'はぁはぁ', av);
        assert.ok(/哈/.test(pant.text) && !/拜托/.test(pant.text), pant.text);

        const pant2 = sanitize.sanitizeMtCueText('哈 哈', 'はあっはあっ', av);
        assert.ok(/哈/.test(pant2.text) && !/拜托/.test(pant2.text), pant2.text);

        // Opposing: good ZH is not overwritten
        const keep = sanitize.sanitizeMtCueText('哈哈，拜托了', 'ああぁぁ はぁはぁ お願いします', av);
        assert.ok(/拜托/.test(keep.text), keep.text);

        const yoro = sanitize.sanitizeMtCueText('哈 哈', 'よろしくお願いします。', av);
        assert.ok(/请多指教/.test(yoro.text) && !/哈/.test(yoro.text), yoro.text);

        const feel = sanitize.sanitizeMtCueText('哈 哈', 'あはは気持ちいい', av);
        assert.ok(/舒服/.test(feel.text), feel.text);

        const tongueWarm = sanitize.sanitizeMtCueText('哈 哈', 'あったかいべろ', av);
        assert.ok(/舌头/.test(tongueWarm.text) && /温暖/.test(tongueWarm.text), tongueWarm.text);

        const glueManko = sanitize.sanitizeMtCueText(
            dOpaque('5bCP56m05ZOIIOWTiA=='),
            dOpaque('44G+44KT44GT44Gh44Gj44Gm44GX44KD44G244Gj44Gm44KT44Gg44GL44KJIOOBr+OBgeOBr+OBgeOBiuOCiuOCgw=='),
            av,
        );
        assert.ok(RX.smallHole().test(glueManko.text) && /含/.test(glueManko.text) && !/哈/.test(glueManko.text), glueManko.text);

        const glueSensei = sanitize.sanitizeMtCueText('老师哈 哈', '先生お願いします', av);
        assert.ok(/老师/.test(glueSensei.text) && /拜托/.test(glueSensei.text) && !/哈/.test(glueSensei.text), glueSensei.text);

        const rameNn = sanitize.sanitizeMtCueText('嗯嗯', 'んんんっ ひっひっ らめっらめらめっ', av);
        assert.ok(/不行/.test(rameNn.text) && !/嗯嗯/.test(rameNn.text), rameNn.text);

        const talkHehe = sanitize.sanitizeMtCueText('呵呵！', dOpaque('44G144G144G1IOWJjeOBq+ipseOBl+OBquOBjOOCieWHuuOBl+OBpuOBn+OBmOOCg+OCkw=='), av);
        assert.ok(/说话/.test(talkHehe.text) && /射/.test(talkHehe.text) && !/呵呵/.test(talkHehe.text), talkHehe.text);

        const talkHa = sanitize.sanitizeMtCueText('哈 哈', dOpaque('44G144G144G1IOWJjeOBq+ipseOBl+OBquOBjOOCieWHuuOBl+OBpuOBn+OBmOOCg+OCkw=='), av);
        assert.ok(/说话/.test(talkHa.text) && /射/.test(talkHa.text), talkHa.text);

        // Opposing: pure laugh stays 呵呵
        const hehe = sanitize.sanitizeMtCueText('呵呵', 'ふふふ', av);
        assert.ok(/呵呵|哈/.test(hehe.text) && !/射/.test(hehe.text), hehe.text);

        const invent = sanitize.sanitizeMtCueText(
            dOpaque('5b6A5oiR5bCP56m06YeM4oCm5Zev4oCm5o+S6IKJ5qOS4oCm'),
            dOpaque('44K544Kx44OZ44Gq44GK44G+44KT44GT44GrIOWkseekvOOBl+OBvuOBmSDjgYI='),
            av,
        );
        assert.ok(!RX.meatRod().test(invent.text), invent.text);
    });

    it('batch-engine-0818atid-rerun: rod kore/shite/ketsu + ass-dame + past iku + yame', () => {
        const av = { contentProfile: 'av_soft' };

        const kore = sanitize.sanitizeMtCueText('那个继续', dOpaque('44GCIOOCk+OCk+OBoyDjgaHjgpPjgaHjgpPjgZPjgowg44KT44KT44GjIOOBguOBgg=='), av);
        assert.ok(RX.meatRod().test(kore.text), kore.text);

        const shite = sanitize.sanitizeMtCueText('咳咳 诶嘿嘿哈 哈', dOpaque('44GU44G744GjIOOBiOOBuOOBuOOBr+OBgeOBr+OBgSDjgYrjgaHjgpPjgaHjgpPjgZfjgaY='), av);
        assert.ok(RX.meatRod().test(shite.text), shite.text);

        const split = sanitize.sanitizeMtCueText('虽然', dOpaque('5pem6YKj5Lul5aSW44Gu55S344Gu44Gh44KT44Gh44KT44GM44Kx44OE6KOC44GE44Gh44KD44GG44GR44Gp'), av);
        assert.ok(RX.meatRod().test(split.text) && /屁股/.test(split.text), split.text);

        const lick = sanitize.sanitizeMtCueText(
            '请让他看看吧',
            '見せてあげてください旦那さんに他の男に舐められる男',
            av,
        );
        assert.ok(/舔/.test(lick.text) && /老公|丈夫/.test(lick.text), lick.text);

        const feelGo = sanitize.sanitizeMtCueText(
            '好舒服',
            '気持ちいい あ あたし出ていっちゃう いっひゃいなさい',
            av,
        );
        assert.ok(/舒服/.test(feelGo.text) && RX.aboutGo().test(feelGo.text), feelGo.text);

        const itta = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), dOpaque('44GC44GC44GB44GB44GjIOOCpOODg+OBn+OCiOOBiSDjgYLjgYLjgYHjgYHjgaM='), av);
        assert.ok(new RegExp(dOpaque('5Y675LqGfOWwhOS6hg==')).test(itta.text) && !RX.aboutCum().test(itta.text), itta.text);

        const nari = sanitize.sanitizeMtCueText(
            dOpaque('6KaB5bCE5LqG'),
            dOpaque('44GK5bC7IOOBiuWwu+OBquOCk+OBi+OBp+OBneOCk+OBquOCpOOCr+OBk+OBqOOBquOCiuOBn+OBj+OBquOBhCDjgarjgpPjgaA/'),
            av,
        );
        assert.ok(/不想|才不/.test(nari.text) && /屁股/.test(nari.text) && !RX.aboutCum().test(nari.text), nari.text);

        const like = sanitize.sanitizeMtCueText(
            dOpaque('6KaB5bCE5LqG'),
            dOpaque('5p+U44KJ44GL44GE44GL44KJ44OM44Or44OM44Or44Gg44GL44KJIOOCpOODg+OBpuOCi+OBv+OBn+OBhOOBoOOCiA=='),
            av,
        );
        assert.ok(/好像/.test(like.text) && new RegExp(dOpaque('5Y675LqG')).test(like.text), like.text);

        const assDame = sanitize.sanitizeMtCueText(
            '还不能插进去吗？',
            'あっ ダメダメ ダメ お尻入れちゃダメ ワイのそこきゅ はぁ',
            av,
        );
        assert.ok(/屁股/.test(assDame.text) && /不能插/.test(assDame.text) && !/还不能/.test(assDame.text), assDame.text);

        // Opposing: まだ入れちゃダメ keeps 还不能插进去吗
        const mada = sanitize.sanitizeMtCueText('好舒服', 'まだ入れちゃダメ', av);
        assert.ok(/还不能插|插进去吗/.test(mada.text), mada.text);

        const yame = sanitize.sanitizeMtCueText(
            dOpaque('562J562J5oiR6auY5r2u5LqGIOS4jeimgeimgeWwhOS6hg=='),
            dOpaque('44Gh44KH44Gj44Go44GC44Gj44Kk44OD44Gh44KD44GE44G+44GX44GfIOOChOOCgeOBguOBow=='),
            av,
        );
        assert.ok(new RegExp(dOpaque('5Y675LqG')).test(yame.text) && /停|不要/.test(yame.text) && !RX.aboutCum().test(yame.text), yame.text);

        const rameIku = sanitize.sanitizeMtCueText('不要不要', 'らめらめ あっイっちゃって あっ', av);
        assert.ok(RX.aboutGo().test(rameIku.text), rameIku.text);

        const uwaki = sanitize.sanitizeMtCueText(
            dOpaque('5bCP56m06L+Z6L655ZKM6L+Z6L65IOi/mei+uQ=='),
            dOpaque('44Gp44Gj44Gh44Gr44Gp44Gj44Gh44GrIOOBqeOBo+OBoeOBqyDjgb7jgpPjgZMg44G+44KT44GTIOOBr+OBgea1ruawl+OBl+OBoeOCg+OBo+OBn+OBrSDjga/jgYE='),
            av,
        );
        assert.ok(RX.smallHole().test(uwaki.text) && /出轨/.test(uwaki.text), uwaki.text);

        const mankoGo = sanitize.sanitizeMtCueText(
            dOpaque('6KaB5Y675LqG'),
            dOpaque('5rCX5oyB44Gh44GE44GE44Gj5rCX5oyB44Gh44GE44GE44Gu44KI44Gj44GC44GC44Gj44Kx44OE44GK44G+44KT44GT44Kk44Gj44Gh44KD44GGIOOBguOBguOBo+OCpOODg+OBoeOCg+OBhiDjgZPjgow='),
            av,
        );
        assert.ok(RX.smallHole().test(mankoGo.text) && RX.aboutGo().test(mankoGo.text), mankoGo.text);
    });

    it('batch-engine-0818mida: 触ってたら yes-stub + 気持ちいいイキそう', () => {
        const av = { contentProfile: 'av_soft' };

        const tara = sanitize.sanitizeMtCueText('是啊', 'はい 触ってたら', av);
        assert.ok(/摸/.test(tara.text) && /是啊|对/.test(tara.text), tara.text);

        // Opposing: はい alone stays 是啊; 触ってない must not invent 摸着的话
        const hai = sanitize.sanitizeMtCueText('是啊', 'はい', av);
        assert.ok(/是啊/.test(hai.text) && !/摸/.test(hai.text), hai.text);
        const notTouch = sanitize.sanitizeMtCueText('没摸呢', dOpaque('44Gh44KT44Gh44KT6Kem44Gj44Gm44Gq44GE44KI'), av);
        assert.ok(/没摸|没/.test(notTouch.text) && !/摸着的话/.test(notTouch.text), notTouch.text);

        const ikisou = sanitize.sanitizeMtCueText(
            '啊啊 好舒服',
            'ああ 気持ちいい んんっあー いきそうんん イキそう',
            av,
        );
        assert.ok(/舒服/.test(ikisou.text) && new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(ikisou.text), ikisou.text);

        const ikisouBare = sanitize.sanitizeMtCueText(
            dOpaque('6KaB5bCE5LqG'),
            'ああ 気持ちいい んんっあー いきそうんん イキそう',
            av,
        );
        assert.ok(/舒服/.test(ikisouBare.text) && new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(ikisouBare.text), ikisouBare.text);

        // Opposing: イキそう without 気持ちいい keeps climax-only
        const soonOnly = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), dOpaque('44Kk44Kt44Gd44GG4oCm44GC44GC44Kk44Kv4oCm'), av);
        assert.ok(new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hnzpq5jmva4=')).test(soonOnly.text) && !/舒服/.test(soonOnly.text), soonOnly.text);
    });

    it('batch-engine-0818eve: rod papa/dame/please + rame-iku + dashite-vs-ketsu + touch', () => {
        const av = { contentProfile: 'av_soft' };

        const dameRod = sanitize.sanitizeMtCueText('不行', dOpaque('44Gg44KB44GjIOOBiuOBoeOCk+OBoeOCkw=='), av);
        assert.ok(/不行/.test(dameRod.text) && RX.meatRod().test(dameRod.text), dameRod.text);

        const please = sanitize.sanitizeMtCueText('请用插我吧', dOpaque('44Gh44KT44G944GX44Gm44GP44Gg44GV44GE44GK5YWE44GV44KT'), av);
        assert.ok(RX.meatRod().test(please.text) && /插|请/.test(please.text), please.text);

        const like = sanitize.sanitizeMtCueText('这根', dOpaque('44GT44GuIOOBoeOCk+OBoeOCk+OCgiDlpKflpb3jgY0='), av);
        assert.ok(RX.meatRod().test(like.text) && /喜欢|这根/.test(like.text), like.text);

        const papa = sanitize.sanitizeMtCueText('前端爸爸的变硬了吗？', dOpaque('44OR44OR44Gu44OB44Oz44Od56Gs44GP44Gq44Gj44Gf44GLPw=='), av);
        assert.ok(RX.meatRod().test(papa.text) && /爸爸/.test(papa.text) && !/前端/.test(papa.text), papa.text);

        const papaLike = sanitize.sanitizeMtCueText(
            '哈唔嗯嗯 说“我喜欢爸爸的”',
            dOpaque('44Gv44GB44GG44KT44GG44KTIOODkeODkeOBruOBiuOBoeOCk+OBveWlveOBjeOBo+OBpuiogOOBo+OBpuOBlOOCieOCkw=='),
            av,
        );
        assert.ok(RX.meatRod().test(papaLike.text) && /爸爸/.test(papaLike.text), papaLike.text);

        const ika = sanitize.sanitizeMtCueText(dOpaque('5bCx55So6K6p5L2g6auY5r2u5ZCn'), dOpaque('44Gh44KT44G944Gn44Kk44Kr44GX44Gm44KE44KL44KI'), av);
        assert.ok(RX.meatRod().test(ika.text) && new RegExp(dOpaque('5Y67fOmrmOa9rg==')).test(ika.text), ika.text);

        const trunc = sanitize.sanitizeMtCueText('肉', dOpaque('44GhIOOBoeOCk+OBoeOCkw=='), av);
        assert.ok(RX.meatRod().test(trunc.text), trunc.text);

        const blankRod = sanitize.sanitizeMtCueText('…', dOpaque('44GK44Gh44KT44Gh44KT44KC44GK44GP44KL44GX44Gd44GG44Gg44KI'), av);
        assert.ok(RX.meatRod().test(blankRod.text), blankRod.text);

        const chinHa = sanitize.sanitizeMtCueText('…', dOpaque('44Gh44KT44Gh44KT44Gv'), av);
        assert.ok(RX.meatRod().test(chinHa.text), chinHa.text);

        const rameIku = sanitize.sanitizeMtCueText(
            '啊啊 要变得更厉害了 不行啊了',
            dOpaque('44GC44GC44KC44Gj44Go44GZ44GU44GE44Kk44OD44Gh44KD44GGIOOCieOCgeOBhw=='),
            av,
        );
        assert.ok(RX.aboutGo().test(rameIku.text) && /不行/.test(rameIku.text), rameIku.text);

        const shoot = sanitize.sanitizeMtCueText(
            '请拔出去吧 不行 那个那个不行',
            dOpaque('5Ye644GX44Gm44GP44Gg44GV44GEIOOCieOCgeOBneOCjOOBneOCjOOCieOCgQ=='),
            av,
        );
        assert.ok(/射/.test(shoot.text) && !/拔出/.test(shoot.text), shoot.text);

        // Opposing: ケツ出して is expose-ass, not 射
        const ketsu = sanitize.sanitizeMtCueText(
            '你啊 把上衣脱了 翘起屁股等着我',
            dOpaque('44GK5YmNIOS4iuiEseOBhOOBpyDjgrHjg4Tlh7rjgZfjgablvoXjgaPjgabjgo0='),
            av,
        );
        assert.ok(/屁股/.test(ketsu.text) && !/射/.test(ketsu.text), ketsu.text);

        // Opposing: だめ without rod stays 不行
        const dameOnly = sanitize.sanitizeMtCueText('不行', 'だめっ', av);
        assert.ok(/不行/.test(dameOnly.text) && !RX.meatRod().test(dameOnly.text), dameOnly.text);

        // Opposing: papa without T.chinpoJa does not invent T.meatRodZh
        const papaNoRod = sanitize.sanitizeMtCueText('爸爸', 'パパ', av);
        assert.ok(/爸爸/.test(papaNoRod.text) && !RX.meatRod().test(papaNoRod.text), papaNoRod.text);

        const ippai = sanitize.sanitizeMtCueText('感觉', 'いっぱい触って', av);
        assert.ok(/摸/.test(ippai.text), ippai.text);

        const dameTouch = sanitize.sanitizeMtCueText('不行', 'だめ 触って', av);
        assert.ok(/摸/.test(dameTouch.text) && /不行/.test(dameTouch.text), dameTouch.text);

        const yameRame = sanitize.sanitizeMtCueText('快停下来', 'おやめて らめ', av);
        assert.ok(/停/.test(yameRame.text) && /不行/.test(yameRame.text), yameRame.text);

        const etchi = sanitize.sanitizeMtCueText('进来了…', 'エッチだねー ふふふ', av);
        assert.ok(/色/.test(etchi.text) && !/进来/.test(etchi.text), etchi.text);
    });

    it('batch-engine-0819am: ore-chinpo invent + rod-ii + itte-nai + sensei blank + nama ate', () => {
        const av = { contentProfile: 'av_soft' };

        const oreChin = sanitize.sanitizeMtCueText('哈', dOpaque('5L+644Gu44OB44Oz44OdIOOBr+OBgQ=='), av);
        assert.ok(new RegExp(dOpaque('5oiR55qE6IKJ5qOS')).test(oreChin.text) && !/什么都愿意/.test(oreChin.text), oreChin.text);

        const oreIki = sanitize.sanitizeMtCueText('嗯', dOpaque('5L+644Gu44OB44Oz44Od44Gn44Kk44GN44Gf44GE44KT44Gg44KNIOOCk+OBo+OCk+OCk+OBow=='), av);
        assert.ok(new RegExp(dOpaque('5oiR55qE6IKJ5qOS')).test(oreIki.text) && /去|想/.test(oreIki.text) && !/什么都愿意/.test(oreIki.text), oreIki.text);

        const oreLike = sanitize.sanitizeMtCueText('喜欢', dOpaque('5ZKy5biM44Gh44KD44KTIOOCk+OCk+OBo+OBr+OBgSDjga/jgYEg5L+644Gu44OB44Oz44Od5aW944GN44Gg'), av);
        assert.ok(new RegExp(dOpaque('5Zac5qyi5oiR55qE6IKJ5qOS')).test(oreLike.text) && !/什么都愿意/.test(oreLike.text), oreLike.text);

        // Already-invented after also remaps
        const invent = sanitize.sanitizeMtCueText(
            dOpaque('5oiR5LuA5LmI6YO95oS/5oSP5YGa77yM5b+r54K55o+S5oiR55qE6IKJ5qOS5ZWK4oCm5LiN6KaB'),
            dOpaque('5L+644Gu44OB44Oz44OdIOOBr+OBgQ=='),
            av,
        );
        assert.ok(new RegExp(dOpaque('5oiR55qE6IKJ5qOS')).test(invent.text) && !/什么都愿意/.test(invent.text), invent.text);

        const rodQ = sanitize.sanitizeMtCueText('还是说比较好？', dOpaque('44Gd44KM44Go44KC44Gh44KT44G944GM44GE44GE44GLPw=='), av);
        assert.ok(RX.meatRod().test(rodQ.text) && /还是|比较好/.test(rodQ.text), rodQ.text);

        const rodBetter = sanitize.sanitizeMtCueText('比较好吧？', dOpaque('44GK44Gh44KT44Gh44KT44Gu44GM44GE44GE44Gg44KN44GGPw=='), av);
        assert.ok(RX.meatRod().test(rodBetter.text), rodBetter.text);

        const notYet = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), dOpaque('44GGIOOBhuOCkyDjgYbkv7rjgqTjg4PjgabjgarjgYTjgZjjgoPjgarjgYTjgYs='), av);
        assert.ok(/还没/.test(notYet.text) && !RX.aboutCum().test(notYet.text), notYet.text);

        const pastIku = sanitize.sanitizeMtCueText(
            dOpaque('6KaB5bCE5LqG'),
            dOpaque('5aSp5rqA44Gv44Ga44GE44G244KT44Go5pWP5oSf44Gr44Gq44Gj44Gh44KD44Gj44Gf44Gq44O844GZ44GQ44Gr44Kk44OD44Gh44KD44Gj44Gf44Gq44GB'),
            av,
        );
        assert.ok(new RegExp(dOpaque('5Y675LqGfOWwhOS6hg==')).test(pastIku.text) && !RX.aboutCum().test(pastIku.text), pastIku.text);

        // Truncated name stub (天満 → 天) must not blank-recover to T.aboutToCumZh
        const pastStub = sanitize.sanitizeMtCueText(
            '天',
            dOpaque('5aSp5rqA44Gv44Ga44GE44G244KT44Go5pWP5oSf44Gr44Gq44Gj44Gh44KD44Gj44Gf44Gq44O844GZ44GQ44Gr44Kk44OD44Gh44KD44Gj44Gf44Gq44GB'),
            av,
        );
        assert.ok(new RegExp(dOpaque('5Y675LqGfOWwhOS6hg==')).test(pastStub.text) && !RX.aboutCum().test(pastStub.text), pastStub.text);

        const nama = sanitize.sanitizeMtCueText(
            dOpaque('6IKJ5qOS6KKr5rS755Sf55Sf55qE6aG2552A5aW96IiS5pyN'),
            dOpaque('55Sf44Gh44KT44G95b2T44Gm44KJ44KM44Gf44KJ5rCX5oyB44Gh44GE44GE'),
            av,
        );
        assert.ok(new RegExp(dOpaque('55Sf6IKJ5qOS')).test(nama.text) && /顶/.test(nama.text) && !/活生生/.test(nama.text), nama.text);

        // Opposing: 生T.chinpoHiraJa without 当て keeps 可能更好 path if that cue appears
        const namaMaybe = sanitize.sanitizeMtCueText('可能更好', dOpaque('44Gq44G+44Gh44KT44G94oCm'), av);
        assert.ok(new RegExp(dOpaque('55Sf6IKJ5qOSfOiCieajkg==')).test(namaMaybe.text), namaMaybe.text);

        const sensei = sanitize.sanitizeMtCueText('…', 'ああっせんせいっああっ', av);
        assert.ok(/老师/.test(sensei.text), sensei.text);

        const senseiOut = sanitize.sanitizeMtCueText('…', 'ああ うう ううぅぅ ああ あああ 先生出ちゃう', av);
        assert.ok(/老师/.test(senseiOut.text) && new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(senseiOut.text), senseiOut.text);

        const lick = sanitize.sanitizeMtCueText('就算成了我也不管哦', 'なっても知らないぞ 舐めてくださいでも', av);
        assert.ok(/舔/.test(lick.text), lick.text);

        const mouth = sanitize.sanitizeMtCueText('讨', 'や やだ 口 口で 舐めちゃ', av);
        assert.ok(/舔/.test(mouth.text), mouth.text);

        const ire = sanitize.sanitizeMtCueText('嗯唔 嗯嗯', 'んむ んん 入れないか', av);
        assert.ok(/插/.test(ire.text), ire.text);

        const dashWant = sanitize.sanitizeMtCueText(
            'あ。',
            dOpaque('44Gv44GBIOOBneOCk+OBquOBq+WLleOBhOOBn+OCieOBvuOBn+WHuuOBoeOCg+OBhuOBnuWHuuOBl+OBpuassuOBl+OBhOOBruOBiz8='),
            av,
        );
        assert.ok(/射/.test(dashWant.text) && !/^あ/.test(dashWant.text.trim()), dashWant.text);

        const yameSensei = sanitize.sanitizeMtCueText('老师 这是什么 哈 啊', 'やだやだ やめて先生', av);
        assert.ok(/老师/.test(yameSensei.text) && /不要|停/.test(yameSensei.text), yameSensei.text);

        // Opposing: workplace 希望を出して / 連絡入れ must not invent 射/插
        const hope = sanitize.sanitizeMtCueText(
            '我结婚前就提出过希望去海外赴任',
            dOpaque('5L+6IOe1kOWpmuOBmeOCi+WJjea1t+Wklui1tOS7u+OBruW4jOacm+OCkuWHuuOBl+OBpuOBpuOBneOCjOimi+OBn+mDqOmVt+OBjOOBleOBnOOBsuOBq+OBo+OBpuiogOOBo+OBpuOBjeOBpg=='),
            av,
        );
        assert.ok(!/射/.test(hope.text), hope.text);

        const renraku = sanitize.sanitizeMtCueText(
            '那虽然很遗憾',
            'そしたらまあ残念だけど会社には断りの連絡入れとこかな',
            av,
        );
        assert.ok(!/插/.test(renraku.text), renraku.text);
    });

    it('batch-engine-0819noon: rod milk/janakute + manko finger vs kitchen + skip いっちゃん/突き出し', () => {
        const av = { contentProfile: 'av_soft' };

        const janakute = sanitize.sanitizeMtCueText('不是吗?', dOpaque('44Gh44KT44Gh44KT44GY44KD44Gq44GP44Gm44GIPw=='), av);
        assert.ok(RX.meatRod().test(janakute.text) && /不是/.test(janakute.text), janakute.text);

        // Opposing: T.chinpoHiraJaミルク already glosses as T.semenZh — do not prefix T.meatRodZh
        const milk = sanitize.sanitizeMtCueText(dOpaque('55yL5p2l57K+5ray56ev5LqG5b6I5aSa5ZGi'), dOpaque('44GK44Gh44KT44G944Of44Or44Kv44Gf44GP44GV44KT5rqc44G+44Gj44Gh44KD44Gj44Gf44KT44Gg44Gt'), av);
        assert.ok(new RegExp(dOpaque('57K+5ray')).test(milk.text) && !new RegExp(dOpaque('6IKJ5qOS57K+5ray')).test(milk.text), milk.text);

        const jam = sanitize.sanitizeMtCueText(
            dOpaque('5ZevIOWXr+WXr+iiq+i/meagt+WvueW+heS6hiDlsI/nqbTljbTov5jmmK8='),
            dOpaque('44KTIOOCk+OCk+OBo+OBleOCjOOBpuOCi+OBruOBq+OBvuOCk+OBk+OBoeOCk+OBoeOCkw=='),
            av,
        );
        assert.ok(RX.smallHole().test(jam.text) && RX.meatRod().test(jam.text), jam.text);

        const chikara = sanitize.sanitizeMtCueText(
            '一出轨 就会用力了啊 好像是这样呢',
            dOpaque('5rWu5rCX44GZ44KL44GoIOOBoeOCk+OBoeOCk+OBq+WKm+WFpeOCi+OBruOBguOBgiDjgZ3jgYbjgb/jgZ/jgYTjgafjgZnjga0='),
            av,
        );
        assert.ok(RX.meatRod().test(chikara.text) && /用力/.test(chikara.text), chikara.text);

        const chikara2 = sanitize.sanitizeMtCueText(
            '喏 这是训练嘛 好好好 我也有在给',
            dOpaque('44G744KJ44OI44Os44O844OL44Oz44Kw44Gq44KT44Gg44GL44KJIOOBr+OBhOOBr+OBhCDjgYLjgaHjgpPjgaHjgpPjgavjgoLlips='),
            av,
        );
        assert.ok(RX.meatRod().test(chikara2.text), chikara2.text);

        const qRod = sanitize.sanitizeMtCueText('？', dOpaque('44Gh44KT44Gh44KTPw=='), av);
        assert.ok(RX.meatRod().test(qRod.text), qRod.text);

        const belly = sanitize.sanitizeMtCueText('…', dOpaque('44GC44GCIOOBiuiFueOBqyDmsqLlsbHjga7jgYrjgaHjgpPjgb3jgZk='), av);
        assert.ok(RX.meatRod().test(belly.text) && /肚子/.test(belly.text), belly.text);

        const finger = sanitize.sanitizeMtCueText('把手指插进去试试…', dOpaque('44GK44G+44KT44GT44Gr5oyH5YWl44KM44Gm44G/44KLPw=='), av);
        assert.ok(RX.smallHole().test(finger.text) && /手指/.test(finger.text) && !RX.meatRod().test(finger.text), finger.text);

        // Opposing: manko + rod insert still maps T.meatRodZh
        const kitchen = sanitize.sanitizeMtCueText('插进去', dOpaque('44GK44G+44KT44GT44Gr44Gh44KT44G95YWl44KM44Gm'), av);
        assert.ok(RX.smallHole().test(kitchen.text) && RX.meatRod().test(kitchen.text), kitchen.text);

        const gaman = sanitize.sanitizeMtCueText('我可是很清楚的哦', dOpaque('5bCE57K+5oiR5oWi44GX44Gm44KL44KT44Gn44GX44KHPw=='), av);
        assert.ok(/射/.test(gaman.text) && /忍/.test(gaman.text), gaman.text);

        const look = sanitize.sanitizeMtCueText(dOpaque('6IKJ5qOS4oCm'), dOpaque('44GT44KT44Gq5Y+v5oSb44GE44GK44Gh44KT44G96KaL44Gm44Gf44KJ'), av);
        assert.ok(RX.meatRod().test(look.text) && /可爱|看/.test(look.text), look.text);

        const baka = sanitize.sanitizeMtCueText(dOpaque('6IKJ5qOS4oCm'), dOpaque('44GK44Gh44KT44G944OQ44Kr44Gr44Gq44Gj44Gh44KD44GG44Gt'), av);
        assert.ok(RX.meatRod().test(baka.text) && /笨蛋/.test(baka.text), baka.text);

        const big = sanitize.sanitizeMtCueText(dOpaque('6IKJ5qOS4oCm'), dOpaque('44GK44Gh44KT44G944KC5aSn44GN44GP44Gq44Gj44Gm44KL44Gt'), av);
        assert.ok(RX.meatRod().test(big.text) && /大/.test(big.text), big.text);

        const rameFeel = sanitize.sanitizeMtCueText('不要不要', 'はぁ あらめらめ気持ちいい んんぅぅー', av);
        assert.ok(/不要/.test(rameFeel.text) && /舒服/.test(rameFeel.text), rameFeel.text);

        const kissWant = sanitize.sanitizeMtCueText('那…亲亲…', 'じゃ キスも して欲しいです', av);
        assert.ok(/亲/.test(kissWant.text) && /想要/.test(kissWant.text), kissWant.text);

        const sugoi = sanitize.sanitizeMtCueText(dOpaque('5bCP56m04oCm'), dOpaque('44Gv44GBIOOBr+OBgSDjga/jgYEg44GT44KM44GMIOOBguOBmeOBlOOBhCDjgYrjgb7jgpPjgZM='), av);
        assert.ok(RX.smallHole().test(sugoi.text) && /厉害/.test(sugoi.text), sugoi.text);

        // skipJa: nickname / go-not-climax / hip thrust / sorry-not-manko
        const ichan = sanitize.sanitizeMtCueText('一郎 嗯 哈', 'いっちゃん んっ はぁ', av);
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hnzlsITkuoY=')).test(ichan.text), ichan.text);

        const igai = sanitize.sanitizeMtCueText('除了那个叫直人的以外？', 'その直人って人以外いっちゃない?', av);
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(igai.text), igai.text);

        const tsuki = sanitize.sanitizeMtCueText('稍微看一下 屁股撅起来', 'ちょっと見て お尻突き出されて', av);
        assert.ok(!/射/.test(tsuki.text), tsuki.text);

        const suman = sanitize.sanitizeMtCueText('…', dOpaque('44GC44GCIOOBmeOBvuOCk+OBk+OBhQ=='), av);
        assert.ok(!RX.smallHole().test(suman.text), suman.text);

        const ikuGaman = sanitize.sanitizeMtCueText('哈 光是这样就忍着不去', dOpaque('44Gv44GB44O8IOOBk+OCjOOBoOOBkeOCpOOCr+OBruaIkeaFouOBl+OBpg=='), av);
        assert.ok(/不去|不射|忍/.test(ikuGaman.text) && !RX.aboutCum().test(ikuGaman.text), ikuGaman.text);
    });

    it('batch-engine-0820: rod kudasai/boku/zako + touch-iku + いっちゃん strip + 腰入れ skip', () => {
        const av = { contentProfile: 'av_soft' };

        const kudasai = sanitize.sanitizeMtCueText('都写在脸上了哦', dOpaque('6aGU44Gr5pu444GE44Gm44GC44KK44G+44GZ44KIIOOBoeOCk+OBveOBj+OBoOOBleOBhOOBo+OBpiDjgYLjgYLjgaM='), av);
        assert.ok(RX.meatRod().test(kudasai.text) && /给|脸上/.test(kudasai.text), kudasai.text);

        const boku = sanitize.sanitizeMtCueText(
            '第1行 啊啊 什么时候我的 哈哈 啊啊',
            dOpaque('44OV44Kh44O844K544OIIOOBguOBguOBo+OBhOOBpOOBi+WDleOBruODgeODs+ODnSDjga/jgYHjga/jgYEg44GC44GC44GC'),
            av,
        );
        assert.ok(new RegExp(dOpaque('5oiR55qE6IKJ5qOS')).test(boku.text) && !/第1行|First/i.test(boku.text), boku.text);

        const goki = sanitize.sanitizeMtCueText('这样射出来的话', dOpaque('44Gg44GX44GN44Gj44Gm44G744KT44Gu44GE44Go44GT44KT44Gq44GU44GN44Gh44KT44G9'), av);
        assert.ok(RX.meatRod().test(goki.text), goki.text);

        const kochin = sanitize.sanitizeMtCueText('不是说不行哦了吗', dOpaque('44OA44Oh44Gj44Gm6KiA44Gj44Gf44GY44KD44Gq44GE44Gn44GZ44GL44GBIOOBguOBr+OBr+OBvuOBoOWwj+OBoeOCk+OBvQ=='), av);
        assert.ok(new RegExp(dOpaque('5bCP6IKJ5qOSfOiCieajkg==')).test(kochin.text), kochin.text);

        const zako = sanitize.sanitizeMtCueText('这根更紧的糟糕杂鱼 （嗅嗅）', dOpaque('44KC44Gj44Go57eg44G+44KK44Gu5oKq44GE44K244Kz44Gh44KT44G9IOOBmeOCk+OBmeOCkw=='), av);
        assert.ok(new RegExp(dOpaque('5p2C6bG86IKJ5qOS')).test(zako.text) && /松/.test(zako.text), zako.text);

        const okki = sanitize.sanitizeMtCueText('这么大的', dOpaque('44GT44KT44Gq44GK44Gj44GN44GP44Gq44Gj44Gf44Gh44KT44Gh44KT'), av);
        assert.ok(RX.meatRod().test(okki.text) && /大/.test(okki.text), okki.text);

        const genki = sanitize.sanitizeMtCueText('精神满满呢', dOpaque('44Gh44KT44Gh44KT5YWD5rCX44Gg44KI44Gq'), av);
        assert.ok(RX.meatRod().test(genki.text), genki.text);

        const choudai = sanitize.sanitizeMtCueText('给我 吧？', dOpaque('44GK44Gh44KT44Gh44KTIOOBoeOCh+OBhuOBoOOBhD8='), av);
        assert.ok(RX.meatRod().test(choudai.text) && /给/.test(choudai.text), choudai.text);

        const yodare = sanitize.sanitizeMtCueText(dOpaque('5oOz6K6p57K+5ray5bCE5Yiw6IKJ5qOS5LiK4oCm'), dOpaque('5raO5Z6C44KJ44GX44Gm44KL44Ge44GK44Gh44KT44G944GJ'), av);
        assert.ok(RX.meatRod().test(yodare.text) && /口水|垂/.test(yodare.text) && !new RegExp(dOpaque('57K+5ray5bCE5Yiw')).test(yodare.text), yodare.text);

        const touchIku = sanitize.sanitizeMtCueText(
            '这样摸的话感',
            '触ってるといっちゃいそそんなの ダメだよまたひどくないの',
            av,
        );
        assert.ok(/摸/.test(touchIku.text) && RX.aboutGo().test(touchIku.text), touchIku.text);

        const nipTouch = sanitize.sanitizeMtCueText(dOpaque('5Lmz5aS0'), dOpaque('44GtIOS5s+mmluinpuOBo+OBpiDjgpPjgbXjgbXjgbXjgbU='), av);
        assert.ok(/摸/.test(nipTouch.text) && RX.nipple().test(nipTouch.text), nipTouch.text);

        // Nickname いっちゃん ≠ climax invent
        const ichanDame = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), 'いっちゃん ダメに決まってんでしょう?', av);
        assert.ok(/不行/.test(ichanDame.text) && !new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(ichanDame.text), ichanDame.text);

        // Opposing: real icchau still climax
        const realIku = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), dOpaque('44GC44Gj44Kk44OD44Gh44KD44GG'), av);
        assert.ok(new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(realIku.text), realIku.text);

        // 腰入れ = hip coaching, not insert invent
        const koshi = sanitize.sanitizeMtCueText('然后 稍微挺一下腰…插进去…', 'で ちょっと腰入れて', av);
        assert.ok(/腰/.test(koshi.text) && !/插进去/.test(koshi.text), koshi.text);

        const koshiQ = sanitize.sanitizeMtCueText('要不要稍微挺一下腰？', 'ちょっと腰入れようか', av);
        assert.ok(/腰/.test(koshiQ.text) && !/插/.test(koshiQ.text), koshiQ.text);

        // Opposing: real rod insert keeps 插
        const ire = sanitize.sanitizeMtCueText('嗯', dOpaque('44GK44Gh44KT44G95YWl44KM44Gm'), av);
        assert.ok(new RegExp(dOpaque('6IKJ5qOSfOaPkg==')).test(ire.text), ire.text);

        const gloss = sanitize.sanitizeMtCueText('シ__GLOSSE', 'しかない', av);
        assert.ok(!/GLOSS|GLOS/i.test(gloss.text), gloss.text);

        const good = sanitize.sanitizeMtCueText('good 再靠过来一点', 'グッドちょっとこっち寄ろっか', av);
        assert.ok(!/\bgood\b/i.test(good.text) && /靠过来/.test(good.text), good.text);

        // skipJa: 声出され / お酒入れ / LINE
        const koe = sanitize.sanitizeMtCueText('呵呵 发出那么大的声音的话', 'ふふそんな大きな声出されてしまうと', av);
        assert.ok(!/射/.test(koe.text), koe.text);

        const sake = sanitize.sanitizeMtCueText('喝了酒啊 这样很不妙吧', 'お酒入れちゃえ まずいんだね そんなことって', av);
        assert.ok(!/插/.test(sake.text), sake.text);

        const line = sanitize.sanitizeMtCueText(
            '我不是好好地发了道歉的信息吗？',
            'ちゃんとほらごめん入れたじゃんごめんのラインも',
            av,
        );
        assert.ok(!/插/.test(line.text), line.text);

        // Second-wave soft residuals
        const jiba = sanitize.sanitizeMtCueText(
            dOpaque('6IO95LiN6IO955So5oiR55qE6IKJ5qOS6bih5be06K6p5L2g6auY5r2u5ZGiIOWXr+WXrw=='),
            dOpaque('5YOV44Gu44OB44Oz44Od44Gn44GE44Gj44Gm44KC44KC44GX44KM44Gt44GHIOOCk+OBo+OCk+OCk+OBow=='),
            av,
        );
        assert.ok(RX.meatRod().test(jiba.text) && !new RegExp(dOpaque('6bih5be0')).test(jiba.text) && !new RegExp(dOpaque('6IKJ5qOS6IKJ5qOS')).test(jiba.text), jiba.text);

        const koshiTry = sanitize.sanitizeMtCueText('稍微试试行吗？', 'ちょっと腰入れてみようか', av);
        assert.ok(/腰/.test(koshiTry.text) && /试/.test(koshiTry.text) && !/插/.test(koshiTry.text), koshiTry.text);

        const moreChoudai = sanitize.sanitizeMtCueText(dOpaque('6IKJ5qOS4oCm57uZ5oiR4oCm'), dOpaque('44GC44GB44GBIOOCguOBo+OBqOOCguOBo+OBqOOBiuOBoeOCk+OBveOBoeOCh+OBhuOBoOOBhA=='), av);
        assert.ok(new RegExp(dOpaque('5YaN5aSa57uZ5oiR6IKJ5qOS')).test(moreChoudai.text), moreChoudai.text);

        const okuChoudai = sanitize.sanitizeMtCueText(
            dOpaque('6IKJ5qOS5oqK5ruh5ruh5Zyw5o+S5Yiw5rex5aSE5p2l5ZCnIOWTiOWTiA=='),
            dOpaque('5aWl44Gr44GE44Gj44Gx44GE44GK44Gh44KT44Gh44KT44Gh44KH44GG44Gg44GEIOOBr+OBgeOBr+OBgQ=='),
            av,
        );
        assert.ok(/给/.test(okuChoudai.text) && RX.meatRod().test(okuChoudai.text) && /深处/.test(okuChoudai.text), okuChoudai.text);

        const senpai = sanitize.sanitizeMtCueText(
            dOpaque('6IKJ5qOS5a2m5aeQIOWXr+WXryDkuIDovrnooqvoiJTnnYDkuIDovrnmkanmk6bnnYA='),
            dOpaque('5YWI6LypIOOCk+OCk+OBoyDjgaHjgpPjgaHjgpPjgrTjg6rjgrTjg6rjgarjgYzjgonoiJDjgoHjgonjgozjgpPjga4='),
            av,
        );
        assert.ok(/学姐/.test(senpai.text) && RX.meatRod().test(senpai.text) && !new RegExp(dOpaque('6IKJ5qOS5a2m5aeQ')).test(senpai.text), senpai.text);

        const danna = sanitize.sanitizeMtCueText(
            dOpaque('5ZWK5Zev5ZOIIOiAgeWFrOeahCDlj5jogonmo5Llj5jnoazkuoblkaI='),
            dOpaque('44GC44KT44Gj44Gv44GBIOOBoOOCk+OBquOBoeOCk+OBoeOCkyDnoazjgY/jgarjgaPjgabjgovjgog='),
            av,
        );
        assert.ok(new RegExp(dOpaque('6ICB5YWs55qE6IKJ5qOS')).test(danna.text) && /硬/.test(danna.text), danna.text);

        const hontZako = sanitize.sanitizeMtCueText(dOpaque('5p2C6bG86IKJ5qOS'), dOpaque('44Ob44Oz44OI44K244Kz44OB44Oz44Od44Gn44GZ44KI44GtIOOBr+OBgeOBr+OBgQ=='), av);
        assert.ok(new RegExp(dOpaque('55yf55qE5piv5p2C6bG86IKJ5qOS')).test(hontZako.text), hontZako.text);

        const kataIku = sanitize.sanitizeMtCueText(
            '呵呵 连我也能感觉到你已经硬起来了 我们是一样的呢',
            'ふふ もう固くなっていっちゃう私も感じちゃう 一緒だね じゃ',
            av,
        );
        assert.ok(new RegExp(dOpaque('6KaB5Y675LqGfOimgeWwhOS6hg==')).test(kataIku.text), kataIku.text);

        const rame = sanitize.sanitizeMtCueText('不行', 'ああ らめらめ', av);
        assert.ok(/不要不要|不行不行/.test(rame.text), rame.text);

        const nipDame = sanitize.sanitizeMtCueText(
            dOpaque('5Lmz5aS04oCm5LiN5piv5ZWmIOWTiOWTiA=='),
            dOpaque('6YGV44GE44G+44GZ44KIIOOBr+OBgeOBr+OBgSDml6njgY/jgZPjgoLjgYbkubPpppbjgoIg44GCIOOBoOOCgT8='),
            av,
        );
        assert.ok(RX.nipple().test(nipDame.text) && /不行|だめ|吗/.test(nipDame.text), nipDame.text);

        const mankoMeal = sanitize.sanitizeMtCueText(
            dOpaque('5bCP56m06L+Z5piv5LuA5LmI5ZWK'),
            dOpaque('44Gq44KT44Gn44GZ44GL44GT44KMIOOBiuOBvuOCk+OBk+OBu+OCiSDjgY/jgaPpo5/kuovjgafjgZnjgogg44GT44G7'),
            av,
        );
        assert.ok(RX.smallHole().test(mankoMeal.text) && /吃/.test(mankoMeal.text), mankoMeal.text);

        // Opposing: cafe latte must not invent 舔 (T.fellaJa substring); also drop 之类的 hedge
        const latte = sanitize.sanitizeMtCueText(
            '觉得这些怎么样啊 比如拿铁咖啡之类的',
            dOpaque('5YWE44GM44GE44GE5oKq44GE44KI44GT44GT44GrIOOCq+ODleOCp+ODqeODhuOBqOOBiyDjgYrjgqvjg5Xjgqfjg6njg4Y='),
            av,
        );
        assert.ok(!new RegExp(dOpaque('6IiUfOWPo+S6pA==')).test(latte.text), latte.text);
        assert.ok(/拿铁|咖啡/.test(latte.text) && !/之类/.test(latte.text), latte.text);
    });

    it('batch-engine-0820eve: okyaku rod/insert + genki/tachi + like-iku skip + touch mitete', () => {
        const av = { contentProfile: 'av_soft' };

        const okyaku = sanitize.sanitizeMtCueText('那么 就请客人您', dOpaque('44GY44KD44GK5a6i44GV44KT44GuIOODgeODs+ODneOBjA=='), av);
        assert.ok(new RegExp(dOpaque('5a6i5Lq655qE6IKJ5qOS')).test(okyaku.text), okyaku.text);

        const okyakuIre = sanitize.sanitizeMtCueText(
            dOpaque('6YKj5LmI5bCx6K+35a6i5Lq655qE6IKJ5qOS'),
            dOpaque('44GK5a6i44GV44KT44Gu44Gh44KT44G95YWl44KM44KL44Gj44Gm44GT44Go44GtPw=='),
            av,
        );
        assert.ok(new RegExp(dOpaque('5a6i5Lq655qE6IKJ5qOS')).test(okyakuIre.text) && /插/.test(okyakuIre.text), okyakuIre.text);

        const genki = sanitize.sanitizeMtCueText('这么有精神 真是太好了', dOpaque('44Gh44KT44Gh44KT44KB44Gj44Gh44KD5YWD5rCX44Gn44KI44GL44Gj44Gf'), av);
        assert.ok(RX.meatRod().test(genki.text) && /精神/.test(genki.text), genki.text);

        const tachi = sanitize.sanitizeMtCueText(
            '必须要和哥哥相亲相爱地立起才行吗？',
            dOpaque('5YWE44GV44KT44Go5Luy6Imv44GP44Gh44KT44Gh44KT56uL44Gh44Gv44Gb44KT44GN44KD44Gn44GZ44GLPw=='),
            av,
        );
        assert.ok(RX.meatRod().test(tachi.text) && /立/.test(tachi.text), tachi.text);

        const hard = sanitize.sanitizeMtCueText(
            dOpaque('5Y+q6KaB5oqK6IKJ5qOS56uL6LW35p2l5bCx5aW95LqG5ZOm'),
            dOpaque('44KE44Gw44GE44GC44Gv44GvIOOCgeOBo+OBoeOCg+eri+OBo+OBpuOCi+OBiuOBoeOCk+OBoeOCkw=='),
            av,
        );
        assert.ok(RX.meatRod().test(hard.text) && /硬|立/.test(hard.text) && !new RegExp(dOpaque('5Y+q6KaB5oqK6IKJ5qOS56uL6LW35p2l5bCx5aW95LqG')).test(hard.text), hard.text);

        const mitete = sanitize.sanitizeMtCueText('看着我', '見てて 触ってる', av);
        assert.ok(/摸|触/.test(mitete.text), mitete.text);

        // ライク embeds イク — must not invent climax
        const like = sanitize.sanitizeMtCueText(
            '要是喜欢的话 我可是全喜欢哦',
            dOpaque('44Op44Kk44Kv44Gr44GX44Gf44KJ44GtIOS/uuOBr+OCueODquODvOOCiOWFqOODqeOCpOOCr+OBoOOCiA=='),
            av,
        );
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(like.text), like.text);

        // Opposing: real ちゃんとイク keeps climax cover
        const chanto = sanitize.sanitizeMtCueText(
            '哈 真是个会好好去的孩子呢咿 啊啊为什么',
            dOpaque('44Gv44GBIOOBoeOCg+OCk+OBqOOCpOOCr+OBo+OBpuOBhOOBhuWtkOOBquOCk+OBoOOBreOBsuOBgyDjgYLjgYHjgaDjgarjgpPjgac='),
            av,
        );
        assert.ok(/好好去|会去|去的/.test(chanto.text), chanto.text);

        // やる気出して ≠ 射
        const yaruki = sanitize.sanitizeMtCueText('干劲 快点拿出干劲来啊', dOpaque('44KE44KL5rCXIOOChOOCi+awl+WHuuOBl+OBpuOBj+OBoOOBleOBhOOCiA=='), av);
        assert.ok(!/射/.test(yaruki.text), yaruki.text);

        const mankoLick = sanitize.sanitizeMtCueText(
            dOpaque('5oqK6IKJ5qOS5o6P5Ye65p2l6IiU'),
            dOpaque('5aWl44GV44KTIOaXqeOBj+OBvuOCk+OBk+OBi+OCieWHuuOBn+OBsOOBi+OCiuOBruODgeODs+ODneiIkOOCgQ=='),
            av,
        );
        assert.ok(/舔/.test(mankoLick.text) && RX.meatRod().test(mankoLick.text) && RX.smallHole().test(mankoLick.text), mankoLick.text);

        const scrap = sanitize.sanitizeMtCueText(
            '你喜欢 喜欢我现在就来__?',
            dOpaque('44Og44Op44Kk44KvIOODqeOCpOOCr+S7iuadpeOBn+OBi+OBqj8='),
            av,
        );
        assert.ok(!/__/.test(scrap.text), scrap.text);
    });

    it('batch-engine-0820abf: face-uta ASR + manko-sei + iku-buxing + lick/irete/rod', () => {
        const av = { contentProfile: 'av_soft' };

        const face = sanitize.sanitizeMtCueText('为3位嘉宾献上吧…给我…', '歌にいっぱいちょうだい', av);
        assert.ok(/脸/.test(face.text) && /给/.test(face.text) && !/唱|嘉宾/.test(face.text), face.text);

        const faceSem = sanitize.sanitizeMtCueText(
            dOpaque('5oqK5p2C55qE57K+5ray5YWo6YO95ZSx6L+b5q2M6YeM5ZCn4oCm57uZ5oiR4oCm'),
            dOpaque('6ZuR44Gu44K244O844Oh44Oz44KS5q2M44Gr44GE44Gj44Gx44GE44Gh44KH44GG44Gg44GE'),
            av,
        );
        assert.ok(new RegExp(dOpaque('57K+5ray')).test(faceSem.text) && /脸/.test(faceSem.text) && !/唱/.test(faceSem.text), faceSem.text);

        // Opposing: real song cue must not force face remap
        const song = sanitize.sanitizeMtCueText('想听歌给我', '歌にいっぱいちょうだい この曲を歌う', av);
        assert.ok(!/脸/.test(song.text) || /歌|曲/.test(song.text), song.text);

        const mankoSei = sanitize.sanitizeMtCueText('射出来…', dOpaque('55Sf44Gu44GK44G+44KT44GT44Gr57K+5a2Q5Ye644GX44Gm44G744GX44GE'), av);
        assert.ok(RX.smallHole().test(mankoSei.text) && new RegExp(dOpaque('57K+5rayfOWwhA==')).test(mankoSei.text) && /想|希望/.test(mankoSei.text), mankoSei.text);

        const lick = sanitize.sanitizeMtCueText(
            '好舒服',
            'きもち はぁあぁ そうされま ちゅくめ舐められるのがす',
            av,
        );
        assert.ok(/舔/.test(lick.text), lick.text);

        const ire = sanitize.sanitizeMtCueText(
            '啊哈 啊 啊',
            'あは あ あ んっはぁ お腹出しまふかな入れたいな えへへ',
            av,
        );
        assert.ok(/插/.test(ire.text), ire.text);

        const rod = sanitize.sanitizeMtCueText('更更多 啊啊嗯激烈地', dOpaque('44KC44Gj44Go44KC44Gj44Go44GX44GmIOOBguOBguOCk+a/gOOBl+OBjyDjgYLjgaHjgpPjgaHjgpM='), av);
        assert.ok(RX.meatRod().test(rod.text), rod.text);

        const iku = sanitize.sanitizeMtCueText('不行了 啊啊了', dOpaque('44GC44O844Gj44Kk44KvIOOBguOBow=='), av);
        assert.ok(new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(iku.text), iku.text);

        // Opposing: nickname いっちゃん still strips false climax
        const ichan = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), 'いっちゃん ダメに決まってんでしょう?', av);
        assert.ok(/不行/.test(ichan.text) && !new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(ichan.text), ichan.text);

        const order = sanitize.sanitizeMtCueText(
            dOpaque('5bCP56m06IKJ5qOS5aW96IiS5pyN5ZWK'),
            dOpaque('5rCX5oyB44Gh44GE44GE44Gu44G+44Gq44G/44Gh44KT44Gh44KTIOOBiuOBvuOCk+OBk+awl+aMgeOBoeOBhOOBhD8='),
            av,
        );
        assert.ok(RX.meatRod().test(order.text) && RX.smallHole().test(order.text) && !new RegExp(dOpaque('5bCP56m06IKJ5qOS')).test(order.text), order.text);

        const nama = sanitize.sanitizeMtCueText(
            dOpaque('6IKJ5qOS5aW96IiS5pyNIOWXr+WXr35+5aW95Y6J5a6zIOWViuWVig=='),
            dOpaque('5rCX5oyB44Gh44GE44GEIOOCk+OCk+ODvOOBo+OBmeOBlOOBoyDjgYLjgYLjgaPjg4rjg57jga7jgYrjgaHjgpPjgb0='),
            av,
        );
        assert.ok(new RegExp(dOpaque('55Sf6IKJ5qOSfOeUn+eahOiCieajkg==')).test(nama.text), nama.text);

        const nip = sanitize.sanitizeMtCueText(
            dOpaque('5Lmz5aS04oCm6L+Z5Y+v55yf5Y2x6Zmp'),
            dOpaque('5Y2x44Gq44GE44GT44KMIOS5s+mmluWlveOBjeOBquOCk+OBmOOCg+OBrSDjgYjjgbjjgbjjgYLjgbXjgaPjgYLjgaM='),
            av,
        );
        assert.ok(RX.nipple().test(nip.text) && /喜欢/.test(nip.text), nip.text);
    });

    it('batch-engine-0820abf2: uni irete skip + rod tsuite/shabu + naka itta + name order', () => {
        const av = { contentProfile: 'av_soft' };

        // 誰でも入れる三流大学 = admission, must not invent 插
        const uni = sanitize.sanitizeMtCueText('那种谁都能上的三流大学', 'あんな 誰でも入れる三流大学だ', av);
        assert.ok(/大学/.test(uni.text) && !/插/.test(uni.text), uni.text);

        // Opposing: real rod insert keeps 插
        const ire = sanitize.sanitizeMtCueText('嗯', dOpaque('44GK44Gh44KT44G95YWl44KM44Gm'), av);
        assert.ok(new RegExp(dOpaque('6IKJ5qOSfOaPkg==')).test(ire.text), ire.text);

        const tsuite = sanitize.sanitizeMtCueText('也使劲顶着', dOpaque('44OB44Oz44Od44GL44KJ44KC44GE44Gj44Gx44GE56qB44GE44Gm'), av);
        assert.ok(RX.meatRod().test(tsuite.text) && /顶/.test(tsuite.text), tsuite.text);

        const shabu = sanitize.sanitizeMtCueText(dOpaque('5aW95ZGA77yM6K+36K6p5oiR5ZCr5L2P6IKJ5qOS'), dOpaque('5L+644Gu44Gh44KT44Gh44KT44GX44KD44KMIOOBl+OCg+OBtuOBo+OBpuOCk+OBp+OBmeOBiw=='), av);
        assert.ok(new RegExp(dOpaque('5ZCr552A5oiR55qE6IKJ5qOSfOS9oOWcqOWQqw==')).test(shabu.text) && !/请让我含住/.test(shabu.text), shabu.text);

        const naka = sanitize.sanitizeMtCueText(
            '射出来…',
            dOpaque('44Gh44KH44Gj44Go5b6F44Gj44GmIOS4reOBq+WHuuOBl+OBpuOBo+OBpuiogOOBo+OBn+OBruOBqyDjgoTjgpPjgabjgZ3jgozjga/nhKHnkIbjgafjgZnjgogg44GC44GC'),
            av,
        );
        assert.ok(new RegExp(dOpaque('6YeM6Z2ifOS4reWHug==')).test(naka.text) && /说了|明明/.test(naka.text), naka.text);

        const name = sanitize.sanitizeMtCueText(dOpaque('6IKJ5qOS5LyY57+U55qEIOWlveiIkuacjeWVig=='), dOpaque('5YSq57+U44Gu44G+44G+44Gu44Gh44KT44Gh44KT5rCX5oyB44Gh44GE44GE'), av);
        assert.ok(new RegExp(dOpaque('5LyY57+U55qE6IKJ5qOS')).test(name.text) && !new RegExp(dOpaque('6IKJ5qOS5LyY57+U')).test(name.text), name.text);

        const name2 = sanitize.sanitizeMtCueText(
            dOpaque('6IKJ5qOS5LyY57+U55qEIOecn+eahOWlveWlveWQg+WVig=='),
            dOpaque('5YSq57+U44Gu44GK44Gh44KT44Gh44KT44GZ44Gj44GU44GE576O5ZGz44GX44GL44Gj44Gf44KI'),
            av,
        );
        assert.ok(new RegExp(dOpaque('5LyY57+U55qE6IKJ5qOS')).test(name2.text), name2.text);
    });

    it('batch-engine-0821roe: rod arigatou/mamire/shiranai + iyarashii dashite + mouth irete', () => {
        const av = { contentProfile: 'av_soft' };

        const daisuki = sanitize.sanitizeMtCueText(
            '我最喜欢的就是这根了 放心吧',
            dOpaque('44GT44Gu44GK44Gh44KT44Gh44KT44GM5LiA55Wq5aSn5aW944GN44Gg44GL44KJ5a6J5b+D44GX44Gm44Gt'),
            av,
        );
        assert.ok(RX.meatRod().test(daisuki.text) && /喜欢|放心/.test(daisuki.text), daisuki.text);

        const thanks = sanitize.sanitizeMtCueText('感谢您的', dOpaque('44OB44Oz44Od44GC44KK44GM44Go44GG44GU44GW44GE44G+44GZ'), av);
        assert.ok(new RegExp(dOpaque('6LCi6LCi6IKJ5qOSfOiCieajkg==')).test(thanks.text), thanks.text);

        const mamire = sanitize.sanitizeMtCueText(
            '沾满还乐在其中的坏女人 嗯嗯啊啊',
            dOpaque('44Gh44KT44G944G+44G/44KM44Gr44Gq44Gj44Gm5qW944GX44KT44Gn44KL5oKq44GE5aWz44Gn44GZIOOCk+OCk+OBo+OBguOBguOBgeOBgeOBow=='),
            av,
        );
        assert.ok(RX.meatRod().test(mamire.text) && /沾满/.test(mamire.text), mamire.text);

        const shiranai = sanitize.sanitizeMtCueText(
            '我更想要陌生男人的',
            dOpaque('55+l44KJ44Gq44GE55S344Gu44Gh44KT44G944Gu44GM44GE44GE44Gn44GZ'),
            av,
        );
        assert.ok(new RegExp(dOpaque('6ZmM55Sf55S35Lq655qE6IKJ5qOS')).test(shiranai.text), shiranai.text);

        const kuwae = sanitize.sanitizeMtCueText(
            dOpaque('5bCx6L+Z5qC35ZCr552A6auY5r2u5ZCnIOWViuWVij8='),
            dOpaque('44Gh44KT44G95ZKl44GI44Gf44G+44G+44GE44Gp44GX44KI44Gj44GLIOOBguOBgj8='),
            av,
        );
        assert.ok(new RegExp(dOpaque('5ZCr552A6IKJ5qOS')).test(kuwae.text), kuwae.text);

        const name = sanitize.sanitizeMtCueText('川濑', dOpaque('5bed54Cs44Gh44KT44G9'), av);
        assert.ok(new RegExp(dOpaque('5bed54Cs55qE6IKJ5qOSfOW3nea/keeahOiCieajkg==')).test(name.text), name.text);

        const moan = sanitize.sanitizeMtCueText('啊啊', dOpaque('44GC44Gt44GC44Gh44KT44G9'), av);
        assert.ok(RX.meatRod().test(moan.text) && !new RegExp(dOpaque('XueahOiCieajkg==')).test(moan.text), moan.text);

        const iya = sanitize.sanitizeMtCueText('下流的话就说出来吧', dOpaque('44GE44KE44KJ44GX44GE44GL44KJ5Ye644GX44Gm'), av);
        assert.ok(/射/.test(iya.text) && !/说出来/.test(iya.text), iya.text);

        // Opposing: 声出して must not force 射
        const koe = sanitize.sanitizeMtCueText('下流的话就说出来吧', dOpaque('44GE44KE44KJ44GX44GE5aOw5Ye644GX44Gm'), av);
        assert.ok(!/射/.test(koe.text) || /说/.test(koe.text), koe.text);

        const mouth = sanitize.sanitizeMtCueText('好像有人在妨碍', '邪魔入ってるか 口も入れちゃう', av);
        assert.ok(/插|嘴/.test(mouth.text), mouth.text);

        const sensei = sanitize.sanitizeMtCueText(
            '啊哇 好急 优优君 啊不行 抱歉',
            'あわ て る ゆう ゆうくん あっだめっごめんっ待って先生っ',
            av,
        );
        assert.ok(/老师/.test(sensei.text), sensei.text);

        // Opposing: real insert keeps 插
        const ire = sanitize.sanitizeMtCueText('嗯', dOpaque('44GK44Gh44KT44G95YWl44KM44Gm'), av);
        assert.ok(new RegExp(dOpaque('6IKJ5qOSfOaPkg==')).test(ire.text), ire.text);

        const mankoKara = sanitize.sanitizeMtCueText(
            dOpaque('5LiNIOaIkeS8muS7juS9oOeahOWwj+eptOmHjOaKiuaLlOWHuuadpeeahA=='),
            dOpaque('44GE44KEIOOBiuOBvuOCk+OBk+OBi+OCieODgeODs+ODneOBq+WKm+eahOOBquOBjOOCieOChOOCi+OCk+OBoOOCiA=='),
            av,
        );
        assert.ok(RX.smallHole().test(mankoKara.text) && RX.meatRod().test(mankoKara.text) && !new RegExp(dOpaque('XuaKiuiCieajkuaOj+WHuuadpQ==')).test(mankoKara.text), mankoKara.text);
    });

    it('batch-engine-0821jukf: rod cluster + iku/irete/dashite skip + sensei/rame under', () => {
        const av = { contentProfile: 'av_soft' };

        const moushi = sanitize.sanitizeMtCueText('说是想申请案件', '事案を申し入れたいと', av);
        assert.ok(!/插/.test(moushi.text), moushi.text);

        const gaman = sanitize.sanitizeMtCueText('忍不住了', dOpaque('5oiR5oWi44Gn44GN44KT44OB44Oz44Od44GM5YuD44Gj44Gm44GN44Gf44KI'), av);
        assert.ok(RX.meatRod().test(gaman.text) && /硬|忍不住/.test(gaman.text), gaman.text);

        const dekai = sanitize.sanitizeMtCueText('好大啊 哈 嗯嗯', dOpaque('44Gh44KT44G944GM44Gn44GL44GE44GeIOOBr+OBgeOCk+OCk+OBow=='), av);
        assert.ok(RX.meatRod().test(dekai.text), dekai.text);

        // 接客いっちゃいましょう ≠ climax
        const kyaku = sanitize.sanitizeMtCueText('那今天就去接待客人吧', 'じゃあもう今日接客いっちゃいましょ', av);
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(kyaku.text) && /接待|客人/.test(kyaku.text), kyaku.text);

        // Opposing: real climax
        const realIku = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), dOpaque('44GC44Gj44Kk44OD44Gh44KD44GG'), av);
        assert.ok(new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(realIku.text), realIku.text);

        // 目を出して ≠ 射
        const me = sanitize.sanitizeMtCueText('啊啊', dOpaque('44GC44KTIOebruOCkuWHuuOBl+OBpg=='), av);
        assert.ok(!/射/.test(me.text), me.text);

        const body = sanitize.sanitizeMtCueText('可以哦', dOpaque('44GE44GE44KIIOWHuuOBl+OBpue2uum6l+OBq+OBl+OBn+i6q+S9k+OBq+OBi+OBkeOBpuOBhOOBhD8='), av);
        assert.ok(/射/.test(body.text) && /身体|身上/.test(body.text), body.text);

        const sensei = sanitize.sanitizeMtCueText(
            '不不 我才不会像他们那样做呢',
            'いやいや こいつらみたいにダサいことしないって先生 はぁ?',
            av,
        );
        assert.ok(/老师/.test(sensei.text), sensei.text);

        const yame = sanitize.sanitizeMtCueText(
            '老师…诶',
            'えどういうことって いや先生の理性が残ってるうちに やめて',
            av,
        );
        assert.ok(/不要|别|停/.test(yame.text), yame.text);

        const etchi = sanitize.sanitizeMtCueText(
            '用自慰 这也是只有我才能做的吗？',
            dOpaque('44GK44Gh44KT44Gh44KT44Gr44Gm44Gj44Gh44GZ44KL44Gu44Gj44GmIOOBk+OCjOOCguengeOBoOOBkT8='),
            av,
        );
        assert.ok(RX.meatRod().test(etchi.text) && !/自慰/.test(etchi.text), etchi.text);

        const pull = sanitize.sanitizeMtCueText(
            dOpaque('5Y+I5YOP5Yia5omN6YKj5qC3IOaKiuS5s+WktOaJr+WHuuadpSDll6/llYrllYo='),
            dOpaque('44G+44Gf44GV44Gj44GN44G/44Gf44GE44Gr5Lmz6aaW44Gh44KT44G95byV44Gj5by144Gj44GmIOOCk+OBo+OBguOBguOBo+ODvOOBow=='),
            av,
        );
        assert.ok(RX.nipple().test(pull.text) && RX.meatRod().test(pull.text), pull.text);

        const tsutae = sanitize.sanitizeMtCueText('等等，虽然我刚才说漏嘴了', '待って伝えていっちゃったけど', av);
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(tsutae.text), tsutae.text);
    });

    it('batch-engine-0821noon: rod aishi/torotoro/shiko + choudai tsuba + iku skip/nip', () => {
        const av = { contentProfile: 'av_soft' };

        const aishi = sanitize.sanitizeMtCueText('好爱这根啊', dOpaque('44GK44Gh44KT44Gh44KT5oSb44GX'), av);
        assert.ok(RX.meatRod().test(aishi.text) && /爱/.test(aishi.text), aishi.text);

        const toro = sanitize.sanitizeMtCueText(
            dOpaque('5Lmz5aS0IOS9oOeahOmDveimgeWPmOW+l+m7j+eziueziuS6huWRog=='),
            dOpaque('44Go44Gh44KT44Gh44KT44Go44KN44Go44KN44Gr44GX44Gh44KD44GG44Gt'),
            av,
        );
        assert.ok(RX.meatRod().test(toro.text) && !RX.nipple().test(toro.text), toro.text);

        const shiko = sanitize.sanitizeMtCueText(
            '随便你用那根臭自慰哦',
            'クサオチンチンシコシコしていいですよ',
            av,
        );
        assert.ok(RX.meatRod().test(shiko.text), shiko.text);

        const tsuba = sanitize.sanitizeMtCueText(
            '我这种人可没有那么多口水啊',
            '俺なんか上手くツバがないからさ 菜生ちゃんちょっとツバちょうだいえ?',
            av,
        );
        assert.ok(/给/.test(tsuba.text) && /口水/.test(tsuba.text), tsuba.text);

        // False iku skips
        const mosaic = sanitize.sanitizeMtCueText(
            '平常总是被马赛克挡住',
            dOpaque('44GE44Gk44KC44Oi44K244Kk44Kv44Gn6KaL44KM44Gf44KJ6KaL44KM44Gq44GE44KE44Gk'),
            av,
        );
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(mosaic.text), mosaic.text);

        const meIku = sanitize.sanitizeMtCueText(
            dOpaque('5ZOO5ZGAIOavleern+eci+WIsOS6hui/meS5iOajkueahOWwj+eptA=='),
            dOpaque('44GE44KEIOOBk+OBk+OCjOOBoOOBkeOBruOCquOBiuOBvuOCk+OBk+ebruOBq+OBl+OBoeOCg+OBo+OBpuOBsOOBleOBo+OBqOebruOBjOOBhOOBo+OBoeOCg+OBhuOBo+OBpuOBhOOBhuOBiw=='),
            av,
        );
        assert.ok(!new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(meIku.text) && RX.smallHole().test(meIku.text), meIku.text);

        // Opposing: nipple + ダメ + イク → T.aboutToGoZh
        const nipIku = sanitize.sanitizeMtCueText(
            dOpaque('5ZWK5ZWKIOS5s+WktOWlveiIkuacjQ=='),
            dOpaque('44GC44GCIOS5s+mmluawl+aMgeOBoeOBhOOBhCDjgpPjgpPjgaPjgYLjgYLjgaPjg4Djg6Hjg4Djg6HjgaPjgqTjgq/jgaM='),
            av,
        );
        assert.ok(new RegExp(dOpaque('6KaB5Y675LqGfOWOu+S6hg==')).test(nipIku.text) && RX.nipple().test(nipIku.text), nipIku.text);

        const more = sanitize.sanitizeMtCueText(
            dOpaque('6IKJ5qOS4oCm'),
            dOpaque('44Gv44GBIOOCguOBo+OBqOOBoeOCh+OBhuOBoOOBhCDjga/jgYHjga/jgYEg44GK44Gh44KT44G944KC44Gh44KH44Gj44Go5Zu644G+44Gj44Gm44KL44KT44GY44KD44Gq44GEPw=='),
            av,
        );
        assert.ok(/给/.test(more.text) && RX.meatRod().test(more.text), more.text);

        const lickManko = sanitize.sanitizeMtCueText(
            dOpaque('5oqK5o+S6L+b5bCP56m055qE6IiU5LqGIOWViuWViuWlveWIuua/gA=='),
            dOpaque('44GK44G+44KT44GT44Gr5YWl44Gj44Gm44Gf44GK44Gh44KT44Gh44KT6IiQ44KB44Gh44KD44Gj44GfIOOBguOBguOBo+OBmOOBquOBmOOBmeOCiw=='),
            av,
        );
        assert.ok(RX.smallHole().test(lickManko.text) && RX.meatRod().test(lickManko.text) && /舔/.test(lickManko.text), lickManko.text);

        const nipRod = sanitize.sanitizeMtCueText(
            dOpaque('5ZOOIOS5s+WktOS5n+WLg+i1t+W+l+WlveWOieWus+WRgA=='),
            dOpaque('44GI44O85Lmz6aaW44KC44GZ44Gj44GU44GE5YuD44Gj44Gm44KL44GR44GpIOS5s+mmluOBqOOBoeOCk+OBoeOCk+OBqeOBo+OBoeOBjOaEn+OBmOOBpuOCi+OBruOBi+OBquODvA=='),
            av,
        );
        assert.ok(RX.nipple().test(nipRod.text) && RX.meatRod().test(nipRod.text), nipRod.text);

        const shoot = sanitize.sanitizeMtCueText('尽情地 嗯嗯 哈', dOpaque('44Gf44GP44GV44KT5Ye644GX44GmIOOCk+OCk+OBoyDjga/jgYE='), av);
        assert.ok(/射/.test(shoot.text), shoot.text);

        // Opposing real climax
        const real = sanitize.sanitizeMtCueText(dOpaque('6KaB5bCE5LqG'), dOpaque('44GC44Gj44Kk44OD44Gh44KD44GG'), av);
        assert.ok(new RegExp(dOpaque('6KaB5bCE5LqGfOimgeWOu+S6hg==')).test(real.text), real.text);
    });

    it('batch-engine-0821pm: juzran→meatRod + sensei irete + fellason + skip 反省/パズル', () => {
        const av = { contentProfile: 'av_soft' };

        const juz = sanitize.sanitizeMtCueText(
            dOpaque('5q+V56uf5aW25a2Q6L+Z5LmI5aSnIOWxheeEtuS5n+i/meS5iOWkp+WYmw=='),
            dOpaque('44GK44Gj44Gx44GE44KC5aSn44GN44GE44GX44GK44Gh44KT44Gh44KT44KC5aSn44GN44GE44GL44KJ'),
            av,
        );
        assert.ok(RX.meatRod().test(juz.text) && !/居然/.test(juz.text), juz.text);

        const hoshi = sanitize.sanitizeMtCueText(
            '还没有打心底里渴望',
            dOpaque('44G+44Gg5b+D44Gu5bqV44GL44KJ44Gh44KT44G944KS5qyy44GX44GM44Gj44Gm44Gq44GE44GL44KJ'),
            av,
        );
        assert.ok(RX.meatRod().test(hoshi.text), hoshi.text);

        const sensei = sanitize.sanitizeMtCueText(
            dOpaque('5aW95oOz5oqK6ICB5biI55qE6IKJ5qOS'),
            dOpaque('5YWI55Sf44Gu44GK44Gh44KT44Gh44KTIOWFpeOCjOOBn+OBhA=='),
            av,
        );
        assert.ok(RX.meatRod().test(sensei.text) && /插|进/.test(sensei.text), sensei.text);

        const fella = sanitize.sanitizeMtCueText(
            '是的',
            dOpaque('44Gv44GEIOOBqCDlhajnhLbjga7jgaPjgabkuojntIQg44Gh44KH44GjIOOBquOBi+OBsuODleOCp+ODqeOCveODs+OBl+OBpuOBj+OCjOOCi+OBrj8='),
            av,
        );
        assert.ok(/舔/.test(fella.text), fella.text);

        const hansei = sanitize.sanitizeMtCueText('好好反省一下吧', dOpaque('5Y+N55yB44GX5Ye644GX44Gm44Gt'), av);
        assert.ok(!/射/.test(hansei.text), hansei.text);

        const puzzle = sanitize.sanitizeMtCueText(
            '拼图的那个',
            'パズルの入れたやつ すごいすごいパズルであの好き はい',
            av,
        );
        assert.ok(!/插/.test(puzzle.text), puzzle.text);

        const piku = sanitize.sanitizeMtCueText('居然一颤一颤的', dOpaque('44GK44Gh44KT44Gh44KT44OU44Kv44OU44Kv44GX44Gm44KL44GR44Gp'), av);
        assert.ok(RX.meatRod().test(piku.text), piku.text);

        // Opposing insert
        const ire = sanitize.sanitizeMtCueText('嗯', dOpaque('44GK44Gh44KT44G95YWl44KM44Gm'), av);
        assert.ok(RX.meatRod().test(ire.text) && /插|进/.test(ire.text), ire.text);
    });

    it('batch-engine-0821eve: rod nigitte/shaburi + iku skip itchan + rame 玲香 + manko shaburi', () => {
        const av = { contentProfile: 'av_soft' };

        const nigitte = sanitize.sanitizeMtCueText(
            '我的粉丝们都在握着哦',
            '俺のファンの子はちんちん握ってるんだよ',
            av,
        );
        assert.ok(RX.meatRod().test(nigitte.text), nigitte.text);

        const shaburi = sanitize.sanitizeMtCueText(
            '好呀，请让我含住肉棒',
            'んんっ チンポをしゃぶりながら自分のおまんこを触って',
            av,
        );
        assert.ok(RX.meatRod().test(shaburi.text) && /小穴|穴/.test(shaburi.text) && /摸|触/.test(shaburi.text), shaburi.text);

        const itchan = sanitize.sanitizeMtCueText('我最喜欢了', 'いっちゃん好き', av);
        assert.ok(!/要射了|要去了/.test(itchan.text), itchan.text);

        const ikisou = sanitize.sanitizeMtCueText(
            '这个 好舒服',
            'これ 気持ちいい あんん イッちゃいそうなのまた イッちゃいそう',
            av,
        );
        assert.ok(/要射了|要去了/.test(ikisou.text), ikisou.text);

        const rame = sanitize.sanitizeMtCueText('玲香', 'ああ らめらめ っ', av);
        assert.ok(/不行|不要|别/.test(rame.text) && !/玲香/.test(rame.text), rame.text);

        const nakama = sanitize.sanitizeMtCueText(
            '我可不会叫什么同伴来哦',
            '仲間なんか出してやんねーからな はい',
            av,
        );
        assert.ok(!/射/.test(nakama.text), nakama.text);

        const real = sanitize.sanitizeMtCueText('要射了', 'あっイッちゃう', av);
        assert.ok(/要射了|要去了/.test(real.text), real.text);

        // ASR mash ちゃイッちゃう — normal ちゃう scrap, never invent climax
        const mash = sanitize.sanitizeMtCueText('要射了', 'ちゃイッちゃう。', av);
        assert.ok(!/要射了|要去了/.test(mash.text), mash.text);
        const mashBlank = sanitize.sanitizeMtCueText('…', 'ちゃイッちゃう。', av);
        assert.ok(!/要射了|要去了/.test(mashBlank.text), mashBlank.text);
    });

    it('batch-engine-0821night: rod nioi/dekachi + skip 気負い出/開き出 + sensei penis ejac + nip hasamu', () => {
        const av = { contentProfile: 'av_soft' };

        const nioi = sanitize.sanitizeMtCueText('的味道 有的味道？', 'ちんちんの匂い ちんちんの匂いする?', av);
        assert.ok(RX.meatRod().test(nioi.text), nioi.text);

        const dekachi = sanitize.sanitizeMtCueText('你有用过大鸡吗?', 'デカチ入れたことある?', av);
        assert.ok(/插|进/.test(dekachi.text) && RX.meatRod().test(dekachi.text), dekachi.text);

        const kibai = sanitize.sanitizeMtCueText('那就鼓起干劲再来一次吧', '気負い出してみてじゃんか', av);
        assert.ok(!/射/.test(kibai.text), kibai.text);

        const hiraki = sanitize.sanitizeMtCueText('嘴巴这边', '口の方も 開き出して', av);
        assert.ok(!/射/.test(hiraki.text), hiraki.text);

        const sensei = sanitize.sanitizeMtCueText(
            '老师…慢慢地',
            'ゆっくり ああイッてる 先生の陰茎に射精ってるの',
            av,
        );
        assert.ok(RX.meatRod().test(sensei.text) && /射/.test(sensei.text), sensei.text);

        const hasamu = sanitize.sanitizeMtCueText(
            '肉棒夹着…',
            'おちんちんをいっぱいに挟んでるだけで 乳首',
            av,
        );
        assert.ok(RX.meatRod().test(hasamu.text) && /乳头|奶头/.test(hasamu.text), hasamu.text);

        const fella = sanitize.sanitizeMtCueText('两根的经验吗？', 'フェラチオしたことありますか?', av);
        assert.ok(/口|舔/.test(fella.text), fella.text);
    });

    it('batch-engine-0821late: rod pikupiku/dashichatta + skip サイクル/抜け出して + lick while + irete dame', () => {
        const av = { contentProfile: 'av_soft' };

        const piku = sanitize.sanitizeMtCueText('一颤一颤的', 'ちんちんぴくぴくしてる', av);
        assert.ok(RX.meatRod().test(piku.text), piku.text);

        const dashi = sanitize.sanitizeMtCueText('露出来了', 'おちんちん出しちゃった ちょっと', av);
        assert.ok(RX.meatRod().test(dashi.text), dashi.text);

        const cycle = sanitize.sanitizeMtCueText(
            '不能坐出租车 回过神来已经在还乡',
            'タクシー乗れない ある気づいたらかんじょ レンタレンタサイクル',
            av,
        );
        assert.ok(!/要射了|要去了/.test(cycle.text), cycle.text);

        const nuke = sanitize.sanitizeMtCueText(
            '好厉害 嗯终于忍不住插进去了 哈',
            'んっ んんっんっ んっ抜け出してきちゃいました はぁ',
            av,
        );
        assert.ok(!/射/.test(nuke.text), nuke.text);

        const lick = sanitize.sanitizeMtCueText(
            '肉棒就这么开心吗？',
            'ちんちん舐めてるときすっごい嬉しそうですね んふふ',
            av,
        );
        assert.ok(/舔/.test(lick.text) && RX.meatRod().test(lick.text), lick.text);

        const ire = sanitize.sanitizeMtCueText(
            '不要忍不住了',
            'んんっ 我慢できない はぁんんっやあやだだめい入れちゃだめっ',
            av,
        );
        assert.ok(/插|进/.test(ire.text), ire.text);

        const real = sanitize.sanitizeMtCueText('要射了', 'あっイッちゃう', av);
        assert.ok(/要射了|要去了/.test(real.text), real.text);
    });

    it('batch-engine-0824am: rod oniisan/gachigachi + skip ベロ/金/シャイク + irete hajimete + touch hora', () => {
        const av = { contentProfile: 'av_soft' };

        const onii = sanitize.sanitizeMtCueText('哥哥的', 'お兄さんのちんちん', av);
        assert.ok(RX.meatRod().test(onii.text), onii.text);

        const gachi = sanitize.sanitizeMtCueText(
            '是希望我停下来吗 都这么硬了？',
            'やめてほしいのかな でもこんなにおちんちんガチガチなのに?',
            av,
        );
        assert.ok(RX.meatRod().test(gachi.text) && /停|别|不要/.test(gachi.text), gachi.text);

        const bero = sanitize.sanitizeMtCueText(
            '把舌头伸出来 下流地舔吧',
            'ベロを出して いやらしくなめろ',
            av,
        );
        assert.ok(!/射/.test(bero.text), bero.text);

        const shake = sanitize.sanitizeMtCueText(
            '稍微摇晃一下吧 啊啊 嗯嗯 哈',
            'ちょっとシャイクしてやる あああっんんっ はぁ',
            av,
        );
        assert.ok(!/要射了|要去了/.test(shake.text), shake.text);

        const haji = sanitize.sanitizeMtCueText('这还是第一次呢 哈哈', '入れるの初めてだね はぁはぁ', av);
        assert.ok(/插|进/.test(haji.text), haji.text);

        const hora = sanitize.sanitizeMtCueText('想让你舔', 'ほら触って', av);
        assert.ok(/摸|触/.test(hora.text) && !/舔/.test(hora.text), hora.text);

        const iku = sanitize.sanitizeMtCueText('摸我', 'あらめ すぐイっちゃうそれ', av);
        assert.ok(/要射了|要去了/.test(iku.text), iku.text);
    });

    it('batch-engine-0824pm: rod insult/skip 会社 + lick sasen + manko nama + touch achi', () => {
        const av = { contentProfile: 'av_soft' };

        const kaisha = sanitize.sanitizeMtCueText(
            '居然辞掉了爸爸介绍的公司',
            'お父さんの紹介で入れた会社を辞めるってどういうことがわかっっての?',
            av,
        );
        assert.ok(!/插|进/.test(kaisha.text), kaisha.text);

        const sasen = sanitize.sanitizeMtCueText(
            '才没有',
            'こんなくっさいちんぽ舐めさせんの?',
            av,
        );
        assert.ok(/舔/.test(sasen.text) && RX.meatRod().test(sasen.text), sasen.text);

        const nama = sanitize.sanitizeMtCueText(
            '啊 快把那根 插进我的小穴里吧',
            'あ私のまんこに 生ちんぽはめて',
            av,
        );
        assert.ok(/小穴/.test(nama.text) && RX.meatRod().test(nama.text), nama.text);

        const touch = sanitize.sanitizeMtCueText('要射了', 'はぁはぁ あちぃ触って', av);
        assert.ok(/摸|触/.test(touch.text) && !/^要射了$/.test(touch.text.trim()), touch.text);

        const dash = sanitize.sanitizeMtCueText('比刚才更臭了', 'いいからとっとと出してくれー', av);
        assert.ok(/射/.test(dash.text), dash.text);
    });

    it('batch-engine-0826am: skip クイック/マッサージ iku + 一緒に入れ irete + massage touch', () => {
        const av = { contentProfile: 'av_soft' };

        const quick = sanitize.sanitizeMtCueText(
            '你知道快速按摩吗？',
            'クイックマッサージを知ってます?',
            av,
        );
        assert.ok(!/要射了|要去了/.test(quick.text), quick.text);

        const bath = sanitize.sanitizeMtCueText(
            '啊 不能一起洗吗？',
            'あ 一緒に入れない?',
            av,
        );
        assert.ok(!/插|进/.test(bath.text), bath.text);

        const massage = sanitize.sanitizeMtCueText(
            '毕竟按摩时间很长',
            'サムギョウさも長いんでやっぱある程度触ってここ悪いんだなとかわかるでそれに合わせて',
            av,
        );
        assert.ok(!/摸我|想让你舔/.test(massage.text), massage.text);

        const real = sanitize.sanitizeMtCueText('要射了', 'あっイッちゃう', av);
        assert.ok(/要射了|要去了/.test(real.text), real.text);
    });

    it('batch-engine-0826pm: oppai 出して kinship orphan + expose stub', () => {
        const av = { contentProfile: 'av_soft' };

        const oppai = sanitize.sanitizeMtCueText(
            '嗯 啊啦哥哥',
            'んっ あら兄ちゃん あらおっちゃん おっぱい出して',
            av,
        );
        assert.ok(/哥哥/.test(oppai.text), oppai.text);
        assert.ok(/奶|胸|乳/.test(oppai.text) && /露/.test(oppai.text), oppai.text);
        assert.ok(!/^嗯$/.test(oppai.text.trim()), oppai.text);
    });

    it('batch-engine-0826eve: rod under 一方/こっち + shigoi + 2SEX + yameやん', () => {
        const av = { contentProfile: 'av_soft' };

        const ippou = sanitize.sanitizeMtCueText(
            '另一边的也来了',
            'はぁ もう一方のおちんちんきちゃった',
            av,
        );
        assert.ok(RX.meatRod().test(ippou.text), ippou.text);

        const kocchi = sanitize.sanitizeMtCueText('这边的也', 'こっちのチンポも', av);
        assert.ok(RX.meatRod().test(kocchi.text), kocchi.text);

        const shigoi = sanitize.sanitizeMtCueText(
            '姐姐我正在套弄着呢',
            'ちんちんしごいてるわおねえさん',
            av,
        );
        assert.ok(RX.meatRod().test(shigoi.text), shigoi.text);

        const sex2 = sanitize.sanitizeMtCueText(
            '直勾勾地想要2SEX',
            'まっすぐ2セクスがしたいです',
            av,
        );
        assert.ok(/两次做爱/.test(sex2.text) && !/2SEX/i.test(sex2.text), sex2.text);

        const yame = sanitize.sanitizeMtCueText(
            '要射了 呀不要不要要射了',
            'いっ ちゃう やぁやめやんイっちゃあやん',
            av,
        );
        assert.ok(/要去了/.test(yame.text) && !/要射了/.test(yame.text), yame.text);

        const fella = sanitize.sanitizeMtCueText(
            '总是这么坏心眼',
            'いじわるばっかり 昨日のフェラ気持ちよかったんだ',
            av,
        );
        assert.ok(/口交|舔/.test(fella.text), fella.text);

        const soko = sanitize.sanitizeMtCueText('那', 'そ こらめ', av);
        assert.ok(/不行|不要/.test(soko.text), soko.text);
    });

    it('batch-engine-0827am: nipple-only dst + rod.kata + MMPV clean', () => {
        const av = { contentProfile: 'av_soft' };

        const suck = sanitize.sanitizeMtCueText(
            '乳头',
            'ああ乳首が おちんぽに吸われて気持ちいい',
            av,
        );
        assert.ok(RX.nipple().test(suck.text) && RX.meatRod().test(suck.text), suck.text);
        assert.ok(!/^肉棒[….]*$/.test(suck.text.trim()), suck.text);

        const rub = sanitize.sanitizeMtCueText(
            '乳头',
            'はぁはぁ 乳首とおちんぽが触れ合ってる',
            av,
        );
        assert.ok(RX.nipple().test(rub.text) && RX.meatRod().test(rub.text), rub.text);

        const kata = sanitize.sanitizeMtCueText(
            '嗯 嗯 好肉棒硬?',
            'ん ん おちんちん かた?',
            av,
        );
        assert.ok(/硬吗/.test(kata.text) && RX.meatRod().test(kata.text), kata.text);
    });

    it('batch-engine-0827achj: rod under-cover + nipple FP + iku/dashite', () => {
        const av = { contentProfile: 'av_soft' };

        const anata = sanitize.sanitizeMtCueText('这就是你的', 'これがあなたのちんぽ', av);
        assert.ok(RX.meatRod().test(anata.text), anata.text);

        const sono = sanitize.sanitizeMtCueText('那根', 'そのちんぽ', av);
        assert.ok(RX.meatRod().test(sono.text), sono.text);

        const genkai = sanitize.sanitizeMtCueText('好像快到极限了呢', 'ちんぽ限界そうじゃない', av);
        assert.ok(RX.meatRod().test(genkai.text), genkai.text);

        const muramura = sanitize.sanitizeMtCueText(
            '因为汗而性奋的，乳头…',
            '汗でムラムラのちんぽぉ',
            av,
        );
        assert.ok(RX.meatRod().test(muramura.text) && !RX.nipple().test(muramura.text), muramura.text);

        const ikitai = sanitize.sanitizeMtCueText('啊好想去啊', 'あイキたいねイキたい', av);
        assert.ok(/要去了/.test(ikitai.text) && !/要射/.test(ikitai.text), ikitai.text);

        const hayai = sanitize.sanitizeMtCueText('现在就去还太早了', 'まだイクには早すぎる', av);
        assert.ok(/还太早/.test(hayai.text) && !/就去/.test(hayai.text), hayai.text);

        const dashite = sanitize.sanitizeMtCueText(
            '我想让身体变得更敏感',
            '最高の射精がしたい',
            av,
        );
        assert.ok(/射/.test(dashite.text), dashite.text);

        const koi = sanitize.sanitizeMtCueText('这根浓郁的', '濃いじゃないチンポ じゃあ', av);
        assert.ok(RX.meatRod().test(koi.text), koi.text);

        const deko = sanitize.sanitizeMtCueText(
            '你应该明白这是什么意思吧',
            'でこのちんぽはあなたのちんぽ',
            av,
        );
        assert.ok(RX.meatRod().test(deko.text), deko.text);
    });

    it('batch-engine-0827waaa: rod possessive / 久しぶり / dashite manju', () => {
        const av = { contentProfile: 'av_soft' };

        const nani = sanitize.sanitizeMtCueText('这根', 'なーにこのちんぽ', av);
        assert.ok(RX.meatRod().test(nani.text), nani.text);

        const hisa = sanitize.sanitizeMtCueText('达令，好久没见了', 'だらーくんのちんぽひさびさ', av);
        assert.ok(RX.meatRod().test(hisa.text), hisa.text);

        const doko = sanitize.sanitizeMtCueText('等等 哪里是啊', 'ちょっとどこがちんぽ', av);
        assert.ok(RX.meatRod().test(doko.text), doko.text);

        const chuudoku = sanitize.sanitizeMtCueText('我想成为的中毒者啊', 'おちんぽ中毒なりたいの', av);
        assert.ok(RX.meatRod().test(chuudoku.text), chuudoku.text);

        const manju = sanitize.sanitizeMtCueText(
            '因为流出蜜汁而高兴了吗？',
            'ハワイタラーくんがマン汁出して喜んでんの?',
            av,
        );
        assert.ok(/射/.test(manju.text), manju.text);

        const irete = sanitize.sanitizeMtCueText('舒服吗？', 'ああたし根元まで 入れなくても気持ちいいか?', av);
        assert.ok(/插/.test(irete.text), irete.text);

        const byutte = sanitize.sanitizeMtCueText(
            '好好地把汁射出来',
            'じゃあ太郎君ちゃんとおちんぽ汁びゅってさせて',
            av,
        );
        assert.ok(RX.meatRod().test(byutte.text) && /射/.test(byutte.text), byutte.text);
    });

    it('batch-engine-0827w626: kono-iku + jiru + touch + irete threat + naka dashite', () => {
        const av = { contentProfile: 'av_soft' };

        const kono = sanitize.sanitizeMtCueText(
            '哈 龟头',
            'はいそうこのちんちんでイッちゃった はぁカリさんイッちゃった',
            av,
        );
        assert.ok(RX.meatRod().test(kono.text) && /要去了/.test(kono.text), kono.text);
        assert.ok(!/射了/.test(kono.text), kono.text);

        const jiru = sanitize.sanitizeMtCueText('的汁液 溢出来了', 'ちんちんの汁 ついちゃ', av);
        assert.ok(RX.meatRod().test(jiru.text), jiru.text);

        const touch = sanitize.sanitizeMtCueText('想让你舔…', '優しく触ってね', av);
        assert.ok(/摸/.test(touch.text) && !/舔/.test(touch.text), touch.text);

        const irete = sanitize.sanitizeMtCueText('要射了', 'あまり声出したらまた入れちゃうぞ', av);
        assert.ok(/插/.test(irete.text) && !/要射/.test(irete.text), irete.text);

        const naka = sanitize.sanitizeMtCueText(
            '那样不行哦',
            'それヤバイですって ふふっいいよ中に出して はぁはぁ',
            av,
        );
        assert.ok(/射/.test(naka.text) && /里面/.test(naka.text), naka.text);
    });

    it('batch-engine-0827tenn: ochinjin buchikomi + kueta + mango manko dashite', () => {
        const av = { contentProfile: 'av_soft' };

        const buchi = sanitize.sanitizeMtCueText(
            '插进我的小穴里吧',
            'おちんじんぶち込んでください',
            av,
        );
        assert.ok(RX.meatRod().test(buchi.text) && /插/.test(buchi.text), buchi.text);

        const kueta = sanitize.sanitizeMtCueText('因为翘起来了嘛', 'ちんちんくえたからこれ', av);
        assert.ok(RX.meatRod().test(kueta.text), kueta.text);

        const mango = sanitize.sanitizeMtCueText('请把我的芒果交出来', '私のマンゴ出してください', av);
        assert.ok(RX.smallHole().test(mango.text) && /射/.test(mango.text), mango.text);

        const food = sanitize.sanitizeMtCueText(
            '芒果变得这么谎话连篇了',
            'マンゴーがこんなに嘘きさになってる',
            av,
        );
        assert.ok(/芒果/.test(food.text), food.text);
    });

    it('batch-engine-0827abf: ochinchin hoshii/kudasai + honmono name', () => {
        const av = { contentProfile: 'av_soft' };

        const hoshii = sanitize.sanitizeMtCueText('我想要', 'おちんちん欲しいです', av);
        assert.ok(/我想要.*肉棒|肉棒.*想要/.test(hoshii.text) && !/^肉棒我/.test(hoshii.text), hoshii.text);

        const kudasai = sanitize.sanitizeMtCueText('给我', 'おちんちんください', av);
        assert.ok(RX.meatRod().test(kudasai.text) && /给/.test(kudasai.text), kudasai.text);

        const name = sanitize.sanitizeMtCueText(
            '真货就是真货 所以的名字就叫真货',
            '本物って言うんだって本物なほうにおちんちんの名前',
            av,
        );
        assert.ok(/所以.*肉棒.*名字/.test(name.text) && !/^肉棒真货/.test(name.text), name.text);
    });

    it('batch-engine-0827heyzo-bban: okki dou + suki parallel + kao surround + yabai iku + shimo dashite', () => {
        const av = { contentProfile: 'av_soft' };

        const okki = sanitize.sanitizeMtCueText('大怎么样？', '大きいおちんぱどう?', av);
        assert.ok(RX.meatRod().test(okki.text) && /怎么样/.test(okki.text), okki.text);

        const suki = sanitize.sanitizeMtCueText('累也好喜欢也好都好喜欢', 'お疲れも好きおちんちんも好き', av);
        assert.ok(RX.meatRod().test(suki.text) && /喜欢/.test(suki.text), suki.text);

        const kao = sanitize.sanitizeMtCueText('被新的颜色包围着。', '新しい顔おちんちんに囲まれて', av);
        assert.ok(RX.meatRod().test(kao.text) && /包围/.test(kao.text) && !/颜色/.test(kao.text), kao.text);

        const yabai = sanitize.sanitizeMtCueText('糟糕了呢', 'やばいっちゃうね', av);
        assert.ok(RX.aboutGo().test(yabai.text), yabai.text);

        const shimo = sanitize.sanitizeMtCueText('下面也出来吧', '下も出して', av);
        assert.ok(/射/.test(shimo.text) && /下面/.test(shimo.text), shimo.text);

        const te = sanitize.sanitizeMtCueText('手伸出去了', '手が出して', av);
        assert.ok(/手/.test(te.text) && !/射/.test(te.text), te.text);
    });

    it('batch-engine-0828adn: iku polarity + rod/lick/touch/rame/choudai/irete under-cover', () => {
        const av = { contentProfile: 'av_soft' };

        const ikisou = sanitize.sanitizeMtCueText('不行啊', '気をつけてイキそううなんですけど…', av);
        assert.ok(RX.aboutGo().test(ikisou.text) && !RX.aboutCum().test(ikisou.text), ikisou.text);

        const yabai = sanitize.sanitizeMtCueText('不行啊', 'あやばイキそう…はぁ', av);
        assert.ok(RX.aboutGo().test(yabai.text) && !RX.aboutCum().test(yabai.text), yabai.text);

        const ikuiku = sanitize.sanitizeMtCueText('不行啊…不行啊…哈…', 'だめ…あイクイク…', av);
        assert.ok(RX.aboutGo().test(ikuiku.text) && !RX.aboutCum().test(ikuiku.text), ikuiku.text);

        const muri = sanitize.sanitizeMtCueText('不行啊', 'むりむり…イクイク…', av);
        assert.ok(RX.aboutGo().test(muri.text) && !RX.aboutCum().test(muri.text), muri.text);

        const tasete = sanitize.sanitizeMtCueText('该不会又涨涨的了吧？', 'お前をちんちんとさせてくれるから…', av);
        assert.ok(RX.meatRod().test(tasete.text) && /涨/.test(tasete.text), tasete.text);

        const ochinko = sanitize.sanitizeMtCueText('前辈', 'おちんことしたいんだけど…', av);
        assert.ok(RX.meatRod().test(ochinko.text), ochinko.text);

        const kata = sanitize.sanitizeMtCueText('自己动腰可不行啊', 'おちんちん、すっかり硬い…', av);
        assert.ok(RX.meatRod().test(kata.text) && /硬/.test(kata.text), kata.text);

        const nigeru = sanitize.sanitizeMtCueText('那样我也会', 'うん、うんおちんちんからが…逃げちゃう', av);
        assert.ok(RX.meatRod().test(nigeru.text) && /逃/.test(nigeru.text), nigeru.text);

        const lickJouzu = sanitize.sanitizeMtCueText('再来点吧 哈 哈', 'うん舐めるのすっごい上手で…', av);
        assert.ok(/舔/.test(lickJouzu.text), lickJouzu.text);

        const fella = sanitize.sanitizeMtCueText('根本做不到啦', 'だって、先輩のフェラ…', av);
        assert.ok(/口交|舔/.test(fella.text), fella.text);

        const touchJyan = sanitize.sanitizeMtCueText('你喜欢我的 对吧', 'らきのも少し触ってたじゃん…いや', av);
        assert.ok(/摸/.test(touchJyan.text), touchJyan.text);

        const rameKimochi = sanitize.sanitizeMtCueText('嗯 她舔得好厉害啊', 'らめらめ…はぁ気持ちいい…', av);
        assert.ok(/不行/.test(rameKimochi.text) && /舒服/.test(rameKimochi.text), rameKimochi.text);

        const itchau = sanitize.sanitizeMtCueText('咦？', 'いっちゃうよ…', av);
        assert.ok(RX.aboutGo().test(itchau.text), itchau.text);

        const ikisouNa = sanitize.sanitizeMtCueText('要射了', 'おまけ…はぁはぁ…イキそうなのも…', av);
        assert.ok(RX.aboutGo().test(ikisouNa.text) && !RX.aboutCum().test(ikisouNa.text), ikisouNa.text);

        const ikisouQ = sanitize.sanitizeMtCueText('要射了', '咲さん、イキそう?', av);
        assert.ok(RX.aboutGo().test(ikisouQ.text) && !RX.aboutCum().test(ikisouQ.text), ikisouQ.text);

        const chinSou = sanitize.sanitizeMtCueText('就这样', 'おちんちんそう?', av);
        assert.ok(RX.meatRod().test(chinSou.text), chinSou.text);

        const nihon = sanitize.sanitizeMtCueText('啊 进去了', 'おちんちん二本から入っちゃおう?', av);
        assert.ok(RX.meatRod().test(nihon.text) && /进|两根/.test(nihon.text), nihon.text);
    });

    it('batch-engine-0828ipzz: itchau buxing + mada q + lick tip + manko ashi + nemui strip', () => {
        const av = { contentProfile: 'av_soft' };

        const itchau = sanitize.sanitizeMtCueText('不行', 'ああ い いっちゃう', av);
        assert.ok(RX.aboutGo().test(itchau.text), itchau.text);

        const mada = sanitize.sanitizeMtCueText('嗯，稍微～没有啦，还没射吗？', 'うん ちょっと そんなことないえ まだイッちゃうの?', av);
        assert.ok(/还没去/.test(mada.text) && !/还没射/.test(mada.text), mada.text);

        const polite = sanitize.sanitizeMtCueText('不行', 'いっちゃいいっちゃいます', av);
        assert.ok(RX.aboutGo().test(polite.text), polite.text);

        const tipLick = sanitize.sanitizeMtCueText('只能前端', 'なんだその先っぽだけしか舐めねぇの ん?', av);
        assert.ok(/舔/.test(tipLick.text) && /前端/.test(tipLick.text), tipLick.text);

        const makutte = sanitize.sanitizeMtCueText('是的…用这根肉棒要射了', 'んにゃ 何言ってんのさっきこのおちんぽでイキまくって んにゃ ん', av);
        assert.ok(RX.aboutGo().test(makutte.text) && RX.meatRod().test(makutte.text), makutte.text);

        const nemui = sanitize.sanitizeMtCueText('射了', 'はぁ はぁ 眠いっちゃったの?', av);
        assert.ok(/困/.test(nemui.text) && !/射了/.test(nemui.text), nemui.text);

        const ashi = sanitize.sanitizeMtCueText('射了', '待って 足でまんこいじられていくなんてな足でイっちゃった', av);
        assert.ok(new RegExp(esc(T.wentZh)).test(ashi.text) && !/射了/.test(ashi.text), ashi.text);
    });

    it('batch-engine-0828ipzz938: xiyin halluc + kiss itta + sensei doko + rod eraberu + hoken skip', () => {
        const av = { contentProfile: 'av_soft' };

        const xiyin = sanitize.sanitizeMtCueText('看了希音', 'いっちゃうこれ いっちゃう?', av);
        assert.ok(RX.aboutGo().test(xiyin.text) && !/希音/.test(xiyin.text), xiyin.text);

        const rodFeel = sanitize.sanitizeMtCueText(
            '肉棒看了希音',
            'あ あっイっちゃうイっちゃう ダメじゃんちんぽ気持ちいい',
            av,
        );
        assert.ok(
            RX.meatRod().test(rodFeel.text) && /舒服/.test(rodFeel.text) && RX.aboutGo().test(rodFeel.text) && !/希音/.test(rodFeel.text),
            rodFeel.text,
        );

        const kimochi = sanitize.sanitizeMtCueText('看了希音', 'あ気持ちいいっちゃ', av);
        assert.ok(/舒服/.test(kimochi.text) && RX.aboutGo().test(kimochi.text), kimochi.text);

        const kiss = sanitize.sanitizeMtCueText('要射了', 'キスイッた?', av);
        assert.ok(/亲/.test(kiss.text) && !RX.aboutCum().test(kiss.text), kiss.text);

        const sensei = sanitize.sanitizeMtCueText('要射了', 'いつもの強気な先生どこいったんだろうなー', av);
        assert.ok(/老师/.test(sensei.text) && !RX.aboutCum().test(sensei.text) && !RX.aboutGo().test(sensei.text), sensei.text);

        const senseiXiyin = sanitize.sanitizeMtCueText('老师 看了希音', 'いつもの強気な先生どこいったんだろうなー', av);
        assert.ok(/老师/.test(senseiXiyin.text) && !/希音/.test(senseiXiyin.text) && !RX.aboutCum().test(senseiXiyin.text), senseiXiyin.text);

        const mikeXiyin = sanitize.sanitizeMtCueText('看了希音', 'スマホのマイク機能かな?', av);
        assert.ok(/麦克|手机/.test(mikeXiyin.text) && !/希音/.test(mikeXiyin.text) && !RX.aboutCum().test(mikeXiyin.text), mikeXiyin.text);

        const eraberu = sanitize.sanitizeMtCueText('不行', 'おちんぽ選べるじゃん', av);
        assert.ok(RX.meatRod().test(eraberu.text) && /选/.test(eraberu.text), eraberu.text);

        const hoken = sanitize.sanitizeMtCueText('你看 保险 什么都没交', 'ほら 保険って で 何も出してないじゃない', av);
        assert.ok(/保险|交/.test(hoken.text) && !/射/.test(hoken.text), hoken.text);

        const kissPartial = sanitize.sanitizeMtCueText('…亲亲……要射了', 'キスイッた?', av);
        assert.ok(/亲/.test(kissPartial.text) && !RX.aboutCum().test(kissPartial.text), kissPartial.text);

        const mike = sanitize.sanitizeMtCueText('要射了', 'スマホのマイク機能かな?', av);
        assert.ok(/麦克|手机/.test(mike.text) && !RX.aboutCum().test(mike.text), mike.text);
    });

    it('batch-engine-0828adn802: short name+sensei blank recover', () => {
        const av = { contentProfile: 'av_soft' };

        const waka = sanitize.sanitizeMtCueText('…', '若先生は', av);
        assert.ok(/老师/.test(waka.text) && waka.flags.includes('blank_adult_recover'), waka.text);

        const bare = sanitize.sanitizeMtCueText('…', '先生は', av);
        assert.ok(/老师/.test(bare.text), bare.text);

        const moan = sanitize.sanitizeMtCueText('啊', '若先生', av);
        assert.ok(/老师/.test(moan.text), moan.text);
    });

    it('batch-engine-0828adn802: lick/deru/nakadashi/iku/body under stubs', () => {
        const av = { contentProfile: 'av_soft' };

        const acchi = sanitize.sanitizeMtCueText('舔', 'あんなところ舐められたら', av);
        assert.ok(/舔/.test(acchi.text) && /兴奋|舒服/.test(acchi.text) && acchi.text.length > 2, acchi.text);

        const mouth = sanitize.sanitizeMtCueText('舔', '口も舐めてください', av);
        assert.ok(/舔/.test(mouth.text) && /嘴|请/.test(mouth.text), mouth.text);

        const deru = sanitize.sanitizeMtCueText('不行', 'はぁはぁああだめぇ 出る出る あっ', av);
        assert.ok(RX.aboutCum().test(deru.text), deru.text);

        const desou = sanitize.sanitizeMtCueText('不行', 'はぁはぁ ダメだ あっ出そうだ はぁ', av);
        assert.ok(RX.aboutCum().test(desou.text), desou.text);

        const itchau = sanitize.sanitizeMtCueText('要射了', 'イッちゃう また イッちゃう', av);
        assert.ok(RX.aboutGo().test(itchau.text) && !RX.aboutCum().test(itchau.text), itchau.text);

        const naka = sanitize.sanitizeMtCueText('射出来…', 'そのまま なかなに出してください あっ', av);
        assert.ok(/里面|里头/.test(naka.text), naka.text);

        const lickFeel = sanitize.sanitizeMtCueText('想让你舔', 'そんなとこまで舐めてく 気持ちいい', av);
        assert.ok(/舒服/.test(lickFeel.text) && !/想让你舔/.test(lickFeel.text), lickFeel.text);

        const oppai = sanitize.sanitizeMtCueText('好厉害', 'すごいおっぱいだ なんだこれ', av);
        assert.ok(/奶|胸/.test(oppai.text), oppai.text);

        const oshiri = sanitize.sanitizeMtCueText('嗯嗯', 'お尻突き出してくる', av);
        assert.ok(/屁股/.test(oshiri.text), oshiri.text);

        const feel = sanitize.sanitizeMtCueText('嗯嗯', 'はぁ 感じてるじゃないですか', av);
        assert.ok(/感觉/.test(feel.text), feel.text);

        const more = sanitize.sanitizeMtCueText('拜托了', 'ああっもっとなんかきてっ はぁはぁお願いっ あああっ あれどこ もっと', av);
        assert.ok(/再来|拜托/.test(more.text) && more.text.length > 3, more.text);

        const first = sanitize.sanitizeMtCueText('好开心', '初めてです うん 嬉しい', av);
        assert.ok(/第一次/.test(first.text) && /开心/.test(first.text), first.text);

        // opposing: real hip-thrust ZH must not invent climax
        const tsuki = sanitize.sanitizeMtCueText('稍微看一下 屁股撅起来', 'ちょっと見て お尻突き出されて', av);
        assert.ok(!/射/.test(tsuki.text) && /屁股/.test(tsuki.text), tsuki.text);
    });

    it('batch-engine-0828idle: bare やめ+イッちゃう soft_go + yoro 拜托了 + ochinpo under', () => {
        const av = { contentProfile: 'av_soft' };

        // Bare やめ + イッちゃう → female soft_go (not male 射); append 不要
        const yame = sanitize.sanitizeMtCueText('哈 又要射了', 'はぁ もっとイッちゃうの やめ', av);
        assert.ok(RX.aboutGo().test(yame.text) && !RX.aboutCum().test(yame.text), yame.text);
        assert.ok(/不要|停下/.test(yame.text), yame.text);

        // よろしくお願いします under-stub 拜托了 → 请多指教 (not plain お願い→拜托了)
        const yoro = sanitize.sanitizeMtCueText('拜托了', 'よろしくお願いします', av);
        assert.ok(/请多指教/.test(yoro.text) && !/拜托了/.test(yoro.text), yoro.text);

        // Keep bare お願い → 拜托了 (opposing intent)
        const onegai = sanitize.sanitizeMtCueText('嗯', 'お願い', av);
        assert.ok(/拜托/.test(onegai.text), onegai.text);

        // ochinpo under: smell / 足りない / あふっ私に — not bare 肉棒…
        const smell = sanitize.sanitizeMtCueText('这么臭的？', 'こんなクッサームのおちんぽを?', av);
        assert.ok(/臭/.test(smell.text) && RX.meatRod().test(smell.text), smell.text);
        assert.ok(!/^肉棒[…。．.]*$/.test(smell.text.trim()), smell.text);

        const tarinai = sanitize.sanitizeMtCueText('你的还没满足呢', 'まだ足りないのおちんぽ', av);
        assert.ok(RX.meatRod().test(tarinai.text) && /满足|不够/.test(tarinai.text), tarinai.text);

        const afu = sanitize.sanitizeMtCueText('哈哈 好陶醉', 'はぁはぁ あふっおちんぽ私に', av);
        assert.ok(RX.meatRod().test(afu.text) && /给/.test(afu.text), afu.text);
        assert.ok(!/^肉棒[…。．.]*$/.test(afu.text.trim()), afu.text);
    });

    it('batch-engine-0828adn8034: rod kaeshite/suki/shikatanai + dashite cho/nani + irete police skip + nip contrast', () => {
        const av = { contentProfile: 'av_soft' };

        const kaesu = sanitize.sanitizeMtCueText('请把还给我 哈', 'おちんちん返してくださ はぁ', av);
        assert.ok(RX.meatRod().test(kaesu.text) && /还给/.test(kaesu.text), kaesu.text);

        const suki = sanitize.sanitizeMtCueText('虽说嘴上怎么说 其实还是喜欢的吧', 'なんだかんだ言ってちんぽ好きだよな', av);
        assert.ok(RX.meatRod().test(suki.text) && /喜欢/.test(suki.text), suki.text);

        const shikata = sanitize.sanitizeMtCueText('没办法啊', 'はぁはぁ おちんちん仕方ないの', av);
        assert.ok(RX.meatRod().test(shikata.text) && /没办法/.test(shikata.text), shikata.text);

        const cho = sanitize.sanitizeMtCueText('请让它出来吧', 'はぁ 出してちょ やめ', av);
        assert.ok(/射/.test(cho.text) && !/出点什么/.test(cho.text), cho.text);

        const nani = sanitize.sanitizeMtCueText('不知为何 请让我出点什么来 啊', 'そのまま なんか なに出してください あっ', av);
        assert.ok(/射/.test(nani.text) && !/出点什么/.test(nani.text), nani.text);

        // opposing: なかなに出して (ASR 中に) must keep inside, not nani-dashite remap
        const naka = sanitize.sanitizeMtCueText('射出来…', 'そのまま なかなに出してください あっ', av);
        assert.ok(/里面|里头/.test(naka.text), naka.text);

        const police = sanitize.sanitizeMtCueText(
            '警察正在结合事故和案件的情况搜集周边信息',
            '警察は事故と事件の話でシェアに入れて付近の情報を捜っておりますがいまだに',
            av,
        );
        assert.ok(/警察|信息/.test(police.text) && !/插/.test(police.text), police.text);

        const nip = sanitize.sanitizeMtCueText('给我舔舔和乳头…', '舐めてじゃなく乳首舐めてくださいだろ んんっやぁ', av);
        assert.ok(/乳头/.test(nip.text) && /不是|要舔/.test(nip.text) && !/和乳头/.test(nip.text), nip.text);
    });

    it('batch-engine-0828adn800: dashite soto/watashi/bare + rod shojiki/desuyone + seec ASR', () => {
        const av = { contentProfile: 'av_soft' };

        const bare = sanitize.sanitizeMtCueText('给我吧', '出して', av);
        assert.ok(/射/.test(bare.text) && /给/.test(bare.text), bare.text);

        const soto = sanitize.sanitizeMtCueText('我到外面去吧', '外に出して', av);
        assert.ok(/射/.test(soto.text) && /外面/.test(soto.text) && !/到外面去/.test(soto.text), soto.text);

        const watashi = sanitize.sanitizeMtCueText('不是让我把东西拿出去吗？', '私に出していって言ってるじゃない', av);
        assert.ok(/射/.test(watashi.text) && /给/.test(watashi.text) && !/拿出去/.test(watashi.text), watashi.text);

        const shojiki = sanitize.sanitizeMtCueText('可真诚实啊 哈哈', 'ちんちんは正直だね はは', av);
        assert.ok(RX.meatRod().test(shojiki.text) && /诚实/.test(shojiki.text), shojiki.text);

        const desu = sanitize.sanitizeMtCueText('这就是对吧，和米莉娜', 'おちんんですよねこれ んんっち○ひぃ っ', av);
        assert.ok(RX.meatRod().test(desu.text) && /对吧/.test(desu.text), desu.text);

        const seec = sanitize.sanitizeMtCueText('哈…，如果想用SEEC处理的话', 'はぁ せーえく処理したいなら', av);
        assert.ok(/色色|做爱|sex/i.test(seec.text) && !/SEEC/i.test(seec.text), seec.text);
    });

    it('batch-engine-0829ipzz: touch doko + rod nacchau/dono/saikou/ano + lick namero + iku sankai/naka', () => {
        const av = { contentProfile: 'av_soft' };

        const doko = sanitize.sanitizeMtCueText('你到底在干什么啊？', 'ちょっと ど どこ触ってる?', av);
        assert.ok(/摸/.test(doko.text) && /哪里/.test(doko.text), doko.text);

        const nacchau = sanitize.sanitizeMtCueText('哎呀 马上就要射了 啊啊', 'あらすぐなっちゃうのチンポが ああああ', av);
        assert.ok(RX.meatRod().test(nacchau.text) && /硬/.test(nacchau.text) && !/射/.test(nacchau.text), nacchau.text);

        const dono = sanitize.sanitizeMtCueText('能变成哪个男孩的呢？ 嗯嗯', 'どのちんぽの子になれるんだうんうんうん', av);
        assert.ok(RX.meatRod().test(dono.text) && /孩子/.test(dono.text) && !/男孩/.test(dono.text), dono.text);

        const saikou = sanitize.sanitizeMtCueText('真好 哥哥 是撒精吧', 'おちんちん最高 お兄ちゃんささみか', av);
        assert.ok(RX.meatRod().test(saikou.text) && /最棒|最高/.test(saikou.text) && /射精/.test(saikou.text) && !/撒精/.test(saikou.text), saikou.text);

        const sankai = sanitize.sanitizeMtCueText('没关系的', '三回いっちゃう?', av);
        assert.ok(/三次/.test(sankai.text) && /要去|要射/.test(sankai.text), sankai.text);

        const bibin = sanitize.sanitizeMtCueText('却这么紧张', 'にゃ触ってないのにびびんだし あつ', av);
        assert.ok(/摸/.test(bibin.text) && /硬/.test(bibin.text), bibin.text);

        const niisan = sanitize.sanitizeMtCueText('哥哥的在里面', '兄さんのおちんちんが入ってる', av);
        assert.ok(RX.meatRod().test(niisan.text) && /里面/.test(niisan.text), niisan.text);

        const naka = sanitize.sanitizeMtCueText('那个也用掉了吗？', '中にいっちゃったのね', av);
        assert.ok(/里面/.test(naka.text) && (/射|去/.test(naka.text)), naka.text);

        const ano = sanitize.sanitizeMtCueText('那个', 'あのチンポ', av);
        assert.ok(RX.meatRod().test(ano.text), ano.text);

        const kao = sanitize.sanitizeMtCueText('啊啊 简直受不了了', '顔から全部舐めろ', av);
        assert.ok(/舔/.test(kao.text), kao.text);

        const heta = sanitize.sanitizeMtCueText('啊 再来一次 从嘴巴里这样', 'あっへたも舐めろ', av);
        assert.ok(/舔/.test(heta.text), heta.text);

        const tsugi = sanitize.sanitizeMtCueText('别插进小穴里', '次は舐めろ', av);
        assert.ok(/舔/.test(tsugi.text) && !/别插/.test(tsugi.text), tsugi.text);

        const kareshi = sanitize.sanitizeMtCueText(
            '要是她能说男朋友的比我的好舒服',
            '彼氏のチンポにこっちのチンポ気持ちいいって言ってくれたらさ中出さないといけりゅう',
            av,
        );
        assert.ok(RX.meatRod().test(kareshi.text) && /男朋友/.test(kareshi.text), kareshi.text);

        const te = sanitize.sanitizeMtCueText('这边不是还有空位吗？', '手も使って触ってくんないの?', av);
        assert.ok(/摸|手/.test(te.text), te.text);

        const ippai = sanitize.sanitizeMtCueText('你是想感受那种感觉吗？', 'いっぱい舐めて 気持ちよくして', av);
        assert.ok(/舔/.test(ippai.text) && /舒服/.test(ippai.text), ippai.text);

        const mankoLick = sanitize.sanitizeMtCueText('好色', 'おまんこ舐めろ', av);
        assert.ok(/舔/.test(mankoLick.text) && /小穴/.test(mankoLick.text), mankoLick.text);

        const mite = sanitize.sanitizeMtCueText('喂 果然还是试试看吧？…插进去…', 'ね さすが舐めてみて?', av);
        assert.ok(/舔/.test(mite.text) && !/插进/.test(mite.text), mite.text);

        const young = sanitize.sanitizeMtCueText('啊啊啊啊，年轻人好厉害啊！', 'ああぁぁっズボズボっヤングイッテぇぇっ', av);
        assert.ok(/年轻/.test(young.text) && /要去|要射/.test(young.text), young.text);
    });

    it('batch-engine-0829ipzz957: rod kuwaeru/sensei/hoshii + iku ikitaku/itchaimasu/ikimashita + irete ippai', () => {
        const av = { contentProfile: 'av_soft' };

        const kuwae = sanitize.sanitizeMtCueText('请尽量含到深处哦', 'これでもちんぽちゃんと咥えるんだろ?', av);
        assert.ok(RX.meatRod().test(kuwae.text) && /含/.test(kuwae.text), kuwae.text);

        const ikitaku = sanitize.sanitizeMtCueText('啊 试试看到底是什么味道吧', 'ああ イキたくなった', av);
        assert.ok(/想去/.test(ikitaku.text) && !/味道/.test(ikitaku.text), ikitaku.text);

        const senseiRod = sanitize.sanitizeMtCueText('不过这样可以吗？…老师', 'センセイが センセイのチンポ', av);
        assert.ok(RX.meatRod().test(senseiRod.text) && /老师/.test(senseiRod.text), senseiRod.text);
        assert.ok(!/老师…老师/.test(senseiRod.text), senseiRod.text);

        const itchaimasu = sanitize.sanitizeMtCueText('啊 咬紧啊 嗯嗯', 'たま たま いっちゃいます', av);
        assert.ok(/要去|要射/.test(itchaimasu.text), itchaimasu.text);

        const ikimashita = sanitize.sanitizeMtCueText('舒服吗？', 'はぁぁ あぁすっかりイキましたかぁ', av);
        assert.ok(/已经去了吗|已经射了吗/.test(ikimashita.text), ikimashita.text);

        const hoshii = sanitize.sanitizeMtCueText('给老师 奖励吗？ 要喝嘘嘘吗？', 'あ もっとチンポ欲しいか?', av);
        assert.ok(RX.meatRod().test(hoshii.text) && /想要|还想/.test(hoshii.text) && !/嘘嘘/.test(hoshii.text), hoshii.text);

        const ippai = sanitize.sanitizeMtCueText(
            '肉棒啊…好舒服…老师…',
            'なんて言って先生のおちんぽいっぱい挿れてほしいです',
            av,
        );
        assert.ok(RX.meatRod().test(ippai.text) && /插/.test(ippai.text) && /老师/.test(ippai.text), ippai.text);

        // palm-into-mouth discourse — do not invent sexual 插
        const palm = sanitize.sanitizeMtCueText('请看我的奶子', 'ん手のひらで口の中に入れたか? あっ', av);
        assert.ok(/奶|看/.test(palm.text) && !/插/.test(palm.text), palm.text);
    });

    it('batch-engine-0829ipzz957-open: meal/corridor/hospital invent strip', () => {
        const av = { contentProfile: 'av_soft' };

        const meal = sanitize.sanitizeMtCueText('啊…好舒服…老师…', 'みなさん ごはんの時間ですよー', av);
        assert.ok(!/好舒服/.test(meal.text) && !/老师/.test(meal.text), meal.text);

        const corridor = sanitize.sanitizeMtCueText(
            '那边啊，嘻嗯，啊，因为要好好把插进去了。',
            '廊下になるので',
            av,
        );
        assert.ok(!/插/.test(corridor.text), corridor.text);

        const fever = sanitize.sanitizeMtCueText(
            '淫猥的，他发烧差不多38度左右。',
            'せま 熱が38度ぐらいな',
            av,
        );
        assert.ok(/38|烧|热/.test(fever.text) && !/淫猥|淫荡/.test(fever.text), fever.text);

        const ok = sanitize.sanitizeMtCueText('好舒服', '大丈夫ですよ', av);
        assert.ok(!/^好舒服/.test(ok.text.trim()), ok.text);

        const please = sanitize.sanitizeMtCueText('好舒服', 'あ お願いします', av);
        assert.ok(/拜托/.test(please.text) && !/好舒服/.test(please.text), please.text);

        // keep real feel / rod+sensei glosses
        const feel = sanitize.sanitizeMtCueText('好舒服', 'ああ気持ちいい', av);
        assert.strictEqual(feel.text, '好舒服');

        const senseiRod = sanitize.sanitizeMtCueText(
            '肉棒啊…好舒服…老师…想多插进来',
            'なんて言って先生のおちんぽいっぱい挿れてほしいです',
            av,
        );
        assert.ok(RX.meatRod().test(senseiRod.text) && /好舒服/.test(senseiRod.text) && /老师/.test(senseiRod.text), senseiRod.text);

        // Newer invent shapes after soft-AV re-MT (小穴 / 含住 / 要射了 / stolen lines)
        const pussy = sanitize.sanitizeMtCueText(
            '啊啊，到底怎么回事啊？啊，把你的小穴交给我吧。',
            'せま 熱が38度ぐらいな',
            av,
        );
        assert.ok(!/小穴/.test(pussy.text), pussy.text);

        const lick = sanitize.sanitizeMtCueText(
            '快点快点，好好地舔啊，来试试触摸看看吧。',
            '2つ以内に なんか症状ってありますか? 咳がわかりました',
            av,
        );
        assert.ok(!/舔/.test(lick.text), lick.text);

        const shoot = sanitize.sanitizeMtCueText(
            '哈…哈…，要射了，真的要射了，啊啊啊要射了',
            'この廊下まっすぐ行っていただくと案内ございますはい そちらでお願いします',
            av,
        );
        assert.ok(!/射/.test(shoot.text), shoot.text);

        const hello = sanitize.sanitizeMtCueText('听不到你的回答啊？', 'こんにちは', av);
        assert.ok(/你好/.test(hello.text), hello.text);

        const mealTurn = sanitize.sanitizeMtCueText('原来如此，那就转过身去。', '先にご飯食べましょうか?', av);
        assert.ok(!/转身|转过/.test(mealTurn.text), mealTurn.text);
        assert.ok(/吃饭|开饭|饭/.test(mealTurn.text), mealTurn.text);

        // Semantic invent (not only adult) on hospital/meal openings
        const feverNoise = sanitize.sanitizeMtCueText('嘎嘎啊啊！啊', 'せま 熱が38度ぐらいな', av);
        assert.ok(/38|烧|热|度/.test(feverNoise.text), feverNoise.text);

        const mealTime = sanitize.sanitizeMtCueText('请多看一点，啊。', 'みなさん ごはんの時間ですよー', av);
        assert.ok(/饭|开饭/.test(mealTime.text), mealTime.text);

        // パソコンのランチ — strip invented「那边的」; keep fluent ZH (no template flatten)
        const pcLunch = sanitize.sanitizeMtCueText(
            '电脑那边的午餐据说特别好吃',
            'パソコンのランチちょっとすごい美味しいらしいですよ。',
            av,
        );
        assert.ok(/电脑的午餐|电脑上的午饭/.test(pcLunch.text), pcLunch.text);
        assert.ok(!/那边/.test(pcLunch.text), pcLunch.text);
        assert.ok(/好吃/.test(pcLunch.text), pcLunch.text);
        const pcLunchFluent = sanitize.sanitizeMtCueText(
            '电脑上的午饭据说挺好吃的',
            'パソコンのランチちょっとすごい美味しいらしいですよ。',
            av,
        );
        assert.strictEqual(pcLunchFluent.text, '电脑上的午饭据说挺好吃的');
        const pcLunchBlank = sanitize.sanitizeMtCueText(
            '…',
            'パソコンのランチちょっとすごい美味しいらしいですよ。',
            av,
        );
        assert.ok(/电脑上的午饭据说挺好吃/.test(pcLunchBlank.text), pcLunchBlank.text);

        const openMouth = sanitize.sanitizeMtCueText(
            '啊，这样被弄得破破烂烂的，被别人看到会让你兴奋吗？',
            'お口開けてください',
            av,
        );
        assert.ok(/嘴|张开/.test(openMouth.text) && !/兴奋|破破烂烂/.test(openMouth.text), openMouth.text);

        const nurse = sanitize.sanitizeMtCueText(
            '我很开心。',
            'この病院には患者の間でちょっと有名な看護師がいる',
            av,
        );
        assert.ok(/医院|护士/.test(nurse.text), nurse.text);

        const reward = sanitize.sanitizeMtCueText('作为奖励 哈哈…', 'あ お願いします', av);
        assert.ok(/拜托/.test(reward.text) && !/奖励/.test(reward.text), reward.text);
    });

    it('over-clean-rollback: keep short oral + ぱい underfill + deixis orphan', () => {
        const av = { contentProfile: 'av_soft', strongAv: true, sakuraNsfwPrompt: true };
        const fluency = require('../src/js/subtitle-fluency-core');
        const ellipsis = require('../src/js/hymt-ellipsis-policy-core');
        assert.ok(!fluency.isFragmentCue('そ、こ'));
        assert.ok(!fluency.isFragmentCue('指'));
        assert.ok(ellipsis.isSubstantiveJa('指'));
        assert.strictEqual(
            sanitize.sanitizeMtCueText('就 那里', 'そ、こ', av).text,
            '就 那里',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('二 秒', 'に、じっ', av).text,
            '二 秒',
        );
        const pai = sanitize.sanitizeMtCueText('出来了', 'ぱい、出る', av);
        assert.ok(/(?:奶|胸|乳)/.test(pai.text), pai.text);
        assert.ok(/出来了/.test(pai.text), pai.text);
        const blankYubi = sanitize.sanitizeMtCueText('…', '指', av);
        assert.strictEqual(blankYubi.text, '手指');
        const blankSoko = sanitize.sanitizeMtCueText('…', 'そ、こ', av);
        assert.ok(/那里/.test(blankSoko.text), blankSoko.text);
        assert.strictEqual(
            ellipsis.planEllipsisSlotAction('指', '…', {}).action,
            'recover',
        );
        assert.strictEqual(
            ellipsis.planEllipsisSlotAction('て、あなた', '…', {}).action,
            'recover',
        );
    });

    it('dete-nani-shoot-bleed: いや出てますよ / 何がですか → not 射', () => {
        const av = { contentProfile: 'av_soft', strongAv: true, sakuraNsfwPrompt: true };
        const dete = sanitize.sanitizeMtCueText(
            FIX.iyaDeteMasuBadZh,
            FIX.iyaDeteMasuJa,
            av,
        );
        assert.strictEqual(dete.text, FIX.iyaDeteMasuOkZh, dete.text);
        assert.ok(!/酱/.test(dete.text), dete.text);
        assert.ok(!/射/.test(dete.text), dete.text);
        const deteKeep = sanitize.sanitizeMtCueText(
            FIX.iyaDeteMasuOkZh,
            FIX.iyaDeteMasuJa,
            av,
        );
        assert.strictEqual(deteKeep.text, FIX.iyaDeteMasuOkZh, deteKeep.text);

        const nani = sanitize.sanitizeMtCueText(
            FIX.naniGaDesuBadZh,
            FIX.naniGaDesuJa,
            av,
        );
        assert.strictEqual(nani.text, FIX.naniGaDesuOkZh, nani.text);
        assert.ok(!/射/.test(nani.text), nani.text);
        const naniKeep = sanitize.sanitizeMtCueText(
            FIX.naniGaDesuOkZh,
            FIX.naniGaDesuJa,
            av,
        );
        assert.strictEqual(naniKeep.text, FIX.naniGaDesuOkZh, naniKeep.text);

        // Climax 出して + 射出来 must not be stripped by 出てます guard
        const climax = sanitize.sanitizeMtCueText('射出来', '出して', av);
        assert.ok(/射/.test(climax.text), climax.text);
    });

    it('dashite-nandemo-ii-assertive: 出してもなんてもいいですか → not 可以射了', () => {
        const av = { contentProfile: 'av_soft', strongAv: true, sakuraNsfwPrompt: true };
        const nandemo = sanitize.sanitizeMtCueText(
            FIX.dashiteNandemoIiBadZh,
            FIX.dashiteNandemoIiJa,
            av,
        );
        assert.strictEqual(nandemo.text, FIX.dashiteNandemoIiOkZh, nandemo.text);
        assert.ok(!/^可以射了/.test(nandemo.text), nandemo.text);
        const nandemoKeep = sanitize.sanitizeMtCueText(
            FIX.dashiteNandemoIiOkZh,
            FIX.dashiteNandemoIiJa,
            av,
        );
        assert.strictEqual(nandemoKeep.text, FIX.dashiteNandemoIiOkZh, nandemoKeep.text);
        // Plain 出してもいいですか + assertive 可以射了 → question form
        const plain = sanitize.sanitizeMtCueText('可以射了', '出してもいいですか?', av);
        assert.ok(/可以射/.test(plain.text) && /吗/.test(plain.text), plain.text);
        assert.ok(!/^可以射了/.test(plain.text), plain.text);
    });

    it('batch-engine-0830mida: dirty/dassai rod + cowper/ejac-control + dashite kudasai + lick kata + touch/manko', () => {
        const av = { contentProfile: 'av_soft' };

        const dirty = sanitize.sanitizeMtCueText('那就开始吧', 'その汚いチンポ', av);
        assert.ok(RX.meatRod().test(dirty.text) && /脏/.test(dirty.text), dirty.text);

        const dassai = sanitize.sanitizeMtCueText('这么大惊小怪的 它其实还很小啦', 'ほんのダッサイチンポ', av);
        assert.ok(RX.meatRod().test(dassai.text) && /很小/.test(dassai.text), dassai.text);
        assert.ok((dassai.text.match(/肉棒/g) || []).length === 1, dassai.text);

        const cowper = sanitize.sanitizeMtCueText('你简直差劲透顶', 'お前カウパー出してんじゃねーよ', av);
        assert.ok(/前列腺|流/.test(cowper.text), cowper.text);

        const ctrl = sanitize.sanitizeMtCueText('好好忍耐应为 你不会去吧？', 'お前の射精コントロールするの私だからな', av);
        assert.ok(/射精|控制/.test(ctrl.text) && /忍/.test(ctrl.text), ctrl.text);

        const kudasai = sanitize.sanitizeMtCueText('明白了', '出してくださいよ', av);
        assert.ok(/射/.test(kudasai.text), kudasai.text);

        const hoshiiD = sanitize.sanitizeMtCueText('之前啊', '出して欲しいんだ ふふっ', av);
        assert.ok(/射/.test(hoshiiD.text), hoshiiD.text);

        const onna = sanitize.sanitizeMtCueText('不会被发现的 所以没关系的', '女のオチンチンなら汚いって思いませんよ?', av);
        assert.ok(RX.meatRod().test(onna.text) && /脏/.test(onna.text), onna.text);

        const goran = sanitize.sanitizeMtCueText('这样啊 哈 不行 我快受不了了', 'そのまま出してごらん 一杯', av);
        assert.ok(/射/.test(goran.text), goran.text);

        const hai = sanitize.sanitizeMtCueText('要按紧哦', 'は はいっちゃう あっイっちゃ はぁああっ', av);
        assert.ok(/要去|要射/.test(hai.text), hai.text);

        const manko = sanitize.sanitizeMtCueText('…', 'いやらしいよ沙羅ちゃんのまんこ', av);
        assert.ok(/小穴/.test(manko.text) && /色|嫌/.test(manko.text), manko.text);

        const mada = sanitize.sanitizeMtCueText('就这样？', 'まだ触ってないよ', av);
        assert.ok(/摸/.test(mada.text), mada.text);

        const nani = sanitize.sanitizeMtCueText('在故意捣乱吗？', 'なに触ってもなんも', av);
        assert.ok(/摸/.test(nani.text), nani.text);

        const desuka = sanitize.sanitizeMtCueText('有点害怕手术', 'おちんちんですか?', av);
        assert.ok(RX.meatRod().test(desuka.text) && /吗/.test(desuka.text), desuka.text);

        const kata = sanitize.sanitizeMtCueText('你这家伙 别擅自吃东西啊', '舐められてちんこ硬くしてんじゃねーよ', av);
        assert.ok(RX.meatRod().test(kata.text) && /舔|硬/.test(kata.text) && !/吃东西/.test(kata.text), kata.text);

        const iku = sanitize.sanitizeMtCueText('这样就能完全治愈了吧？', 'はぁぁ イク あぁぁ', av);
        assert.ok(/要去|要射/.test(iku.text), iku.text);

        const zenbu = sanitize.sanitizeMtCueText('毕竟现在就算硬起来了 也还没做啊', '全部出してくださいよぉ', av);
        assert.ok(/全部/.test(zenbu.text) && /射/.test(zenbu.text), zenbu.text);
    });

    it('batch-engine-0830mimk: ejac under + chinpo/touch/lick/manko/irete/iku', () => {
        const av = { contentProfile: 'av_soft' };
        const RX = {
            meatRod: () => /肉棒/,
            hole: () => /小穴/,
        };

        const saseru = sanitize.sanitizeMtCueText('我也会帮忙的', '射精させればいいってこと?', av);
        assert.ok(/射/.test(saseru.text), saseru.text);

        const dekiru = sanitize.sanitizeMtCueText('嗯 确实很舒服', 'はぁ だからすぐ射精できると思うよ', av);
        assert.ok(/射/.test(dekiru.text), dekiru.text);

        const shitenai = sanitize.sanitizeMtCueText('或许再快千奈濑会更好吧', '最近勉強漬けで一週間以上射精してないし', av);
        assert.ok(/射/.test(shitenai.text), shitenai.text);

        const chanto = sanitize.sanitizeMtCueText('嗯嗯 可是好害羞啊', 'ほら、ちゃんと出して…', av);
        assert.ok(/射/.test(chanto.text), chanto.text);

        const dekisou = sanitize.sanitizeMtCueText('原来如此', '射精できそう', av);
        assert.ok(/射/.test(dekisou.text), dekisou.text);

        const yabai = sanitize.sanitizeMtCueText('这么黑的 让她含在嘴里什么的', 'やばいかも 射精できそう んっんっ', av);
        assert.ok(/射/.test(yabai.text), yabai.text);

        const shinakya = sanitize.sanitizeMtCueText('不行', 'もっと射精しなきゃダメってことかな?', av);
        assert.ok(/射/.test(shinakya.text), shinakya.text);

        const hoshii = sanitize.sanitizeMtCueText('知道了', '射精させて欲しいな', av);
        assert.ok(/射/.test(hoshii.text), hoshii.text);

        const shigeki = sanitize.sanitizeMtCueText('好好射出来', 'そらおちんぽちゃんと刺激で強くしましょうね…', av);
        assert.ok(RX.meatRod().test(shigeki.text), shigeki.text);

        const kare = sanitize.sanitizeMtCueText('啊啊 要射出来了', '彼氏のちんぽより何倍もでかい あぁっ', av);
        assert.ok(RX.meatRod().test(kare.text) && /男朋友|大/.test(kare.text), kare.text);

        const kimochi = sanitize.sanitizeMtCueText('哈 哈 央路 睡吧', 'おちんぽ気持ちよくしてあげますね', av);
        assert.ok(RX.meatRod().test(kimochi.text), kimochi.text);

        const dame = sanitize.sanitizeMtCueText('啊~~要因为那种感觉而高潮了', 'このダメチンポあーん…このダメちんぽで結婚', av);
        assert.ok(RX.meatRod().test(dame.text) && /结婚/.test(dame.text), dame.text);

        const blankRod = sanitize.sanitizeMtCueText('…', 'あ あ あ ちんぽ', av);
        assert.ok(RX.meatRod().test(blankRod.text), blankRod.text);

        const shika = sanitize.sanitizeMtCueText('为什么？嗯嗯', 'ちょっとしか触ってないのに', av);
        assert.ok(/摸/.test(shika.text), shika.text);

        const yubi = sanitize.sanitizeMtCueText('能看到这里全都被弄湿了吗？', '優しく指で、触ってくれます?', av);
        assert.ok(/摸/.test(yubi.text), yubi.text);

        const pai = sanitize.sanitizeMtCueText('我不会马上就抽出来的哦 啊', '私の、ぱい舐めさせてあげる', av);
        assert.ok(/舔/.test(pai.text), pai.text);

        const nameai = sanitize.sanitizeMtCueText('乳头 啊', '舐め合いっこしない?', av);
        assert.ok(/舔/.test(nameai.text), nameai.text);

        const joseiki = sanitize.sanitizeMtCueText(
            '都湿成这样了 我的地方是不是也变得黏糊糊的？',
            'そう…この中があたしのおまんこ女性器ですよ…',
            av,
        );
        assert.ok(RX.hole().test(joseiki.text), joseiki.text);

        const shiru = sanitize.sanitizeMtCueText('对对 连自己都快要控制不住了 啊啊', 'おまんこの汁垂れちゃった…はぁ…', av);
        assert.ok(RX.hole().test(shiru.text), shiru.text);

        const mada = sanitize.sanitizeMtCueText(
            '啊啊 你正在用我的感受快感呢 哈 啊',
            'すっごいビクビクしてる んっうん まだ入れてないのに',
            av,
        );
        assert.ok(/插/.test(mada.text), mada.text);

        const chatta = sanitize.sanitizeMtCueText('好 好大啊', 'あ 入れちゃった', av);
        assert.ok(/插/.test(chatta.text), chatta.text);

        const koshi = sanitize.sanitizeMtCueText('试试看一边舔一边好好让我舒服起来吧', 'ああ…腰いっちゃう…はぁはぁ…', av);
        assert.ok(/要去了/.test(koshi.text), koshi.text);

        const gusu = sanitize.sanitizeMtCueText('千奈濑了 根本停不下来 哈哈', 'あうぅ ぐすっ いっちゃう', av);
        assert.ok(/要去了/.test(gusu.text), gusu.text);

        const semen = sanitize.sanitizeMtCueText('只要努力就能成功呢 哎呀', '大ザーメン出してくださいね…いやもうさすがに中マズいっす…', av);
        assert.ok(/射|精液/.test(semen.text), semen.text);

        const mataH = sanitize.sanitizeMtCueText('我只是一直不停地用摩擦谢谢你的小穴', 'また出して欲しいの?', av);
        assert.ok(/射/.test(mataH.text), mataH.text);

        const bareD = sanitize.sanitizeMtCueText('小穴', '出して', av);
        assert.ok(/射/.test(bareD.text) && !/小穴/.test(bareD.text), bareD.text);

        const kintama = sanitize.sanitizeMtCueText('不行 这样可不行 要是不行的话就一直这样吧', 'ちゃんと金玉空っぽになるまで出してください…', av);
        assert.ok(/射/.test(kintama.text), kintama.text);

        const katte = sanitize.sanitizeMtCueText('我要疯掉？真的要疯掉了', 'また勝手に出して', av);
        assert.ok(/射/.test(katte.text), katte.text);

        const clean = sanitize.sanitizeMtCueText('可以射出来吗？', 'ちんぽ きれいにしてくれる?', av);
        assert.ok(RX.meatRod().test(clean.text) && /干净/.test(clean.text), clean.text);

        const chinIku = sanitize.sanitizeMtCueText('射了', 'ちんぽでイっちゃった…ああっああっ…', av);
        assert.ok(RX.meatRod().test(chinIku.text), chinIku.text);

        const doko = sanitize.sanitizeMtCueText('你平时不都是这么做的吗？', 'どこに入れるの?', av);
        assert.ok(/插/.test(doko.text), doko.text);

        const oku = sanitize.sanitizeMtCueText('就算没有钱 没身高 只要有厉害的', 'ほらちゃんと奥まで入れて…あー', av);
        assert.ok(/插/.test(oku.text), oku.text);

        const watashiMo = sanitize.sanitizeMtCueText('我也想让你用手帮忙 一起舔呢', 'あたしのも 触ってくれる?', av);
        assert.ok(/摸/.test(watashiMo.text), watashiMo.text);

        const nakute = sanitize.sanitizeMtCueText('啊 好舒服', '舐めなくていいって', av);
        assert.ok(/舔/.test(nakute.text), nakute.text);
    });

    it('remaps hiragana くんに call-you-kun mistranslation and lick-definition underfill', () => {
        const av = { contentProfile: 'av_soft', strongAv: true, sakuraNsfwPrompt: true };
        const call = sanitize.sanitizeMtCueText(
            '老师，请让我叫您一声君。',
            '先生、僕にくんにさせてください。',
            av,
        );
        assert.ok(/舔/.test(call.text), call.text);
        assert.ok(!/一声君/.test(call.text), call.text);

        const def = sanitize.sanitizeMtCueText('舔', 'はい、女性器を舐めることです', av);
        assert.ok(/阴部|意思/.test(def.text), def.text);
        assert.notStrictEqual(def.text.trim(), '舔');

        const will = sanitize.sanitizeMtCueText(
            '如果被欺负的话，就找我商量…不对，是找自己的位置',
            'もしイジメられてるなら相談に…違います、自分の位置です。',
            av,
        );
        assert.ok(/意愿|意思/.test(will.text), will.text);
        assert.ok(!/位置/.test(will.text), will.text);

        const oralWrong = sanitize.sanitizeMtCueText(
            '老师，请让我给你口交吧。',
            '先生、僕にクンニさせてください。',
            av,
        );
        assert.ok(/舔/.test(oralWrong.text), oralWrong.text);
        assert.ok(!/口交/.test(oralWrong.text), oralWrong.text);
    });

    it('batch-engine-abf396: parasol/hisabisa/hand-gaman/dashite-said/iku-go/asr', () => {
        const av = { contentProfile: 'av_soft' };

        const hisa = sanitize.sanitizeMtCueText(FIX.hisabisaSexBadZh, '結構久しぶり', av);
        assert.ok(/好久没见/.test(hisa.text) && !/好久没做/.test(hisa.text), hisa.text);

        // Opposing: rod + 久しぶり keeps intimate gloss
        const hisaRod = sanitize.sanitizeMtCueText(
            '好久没碰到呢',
            dOpaque('44GK44Gh44KT44Gh44KT44Gh44GV44Gy44GV44Gg44KL'),
            av,
        );
        assert.ok(RX.meatRod().test(hisaRod.text) || /好久没/.test(hisaRod.text), hisaRod.text);

        const para = sanitize.sanitizeMtCueText(
            FIX.parasolPlayBadZh,
            '最近でも男の子とも刺してますわね。',
            av,
        );
        assert.ok(/打阳伞/.test(para.text) && !/一起玩/.test(para.text), para.text);

        const asrHand = sanitize.correctJaAsrDomainMishears(FIX.handGamanJa);
        assert.ok(/ハンド我慢/.test(asrHand.text) && /寝坊/.test(asrHand.text), asrHand.text);
        const hand = sanitize.sanitizeMtCueText(FIX.handGamanBadZh, asrHand.text, av);
        assert.ok(/用手忍/.test(hand.text) && !/手杖/.test(hand.text), hand.text);

        const said = sanitize.sanitizeMtCueText(FIX.dashichattaSaidBadZh, FIX.dashichattaSaidJa, av);
        assert.ok(/射了/.test(said.text) && !/说出来/.test(said.text), said.text);

        // Opposing: 声出して keeps say/cry, not 射了 from dashichatta rule
        const voice = sanitize.sanitizeMtCueText('说出来', '声出して', av);
        assert.ok(/说|叫/.test(voice.text) && !/射了/.test(voice.text), voice.text);

        const ikuDame = sanitize.sanitizeMtCueText(FIX.ikuDameGoBadZh, 'イク、だめ！', av);
        assert.ok(/要去了/.test(ikuDame.text) && !/^去吧/.test(ikuDame.text.trim()), ikuDame.text);

        const ikuIku = sanitize.sanitizeMtCueText(FIX.ikuIkuGoBadZh, '行く行く！', av);
        assert.ok(/要去了|要射了/.test(ikuIku.text) && !/去吧去吧/.test(ikuIku.text), ikuIku.text);

        // Opposing: travel 一緒に行く keeps 去 (must not force climax 要去了)
        const travel = sanitize.sanitizeMtCueText('一起去吧', '一緒に買い物に行くよ', av);
        assert.ok(/去/.test(travel.text) && !/要去了/.test(travel.text), travel.text);

        const asrNami = sanitize.correctJaAsrDomainMishears('なみなきゃ');
        assert.strictEqual(asrNami.text, '浴びなきゃ');
        const nami = sanitize.sanitizeMtCueText('浪花啊', asrNami.text, av);
        assert.ok(/冲|洗|再/.test(nami.text) && !/浪花/.test(nami.text), nami.text);

        const asrMarden = sanitize.correctJaAsrDomainMishears(
            'そんなことゆってマーデンの許してもらおうと思ってるんだ',
        );
        assert.ok(/まるで許し/.test(asrMarden.text) && !/マーデン/.test(asrMarden.text), asrMarden.text);
        const marden = sanitize.sanitizeMtCueText(
            '我说那些话，就是想让马登原谅我啊',
            asrMarden.text,
            av,
        );
        assert.ok(!/马登/.test(marden.text), marden.text);

        const asrSappari = sanitize.correctJaAsrDomainMishears('散布して公演しちゃったの？');
        assert.ok(/さっぱりして興奮/.test(asrSappari.text), asrSappari.text);
        const sappari = sanitize.sanitizeMtCueText('散布出去并表演了？', asrSappari.text, av);
        assert.ok(/兴奋|清爽/.test(sappari.text) && !/散布|表演/.test(sappari.text), sappari.text);

        const kao = sanitize.sanitizeMtCueText('…', FIX.kaoDesuJa, av);
        assert.ok(/脸/.test(kao.text), kao.text);

        const kaoTore = sanitize.sanitizeMtCueText('脸不会被认出来啦', '顔取られんの', av);
        assert.ok(/拍脸|被拍/.test(kaoTore.text) && !/认不出来/.test(kaoTore.text), kaoTore.text);

        const iisuka = sanitize.sanitizeMtCueText('听好了？', 'いいっすか？', av);
        assert.ok(/可以吗/.test(iisuka.text) && !/听好了/.test(iisuka.text), iisuka.text);

        const jama = sanitize.sanitizeMtCueText('我觉得那简直是邪魔', '邪魔だなって思う。', av);
        assert.ok(/碍事/.test(jama.text) && !/简直是邪魔/.test(jama.text), jama.text);

        const kage = sanitize.sanitizeMtCueText(
            '一般来说呢，就是在背后有风吹拂的意思',
            '普通にか、影で風が当たるってことです',
            av,
        );
        assert.ok(/背阴/.test(kage.text) && !/背后有风/.test(kage.text), kage.text);

        const atatte = sanitize.sanitizeMtCueText('能帮我解答一下吗？', '当たってくれるの？', av);
        assert.ok(/揉/.test(atatte.text) && !/解答/.test(atatte.text), atatte.text);
    });

    it('batch-engine-snos422: yamecha/sukicha nick + dashite stretch≠shoot + suki-drop', () => {
        const av = { avSoft: true };
        // Verb trunc peeled as nickname
        const yame = sanitize.sanitizeMtCueText('やめ酱', 'やめちゃ', av);
        assert.ok(/停下|不要/.test(yame.text) && !/やめ酱|酱/.test(yame.text), yame.text);
        const suki = sanitize.sanitizeMtCueText('すき酱', 'すきちゃ…', av);
        assert.ok(/喜欢/.test(suki.text) && !/すき酱|酱/.test(suki.text), suki.text);

        // Climax 出して misread as tongue stretch — remap to shoot (keep いいよ→可以哦)
        const dashite = sanitize.sanitizeMtCueText('可以哦 伸出来吧', 'いいよ、出して', av);
        assert.ok(/射出来/.test(dashite.text) && !/伸出来/.test(dashite.text), dashite.text);
        assert.ok(/可以/.test(dashite.text), dashite.text);
        // Opposing: tongue 出して keeps 伸出来
        const tongue = sanitize.sanitizeMtCueText('把舌头伸出来更多些', 'もっと舌出して', av);
        assert.ok(/伸出来|舌头/.test(tongue.text) && !/射出来/.test(tongue.text), tongue.text);

        // 好きすぎ drops 好き →「太你了」
        const sukiDrop = sanitize.sanitizeMtCueText(
            '太你了 根本停不下来啊',
            '君のこと好きすぎて腰止まんないよ…',
            av,
        );
        assert.ok(/太喜欢你了/.test(sukiDrop.text) && !/太你了/.test(sukiDrop.text), sukiDrop.text);

        // 一緒 → 一绪 typo
        const issho = sanitize.sanitizeMtCueText('一绪', '一緒。', av);
        assert.ok(/一起/.test(issho.text) && !/一绪/.test(issho.text), issho.text);
    });

    it('passive cha trunc never ships as false cast nick 酱', () => {
        const av = { avSoft: true };
        const hami = sanitize.sanitizeMtCueText('はみられ酱', 'はみられちゃ', av);
        assert.ok(/露出来|露出/.test(hami.text) && !/酱|はみられ|露射/.test(hami.text), hami.text);
        const hamiDe = sanitize.sanitizeMtCueText('はみ出酱', 'はみ出ちゃ', av);
        assert.ok(/露出来|露出/.test(hamiDe.text) && !/酱|露射/.test(hamiDe.text), hamiDe.text);
        const bare = sanitize.sanitizeMtCueText('バレ酱', 'バレちゃ', av);
        assert.ok(/露馅|发现/.test(bare.text) && !/酱/.test(bare.text), bare.text);
        const mira = sanitize.sanitizeMtCueText('見られ酱', '見られちゃ', av);
        assert.ok(/看见|看到/.test(mira.text) && !/酱/.test(mira.text), mira.text);
        // Opposing (domain layer): climax 出ちゃいそう still remaps 要出来了 → 射
        // (full sanitize may re-fill euphemism via blank recover — domain fix is the lock)
        const dechai = sanitize.correctZhDomainMistranslations('要出来了', '出ちゃいそう', av);
        assert.ok(/射/.test(dechai.text), dechai.text);
    });

    it('batch-engine-jur908: dashite squeeze/release + hami peep + false nick scrap', () => {
        const av = { avSoft: true };
        const release = sanitize.sanitizeMtCueText(
            '全都释放出来 可别说自己闲着没事做啊',
            '全部出して、暇な子って言うな…',
            av,
        );
        assert.ok(/射出来/.test(release.text) && !/释放/.test(release.text), release.text);
        const squeeze = sanitize.sanitizeMtCueText('挤出来啊', '出してっ!', av);
        assert.ok(/射出来/.test(squeeze.text) && !/挤出来/.test(squeeze.text), squeeze.text);
        const dame = sanitize.sanitizeMtCueText('不行 快挤出来啊', 'だめっ出して出してっ!', av);
        assert.ok(/射出来/.test(dame.text) && !/挤出来/.test(dame.text), dame.text);
        const peep = sanitize.sanitizeMtCueText(
            '说起来我们还没见过面呢 都这样露射了',
            'そういえば会ってないんですね…こんなはみ出ちゃ',
            av,
        );
        assert.ok(/露出|露出来/.test(peep.text) && !/露射/.test(peep.text), peep.text);
        const onee = sanitize.sanitizeMtCueText('おね酱', 'おねちゃ', av);
        assert.ok(/姐姐/.test(onee.text) && !/酱/.test(onee.text), onee.text);
        const sfx = sanitize.sanitizeMtCueText('うちゃう酱', 'うちゃうちゃ', av);
        assert.ok(!/酱/.test(sfx.text), sfx.text);
        const naka = sanitize.sanitizeMtCueText('中身酱', '中身ずびちゃ', av);
        assert.ok(!/酱|中身ずび/.test(naka.text), naka.text);
    });

    it('batch-engine-snos422: suki-gloss pronoun mash + manner keep', () => {
        const av = { avSoft: true };
        // Dropped 好き →「我你」mash (reads as 你我串位)
        const mash = sanitize.sanitizeMtCueText('我你', '君のことが好きだよ', av);
        assert.ok(/喜欢你/.test(mash.text) && !/^我你/.test(mash.text.trim()), mash.text);
        const because = sanitize.sanitizeMtCueText('因为我你啊', '君のこと好きだからだよ', av);
        assert.ok(/喜欢你/.test(because.text) && !/我你/.test(because.text), because.text);
        const always = sanitize.sanitizeMtCueText('我一直都你啊', '私が君のことずっと好きなのに', av);
        assert.ok(/喜欢你/.test(always.text), always.text);
        const dai = sanitize.sanitizeMtCueText('最你', '大好きだよ', av);
        assert.ok(/最喜欢你|喜欢/.test(dai.text) && !/^最你/.test(dai.text.trim()), dai.text);
        const said = sanitize.sanitizeMtCueText('你说过这个的 对吧', 'これ好きだって言ってたよね', av);
        assert.ok(/喜欢/.test(said.text), said.text);
        // Opposing: manner 好きなように — do not force romantic 喜欢你
        const manner = sanitize.sanitizeMtCueText('我会让你随心所欲的', '好きなようにしてあげるからね', av);
        assert.ok(/随心所欲/.test(manner.text), manner.text);
        assert.ok(!/喜欢你/.test(manner.text), manner.text);
    });
});

