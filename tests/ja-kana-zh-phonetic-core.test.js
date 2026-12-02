'use strict';

const assert = require('assert');
const phonetic = require('../src/js/ja-kana-zh-phonetic-core');

describe('ja-kana-zh-phonetic-core', () => {
    it('maps short katakana cast stems to phonetic ZH', () => {
        assert.strictEqual(phonetic.kanaStemToPhoneticZh('カキ'), '卡基');
        assert.strictEqual(phonetic.kanaStemToPhoneticZh('トミー'), '托美');
        assert.strictEqual(phonetic.kanaStemToPhoneticZh('メイツミ'), '梅伊兹美');
        assert.strictEqual(phonetic.kanaStemToPhoneticZh(''), '');
        assert.strictEqual(phonetic.kanaStemToPhoneticZh('美咲'), '');
    });
});
