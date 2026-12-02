const assert = require('assert');
const {
    classifyContentProfile,
    classifyBatchContentProfile,
    resolveItemSense,
    resolveContentProfileForJob,
    suggestPostReconstructMode,
    qcPresetForProfile,
    mergeQcOptsWithProfile,
    describeQcPresetHint,
    hasManualAudioProfile,
    mergeContentProfileOptions,
    mergeSenseOverrides,
    describeAudioMethod,
    describeSenseMtForUi,
    describeAutoSenseUi,
    guessLanguageFromName,
    shouldSniffSpokenLanguage,
    shouldPreferSniffLanguage,
    resolveSenseSniffWindow,
    extractAvCodes,
    priorFromMetaLanguage,
    refineSenseModels,
    recommendFormMtModel,
    hardwareMtTier,
    collectSenseSupportGaps,
    mergeSenseSupportGaps,
    sanitizeSakuraMtForLanguage,
    buildSenseMemoryKeys,
    applySenseMemoryToClassification,
    applyAcousticHints,
    isFilenameSenseConfident,
    isInstantAvSenseCandidate,
    shouldProbeAcoustic,
    shouldEscalateSenseDepth,
    promoteClassificationFromEvidence,
    resolveSenseFromClassification,
    isLikelyStandaloneAvCode,
    AV_SOFT_PATCH,
    FILM_PATCH,
    APPLY_CONFIDENCE,
    SENSE_OWNED_KEYS,
    PROFILE_OWNED_KEYS,
    optionPatchForProfile,
    pickSenseOverrides,
} = require('../src/js/content-profile-core');

