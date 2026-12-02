'use strict';

const assert = require('assert');
const sama = require('../src/js/mt-sama-honorific-core');
const sanitize = require('../src/js/mt-sanitize-core');
const spoken = require('../src/js/mt-spoken-short-fill-zh-core');

describe('mt-sama-honorific-core', () => {
    it('localizes leftover 様 to 大人 and keeps ですよね as 对吧', () => {
        const out = sama.repairSamaHonorificZh('関根様对吧？', '関根様ですよね?');
        assert.ok(out.changed);
        assert.strictEqual(out.text, '関根大人对吧？');
    });

    it('restores vocative Name様、Name様 redup', () => {
        const out = sama.repairSamaHonorificZh('関根大人', '関根様、関根様');
        assert.ok(out.changed);
        assert.strictEqual(out.text, '関根大人、関根大人');
        const afterCollapse = sama.restoreSamaVocativeRedupAfterCollapse('関根大人', '関根様、関根様');
        assert.ok(afterCollapse.changed);
        assert.strictEqual(afterCollapse.text, '関根大人、関根大人');
    });

    it('maps protected お客様 / お嬢様 without …大人', () => {
        const guest = sama.repairSamaHonorificZh('お客様请用', 'お客様どうぞ');
        assert.ok(/客人/.test(guest.text) && !/大人/.test(guest.text), guest.text);
        const lady = sama.repairSamaHonorificZh('お嬢様', 'お嬢様');
        assert.strictEqual(lady.text, '大小姐');
        const thanks = sama.repairSamaHonorificZh('ごちそうさま', 'ごちそうさま');
        assert.strictEqual(thanks.text, '多谢款待');
        const thanksBad = sama.repairSamaHonorificZh('ごちそう大人', 'ごちそうさま');
        assert.strictEqual(thanksBad.text, '多谢款待');
        const tsukare = sama.repairSamaHonorificZh('疲大人', '疲れ様');
        assert.strictEqual(tsukare.text, '辛苦了');
    });

    it('end-to-end sanitize + spoken fill', () => {
        const av = { avSoft: true };
        const desu = sanitize.sanitizeMtCueText('関根様对吧？', '関根様ですよね?', av);
        assert.ok(/関根大人对吧/.test(desu.text) && !/様/.test(desu.text), desu.text);
        const redup = sanitize.sanitizeMtCueText('関根大人', '関根様、関根様', av);
        assert.ok(/関根大人、関根大人/.test(redup.text), redup.text);
        const jaEcho = sanitize.sanitizeMtCueText('関根様、関根様', '関根様、関根様', av);
        assert.ok(/関根大人、関根大人/.test(jaEcho.text), jaEcho.text);
        assert.strictEqual(spoken.fillSpokenShortJaZh('関根様ですよね?'), '関根大人对吧？');
        assert.strictEqual(spoken.fillSpokenShortJaZh('関根様、関根様'), '関根大人、関根大人');
    });

    it('does not honorific-swap mid-clause JA (ご主人様にバレ…)', () => {
        const ja = 'ご主人様にバレちゃいますよ';
        const samaOut = sama.repairSamaHonorificZh(ja, ja);
        assert.strictEqual(samaOut.changed, false);
        assert.strictEqual(samaOut.text, ja);
        assert.strictEqual(spoken.fillSpokenShortJaZh(ja), '会被主人发现的哦');
        const av = { avSoft: true };
        const hit = sanitize.sanitizeMtCueText(ja, ja, av);
        assert.ok(/会被主人发现/.test(hit.text) && !/[ぁ-ん]/.test(hit.text), hit.text);
    });
});
