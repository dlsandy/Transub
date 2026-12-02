'use strict';

const assert = require('assert');
const {
    APP_USER_MODEL_ID,
    quoteWindowsCmdArg,
    buildWindowsRelaunchCommand,
    buildWindowsAppDetailsOptions,
} = require('../electron/windows-taskbar');

describe('windows-taskbar', () => {
    it('quotes command args with spaces and embeds', () => {
        assert.strictEqual(quoteWindowsCmdArg('C:\\Transub3'), 'C:\\Transub3');
        assert.strictEqual(quoteWindowsCmdArg('C:\\Program Files\\Transub'), '"C:\\Program Files\\Transub"');
        assert.strictEqual(quoteWindowsCmdArg('a"b'), '"a\\"b"');
        assert.strictEqual(quoteWindowsCmdArg(''), '""');
    });

    it('builds packaged relaunch as the product exe only', () => {
        const cmd = buildWindowsRelaunchCommand({
            execPath: 'F:\\Apps\\transub.exe',
            appPath: 'F:\\Apps\\resources\\app.asar',
            isPackaged: true,
        });
        assert.strictEqual(cmd, 'F:\\Apps\\transub.exe');
    });

    it('builds unpackaged relaunch as electron.exe + app path', () => {
        const cmd = buildWindowsRelaunchCommand({
            execPath: 'F:\\Transub3\\node_modules\\electron\\dist\\electron.exe',
            appPath: 'F:\\Transub3',
            isPackaged: false,
        });
        assert.strictEqual(
            cmd,
            'F:\\Transub3\\node_modules\\electron\\dist\\electron.exe F:\\Transub3',
        );
    });

    it('builds AppDetails that pin Transub identity for Jump List', () => {
        const details = buildWindowsAppDetailsOptions({
            displayName: 'Transub 字幕工厂',
            execPath: 'F:\\Transub3\\node_modules\\electron\\dist\\electron.exe',
            appPath: 'F:\\Transub3',
            isPackaged: false,
            appIconPath: 'F:\\Transub3\\electron\\app.ico',
        });
        assert.strictEqual(details.appId, APP_USER_MODEL_ID);
        assert.strictEqual(details.relaunchDisplayName, 'Transub 字幕工厂');
        assert.ok(details.relaunchCommand.includes('electron.exe'));
        assert.ok(details.relaunchCommand.includes('F:\\Transub3'));
        assert.strictEqual(details.appIconPath, 'F:\\Transub3\\electron\\app.ico');
        assert.strictEqual(details.appIconIndex, 0);
    });
});
