'use strict';

const assert = require('assert');
const falseDesu = require('../src/js/mt-false-name-desu-core');
const spoken = require('../src/js/mt-spoken-short-fill-zh-core');
const sanitize = require('../src/js/mt-sanitize-core');

describe('mt-false-name-desu-core (SNOS-511-class)', () => {
    it('glosses common-noun です instead of cast「我是…」', () => {
        assert.strictEqual(spoken.fillSpokenShortJaZh('動画です。'), '是视频');
        assert.strictEqual(spoken.fillSpokenShortJaZh('内緒です'), '保密');
        assert.strictEqual(spoken.fillSpokenShortJaZh('ハタチです'), '二十岁');
        assert.strictEqual(spoken.fillSpokenShortJaZh('日本人です'), '我是日本人');
        assert.strictEqual(spoken.fillSpokenShortJaZh('トミーです'), '我是汤米');
    });

    it('repairs shipped false intros and AV phonetic junk', () => {
        assert.strictEqual(
            sanitize.sanitizeMtCueText('我是動画', '動画です。', { avSoft: true }).text,
            '是视频',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('我是内绪', '内緒です', { avSoft: true }).text,
            '保密',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('艾布伊？', 'エブイ?', { avSoft: true }).text,
            'AV？',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('艾布伊可不会看', 'エヴには見ない', { avSoft: true }).text,
            'AV上不看',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('…', 'エブイ?', { avSoft: true }).text,
            'AV？',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('我是金曜日', '金曜日です', { avSoft: true }).text,
            '星期五',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('我是綺麗', '綺麗です', { avSoft: true }).text,
            '好漂亮',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('我是了解', '了解です。', { avSoft: true }).text,
            '了解了',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('我是名刺', '名刺です', { contentProfile: 'av_soft' }).text,
            '是名片',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('我是比奇奇', 'ビッチです', { contentProfile: 'av_soft' }).text,
            '是个坏女人',
        );
        assert.strictEqual(
            sanitize.sanitizeMtCueText('我是大凶中', '大凶中です。', { contentProfile: 'av_soft' }).text,
            '大凶',
        );
    });

    it('fillCastNameDesuZh rejects 動画 / ハタチ', () => {
        assert.strictEqual(falseDesu.fillCastNameDesuZh('動画'), null);
        assert.ok(falseDesu.fillNounDesuZh('動画です') === '是视频');
        assert.strictEqual(falseDesu.fillCastNameDesuZh('ハタチ'), null);
        assert.ok(falseDesu.fillCastNameDesuZh('トミー'));
    });
});