describe('content-profile-core', () => {
    it('classifies Japanese AV product codes as av_soft', () => {
        const hit = classifyContentProfile({
            fileName: 'SSIS-001_uncensored.mp4',
            language: 'ja',
            durationSec: 7200,
        });
        assert.strictEqual(hit.profile, 'av_soft');
        assert.ok(hit.confidence >= APPLY_CONFIDENCE);
        assert.ok(hit.presetId === 'ja-av-anime-whisper-firered');
    });

    it('skips codec-looking product codes', () => {
        const hit = classifyContentProfile({
            fileName: 'movie_H264-1080.mkv',
            language: 'en',
        });
        assert.notStrictEqual(hit.profile, 'av_soft');
    });

    it('classifies BluRay / remux as film', () => {
        const hit = classifyContentProfile({
            fileName: 'Some.Movie.2020.1080p.BluRay.Remux.mkv',
            durationSec: 7200,
        });
        assert.strictEqual(hit.profile, 'film');
        assert.ok(hit.confidence >= 0.4);
    });

    it('classifies interview / podcast as talk', () => {
        const hit = classifyContentProfile({
            fileName: 'Tech_Podcast_Interview_Ep12.mp3',
        });
        assert.strictEqual(hit.profile, 'talk');
    });

    it('returns unknown for generic names', () => {
        const hit = classifyContentProfile({ fileName: 'video001.mp4' });
        assert.strictEqual(hit.profile, 'unknown');
    });

    it('batch consensus applies when profiles agree', () => {
        const batch = classifyBatchContentProfile([
            { path: 'F:/a/SSIS-100.mp4', durationSec: 7000 },
            { path: 'F:/a/SSIS-101.mp4', durationSec: 7100 },
        ], { language: 'ja' });
        assert.strictEqual(batch.profile, 'av_soft');
        assert.strictEqual(batch.mixed, false);
    });

    it('resolveItemSense applies soft patch when confidence high', () => {
        const base = {
            language: 'auto',
            task: 'translate',
            filmAudioEnhance: false,
            vadSensitive: false,
            engineVadModel: 'fsmn-vad',
            engineAsrModel: 'sensevoice-small',
        };
        const resolved = resolveItemSense(
            { path: 'FC2-PPV-1234567.mp4', durationSec: 5400 },
            base,
            { autoSense: true, advancedEntitled: true },
        );
        assert.strictEqual(resolved.action, 'apply');
        assert.strictEqual(resolved.adopted, true);
        assert.strictEqual(resolved.overrides.vadSensitive, true);
        assert.strictEqual(resolved.overrides.engineVadModel, 'whisperseg-asmr');
        assert.strictEqual(resolved.overrides.language, 'ja');
        assert.strictEqual(resolved.overrides.engineAsrModel, 'anime-whisper');
        assert.strictEqual(resolved.overrides.engineMtModel, 'sakura-galtransl-7b-q6k');
        assert.strictEqual(resolved.overrides.filmAudioEnhance, false);
        assert.strictEqual(resolved.overrides.contentProfile, 'av_soft');
        assert.strictEqual(resolved.overrides.strongAv, true);
        assert.strictEqual(base.vadSensitive, false, 'must not mutate base');
        assert.ok(SENSE_OWNED_KEYS.includes('language'));
        assert.ok(SENSE_OWNED_KEYS.includes('contentProfile'));
        assert.ok(PROFILE_OWNED_KEYS.includes('contentProfile'));
        const soft = optionPatchForProfile('av_soft', { task: 'translate' });
        assert.strictEqual(soft.contentProfile, 'av_soft');
        assert.strictEqual(soft.strongAv, true);
        const merged = mergeSenseOverrides(
            { postBatchInterjectionMode: 'clear' },
            pickSenseOverrides(soft),
        );
        assert.strictEqual(merged.contentProfile, 'av_soft');
        assert.strictEqual(merged.sakuraNsfwPrompt, true);
    });

    it('skips MT model override when task is transcribe', () => {
        const resolved = resolveItemSense(
            { path: 'SSIS-001.mp4', durationSec: 7200 },
            { language: 'ja', task: 'transcribe', filmAudioEnhance: false, vadSensitive: false, engineVadModel: 'fsmn-vad' },
            { autoSense: true, advancedEntitled: true },
        );
        assert.strictEqual(resolved.action, 'apply');
        assert.ok(!Object.prototype.hasOwnProperty.call(resolved.overrides, 'engineMtModel'));
    });

    it('recommendFormMtModel maps legacy engine mode to llm (no Opus)', () => {
        const rec = recommendFormMtModel({
            translateMode: 'engine',
            language: 'ja',
            device: 'cuda',
            installedModels: [
                { id: 'opus-mt-ja-zh', installed: true },
                { id: 'sakura-1.5b', installed: true },
            ],
        });
        assert.strictEqual(rec.mode, 'llm');
        assert.ok(!/opus/i.test(rec.preferId || ''));
    });

    it('recommendFormMtModel prefers Sakura for JA llm and respects low-vram tier', () => {
        const installed = [
            { id: 'sakura-1.5b', installed: true },
            { id: 'sakura-7b', installed: true },
            { id: 'qwen3-4b-abliterated', installed: true },
        ];
        const ja = recommendFormMtModel({
            translateMode: 'llm',
            language: 'ja',
            device: 'cuda',
            advancedEntitled: true,
            installedModels: installed,
        });
        assert.strictEqual(ja.id, 'sakura-1.5b');

        const low = recommendFormMtModel({
            translateMode: 'llm',
            language: 'ja',
            device: 'cuda_low_vram',
            advancedEntitled: true,
            installedModels: installed,
        });
        assert.strictEqual(low.id, 'sakura-1.5b');
        assert.strictEqual(hardwareMtTier('cuda_low_vram'), 'low');
    });

    it('recommendFormMtModel prefers general LLM for non-JA and Pro high-VRAM Sakura-7b', () => {
        const en = recommendFormMtModel({
            translateMode: 'llm',
            language: 'en',
            device: 'cuda',
            advancedEntitled: false,
            installedModels: [
                { id: 'sakura-1.5b', installed: true },
                { id: 'qwen3-4b-abliterated', installed: true },
                { id: 'qwen3-4b-abliterated', installed: true },
            ],
        });
        assert.ok(!/^sakura-/i.test(en.id));
        assert.ok(en.id === 'qwen3-4b-abliterated' || en.id === 'qwen3-4b-abliterated');

        const hi = recommendFormMtModel({
            translateMode: 'llm',
            language: 'ja',
            device: 'cuda',
            vramGb: 16,
            hwProfile: 'quality',
            advancedEntitled: true,
            installedModels: [
                { id: 'sakura-1.5b', installed: true },
                { id: 'sakura-7b', installed: true },
            ],
        });
        assert.strictEqual(hi.id, 'sakura-7b');
        assert.strictEqual(hardwareMtTier('cuda', 16, 'quality'), 'high');
        assert.strictEqual(hardwareMtTier('cuda', undefined, 'speed'), 'low');
    });

    it('adopts by default even when form already has manual audio profile', () => {
        const resolved = resolveItemSense(
            { path: 'SSIS-200.mp4' },
            { language: 'ja', task: 'translate', vadSensitive: true, engineVadModel: 'whisperseg-asmr' },
            { autoSense: true },
        );
        assert.strictEqual(resolved.action, 'apply');
        assert.strictEqual(resolved.adopted, true);
        assert.ok(/覆盖|采纳/.test(resolved.message));
    });

    it('adopts mid-confidence results by default', () => {
        const resolved = resolveItemSense(
            { path: 'product_demo_talk_show.mp4', durationSec: 600 },
            { language: 'zh', task: 'translate', filmAudioEnhance: false, vadSensitive: false },
            { autoSense: true, advancedEntitled: true },
        );
        if (resolved.classification?.profile && resolved.classification.profile !== 'unknown'
            && Object.keys(resolved.overrides || {}).length) {
            assert.strictEqual(resolved.adopted, true);
            assert.strictEqual(resolved.action, 'apply');
        }
    });

    it('does not auto-adopt when sense memory forceSuggest', () => {
        const resolved = resolveItemSense(
            { path: 'SSIS-200.mp4', durationSec: 7200 },
            { language: 'ja', task: 'translate', filmAudioEnhance: false, vadSensitive: false, engineVadModel: 'fsmn-vad' },
            {
                autoSense: true,
                advancedEntitled: true,
                memoryHits: [{ key: 'maker:ssis', profile: 'av_soft', prefer: false }],
            },
        );
        assert.strictEqual(resolved.classification.profile, 'av_soft');
        assert.strictEqual(resolved.adopted, false);
        assert.strictEqual(resolved.action, 'suggest');
        assert.ok(/未自动采纳/.test(resolved.message));
    });

    it('skips when autoSense is off', () => {
        const resolved = resolveItemSense(
            { path: 'SSIS-200.mp4' },
            { language: 'ja' },
            { autoSense: false },
        );
        assert.strictEqual(resolved.action, 'skip');
        assert.strictEqual(resolved.adopted, false);
    });

    it('film free fallback when Advanced not entitled', () => {
        const resolved = resolveItemSense(
            { path: 'Feature.Film.BluRay.Remux.mkv', durationSec: 8000 },
            { language: 'en', filmAudioEnhance: false },
            { autoSense: true, advancedEntitled: false },
        );
        assert.strictEqual(resolved.action, 'apply');
        assert.strictEqual(resolved.overrides.filmAudioEnhance, false);
        assert.strictEqual(resolved.overrides.audioLightDenoise, true);
    });

    it('mergeSenseOverrides only touches sense-owned keys', () => {
        const out = mergeSenseOverrides(
            { task: 'translate', device: 'cuda', language: 'auto', vadSensitive: false },
            { ...AV_SOFT_PATCH, task: 'transcribe', device: 'cpu' },
        );
        assert.strictEqual(out.task, 'translate');
        assert.strictEqual(out.device, 'cuda');
        assert.strictEqual(out.language, 'ja');
        assert.strictEqual(out.vadSensitive, true);
        assert.strictEqual(out.sakuraNsfwPrompt, true);
        assert.strictEqual(AV_SOFT_PATCH.sakuraNsfwPrompt, true);
    });

    it('detects manual audio profile helpers', () => {
        assert.ok(hasManualAudioProfile({ filmAudioEnhance: true }));
        assert.ok(hasManualAudioProfile({ engineVadModel: 'whisperseg-asmr' }));
        assert.ok(!hasManualAudioProfile({ engineVadModel: 'fsmn-vad' }));
    });

    it('merge only touches owned keys', () => {
        const { options, appliedKeys } = mergeContentProfileOptions(
            { task: 'translate', device: 'cuda', vadSensitive: false },
            { ...AV_SOFT_PATCH, task: 'transcribe' },
        );
        assert.strictEqual(options.task, 'translate');
        assert.ok(appliedKeys.includes('vadSensitive'));
        assert.ok(!appliedKeys.includes('task'));
    });

    it('suggests reconstruct mode after batch', () => {
        assert.strictEqual(suggestPostReconstructMode({ profile: 'film', task: 'translate' }).mode, 'film');
        assert.strictEqual(suggestPostReconstructMode({ profile: 'av_soft', task: 'dual' }).mode, 'basic');
        assert.strictEqual(suggestPostReconstructMode({ profile: 'unknown', task: 'translate' }).mode, 'none');
    });

    it('provides QC presets by content profile', () => {
        const film = qcPresetForProfile('film');
        assert.strictEqual(film.retranscribeConnected, false);
        assert.strictEqual(film.removeNoise, false);
        assert.strictEqual(film.maxCps, 18);
        const talk = qcPresetForProfile('talk');
        assert.strictEqual(talk.intensity, 'medium');
        assert.ok(talk.maxCps <= 16);
        const merged = mergeQcOptsWithProfile({ maxCps: 22 }, 'film');
        assert.strictEqual(merged.maxCps, 22);
        assert.strictEqual(merged.retranscribeConnected, false);
        assert.ok(describeQcPresetHint('film').includes('影视') || describeQcPresetHint('film').includes('CPS'));
    });

    it('describes audio method from options', () => {
        assert.strictEqual(describeAudioMethod({ filmAudioEnhance: true }).id, 'film_enhance');
        assert.strictEqual(describeAudioMethod({ vadSensitive: true }).id, 'sensitive');
        assert.strictEqual(describeAudioMethod({}).short, '默认');
    });

    it('describeSenseMtForUi hides Sakura when smart translate is on', () => {
        const overrides = { engineMtModel: 'sakura-1.5b' };
        assert.strictEqual(
            describeSenseMtForUi(overrides, { task: 'translate', translateMode: 'smart' }),
            '混合翻译',
        );
        assert.strictEqual(
            describeSenseMtForUi(overrides, { task: 'dual', smartTranslate: true }),
            '混合翻译',
        );
        assert.strictEqual(
            describeSenseMtForUi(overrides, { task: 'translate', translateMode: 'dialog' }),
            '智能翻译',
        );
        assert.strictEqual(
            describeSenseMtForUi(overrides, { task: 'translate', translateMode: 'llm' }),
            'sakura-1.5b',
        );
        assert.strictEqual(
            describeSenseMtForUi(overrides, { task: 'transcribe', translateMode: 'smart' }),
            '',
        );
    });

    it('builds auto-sense UI summary', () => {
        const sensing = describeAutoSenseUi({
            autoEnabled: true,
            sensingCount: 2,
            adoptedCount: 0,
            doneCount: 0,
            itemCount: 5,
        });
        assert.strictEqual(sensing.tone, 'apply');
        assert.ok(/感知中/.test(sensing.chipLabel));

        const off = describeAutoSenseUi({ autoEnabled: false });
        assert.strictEqual(off.tone, 'off');
        assert.ok(/关/.test(off.chipLabel));
    });

    it('keeps known AV maker codes even without JA language', () => {
        const hit = classifyContentProfile({ fileName: 'SSIS-001.mp4' });
        assert.strictEqual(hit.profile, 'av_soft');
        assert.ok(hit.strongAv);
        assert.ok(hit.confidence >= APPLY_CONFIDENCE);
    });

    it('keeps AV when known maker coexists with unrelated words', () => {
        const hit = classifyContentProfile({
            fileName: 'SSIS-270_介绍_uncensored.mp4',
            language: 'ja',
        });
        assert.strictEqual(hit.profile, 'av_soft');
        assert.ok(hit.strongAv);
    });

    it('classifies shop product intro as talk, not AV', () => {
        const hit = classifyContentProfile({
            path: 'd:/SUSEMSE天猫旗舰店/SL105纯色/视频/ABF-270 产品介绍.mp4',
            language: 'zh',
            durationSec: 180,
        });
        assert.strictEqual(hit.profile, 'talk');
        assert.ok(!hit.strongAv);
    });

    it('legacy resolveContentProfileForJob still works for single item', () => {
        const resolved = resolveContentProfileForJob(
            [{ path: 'MIDV-123.mp4', durationSec: 7200 }],
            { language: 'ja', task: 'translate', filmAudioEnhance: false, vadSensitive: false, engineVadModel: 'fsmn-vad' },
            { autoSense: true, advancedEntitled: true },
        );
        assert.strictEqual(resolved.action, 'apply');
        assert.strictEqual(resolved.classification.profile, 'av_soft');
        assert.strictEqual(resolved.adopted, true);
    });

    it('guesses language from kana / hangul / AV cues', () => {
        const ja = guessLanguageFromName('日本語レッスン.mp4');
        assert.strictEqual(ja.language, 'ja');
        const ko = guessLanguageFromName('한국어강의.mp4');
        assert.strictEqual(ko.language, 'ko');
        const av = guessLanguageFromName('SSIS-001.mp4');
        assert.strictEqual(av.language, 'ja');
        const zh = guessLanguageFromName('权力的游戏.mkv');
        assert.strictEqual(zh.language, 'zh');
        const en = guessLanguageFromName('Game of Thrones.mkv');
        assert.strictEqual(en.language, 'en');
        assert.ok(en.reason.includes('拉丁'));
        const avMixed = guessLanguageFromName('Hot Scene SSIS-001.mp4');
        assert.strictEqual(avMixed.language, 'ja');
        assert.ok(avMixed.reason.includes('软声'));
    });

    it('recognizes numbered amateur series codes (200GANA, 300MIUM)', () => {
        const paths = [
            'hhd800.com@200GANA-3420.mp4',
            '200GANA-3420.mp4',
            '300MIUM-123.mp4',
            '261ARA-456.mp4',
        ];
        for (const fileName of paths) {
            const codes = extractAvCodes(fileName.replace(/\.[^.]+$/, ''));
            assert.ok(codes.some((c) => c.known), `${fileName} should match a known maker`);
            const lang = guessLanguageFromName(fileName);
            assert.strictEqual(lang.language, 'ja', fileName);
            const hit = classifyContentProfile({ fileName, language: 'auto' });
            assert.strictEqual(hit.profile, 'av_soft', fileName);
            assert.ok(hit.strongAv, fileName);
        }
    });

    it('reads known maker codes from parent folder when file is renamed', () => {
        const path = 'e:/迅雷下载/200GANA-3420/test.mp4';
        const lang = guessLanguageFromName(path);
        assert.strictEqual(lang.language, 'ja');
        assert.ok(lang.reason.includes('软声'));
        const hit = classifyContentProfile({ path, language: 'auto' });
        assert.strictEqual(hit.profile, 'av_soft');
        assert.ok(hit.strongAv);
        assert.ok(hit.reasons.some((r) => /GANA/i.test(r)));
    });

    it('treats bare English container tags as weak meta priors', () => {
        const en = priorFromMetaLanguage('eng');
        assert.strictEqual(en.language, 'en');
        assert.ok(en.confidence < 0.65);
        const ja = priorFromMetaLanguage('jpn');
        assert.strictEqual(ja.language, 'ja');
        assert.ok(ja.confidence >= 0.65);
        // Exotic container tags must not become sense priors
        assert.strictEqual(priorFromMetaLanguage('nn'), null);
        assert.strictEqual(priorFromMetaLanguage('de'), null);
    });

    it('shouldPreferSniffLanguage defers weak sniff to stronger name prior', () => {
        const namePrior = { language: 'ja', confidence: 0.58, reason: '软声语境先验' };
        assert.strictEqual(
            shouldPreferSniffLanguage({ language: 'en', confidence: 0.53 }, namePrior, { skippedIntro: true }),
            false,
        );
        // AV 番号 prior: English sniff (opening BGM / wrong LID) must not override Japanese
        assert.strictEqual(
            shouldPreferSniffLanguage({ language: 'en', confidence: 0.7 }, namePrior, { skippedIntro: true }),
            false,
        );
        assert.strictEqual(
            shouldPreferSniffLanguage({ language: 'en', confidence: 0.92 }, namePrior, { skippedIntro: true }),
            false,
        );
        // Exotic ISO codes never win
        assert.strictEqual(
            shouldPreferSniffLanguage({ language: 'nn', confidence: 0.95 }, namePrior, { skippedIntro: true }),
            false,
        );
        assert.strictEqual(
            shouldPreferSniffLanguage({ language: 'ja', confidence: 0.53 }, namePrior, { skippedIntro: true }),
            false,
        );
        assert.strictEqual(
            shouldPreferSniffLanguage({ language: 'en', confidence: 0.55 }, null, { skippedIntro: true }),
            true,
        );
        // Intro-region samples need a higher bar
        assert.strictEqual(
            shouldPreferSniffLanguage({ language: 'en', confidence: 0.55 }, null, { skippedIntro: false }),
            false,
        );
        assert.strictEqual(
            shouldPreferSniffLanguage({ language: 'en', confidence: 0.65 }, null, { skippedIntro: false }),
            true,
        );
        assert.strictEqual(
            shouldPreferSniffLanguage({ language: 'ja', confidence: 0.75 }, null, { skippedIntro: true }),
            false,
        );
        assert.strictEqual(
            shouldPreferSniffLanguage(
                { language: 'ja', confidence: 0.75 },
                { language: 'en', confidence: 0.55, reason: '文件名拉丁片名' },
                { skippedIntro: true },
            ),
            false,
        );
        assert.strictEqual(
            shouldPreferSniffLanguage(
                { language: 'ja', confidence: 0.85 },
                { language: 'en', confidence: 0.55, reason: '文件名拉丁片名' },
                { skippedIntro: true },
            ),
            true,
        );
    });

    it('resolveSenseSniffWindow skips typical opening titles', () => {
        const longAv = resolveSenseSniffWindow({ durationSec: 7200 });
        assert.ok(longAv.startSec >= 60);
        assert.ok(longAv.startSec <= 180);
        assert.strictEqual(longAv.skippedIntro, true);
        assert.strictEqual(longAv.durationSec, 12);

        const unknown = resolveSenseSniffWindow({ durationSec: 0 });
        assert.strictEqual(unknown.startSec, 60);
        assert.strictEqual(unknown.skippedIntro, true);

        const short = resolveSenseSniffWindow({ durationSec: 40 });
        assert.ok(short.startSec > 0);
        assert.ok(short.startSec < 40);
        assert.strictEqual(short.skippedIntro, false);
    });

    it('shouldSniffSpokenLanguage skips when form or meta/name strong', () => {
        assert.strictEqual(shouldSniffSpokenLanguage({}, { language: 'ja' }), false);
        assert.strictEqual(shouldSniffSpokenLanguage({
            metaLanguage: 'ja',
            metaConfidence: 0.82,
        }, { language: 'auto' }), false);
        assert.strictEqual(shouldSniffSpokenLanguage({
            metaLanguage: 'en',
            metaConfidence: 0.4,
        }, { language: 'auto' }), true);
        assert.strictEqual(shouldSniffSpokenLanguage({
            nameLanguage: 'ja',
            nameConfidence: 0.72,
        }, { language: 'auto' }), false);
        assert.strictEqual(shouldSniffSpokenLanguage({}, { language: 'auto' }), true);
    });

    it('skips deep probes when filename classification is confident', () => {
        const av = classifyContentProfile({
            fileName: 'SSIS-001_uncensored.mp4',
            language: 'ja',
        });
        assert.ok(isFilenameSenseConfident(av));
        assert.ok(isInstantAvSenseCandidate(av));
        assert.strictEqual(shouldSniffSpokenLanguage({
            profile: av.profile,
            profileConfidence: av.confidence,
            strongAv: av.strongAv,
        }, { language: 'auto' }), false);
        assert.strictEqual(shouldSniffSpokenLanguage({
            profile: av.profile,
            profileConfidence: av.confidence,
            strongAv: av.strongAv,
            forceDeep: true,
        }, { language: 'auto' }), true);
        assert.strictEqual(shouldProbeAcoustic({
            profile: av.profile,
            strongAv: av.strongAv,
            confidence: av.confidence,
        }), false);

        const film = classifyContentProfile({
            fileName: 'Movie.Title.2020.1080p.BluRay.x264.mp4',
        });
        assert.ok(film.profile === 'film');
        assert.ok(isFilenameSenseConfident(film));
        assert.strictEqual(isInstantAvSenseCandidate(film), false);
        assert.strictEqual(shouldSniffSpokenLanguage({
            profile: film.profile,
            profileConfidence: film.confidence,
        }, { language: 'auto' }), false);
        assert.strictEqual(shouldProbeAcoustic({
            profile: film.profile,
            confidence: film.confidence,
        }), false);

        const weak = classifyContentProfile({ fileName: 'clip_001.mp4' });
        assert.strictEqual(isFilenameSenseConfident(weak), false);
        assert.strictEqual(isInstantAvSenseCandidate(weak), false);
        assert.strictEqual(shouldSniffSpokenLanguage({
            profile: weak.profile,
            profileConfidence: weak.confidence,
        }, { language: 'auto' }), true);
        assert.strictEqual(shouldProbeAcoustic({
            profile: weak.profile || 'unknown',
            confidence: weak.confidence,
        }), true);
        assert.strictEqual(shouldEscalateSenseDepth(weak, { depth: 'quick' }), true);
        assert.strictEqual(shouldEscalateSenseDepth(weak, { depth: 'deep' }), false);
        assert.strictEqual(shouldEscalateSenseDepth(av, { depth: 'quick' }), false);
        assert.strictEqual(shouldEscalateSenseDepth(film, { depth: 'quick' }), false);
    });

    it('promotes unknown classification from deep acoustic / duration evidence', () => {
        const unknown = classifyContentProfile({ fileName: 'clip_001.mp4' });
        assert.strictEqual(unknown.profile, 'unknown');

        const music = promoteClassificationFromEvidence(unknown, {
            acoustic: { hint: 'music', musicLikely: true },
        });
        assert.ok(music.promoted);
        assert.strictEqual(music.classification.profile, 'film');
        assert.ok(music.classification.confidence >= APPLY_CONFIDENCE);

        const softJa = promoteClassificationFromEvidence(unknown, {
            acoustic: { hint: 'soft', softSparse: true },
            language: 'ja',
            languageConfidence: 0.8,
        });
        assert.ok(softJa.promoted);
        assert.strictEqual(softJa.classification.profile, 'av_soft');

        const softEn = promoteClassificationFromEvidence(unknown, {
            acoustic: { softSparse: true },
            language: 'en',
            languageConfidence: 0.8,
        });
        assert.ok(softEn.promoted);
        assert.strictEqual(softEn.classification.profile, 'talk');

        const softAuto = promoteClassificationFromEvidence(unknown, {
            acoustic: { softSparse: true },
            language: 'auto',
            languageConfidence: 0,
            durationSec: 3600,
        });
        assert.ok(softAuto.promoted);
        assert.notStrictEqual(softAuto.classification.profile, 'av_soft');
        assert.strictEqual(softAuto.classification.profile, 'film');

        const longLang = promoteClassificationFromEvidence(unknown, {
            language: 'en',
            languageConfidence: 0.85,
            durationSec: 100 * 60,
        });
        assert.ok(longLang.promoted);
        assert.strictEqual(longLang.classification.profile, 'film');

        const adopted = resolveSenseFromClassification(music.classification, {
            language: 'auto',
            task: 'transcribe',
        }, { advancedEntitled: true });
        assert.strictEqual(adopted.action, 'apply');
        assert.strictEqual(adopted.adopted, true);
        assert.ok(Object.keys(adopted.overrides || {}).length > 0);
    });

    it('recognizes anime / variety name cues', () => {
        const anime = classifyContentProfile({ fileName: 'Cool.Anime.OVA.1080p.mkv' });
        assert.strictEqual(anime.profile, 'film');
        const variety = classifyContentProfile({ fileName: '今晚综艺特辑.mp4' });
        assert.strictEqual(variety.profile, 'talk');
    });

    it('marks known 番号 as instant AV sense candidates', () => {
        const codes = [
            'SSIS-001.mp4',
            'MIDV-123_1080p.mkv',
            'hhd800.com@200GANA-3420.mp4',
            'F:/AV/FC2-PPV-1234567.mp4',
            'ABF-372.mp4',
            'CJOD-522.mp4',
            'SONE-855.mp4',
            'MNGS-057.mp4',
            'e:/迅雷下载/MNGS-057.mp4',
        ];
        for (const fileName of codes) {
            const hit = classifyContentProfile({ path: fileName, fileName });
            assert.ok(isInstantAvSenseCandidate(hit), fileName);
            assert.ok(hit.strongAv, fileName);
            assert.strictEqual(hit.profile, 'av_soft', fileName);
        }
        assert.strictEqual(
            isInstantAvSenseCandidate(classifyContentProfile({ fileName: 'lecture_sku_A12.mp4' })),
            false,
        );
    });

    it('treats standalone unknown 番号 as JA AV (not English talk)', () => {
        const path = 'e:/迅雷下载/MNGS-057.mp4';
        const hit = classifyContentProfile({ path });
        assert.strictEqual(hit.profile, 'av_soft');
        assert.ok(hit.strongAv);
        assert.ok(isInstantAvSenseCandidate(hit));
        const lang = guessLanguageFromName(path);
        assert.strictEqual(lang?.language, 'ja');
        assert.ok(Number(lang?.confidence) >= 0.65);
        // Opening BGM English sniff must not override AV 番号 prior
        assert.strictEqual(shouldPreferSniffLanguage(
            { language: 'en', confidence: 0.8 },
            lang,
            { skippedIntro: true, avLikely: true },
        ), false);
        const softEn = promoteClassificationFromEvidence(
            { profile: 'unknown', confidence: 0, reasons: [], scores: {} },
            {
                acoustic: { softSparse: true },
                language: 'en',
                languageConfidence: 0.8,
                path,
                avLikely: true,
            },
        );
        assert.ok(softEn.promoted);
        assert.strictEqual(softEn.classification.profile, 'av_soft');
        // Deny obvious non-AV CODE patterns
        assert.strictEqual(
            isLikelyStandaloneAvCode({ prefix: 'vol', num: '01', known: false }, 'VOL-01.mp4'),
            false,
        );
        assert.strictEqual(
            isLikelyStandaloneAvCode({ prefix: 'ab', num: '12', known: false }, 'AB-12.mp4'),
            false,
        );
    });

    it('loads opaque AV maker prefixes beyond the inline fallback', () => {
        const { KNOWN_AV_MAKERS } = require('../src/js/content-profile-core');
        assert.ok(KNOWN_AV_MAKERS.has('ssis'));
        assert.ok(KNOWN_AV_MAKERS.has('abf'), 'opaque list should include ABF');
        assert.ok(KNOWN_AV_MAKERS.has('cjod'), 'opaque list should include CJOD');
        assert.ok(KNOWN_AV_MAKERS.size >= 100);
    });

    it('refineSenseModels prefers GalTransl/Sakura chain for JA AV when installed', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'ja',
                engineAsrModel: 'whisper-large-v3-turbo',
                engineMtModel: 'opus-mt-ja-zh',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                installedModels: [
                    { id: 'whisper-ja-1.5b', installed: true },
                    { id: 'sakura-1.5b', installed: true },
                    { id: 'opus-mt-ja-zh', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineAsrModel, 'whisper-ja-1.5b');
        assert.strictEqual(overrides.engineMtModel, 'sakura-1.5b');
    });

    it('refineSenseModels prefers anime-whisper over JA 1.5B for AV soft', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'ja',
                engineAsrModel: 'whisper-large-v3-turbo',
                engineMtModel: 'opus-mt-ja-zh',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                installedModels: [
                    { id: 'reazonspeech-k2', installed: true },
                    { id: 'qwen3-asr-0.6b', installed: true },
                    { id: 'kotoba-whisper-v2.0-faster', installed: true },
                    { id: 'anime-whisper', installed: true },
                    { id: 'whisper-ja-1.5b', installed: true },
                    { id: 'sakura-1.5b', installed: true },
                    { id: 'opus-mt-ja-zh', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineAsrModel, 'anime-whisper');
        assert.strictEqual(overrides.engineMtModel, 'sakura-1.5b');
    });

    it('refineSenseModels prefers GalTransl Q6 on high VRAM for AV soft', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'ja',
                engineAsrModel: 'anime-whisper',
                engineMtModel: 'sakura-1.5b',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                device: 'cuda',
                vramGb: 16,
                hwProfile: 'quality',
                installedModels: [
                    { id: 'anime-whisper', installed: true },
                    { id: 'sakura-galtransl-7b-q6k', installed: true },
                    { id: 'sakura-galtransl-7b', installed: true },
                    { id: 'sakura-7b', installed: true },
                    { id: 'sakura-1.5b', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineMtModel, 'sakura-galtransl-7b-q6k');
    });

    it('refineSenseModels prefers GalTransl over Hy-MT2 for av_soft when both installed', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'ja',
                engineAsrModel: 'anime-whisper',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                presetId: 'ja-av-anime-whisper-firered',
                device: 'cuda',
                vramGb: 16,
                installedModels: [
                    { id: 'anime-whisper', installed: true },
                    { id: 'hy-mt2-7b', installed: true },
                    { id: 'sakura-galtransl-7b-q6k', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineMtModel, 'sakura-galtransl-7b-q6k');
    });

    it('recommendFormMtModel prefers GalTransl over Hy-MT2 for smart hybrid when installed', () => {
        const rec = recommendFormMtModel({
            translateMode: 'smart',
            language: 'ja',
            profile: 'av_soft',
            installedModels: [
                { id: 'hy-mt2-7b', installed: true },
                { id: 'sakura-galtransl-7b', installed: true },
            ],
        });
        assert.strictEqual(rec.preferId, 'sakura-galtransl-7b');
        assert.match(rec.reason, /混合翻译/);
    });

    it('refineSenseModels skips GalTransl Q6 on mid tier for AV soft', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'ja',
                engineAsrModel: 'anime-whisper',
                engineMtModel: 'sakura-1.5b',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                device: 'cuda',
                vramGb: 8,
                installedModels: [
                    { id: 'anime-whisper', installed: true },
                    { id: 'sakura-galtransl-7b-q6k', installed: true },
                    { id: 'sakura-galtransl-7b', installed: true },
                    { id: 'sakura-1.5b', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineMtModel, 'sakura-galtransl-7b');
    });

    it('refineSenseModels keeps GalTransl as declared target when neither installed', () => {
        const { overrides, notes } = refineSenseModels(
            {
                language: 'ja',
                engineMtModel: 'opus-mt-ja-zh',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                installedModels: [
                    { id: 'sensevoice-small', installed: true },
                    { id: 'fsmn-vad', installed: true },
                ],
            },
        );
        // Mid-tier default (no VRAM) skips Q6 → GalTransl IQ4 first.
        assert.strictEqual(overrides.engineMtModel, 'sakura-galtransl-7b');
        assert.ok(notes.some((n) => /sakura-galtransl-7b/i.test(n)));
    });

    it('refineSenseModels prefers GalTransl over installed Opus for JA AV', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'ja',
                engineAsrModel: 'whisper-large-v3-turbo',
                engineMtModel: 'opus-mt-ja-zh',
                engineVadModel: 'whisperseg-asmr',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                installedModels: [
                    { id: 'whisper-ja-1.5b', installed: true },
                    { id: 'whisper-large-v3-turbo', installed: true },
                    { id: 'opus-mt-ja-zh', installed: true },
                    { id: 'fsmn-vad', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineAsrModel, 'whisper-ja-1.5b');
        assert.strictEqual(overrides.engineMtModel, 'sakura-galtransl-7b');
    });

    it('refineSenseModels declares GalTransl for JA soft when model catalog is empty', () => {
        const { overrides } = refineSenseModels(
            { language: 'ja', engineMtModel: 'sakura-1.5b' },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                installedModels: [],
            },
        );
        assert.strictEqual(overrides.engineMtModel, 'sakura-galtransl-7b');
    });

    it('refineSenseModels keeps GalTransl pending for soft AV when only general LLM installed', () => {
        const { overrides, notes } = refineSenseModels(
            {
                language: 'ja',
                engineMtModel: 'opus-mt-ja-zh',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                installedModels: [
                    { id: 'qwen3-4b-abliterated', installed: true },
                    { id: 'opus-mt-ja-zh', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineMtModel, 'sakura-galtransl-7b');
        assert.ok(notes.some((n) => /待下载|sakura-galtransl/i.test(n)));
    });

    it('refineSenseModels never selects Sakura for non-Japanese film', () => {
        const { overrides, notes } = refineSenseModels(
            {
                language: 'en',
                engineMtModel: 'sakura-1.5b',
                sakuraNsfwPrompt: true,
            },
            {
                profile: 'film',
                language: 'en',
                task: 'translate',
                installedModels: [
                    { id: 'sakura-1.5b', installed: true },
                    { id: 'opus-mt-en-zh', installed: true },
                    { id: 'whisper-large-v3-turbo', installed: true },
                ],
            },
        );
        assert.ok(!/^sakura-/i.test(String(overrides.engineMtModel || '')));
        assert.ok(!Object.prototype.hasOwnProperty.call(overrides, 'engineMtModel')
            || !/^opus-mt-/i.test(String(overrides.engineMtModel || '')));
        assert.strictEqual(overrides.sakuraNsfwPrompt, false);
        assert.ok(notes.some((n) => /非日语|Sakura/i.test(n)));
    });

    it('refineSenseModels prefers LLM over Opus for English film', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'en',
                engineMtModel: 'opus-mt-en-zh',
            },
            {
                profile: 'film',
                language: 'en',
                task: 'translate',
                installedModels: [
                    { id: 'qwen3-4b-abliterated', installed: true },
                    { id: 'opus-mt-en-zh', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineMtModel, 'qwen3-4b-abliterated');
    });

    it('refineSenseModels rejects Sakura for av_soft when language is English', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'en',
                engineMtModel: 'sakura-1.5b',
                sakuraNsfwPrompt: true,
            },
            {
                profile: 'av_soft',
                language: 'en',
                task: 'translate',
                installedModels: [
                    { id: 'sakura-1.5b', installed: true },
                    { id: 'qwen3-4b-abliterated', installed: true },
                    { id: 'opus-mt-en-zh', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineMtModel, 'qwen3-4b-abliterated');
        assert.strictEqual(overrides.sakuraNsfwPrompt, false);
    });

    it('sanitizeSakuraMtForLanguage strips form Sakura when language is non-ja', () => {
        const { options, changed, note } = sanitizeSakuraMtForLanguage(
            { language: 'en', engineMtModel: 'sakura-1.5b', sakuraNsfwPrompt: true },
            'en',
        );
        assert.strictEqual(changed, true);
        assert.ok(!/^sakura-/i.test(String(options.engineMtModel || '')));
        assert.ok(!/^opus-mt-/i.test(String(options.engineMtModel || '')));
        assert.strictEqual(options.sakuraNsfwPrompt, false);
        assert.ok(/非日语/.test(note));
    });

    it('sanitizeSakuraMtForLanguage prefers LLM when installed for non-ja', () => {
        const { options, changed } = sanitizeSakuraMtForLanguage(
            { language: 'en', engineMtModel: 'sakura-1.5b' },
            'en',
            { installedModels: [{ id: 'qwen3-4b-abliterated', installed: true }] },
        );
        assert.strictEqual(changed, true);
        assert.strictEqual(options.engineMtModel, 'qwen3-4b-abliterated');
    });

    it('sanitizeSakuraMtForLanguage keeps Sakura for Japanese', () => {
        const { options, changed } = sanitizeSakuraMtForLanguage(
            { language: 'ja', engineMtModel: 'sakura-1.5b' },
            'ja',
        );
        assert.strictEqual(changed, false);
        assert.strictEqual(options.engineMtModel, 'sakura-1.5b');
    });

    it('sanitizeSakuraMtForLanguage keeps LN-Korean for Korean→ZH', () => {
        const { options, changed } = sanitizeSakuraMtForLanguage(
            {
                language: 'ko',
                subtitleTargetLang: 'zh-Hans',
                engineMtModel: 'sakura-ln-korean-7b',
            },
            'ko',
        );
        assert.strictEqual(changed, false);
        assert.strictEqual(options.engineMtModel, 'sakura-ln-korean-7b');
    });

    it('sanitizeSakuraMtForLanguage swaps JA Sakura to LN-Korean when KO source installed', () => {
        const { options, changed } = sanitizeSakuraMtForLanguage(
            {
                language: 'ko',
                subtitleTargetLang: 'zh-Hans',
                engineMtModel: 'sakura-1.5b',
            },
            'ko',
            {
                installedModels: [
                    { id: 'sakura-ln-korean-7b', installed: true },
                    { id: 'sakura-1.5b', installed: true },
                ],
            },
        );
        assert.strictEqual(changed, true);
        assert.strictEqual(options.engineMtModel, 'sakura-ln-korean-7b');
    });

    it('refineSenseModels prefers LN-Korean for Korean→ZH', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'ko',
                subtitleTargetLang: 'zh-Hans',
                engineMtModel: 'sakura-1.5b',
            },
            {
                profile: 'film',
                language: 'ko',
                task: 'translate',
                installedModels: [
                    { id: 'sakura-1.5b', installed: true },
                    { id: 'sakura-ln-korean-7b', installed: true },
                    { id: 'qwen3-4b-abliterated', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineMtModel, 'sakura-ln-korean-7b');
    });

    it('refineSenseModels prefers LN-ko2ja for Korean→JA', () => {
        const { overrides } = refineSenseModels(
            {
                language: 'ko',
                subtitleTargetLang: 'ja',
                engineMtModel: 'translategemma-4b',
            },
            {
                profile: 'film',
                language: 'ko',
                task: 'translate',
                installedModels: [
                    { id: 'sakura-ln-ko2ja-14b', installed: true },
                    { id: 'translategemma-4b', installed: true },
                ],
            },
        );
        assert.strictEqual(overrides.engineMtModel, 'sakura-ln-ko2ja-14b');
    });

    it('sanitizeSakuraMtForLanguage strips Sakura when 成片 is English (source ja)', () => {
        const { options, changed, note } = sanitizeSakuraMtForLanguage(
            {
                language: 'ja',
                engineMtModel: 'sakura-1.5b',
                subtitleTargetLang: 'en',
                smartTranslateHybridMt: true,
            },
            'ja',
            { installedModels: [
                { id: 'qwen3-4b-abliterated', installed: true },
                { id: 'translategemma-4b', installed: true },
            ] },
        );
        assert.strictEqual(changed, true);
        assert.ok(!/sakura/i.test(String(options.engineMtModel || '')));
        assert.strictEqual(options.smartTranslateHybridMt, true);
        assert.ok(/成片|English|非中文/i.test(note));
    });

    it('collectSenseSupportGaps does not prefer Sakura for English film', () => {
        const { preferred } = collectSenseSupportGaps(
            {
                language: 'en',
                engineAsrModel: 'whisper-large-v3-turbo',
                engineMtModel: 'qwen3-4b-abliterated',
            },
            {
                profile: 'film',
                language: 'en',
                task: 'translate',
                installedModels: [
                    { id: 'sakura-1.5b', installed: true },
                    { id: 'opus-mt-en-zh', installed: true },
                    { id: 'whisper-large-v3-turbo', installed: true },
                ],
            },
        );
        const mtIds = preferred.filter((p) => p.role === 'mt').map((p) => p.id);
        assert.ok(!mtIds.some((id) => /^sakura-/i.test(id)));
        assert.ok(!mtIds.some((id) => /^opus-mt-/i.test(id)));
        assert.ok(mtIds.some((id) => /qwen/i.test(id)));
    });

    it('refineSenseModels drops missing VAD to fallback', () => {
        const { overrides } = refineSenseModels(
            { engineVadModel: 'whisperseg-asmr', vadSensitive: true },
            {
                profile: 'av_soft',
                task: 'translate',
                installedModels: [{ id: 'fsmn-vad', installed: true }],
            },
        );
        assert.strictEqual(overrides.engineVadModel, 'fsmn-vad');
        assert.strictEqual(overrides.vadSensitive, false);
    });

    it('refineSenseModels keeps missing ASR as pending instead of clearing', () => {
        const { overrides, notes } = refineSenseModels(
            { engineAsrModel: 'whisper-large-v3-turbo', language: 'ja' },
            {
                profile: 'film',
                language: 'ja',
                task: 'translate',
                installedModels: [{ id: 'fsmn-vad', installed: true }],
            },
        );
        assert.strictEqual(overrides.engineAsrModel, 'whisper-large-v3-turbo');
        assert.ok(notes.some((n) => /待下载|未安装/.test(n)));
    });

    it('refineSenseModels declares LLM pending for non-JA when none installed', () => {
        const { overrides, notes } = refineSenseModels(
            {
                language: 'en',
                engineMtModel: 'sakura-1.5b',
                sakuraNsfwPrompt: true,
            },
            {
                profile: 'film',
                language: 'en',
                task: 'translate',
                installedModels: [
                    { id: 'sakura-1.5b', installed: true },
                    { id: 'opus-mt-en-zh', installed: true },
                ],
            },
        );
        assert.ok(!/^sakura-/i.test(String(overrides.engineMtModel || '')));
        assert.ok(!/^opus-mt-/i.test(String(overrides.engineMtModel || '')));
        assert.ok(overrides.engineMtModel, 'must declare a sense MT target');
        assert.ok(notes.some((n) => /待下载|推理/.test(n)));
        assert.strictEqual(overrides.sakuraNsfwPrompt, false);
    });

    it('collectSenseSupportGaps lists preferred AV models when missing', () => {
        const { missing } = collectSenseSupportGaps(
            {
                language: 'ja',
                engineAsrModel: 'whisper-large-v3-turbo',
                engineVadModel: 'fsmn-vad',
                vadSensitive: false,
                engineMtModel: 'opus-mt-ja-zh',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                installedModels: [
                    { id: 'whisper-large-v3-turbo', installed: true },
                    { id: 'fsmn-vad', installed: true },
                    { id: 'opus-mt-ja-zh', installed: true },
                ],
            },
        );
        const ids = missing.map((m) => m.id);
        assert.ok(ids.includes('anime-whisper'));
        assert.ok(ids.includes('whisperseg-asmr'));
        assert.ok(ids.includes('sakura-galtransl-7b'));
        assert.ok(!ids.includes('hy-mt2-7b'));
    });

    it('collectSenseSupportGaps treats JA 1.5B as satisfying av_soft preference', () => {
        const { missing } = collectSenseSupportGaps(
            { language: 'ja', filmAudioEnhance: false },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                installedModels: [
                    { id: 'whisper-ja-1.5b', installed: true },
                    { id: 'whisperseg-asmr', installed: true },
                    { id: 'sakura-1.5b', installed: true },
                ],
            },
        );
        assert.strictEqual(missing.length, 0);
    });

    it('collectSenseSupportGaps treats Sakura 7B as satisfying soft MT preference', () => {
        const { missing } = collectSenseSupportGaps(
            { language: 'ja', filmAudioEnhance: false },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                installedModels: [
                    { id: 'whisper-ja-1.5b', installed: true },
                    { id: 'whisperseg-asmr', installed: true },
                    { id: 'sakura-7b', installed: true },
                ],
            },
        );
        assert.strictEqual(missing.length, 0);
    });

    it('collectSenseSupportGaps skips MT when smart translate is on', () => {
        const { preferred, missing } = collectSenseSupportGaps(
            {
                language: 'ja',
                engineAsrModel: 'whisper-large-v3-turbo',
                engineVadModel: 'fsmn-vad',
                vadSensitive: false,
                engineMtModel: 'sakura-1.5b',
            },
            {
                profile: 'av_soft',
                language: 'ja',
                task: 'translate',
                translateMode: 'smart',
                installedModels: [
                    { id: 'whisper-ja-1.5b', installed: true },
                    { id: 'whisperseg-asmr', installed: true },
                ],
            },
        );
        assert.ok(!preferred.some((m) => m.role === 'mt'));
        assert.ok(!missing.some((m) => m.id === 'sakura-1.5b'));
    });

    it('collectSenseSupportGaps flags Demucs for film enhance', () => {
        const { missing } = collectSenseSupportGaps(
            {
                filmAudioEnhance: true,
                engineAsrModel: 'whisper-large-v3-turbo',
            },
            {
                profile: 'film',
                task: 'transcribe',
                installedModels: [{ id: 'whisper-large-v3-turbo', installed: true }],
                demucsReady: false,
            },
        );
        assert.ok(missing.some((m) => m.kind === 'demucs'));
    });

    it('mergeSenseSupportGaps dedupes by kind:id', () => {
        const merged = mergeSenseSupportGaps([
            { missing: [{ id: 'sakura-1.5b', kind: 'model', label: 'a' }] },
            [{ id: 'sakura-1.5b', kind: 'model', label: 'b' }, { id: 'demucs', kind: 'demucs', label: 'c' }],
        ]);
        assert.strictEqual(merged.length, 2);
        assert.strictEqual(merged[0].label, 'a');
    });

    it('builds sense memory keys from folder and maker', () => {
        const keys = buildSenseMemoryKeys('F:/Media/JAV/SSIS-001.mp4');
        assert.ok(keys.some((k) => k.startsWith('folder:')));
        assert.ok(keys.includes('maker:ssis'));
    });

    it('applies sense memory prefer / avoid', () => {
        const base = classifyContentProfile({ fileName: 'video001.mp4' });
        const preferred = applySenseMemoryToClassification(base, [
            { key: 'folder:x', profile: 'film', prefer: true, hits: 2 },
        ]);
        assert.strictEqual(preferred.classification.profile, 'film');
        assert.ok(preferred.forceAdopt);

        const avoided = applySenseMemoryToClassification(
            classifyContentProfile({ fileName: 'Movie.BluRay.mkv', durationSec: 7200 }),
            [{ key: 'folder:y', profile: 'film', prefer: false, hits: 1 }],
        );
        assert.ok(avoided.forceSuggest);
    });

    it('applies acoustic music/soft hints', () => {
        const music = applyAcousticHints(
            { filmAudioEnhance: false },
            { musicLikely: true, hint: 'music' },
            { profile: 'film', advancedEntitled: true },
        );
        assert.strictEqual(music.overrides.filmAudioEnhance, false);
        assert.strictEqual(music.overrides.audioLightDenoise, true);
        assert.ok(music.notes.some((n) => /Demucs|轻度降噪/.test(n)));

        const soft = applyAcousticHints(
            { vadSensitive: false, audioLightDenoise: true },
            { softSparse: true, hint: 'soft' },
            { profile: 'av_soft', advancedEntitled: true },
        );
        assert.strictEqual(soft.overrides.vadSensitive, true);
        assert.strictEqual(soft.overrides.audioLightDenoise, false);

        const softTen = applyAcousticHints(
            { engineVadModel: 'ten-vad', vadThreshold: 0.4, audioLightDenoise: true },
            { softSparse: true, hint: 'soft' },
            { profile: 'av_soft' },
        );
        assert.strictEqual(softTen.overrides.engineVadModel, 'ten-vad');
        assert.strictEqual(softTen.overrides.vadThreshold, 0.35);
        assert.strictEqual(softTen.overrides.audioLightDenoise, false);

        const softFire = applyAcousticHints(
            { engineVadModel: 'firered-vad', vadThreshold: 0.4 },
            { softSparse: true, hint: 'soft' },
            { profile: 'av_soft' },
        );
        assert.strictEqual(softFire.overrides.vadThreshold, 0.30);
    });

    it('FILM_PATCH keeps film VAD without Demucs', () => {
        assert.strictEqual(FILM_PATCH.filmAudioEnhance, false);
        assert.strictEqual(FILM_PATCH.audioLightDenoise, true);
        assert.strictEqual(FILM_PATCH.vadThreshold, 0.55);
        assert.strictEqual(FILM_PATCH.vadMinSpeechDurationMs, 350);
        assert.strictEqual(FILM_PATCH.vadMinSilenceDurationMs, 280);
        assert.strictEqual(FILM_PATCH.hallucinationSilenceThreshold, 2);
    });

    it('resolveItemSense film never enables Demucs even when Pro entitled', () => {
        const resolved = resolveItemSense(
            { path: 'Feature.Film.BluRay.Remux.mkv', durationSec: 8000 },
            { language: 'en', filmAudioEnhance: false },
            { autoSense: true, advancedEntitled: true },
        );
        assert.strictEqual(resolved.action, 'apply');
        assert.strictEqual(resolved.overrides.filmAudioEnhance, false);
        assert.strictEqual(resolved.overrides.audioLightDenoise, true);
    });
});
