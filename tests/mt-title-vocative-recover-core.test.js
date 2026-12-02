'use strict';

const assert = require('assert');
const titleVoc = require('../src/js/mt-title-vocative-recover-core');
const sanitize = require('../src/js/mt-sanitize-core');

describe('mt-title-vocative-recover-core', () => {
    it('reinjects dropped 社長 / 部長 leading vocatives', () => {
        assert.strictEqual(
            titleVoc.repairDroppedTitleVocativeZh(
                '那件事我已经整理好了',
                '社長、例の件まとめておきました。',
            ).text,
            '社长，那件事我已经整理好了',
        );
        assert.strictEqual(
            titleVoc.repairDroppedTitleVocativeZh(
                '那件事我已经整理好了',
                '部長、例の件まとめておきました。',
            ).text,
            '部长，那件事我已经整理好了',
        );
        // Already present — no double inject
        assert.strictEqual(
            titleVoc.repairDroppedTitleVocativeZh(
                '社长，那件事我已经整理好了',
                '社長、例の件まとめておきました。',
            ).changed,
            false,
        );
        // Non-vocative mid subject — no lead comma → no match
        assert.strictEqual(
            titleVoc.repairDroppedTitleVocativeZh(
                '社长来了',
                '社長が来た。',
            ).changed,
            false,
        );
    });

    it('sanitizeMtCueText keeps / restores 社長 address', () => {
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '那件事我已经整理好了',
                '社長、例の件まとめておきました。',
                { avSoft: true },
            ).text,
            '社长，那件事我已经整理好了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '社长，那件事我已经整理好了',
                '社長、例の件まとめておきました。',
                { avSoft: true },
            ).text,
            '社长，那件事我已经整理好了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText(
                '那件事我已经整理好了',
                '部長、例の件まとめておきました。',
                { avSoft: true },
            ).text,
            '部长，那件事我已经整理好了',
        );
    });

    it('restores 社長、あの、手 underfill (not bare 那个)', () => {
        assert.strictEqual(
            titleVoc.repairTitleHesitationBodyZh('那个', '社長、あの、手').text,
            '社长，那个，手',
        );
        assert.strictEqual(
            titleVoc.repairTitleHesitationBodyZh('社长，那个', '社長、あの、手').text,
            '社长，那个，手',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('那个', '社長、あの、手', { avSoft: true }).text,
            '社长，那个，手',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('社长，那个，手', '社長、あの、手', { avSoft: true }).text,
            '社长，那个，手',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('…', '社長、あの、手', { avSoft: true }).text,
            '社长，那个，手',
        );
    });
});
