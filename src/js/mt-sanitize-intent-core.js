/**
 * Declarative intent model for MT sanitize / opaque / ASR domain rules.
 * Makes opposing strip vs remap (and ASR↔ZH) conflicts first-class instead of
 * relying only on FIX key-name heuristics + full mocha fixtures.
 *
 * Runtime sanitize still runs imperative code in mt-opaque-strings / mt-sanitize-core;
 * this module is the semantic index for tooling, ship-gate, and training discipline.
 *
 * Reuse policy: intents describe cross-title JA/ZH patterns. `smokeTitles` are
 * discovery samples only — never runtime title gates. See docs/mt-sanitize.md.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtSanitizeIntent = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtSanitizeIntentFactory() {
    const KIND = Object.freeze({
        strip: 'strip',
        remap: 'remap',
        recover: 'recover',
        asr: 'asr',
    });

    const LAYER = Object.freeze({
        opaque: 'opaque',
        core: 'core',
        asr: 'asr',
        trained: 'trained',
    });

    /**
     * Canonical opposing / high-risk intents. zhSurface is resolved from opaque.T / FIX
     * via zhRef (e.g. "T.meatRodZh") so adult literals stay out of this file.
     * @type {ReadonlyArray<object>}
     */
    const CANONICAL_INTENT_DEFS = Object.freeze([
        {
            id: 'strip.meatRod.hallucination',
            kind: KIND.strip,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.meatRodZh',
            // Discovery samples only — not a runtime title gate
            smokeTitles: Object.freeze(['ADN-798', 'SNOS-293']),
            jaForbidHint: 'no JA rod cue and ZH did not arrive via clinical remap',
            pairedWith: Object.freeze(['remap.clinicalRod.toMeatRod']),
            fixtureRefs: Object.freeze([
                'keeps clinical rod remaps without reopening ADN-798 hallucination strip',
            ]),
            flags: Object.freeze(['domain_hallucination']),
            note: 'Strip invented T.meatRodZh when JA has no rod cue (any title)',
        },
        {
            id: 'remap.clinicalRod.toMeatRod',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.meatRodZh',
            smokeTitles: Object.freeze(['MIDA-762']),
            jaRequireHint: 'clinical ZH (T.maleGenitalZh / T.penisZh / T.bigSizeZh…) or dekachin JA',
            pairedWith: Object.freeze(['strip.meatRod.hallucination']),
            fixtureRefs: Object.freeze([
                'keeps clinical rod remaps without reopening ADN-798 hallucination strip',
                'MIDA-762: male-genital / dekachin-size / kintama-epididymis / porchio',
                'batch-engine-0820eve: okyaku rod/insert + genki/tachi + like-iku skip + touch mitete',
                'batch-engine-0820abf2: uni irete skip + rod tsuite/shabu + naka itta + name order',
                'batch-engine-0821roe: rod arigatou/mamire/shiranai + iyarashii dashite + mouth irete',
                'batch-engine-0821jukf: rod cluster + iku/irete/dashite skip + sensei/rame under',
                'batch-engine-0821noon: rod aishi/torotoro/shiko + choudai tsuba + iku skip/nip',
                'batch-engine-0821pm: juzran→meatRod + sensei irete + fellason + skip 反省/パズル',
                'batch-engine-0821eve: rod nigitte/shaburi + iku skip itchan + rame 玲香 + manko shaburi',
                'batch-engine-0821night: rod nioi/dekachi + skip 気負い出/開き出 + sensei penis ejac + nip hasamu',
                'batch-engine-0821late: rod pikupiku/dashichatta + skip サイクル/抜け出して + lick while + irete dame',
                'batch-engine-0824am: rod oniisan/gachigachi + skip ベロ/金/シャイク + irete hajimete + touch hora',
                'batch-engine-0824pm: rod insult/skip 会社 + lick sasen + manko nama + touch achi',
                'batch-engine-0826am: skip クイック/マッサージ iku + 一緒に入れ irete + massage touch',
                'batch-engine-0826pm: oppai 出して kinship orphan + expose stub',
                'batch-engine-0826eve: rod under 一方/こっち + shigoi + 2SEX + yameやん',
                'batch-engine-0827am: nipple-only dst + rod.kata + MMPV clean',
                'batch-engine-0827achj: rod under-cover + nipple FP + iku/dashite',
                'batch-engine-0827waaa: rod possessive / 久しぶり / dashite manju',
                'batch-engine-0827w626: kono-iku + jiru + touch + irete threat + naka dashite',
                'batch-engine-0827tenn: ochinjin buchikomi + kueta + mango manko dashite',
                'batch-engine-0827abf: ochinchin hoshii/kudasai + honmono name',
                'batch-engine-0827heyzo-bban: okki dou + suki parallel + kao surround + yabai iku + shimo dashite',
                'batch-engine-0828adn: iku polarity + rod/lick/touch/rame/choudai/irete under-cover',
                'batch-engine-0828ipzz: itchau buxing + mada q + lick tip + manko ashi + nemui strip',
                'batch-engine-0828ipzz938: xiyin halluc + kiss itta + sensei doko + rod eraberu + hoken skip',
                'batch-engine-0828adn8034: rod kaeshite/suki/shikatanai + dashite cho/nani + irete police skip + nip contrast',
                'batch-engine-0828adn800: dashite soto/watashi/bare + rod shojiki/desuyone + seec ASR',
                'batch-engine-0829ipzz: touch doko + rod nacchau/dono/saikou/ano + lick namero + iku sankai/naka',
                'batch-engine-0829ipzz957: rod kuwaeru/sensei/hoshii + iku ikitaku/itchaimasu/ikimashita + irete ippai',
                'batch-engine-0830mida: dirty/dassai rod + cowper/ejac-control + dashite kudasai + lick kata + touch/manko',
                'batch-engine-0830mimk: ejac under + chinpo/touch/lick/manko/irete/iku',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Clinical / euphemism ZH → colloquial T.meatRodZh must survive strip (any title)',
        },
        {
            id: 'strip.rod.hallucination',
            kind: KIND.strip,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.rodZh',
            smokeTitles: Object.freeze(['ADN-798']),
            jaForbidHint: 'no JA rod cue and ZH did not arrive via clinical remap',
            pairedWith: Object.freeze([]),
            fixtureRefs: Object.freeze([
                'ADN-798: Sakura trunc / anatomy halluc / wet SFX / moan remap',
            ]),
            flags: Object.freeze(['domain_hallucination']),
            note: 'Strip invented T.rodZh/棒 when JA has no rod cue (any title)',
        },
        {
            id: 'remap.maleGenital.toMeatRod',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'FIX.maleGenitalOkZh',
            smokeTitles: Object.freeze(['MIDA-762']),
            jaRequireHint: 'ZH contains clinical T.maleGenitalZh / 生殖器 (remap to colloquial)',
            pairedWith: Object.freeze(['strip.meatRod.hallucination']),
            fixtureRefs: Object.freeze([
                'MIDA-762: male-genital / dekachin-size / kintama-epididymis / porchio',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'T.maleGenitalZh line → T.meatRodZh colloquial (pattern, not film-scoped)',
        },
        {
            id: 'recover.blankIku',
            kind: KIND.recover,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.aboutToCumPlainZh',
            smokeTitles: Object.freeze(['ADN-798']),
            jaRequireHint: 'blank ZH + short iku / イク JA cue',
            pairedWith: Object.freeze(['remap.femaleManko.toGo', 'strip.itchan.falseClimax']),
            fixtureRefs: Object.freeze([
                'ADN-798/791 + residuals: milk ASR / nakadashi / sefri / iku-start / blanks',
                'batch-engine-0820: rod kudasai/boku/zako + touch-iku + いっちゃん strip + 腰入れ skip',
                'batch-engine-0820abf: face-uta ASR + manko-sei + iku-buxing + lick/irete/rod',
                'batch-engine-0828adn802: short name+sensei blank recover',
            ]),
            flags: Object.freeze(['blank_adult_recover']),
            note: 'Blank ZH + iku JA → recover T.aboutToCumZh (not a strip; any title)',
        },
        {
            id: 'remap.femaleManko.toGo',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.aboutToGoZh',
            smokeTitles: Object.freeze(['batch-0811night']),
            jaRequireHint: 'T.mankoHiraJa/T.nippleJa/らめ/ダメイッ female climax cues — prefer T.aboutToGoZh not shoot/cum forms',
            pairedWith: Object.freeze(['recover.blankIku', 'recover.leaveTeIku.notClimaxWent']),
            fixtureRefs: Object.freeze([
                'batch-0811night: latin scrap widen + manko climax + hard-rod stub',
                'batch-engine-0812night: show/fella/キス/らめぇ stubs',
                'batch-engine-0813: soft_go / yame_shoot polarity (らめイク / ダメイッちゃった / やめろ)',
                'batch-engine-0828adn: iku polarity + rod/lick/touch/rame/choudai/irete under-cover',
                'batch-engine-0828ipzz: itchau buxing + mada q + lick tip + manko ashi + nemui strip',
                'batch-engine-0828ipzz938: xiyin halluc + kiss itta + sensei doko + rod eraberu + hoken skip',
                'batch-engine-0828adn802: lick/deru/nakadashi/iku/body under stubs',
                'batch-engine-0828idle: bare やめ+イッちゃう soft_go + yoro 拜托了 + ochinpo under',
            ]),
            flags: Object.freeze(['domain_term', 'blank_adult_recover']),
            note: 'Female manko/nipple/らめ/ダメ climax → T.aboutToGoZh; must not be forced to male T.aboutToCumZh',
        },
        {
            id: 'recover.leaveTeIku.notClimaxWent',
            kind: KIND.recover,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.wentZh',
            smokeTitles: Object.freeze(['FNS-264']),
            jaRequireHint: '出ていく / 出かけて leave-place JA without climax イッ/イク',
            jaForbidHint: 'bare climax いく/イッちゃう — keep T.wentZh',
            pairedWith: Object.freeze(['remap.femaleManko.toGo']),
            fixtureRefs: Object.freeze([
                'leave 出ていく must not become climax 去了',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Leave 出ていく mistranslated as climax T.wentZh → restore 出去了 (any title)',
        },
        {
            id: 'remap.maleAshitaDashite.toShoot',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.aboutToCumZh',
            smokeTitles: Object.freeze(['JUR-794']),
            jaRequireHint: '明日出して / 出してくれ + いっく — male ejac ask keeps 射',
            pairedWith: Object.freeze(['remap.femaleManko.toGo', 'strip.itchan.falseClimax']),
            fixtureRefs: Object.freeze([
                'batch-engine-0813: soft_go / yame_shoot polarity (らめイク / ダメイッちゃった / やめろ)',
                'batch-engine-0820: rod kudasai/boku/zako + touch-iku + いっちゃん strip + 腰入れ skip',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Male 出してくれ climax → T.aboutToCumZh; opposite of female soft_go',
        },
        {
            id: 'remap.tipSentou.toQianDuan',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.frontTipZh',
            smokeTitles: Object.freeze(['DVAJ-753']),
            jaRequireHint: '先っぽ/先っちょ JA — 先头 is wrong soft gloss',
            pairedWith: Object.freeze([]),
            fixtureRefs: Object.freeze([
                'batch-engine-0813b: under soft-cover tip/rod/dashite/iku/choudai',
            ]),
            flags: Object.freeze(['domain_term']),
            note: '先头 → 前端 when JA has tip cue',
        },
        {
            id: 'remap.yangwu.toMeatRod',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.meatRodZh',
            smokeTitles: Object.freeze(['FNS-241']),
            jaRequireHint: 'T.ochinchinJa/T.chinpoHiraJa JA — T.yangwuZh soft gloss → T.meatRodZh',
            pairedWith: Object.freeze(['strip.meatRod.hallucination']),
            fixtureRefs: Object.freeze([
                'batch-engine-0813b: under soft-cover tip/rod/dashite/iku/choudai',
                'keeps clinical rod remaps without reopening ADN-798 hallucination strip',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'T.yangwuZh → T.meatRodZh; still paired with hallucination strip',
        },
        {
            id: 'remap.kunniHira.callYouKun',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.kunniCallBadZh',
            smokeTitles: Object.freeze(['NIMA-083']),
            jaRequireHint: 'T.kunniJa / T.kunniHiraSaseJa — ASR くんに + MT「一声君」',
            pairedWith: Object.freeze([]),
            fixtureRefs: Object.freeze([
                'remaps hiragana くんに call-you-kun mistranslation and lick-definition underfill',
            ]),
            flags: Object.freeze(['domain_term', 'ja_asr_domain']),
            note: 'くんにさせて / クンニ → not 一声君; definition cue recovers from bare 舔',
        },
        {
            id: 'recover.haStub.lexical',
            kind: KIND.recover,
            layer: LAYER.core,
            reusable: true,
            zhRef: null,
            zhLiteral: '哈 哈',
            smokeTitles: Object.freeze(['PRED-887', 'MIBB-084', 'MFYD-171']),
            jaRequireHint: 'ZH moan stub 哈 哈/嗯嗯/呵呵 or glued T.smallHoleZh哈 哈 + lexical JA; strip はぁはぁ/ふふふ prefix',
            pairedWith: Object.freeze(['remap.onegaiStub.toPlease']),
            fixtureRefs: Object.freeze([
                'batch-engine-0818ha: moan-stub 哈 哈 recovers lexical JA',
            ]),
            flags: Object.freeze(['blank_adult_recover', 'truncated_reactive', 'domain_term']),
            note: 'Engine collapses lexical JA to spaced 哈 哈; recover remainder after breath/laughter strip',
        },
        {
            id: 'remap.onegaiStub.toPlease',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: null,
            zhLiteral: '拜托了',
            smokeTitles: Object.freeze(['START-593', 'IPZZ-904']),
            jaRequireHint: 'お願いする / ちゃんとお願いして stubs — not 听好了/那; not よろしく→请多指教',
            pairedWith: Object.freeze(['recover.haStub.lexical', 'remap.yoroshiku.toPleaseTeach']),
            fixtureRefs: Object.freeze([
                'batch-engine-0813c: under_stub お願い / 反則 / wet ちゅぶっ / 出してんだ',
                'batch-engine-0818ha: moan-stub 哈 哈 recovers lexical JA',
                'batch-engine-0828idle: bare やめ+イッちゃう soft_go + yoro 拜托了 + ochinpo under',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'お願い under stubs → 拜托/求我 (cross-title)',
        },
        {
            id: 'remap.yoroshiku.toPleaseTeach',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.pleaseTeachZh',
            smokeTitles: Object.freeze(['START-444']),
            jaRequireHint: 'よろしくお願いします / よろしくお願い — ZH 拜托了/你好 → 请多指教',
            pairedWith: Object.freeze(['remap.onegaiStub.toPlease']),
            fixtureRefs: Object.freeze([
                'batch-engine-0828idle: bare やめ+イッちゃう soft_go + yoro 拜托了 + ochinpo under',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'よろしく挨拶 under stubs → 请多指教; opposite of bare お願い→拜托了',
        },
        {
            id: 'strip.wetChubub.sfx',
            kind: KIND.strip,
            layer: LAYER.core,
            reusable: true,
            zhRef: null,
            zhLiteral: '吸吧',
            smokeTitles: Object.freeze(['JUR-097']),
            jaRequireHint: 'ちゅぶっ/ぢゅぱっ pure wet SFX — blank ZH halluc',
            pairedWith: Object.freeze([]),
            fixtureRefs: Object.freeze([
                'batch-engine-0813c: under_stub お願い / 反則 / wet ちゅぶっ / 出してんだ',
            ]),
            flags: Object.freeze(['wet_sfx']),
            note: 'ちゅぶっ was missing from wet JA atoms; 吸吧吧 ZH halluc',
        },
        {
            id: 'strip.panpan.rodInvent',
            kind: KIND.strip,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.meatRodZh',
            smokeTitles: Object.freeze(['DVAJ-752']),
            jaForbidHint: 'パンパン swollen/slap JA must not invent T.jiJiZh/T.meatRodZh',
            pairedWith: Object.freeze(['remap.clinicalRod.toMeatRod']),
            fixtureRefs: Object.freeze([
                'batch-engine-0812late: FNS/DVAJ teacher stubs, ディル, sov/feira',
            ]),
            flags: Object.freeze(['domain_hallucination']),
            note: 'パンパン ≠ rod invent; strip T.jiJiZh棒棒 / unjustified T.meatRodZh',
        },
        {
            id: 'remap.manko.fingerInsert',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.pussyZh',
            smokeTitles: Object.freeze(['MIDA-746']),
            jaRequireHint: 'おT.mankoHiraJaに指入れ — finger, not rod',
            pairedWith: Object.freeze(['remap.clinicalRod.toMeatRod']),
            fixtureRefs: Object.freeze([
                'batch-engine-0819noon: rod milk/janakute + manko finger vs kitchen + skip いっちゃん/突き出し',
            ]),
            flags: Object.freeze(['domain_term']),
            note: '指入れ must keep T.smallHoleZh and must not invent T.meatRodZh (kitchen path)',
        },
        {
            id: 'strip.itchan.falseClimax',
            kind: KIND.strip,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.aboutToCumZh',
            smokeTitles: Object.freeze(['DVAJ-746']),
            jaForbidHint: 'いっちゃん nickname + ダメに決まっ — not climax',
            pairedWith: Object.freeze(['remap.maleAshitaDashite.toShoot', 'recover.blankIku']),
            fixtureRefs: Object.freeze([
                'batch-engine-0820: rod kudasai/boku/zako + touch-iku + いっちゃん strip + 腰入れ skip',
                'batch-engine-0820eve: okyaku rod/insert + genki/tachi + like-iku skip + touch mitete',
                'batch-engine-0820abf: face-uta ASR + manko-sei + iku-buxing + lick/irete/rod',
                'batch-engine-0821jukf: rod cluster + iku/irete/dashite skip + sensei/rame under',
                'batch-engine-0821noon: rod aishi/torotoro/shiko + choudai tsuba + iku skip/nip',
            ]),
            flags: Object.freeze(['domain_hallucination']),
            note: 'Strip false T.aboutToCumZh/T.aboutToGoZh on nickname いっちゃん without real イク cue',
        },
        {
            id: 'strip.koshiIre.inventInsert',
            kind: KIND.strip,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: null,
            zhLiteral: '插进去',
            smokeTitles: Object.freeze(['DVAJ-746']),
            jaForbidHint: '腰入れ hip coaching without rod/manko',
            pairedWith: Object.freeze(['remap.clinicalRod.toMeatRod']),
            fixtureRefs: Object.freeze([
                'batch-engine-0820: rod kudasai/boku/zako + touch-iku + いっちゃん strip + 腰入れ skip',
                'batch-engine-0820abf2: uni irete skip + rod tsuite/shabu + naka itta + name order',
            ]),
            flags: Object.freeze(['domain_hallucination']),
            note: '腰入れ must not invent 插进去; real T.ochinpoJa入れて keeps insert',
        },
        {
            id: 'strip.mundaneJa.softAvInvent',
            kind: KIND.strip,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: null,
            zhLiteral: '好舒服',
            smokeTitles: Object.freeze(['IPZZ-957']),
            jaForbidHint: 'meal / corridor / hospital / greetings without feel/rod/insert/climax JA',
            pairedWith: Object.freeze(['remap.clinicalRod.toMeatRod', 'strip.koshiIre.inventInsert']),
            fixtureRefs: Object.freeze([
                'batch-engine-0829ipzz957: rod kuwaeru/sensei/hoshii + iku ikitaku/itchaimasu/ikimashita + irete ippai',
                'batch-engine-0829ipzz957-open: meal/corridor/hospital invent strip',
            ]),
            flags: Object.freeze(['domain_hallucination']),
            note: 'Soft-AV MT must not invent feel/sensei/insert/lewd ZH on mundane JA; hospital/meal openings prefer lexical gloss (repairMundaneJaMistranslation); real 気持ちいい/rod/irete keeps adult gloss',
        },
        {
            id: 'remap.dashite.nandemoIiAssertiveToQ',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'FIX.dashiteNandemoIiOkZh',
            smokeTitles: Object.freeze(['SAN-511']),
            jaRequireHint: '出しても何/なんでもいいですか + assertive ZH 可以射了 (no 吗)',
            jaForbidHint: '舌出して stretch; already-correct 可以射出来吗 / 怎样都行可以射吗',
            pairedWith: Object.freeze(['remap.dashite.tongueDashiteKeepStretch']),
            fixtureRefs: Object.freeze([
                'dashite-nandemo-ii-assertive: 出してもなんてもいいですか → not 可以射了',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Permission Q with 何でも must stay question oral ZH; MT「可以射了」drops 吗/何でも',
        },
        {
            id: 'remap.dete.iyaMasuNotShoot',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'FIX.iyaDeteMasuOkZh',
            smokeTitles: Object.freeze(['SAN-511']),
            jaRequireHint: 'いや出てますよ / 出てます without 出して/rod/semen + ZH 酱/射出来',
            jaForbidHint: '出して / rod JA / semen JA / ejac JA — keep climax 射出来',
            pairedWith: Object.freeze(['remap.dashite.stretchMisreadToShoot']),
            fixtureRefs: Object.freeze([
                'dete-nani-shoot-bleed: いや出てますよ / 何がですか → not 射',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Progressive 出てます + false 酱 must not climax-read as 射出来',
        },
        {
            id: 'strip.naniGa.shootBleed',
            kind: KIND.strip,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'FIX.naniGaDesuBadZh',
            smokeTitles: Object.freeze(['SAN-511']),
            jaRequireHint: '何がですか / なにがですか alone + ZH 射出…',
            jaForbidHint: '何が出て / 何を出して / ejac JA',
            pairedWith: Object.freeze(['remap.dete.iyaMasuNotShoot']),
            fixtureRefs: Object.freeze([
                'dete-nani-shoot-bleed: いや出てますよ / 何がですか → not 射',
            ]),
            flags: Object.freeze(['domain_hallucination']),
            note: 'Bare 何がですか must not inherit neighbor 射出 bleed',
        },
        {
            id: 'remap.dashite.stretchMisreadToShoot',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.shootOutZh',
            smokeTitles: Object.freeze(['SNOS-422']),
            jaRequireHint: '出して + ZH 伸出来 without 舌/ベロ/舌头',
            jaForbidHint: '舌出して / ベロ出して / ZH 舌头伸出来 keeps stretch',
            pairedWith: Object.freeze(['remap.dashite.tongueDashiteKeepStretch']),
            fixtureRefs: Object.freeze([
                'batch-engine-snos422: yamecha/sukicha nick + dashite stretch≠shoot + suki-drop',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Climax 出して misread as tongue 伸出来 → 射出来; opposing tongue 出して',
        },
        {
            id: 'remap.dashite.tongueDashiteKeepStretch',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhLiteral: '伸出来',
            smokeTitles: Object.freeze(['SNOS-422']),
            jaRequireHint: '舌出して / ベロ出して — keep 伸出来, not 射出来',
            jaForbidHint: 'いいよ出して / climax 出して without tongue',
            pairedWith: Object.freeze(['remap.dashite.stretchMisreadToShoot']),
            fixtureRefs: Object.freeze([
                'batch-engine-snos422: yamecha/sukicha nick + dashite stretch≠shoot + suki-drop',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Opposing: tongue stretch 出して must not be remapped to ejac by stretch.misread',
        },
        {
            id: 'remap.suki.glossCollapseRecover',
            kind: KIND.remap,
            layer: LAYER.core,
            reusable: true,
            zhLiteral: '喜欢',
            smokeTitles: Object.freeze(['SNOS-422']),
            jaRequireHint: '好き/すき/大好き + ZH mash 我你/太你了/最你 without 喜欢',
            jaForbidHint: '好きなように / 好き勝手 manner — do not invent romantic 喜欢',
            pairedWith: Object.freeze(['remap.suki.mannerSukiniYouKeep']),
            fixtureRefs: Object.freeze([
                'batch-engine-snos422: suki-gloss pronoun mash + manner keep',
            ]),
            flags: Object.freeze(['suki_gloss']),
            note: 'Dropped 好き leaves 我你/太你了 looking like pronoun chaos; restore 喜欢',
        },
        {
            id: 'remap.suki.mannerSukiniYouKeep',
            kind: KIND.remap,
            layer: LAYER.core,
            reusable: true,
            zhLiteral: '随心所欲',
            smokeTitles: Object.freeze(['PRED-904']),
            jaRequireHint: '好きなようにしてあげる manner — keep 随心所欲, not romantic 喜欢你',
            jaForbidHint: 'のことが好き / 大好き romantic',
            pairedWith: Object.freeze(['remap.suki.glossCollapseRecover']),
            fixtureRefs: Object.freeze([
                'batch-engine-snos422: suki-gloss pronoun mash + manner keep',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Opposing: manner 好きなように must not be rewritten by suki gloss recover',
        },
        {
            id: 'remap.dashite.discourseBringOut',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.takeOutZh',
            smokeTitles: Object.freeze([]),
            jaRequireHint: 'そんなの出してきて / どうした+出してきて without rod/semen/climax',
            jaForbidHint: '出してきて…んー or いっぱい出して / rod / 中に出',
            pairedWith: Object.freeze(['remap.dashite.kiteMoanToShoot']),
            fixtureRefs: Object.freeze([
                'discourse そんなの出してきて keeps bring-out, not 射出来',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Discourse bring-out 出してきて must not remap 拿出来→射出来; opposite of moan 出してきて…んー ejac',
        },
        {
            id: 'remap.dashite.kiteMoanToShoot',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.shootOutZh',
            smokeTitles: Object.freeze([]),
            jaRequireHint: '出してきて…んー / いっぱい出して without そんなの/どうした deixis',
            pairedWith: Object.freeze(['remap.dashite.discourseBringOut']),
            fixtureRefs: Object.freeze([
                'discourse そんなの出してきて keeps bring-out, not 射出来',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Keep ejac remap for moan 出してきて…んー and いっぱい出して; paired with discourse bring-out',
        },
        {
            id: 'remap.dashite.dashichattaSaidToShoot',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'FIX.dashichattaSaidOkZh',
            smokeTitles: Object.freeze(['ABF-396']),
            jaRequireHint: '出しちゃった/出ちゃった + 说出来了; no 声/名前 discourse',
            jaForbidHint: '声を出して / 名前を出して keep 说出来',
            pairedWith: Object.freeze(['remap.dashite.voiceDashiteKeepSay']),
            fixtureRefs: Object.freeze([
                'batch-engine-abf396: parasol/hisabisa/hand-gaman/dashite-said/iku-go/asr',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Past ejac 出しちゃった ≠ discourse 说出来了; opposing voice/name 出して',
        },
        {
            id: 'remap.dashite.voiceDashiteKeepSay',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhLiteral: '叫出来',
            smokeTitles: Object.freeze(['ABF-396']),
            jaRequireHint: '声を出して / 声出して discourse — keep say/cry ZH, not 射了',
            pairedWith: Object.freeze(['remap.dashite.dashichattaSaidToShoot']),
            fixtureRefs: Object.freeze([
                'batch-engine-abf396: parasol/hisabisa/hand-gaman/dashite-said/iku-go/asr',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Opposing: voice 出して must not be remapped to ejac by dashichatta rule',
        },
        {
            id: 'remap.hisabisa.greetingNotSex',
            kind: KIND.remap,
            layer: LAYER.core,
            reusable: true,
            zhRef: 'FIX.hisabisaMeetOkZh',
            smokeTitles: Object.freeze(['ABF-396']),
            jaRequireHint: '久しぶり greeting without sex/rod JA — 好久没见了 not 好久没做',
            jaForbidHint: 'ちん/セックス + 久しぶり may keep intimate gloss',
            pairedWith: Object.freeze(['remap.rod.hisabisaIntimate']),
            fixtureRefs: Object.freeze([
                'batch-engine-abf396: parasol/hisabisa/hand-gaman/dashite-said/iku-go/asr',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Greeting 久しぶり sexualized as 好久没做; opposing rod+久しぶり intimate',
        },
        {
            id: 'remap.rod.hisabisaIntimate',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.meatRodZh',
            smokeTitles: Object.freeze(['ABF-396']),
            jaRequireHint: 'ちん/チン + 久しぶり intimate touch gloss',
            pairedWith: Object.freeze(['remap.hisabisa.greetingNotSex']),
            fixtureRefs: Object.freeze([
                'batch-engine-0827waaa: rod possessive / 久しぶり / dashite manju',
                'batch-engine-abf396: parasol/hisabisa/hand-gaman/dashite-said/iku-go/asr',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Keep intimate long-time-no-touch when rod+久しぶり; opposing greeting-only',
        },
        {
            id: 'remap.iku.climaxNotLeave',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'FIX.ikuDameOkZh',
            smokeTitles: Object.freeze(['ABF-396']),
            jaRequireHint: 'short イク、だめ / 行く行く climax — 要去了 not 去吧',
            jaForbidHint: '買い物に行く / 一緒に行く travel leave',
            pairedWith: Object.freeze(['remap.iku.travelLeaveKeepGo']),
            fixtureRefs: Object.freeze([
                'batch-engine-abf396: parasol/hisabisa/hand-gaman/dashite-said/iku-go/asr',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Climax イク≠出门去吧; opposing shopping/travel 行く',
        },
        {
            id: 'remap.iku.travelLeaveKeepGo',
            kind: KIND.remap,
            layer: LAYER.core,
            reusable: true,
            zhLiteral: '一起去吧',
            smokeTitles: Object.freeze(['ABF-396']),
            jaRequireHint: '一緒に行く / 買い物に行く travel — keep 去吧',
            pairedWith: Object.freeze(['remap.iku.climaxNotLeave']),
            fixtureRefs: Object.freeze([
                'batch-engine-abf396: parasol/hisabisa/hand-gaman/dashite-said/iku-go/asr',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Opposing: travel 行く must not force climax 要去了',
        },
        {
            id: 'remap.culinary.softCheeseNotSoftware',
            kind: KIND.remap,
            layer: LAYER.core,
            reusable: true,
            zhLiteral: '软奶酪',
            smokeTitles: Object.freeze(['IPZZ-996']),
            jaRequireHint: 'スーパー/チーズ + ソフト — ZH 软件 → 软奶酪',
            jaForbidHint: 'ソフトウェア / アプリ / ゲームソフト keep IT sense',
            pairedWith: Object.freeze([]),
            fixtureRefs: Object.freeze([
                'IPZZ-996 samples: soft-cheese/spread/katai/zou-san/nipple-tian',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Grocery soft cheese ソフト ≠ software',
        },
        {
            id: 'remap.culinary.spreadNotPropagate',
            kind: KIND.remap,
            layer: LAYER.core,
            reusable: true,
            zhLiteral: '涂开',
            smokeTitles: Object.freeze(['IPZZ-996']),
            jaRequireHint: '広げ/広べ/塗 — ZH 广泛传播 → 涂开',
            pairedWith: Object.freeze([]),
            fixtureRefs: Object.freeze([
                'IPZZ-996 samples: soft-cheese/spread/katai/zou-san/nipple-tian',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'Food spread 広げたい ≠ mass-media 广泛传播',
        },
        {
            id: 'remap.elephant.zouSanToMeatRod',
            kind: KIND.remap,
            layer: LAYER.opaque,
            reusable: true,
            zhRef: 'T.meatRodZh',
            smokeTitles: Object.freeze(['IPZZ-996']),
            jaRequireHint: 'ゾウさん/ぞうさん euphemism — ZH 大象 → T.meatRodZh',
            pairedWith: Object.freeze(['strip.meatRod.hallucination']),
            fixtureRefs: Object.freeze([
                'IPZZ-996 samples: soft-cheese/spread/katai/zou-san/nipple-tian',
            ]),
            flags: Object.freeze(['domain_term']),
            note: 'ゾウさん is rod cue (jaHasRodCue); remap literal elephant without strip undoing',
        },
    ]);

    /**
     * @param {object} opaque
     * @param {string} ref e.g. "T.meatRodZh" | "FIX.maleGenitalOkZh"
     * @returns {string}
     */
    function resolveZhRef(opaque, ref) {
        const raw = String(ref || '').trim();
        if (!raw) return '';
        const m = raw.match(/^(T|FIX)\.([A-Za-z0-9_]+)$/);
        if (!m) return '';
        const bag = m[1] === 'T' ? opaque?.T : opaque?.FIX;
        return String(bag?.[m[2]] || '').trim();
    }

    /**
     * Resolve canonical defs against opaque tables.
     * @param {object} [opaque]
     * @returns {Array<object>}
     */
    function buildCanonicalIntents(opaque = {}) {
        const out = [];
        for (const def of CANONICAL_INTENT_DEFS) {
            const zhSurface = def.zhLiteral
                ? String(def.zhLiteral)
                : resolveZhRef(opaque, def.zhRef);
            if (!zhSurface && def.zhRef) {
                // Optional surfaces (e.g. cockZh may be absent) — skip silently
                continue;
            }
            if (!zhSurface && !def.zhRef && !def.zhLiteral) continue;
            const smokeTitles = def.smokeTitles
                ? [...def.smokeTitles]
                : (def.titles ? [...def.titles] : []);
            out.push(Object.freeze({
                ...def,
                reusable: def.reusable !== false,
                zhSurface,
                pairedWith: def.pairedWith ? [...def.pairedWith] : [],
                fixtureRefs: def.fixtureRefs ? [...def.fixtureRefs] : [],
                flags: def.flags ? [...def.flags] : [],
                smokeTitles,
                // Alias for older tooling; same provenance-only semantics
                titles: smokeTitles,
            }));
        }
        return out;
    }

    /**
     * Synthetic ASR intents from adult opaque pairs (to-side ZH/JA surfaces).
     * @param {object} [opaque]
     * @returns {Array<object>}
     */
    function buildAsrIntents(opaque = {}) {
        const pairs = typeof opaque.getAsrAdultDomainPairs === 'function'
            ? opaque.getAsrAdultDomainPairs()
            : [];
        const out = [];
        for (let i = 0; i < pairs.length; i += 1) {
            const p = pairs[i] || {};
            const from = String(p.from || p[0] || '').trim();
            const to = String(p.to || p[1] || '').trim();
            if (!from || !to) continue;
            out.push(Object.freeze({
                id: `asr.adult.${i}`,
                kind: KIND.asr,
                layer: LAYER.asr,
                zhSurface: to,
                from,
                to,
                pairedWith: [],
                fixtureRefs: [],
                flags: [],
                titles: [],
                note: 'Adult ASR domain pair (D01 merge source)',
            }));
        }
        return out;
    }

    /**
     * @param {object} [opaque]
     * @returns {Array<object>}
     */
    function buildAllIntents(opaque = {}) {
        return [...buildCanonicalIntents(opaque), ...buildAsrIntents(opaque)];
    }

    /**
     * Declared strip↔remap pairs that share a ZH surface (or are explicitly paired).
     * @param {Array<object>} intents
     * @returns {{ conflicts: object[], warnings: object[] }}
     */
    function analyzeDeclaredConflicts(intents = []) {
        const conflicts = [];
        const warnings = [];
        const byId = new Map(intents.map((i) => [i.id, i]));
        const seenPair = new Set();

        for (const a of intents) {
            if (a.kind !== KIND.strip && a.kind !== KIND.remap) continue;
            for (const peerId of (a.pairedWith || [])) {
                const b = byId.get(peerId);
                if (!b) {
                    warnings.push({
                        kind: 'missing_paired_intent',
                        severity: 'medium',
                        intentId: a.id,
                        pairedWith: peerId,
                        note: 'pairedWith points at an unknown intent id',
                    });
                    continue;
                }
                const key = [a.id, b.id].sort().join('|');
                if (seenPair.has(key)) continue;
                seenPair.add(key);

                const sameZh = a.zhSurface && b.zhSurface && a.zhSurface === b.zhSurface;
                const opposing = (a.kind === KIND.strip && b.kind === KIND.remap)
                    || (a.kind === KIND.remap && b.kind === KIND.strip);
                if (opposing) {
                    // Declared opposing pair is expected — emit as info-level "locked" conflict
                    // so tooling surfaces it without failing the ship-gate.
                    warnings.push({
                        kind: 'declared_opposing_pair',
                        severity: 'info',
                        zh: a.zhSurface || b.zhSurface || '',
                        a: [a.id],
                        b: [b.id],
                        fixtureRefs: [...new Set([...(a.fixtureRefs || []), ...(b.fixtureRefs || [])])],
                        sameZhSurface: !!sameZh,
                        note: sameZh
                            ? 'Declared strip↔remap on same ZH — fixtures must lock both directions'
                            : 'Declared strip↔remap pair (ZH surfaces differ) — keep both fixtures green',
                    });
                }
            }
        }

        // Undeclared: two canonical strip+remap share zhSurface without pairedWith link
        /** @type {Map<string, object[]>} */
        const zhMap = new Map();
        for (const i of intents) {
            if (i.kind !== KIND.strip && i.kind !== KIND.remap) continue;
            if (i.layer === LAYER.asr) continue;
            const zh = String(i.zhSurface || '').trim();
            if (!zh || zh.length < 2) continue;
            if (!zhMap.has(zh)) zhMap.set(zh, []);
            zhMap.get(zh).push(i);
        }
        for (const [zh, list] of zhMap) {
            const strips = list.filter((x) => x.kind === KIND.strip);
            const remaps = list.filter((x) => x.kind === KIND.remap);
            if (!strips.length || !remaps.length) continue;
            const linked = strips.some((s) => remaps.some((r) =>
                (s.pairedWith || []).includes(r.id) || (r.pairedWith || []).includes(s.id)));
            if (linked) continue;
            conflicts.push({
                kind: 'undeclared_strip_vs_remap_same_zh',
                severity: 'high',
                zh,
                a: strips.map((s) => s.id),
                b: remaps.map((r) => r.id),
                note: 'Strip and remap share ZH but are not linked via pairedWith — declare the pair or narrow one side',
            });
        }

        return { conflicts, warnings };
    }

    /**
     * ASR `to` overlapping strip/remap ZH surfaces (generalized meatRod case).
     * @param {Array<object>} intents
     * @returns {object[]}
     */
    function analyzeAsrSurfaceOverlaps(intents = []) {
        const warnings = [];
        const asr = intents.filter((i) => i.kind === KIND.asr);
        const zhIntents = intents.filter((i) =>
            (i.kind === KIND.strip || i.kind === KIND.remap) && i.zhSurface);
        for (const z of zhIntents) {
            const zh = z.zhSurface;
            const hits = asr.filter((a) => String(a.to || a.zhSurface || '').includes(zh));
            if (!hits.length) continue;
            warnings.push({
                kind: 'asr_to_overlaps_zh_intent',
                severity: z.kind === KIND.strip ? 'medium' : 'low',
                zh,
                intentId: z.id,
                intentKind: z.kind,
                asrCount: hits.length,
                asrIds: hits.slice(0, 8).map((h) => h.id),
                fixtureRefs: z.fixtureRefs || [],
                note: z.kind === KIND.strip
                    ? 'ASR domain `to` contains a strip-target ZH — lock strip + clinical remap fixtures'
                    : 'ASR domain `to` overlaps a remap ZH surface',
            });
        }
        return warnings;
    }

    /**
     * Canonical strip/remap/recover intents should document reusable JA/ZH conditions.
     * smokeTitles alone is not enough — that would look title-scoped.
     * @param {Array<object>} intents
     * @returns {object[]}
     */
    function analyzeReuseDiscipline(intents = []) {
        const warnings = [];
        for (const i of intents) {
            if (i.kind === KIND.asr) continue;
            if (i.layer === LAYER.asr) continue;
            if (i.reusable === false) {
                warnings.push({
                    kind: 'non_reusable_intent',
                    severity: 'high',
                    intentId: i.id,
                    smokeTitles: i.smokeTitles || i.titles || [],
                    note: 'Intent marked reusable:false — training must ship cross-title patterns only',
                });
                continue;
            }
            const hasCond = Boolean(
                String(i.jaRequireHint || '').trim()
                || String(i.jaForbidHint || '').trim(),
            );
            if (!hasCond && (i.kind === KIND.strip || i.kind === KIND.remap || i.kind === KIND.recover)) {
                warnings.push({
                    kind: 'missing_reuse_condition_hint',
                    severity: 'medium',
                    intentId: i.id,
                    smokeTitles: i.smokeTitles || i.titles || [],
                    note: 'Add jaRequireHint/jaForbidHint so the rule is documented as a reusable cue pattern, not a film patch',
                });
            }
        }
        return warnings;
    }

    /**
     * Ensure mocha it() titles referenced by intents still exist in the test source.
     * @param {Array<object>} intents
     * @param {string} testSource
     * @returns {object[]}
     */
    function analyzeMissingFixtureRefs(intents = [], testSource = '') {
        const src = String(testSource || '');
        if (!src) return [];
        const warnings = [];
        const seen = new Set();
        for (const i of intents) {
            for (const ref of (i.fixtureRefs || [])) {
                const key = String(ref || '').trim();
                if (!key || seen.has(key)) continue;
                seen.add(key);
                // Mocha titles appear as it('…') or it("…")
                const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const re = new RegExp(`it\\(\\s*['\`]${escaped}['\`]`);
                if (!re.test(src)) {
                    warnings.push({
                        kind: 'missing_fixture_ref',
                        severity: 'high',
                        fixtureRef: key,
                        intentIds: intents.filter((x) => (x.fixtureRefs || []).includes(key)).map((x) => x.id),
                        note: 'Intent fixtureRefs title not found in tests/mt-sanitize.test.js',
                    });
                }
            }
        }
        return warnings;
    }

    /**
     * Full intent-side analysis (no FIX heuristics).
     * @param {object} [opts]
     * @param {object} [opts.opaque]
     * @param {string} [opts.testSource]
     */
    function analyzeIntents(opts = {}) {
        const opaque = opts.opaque || {};
        const intents = buildAllIntents(opaque);
        const declared = analyzeDeclaredConflicts(intents);
        const reuseWarnings = analyzeReuseDiscipline(intents);
        const warnings = [
            ...declared.warnings,
            ...analyzeAsrSurfaceOverlaps(intents),
            ...reuseWarnings.filter((w) => w.severity !== 'high'),
            ...analyzeMissingFixtureRefs(intents, opts.testSource || ''),
        ];
        const conflicts = [
            ...declared.conflicts,
            ...reuseWarnings.filter((w) => w.severity === 'high'),
        ];
        // Promote missing fixture refs to conflicts (ship-gate blocking)
        for (const w of warnings.filter((x) => x.kind === 'missing_fixture_ref')) {
            conflicts.push({ ...w, severity: 'high' });
        }
        return {
            intents,
            conflicts,
            warnings: warnings.filter((w) => w.kind !== 'missing_fixture_ref'),
        };
    }

    /**
     * List explicit opposing pairs for docs / training UI.
     * @param {Array<object>} [intents]
     */
    function listOpposingPairs(intents = []) {
        const byId = new Map(intents.map((i) => [i.id, i]));
        const pairs = [];
        const seen = new Set();
        for (const a of intents) {
            for (const peerId of (a.pairedWith || [])) {
                const key = [a.id, peerId].sort().join('|');
                if (seen.has(key)) continue;
                seen.add(key);
                const b = byId.get(peerId);
                pairs.push({
                    a: a.id,
                    b: peerId,
                    zh: a.zhSurface || b?.zhSurface || '',
                    fixtureRefs: [...new Set([...(a.fixtureRefs || []), ...(b?.fixtureRefs || [])])],
                });
            }
        }
        return pairs;
    }

    return {
        KIND,
        LAYER,
        CANONICAL_INTENT_DEFS,
        resolveZhRef,
        buildCanonicalIntents,
        buildAsrIntents,
        buildAllIntents,
        analyzeDeclaredConflicts,
        analyzeAsrSurfaceOverlaps,
        analyzeMissingFixtureRefs,
        analyzeReuseDiscipline,
        analyzeIntents,
        listOpposingPairs,
    };
}));
