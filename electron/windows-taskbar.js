'use strict';

/**
 * Windows taskbar / Jump List identity for Transub.
 *
 * When running via `npm start`, the process image is electron.exe (icon may be
 * patched). Without window AppDetails, the taskbar Jump List shows "Electron"
 * and relaunching opens a blank Electron shell (no main script).
 *
 * Also clears Electron's default application menu (About Electron / DevTools).
 */

const APP_USER_MODEL_ID = 'com.transub.app';
const DEFAULT_DISPLAY_NAME = 'Transub 字幕工厂';

/**
 * Quote a single Windows command-line argument for ShellExecute / CreateProcess.
 * @param {string} value
 * @returns {string}
 */
function quoteWindowsCmdArg(value) {
    const s = String(value ?? '');
    if (!s) return '""';
    if (!/[\s"]/u.test(s)) return s;
    return `"${s.replace(/"/g, '\\"')}"`;
}

/**
 * @param {{
 *   execPath?: string,
 *   appPath?: string,
 *   isPackaged?: boolean,
 * }} [opts]
 * @returns {string}
 */
function buildWindowsRelaunchCommand(opts = {}) {
    const execPath = String(opts.execPath || process.execPath || '').trim();
    if (!execPath) return '';
    if (opts.isPackaged) {
        return quoteWindowsCmdArg(execPath);
    }
    const appPath = String(opts.appPath || '').trim();
    if (!appPath) return quoteWindowsCmdArg(execPath);
    return `${quoteWindowsCmdArg(execPath)} ${quoteWindowsCmdArg(appPath)}`;
}

/**
 * @param {{
 *   appId?: string,
 *   displayName?: string,
 *   execPath?: string,
 *   appPath?: string,
 *   isPackaged?: boolean,
 *   appIconPath?: string | null,
 *   appIconIndex?: number,
 * }} [opts]
 * @returns {import('electron').AppDetailsOptions}
 */
function buildWindowsAppDetailsOptions(opts = {}) {
    const details = {
        appId: String(opts.appId || APP_USER_MODEL_ID),
        relaunchDisplayName: String(opts.displayName || DEFAULT_DISPLAY_NAME),
        relaunchCommand: buildWindowsRelaunchCommand({
            execPath: opts.execPath,
            appPath: opts.appPath,
            isPackaged: !!opts.isPackaged,
        }),
    };
    const iconPath = opts.appIconPath != null ? String(opts.appIconPath).trim() : '';
    if (iconPath) {
        details.appIconPath = iconPath;
        details.appIconIndex = Number.isFinite(opts.appIconIndex) ? Number(opts.appIconIndex) : 0;
    }
    return details;
}

/**
 * Replace Electron's default File/Edit/View/Help menu (About Electron, etc.).
 * Window-specific menus (subtitle editor `win.setMenu`) stay intact.
 */
function installApplicationMenu() {
    const { Menu, app } = require('electron');
    if (process.platform === 'darwin') {
        const name = app.getName() || DEFAULT_DISPLAY_NAME;
        Menu.setApplicationMenu(Menu.buildFromTemplate([
            {
                label: name,
                submenu: [
                    {
                        label: `关于 ${name}`,
                        click: () => {
                            try {
                                require('./about-window').openAboutWindow(app);
                            } catch (_) { /* ignore */ }
                        },
                    },
                    { type: 'separator' },
                    { role: 'hide' },
                    { role: 'hideOthers' },
                    { role: 'unhide' },
                    { type: 'separator' },
                    { role: 'quit' },
                ],
            },
            { role: 'editMenu' },
            { role: 'windowMenu' },
        ]));
        return;
    }
    Menu.setApplicationMenu(null);
}

/**
 * Stamp taskbar Jump List relaunch identity onto a BrowserWindow (Windows only).
 * @param {import('electron').BrowserWindow | null | undefined} win
 * @param {{ editor?: boolean }} [opts]
 */
function applyWindowsAppDetails(win, opts = {}) {
    if (process.platform !== 'win32') return;
    if (!win || win.isDestroyed?.()) return;
    if (typeof win.setAppDetails !== 'function') return;

    const { app } = require('electron');
    let appIconPath = '';
    try {
        const icons = require('./icons');
        appIconPath = opts.editor ? icons.getEditorIconPath() : icons.getAppIconPath();
    } catch (_) { /* ignore */ }

    let displayName = DEFAULT_DISPLAY_NAME;
    try {
        displayName = app.getName() || displayName;
    } catch (_) { /* ignore */ }

    let appPath = '';
    try {
        appPath = app.getAppPath();
    } catch (_) { /* ignore */ }

    const details = buildWindowsAppDetailsOptions({
        appId: APP_USER_MODEL_ID,
        displayName,
        execPath: process.execPath,
        appPath,
        isPackaged: !!app.isPackaged,
        appIconPath,
    });

    try {
        win.setAppDetails(details);
    } catch (_) { /* ignore */ }
}

module.exports = {
    APP_USER_MODEL_ID,
    DEFAULT_DISPLAY_NAME,
    quoteWindowsCmdArg,
    buildWindowsRelaunchCommand,
    buildWindowsAppDetailsOptions,
    installApplicationMenu,
    applyWindowsAppDetails,
};
