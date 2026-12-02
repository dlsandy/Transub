/**
 * Stable device fingerprint for Advanced license binding.
 * Prefer OS machine id + dual-write (install dir + AppData) so path moves / reinstalls
 * keep the same deviceId when the machine identity is unchanged.
 */
const crypto = require('crypto');
const os = require('os');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { getWritableRoot, getLegacyUserDataRoot } = require('./app-paths');

const DEVICE_FILE = 'transub-advanced-device.json';
const FINGERPRINT_VERSION = 'transub-advanced-v2';

function hashId(parts) {
    return crypto.createHash('sha256').update(parts.filter(Boolean).join('|')).digest('hex').slice(0, 32);
}

function readWindowsMachineGuid() {
    try {
        const out = execFileSync(
            'reg',
            ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
            { encoding: 'utf8', timeout: 4000, windowsHide: true },
        );
        const m = /MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]+)/i.exec(String(out || ''));
        return m ? String(m[1] || '').trim() : '';
    } catch (_) {
        return '';
    }
}

function readDarwinPlatformUuid() {
    try {
        const out = execFileSync(
            'ioreg',
            ['-rd1', '-c', 'IOPlatformExpertDevice'],
            { encoding: 'utf8', timeout: 4000 },
        );
        const m = /"IOPlatformUUID"\s*=\s*"([^"]+)"/i.exec(String(out || ''));
        return m ? String(m[1] || '').trim() : '';
    } catch (_) {
        return '';
    }
}

function readLinuxMachineId() {
    for (const p of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
        try {
            if (!fs.existsSync(p)) continue;
            const id = String(fs.readFileSync(p, 'utf8') || '').trim();
            if (id) return id;
        } catch (_) { /* try next */ }
    }
    return '';
}

/**
 * Stable machine token (no NIC MAC / hostname / username — those drift on reinstall/VPN).
 */
function getStableMachineToken() {
    const platform = os.platform();
    if (platform === 'win32') return readWindowsMachineGuid();
    if (platform === 'darwin') return readDarwinPlatformUuid();
    if (platform === 'linux') return readLinuxMachineId();
    return '';
}

/** Legacy v1 fingerprint (MAC + hostname + user) — only used as last-resort fallback. */
function computeLegacyMachineFingerprint() {
    const nets = os.networkInterfaces() || {};
    let mac = '';
    for (const list of Object.values(nets)) {
        for (const n of list || []) {
            if (n && !n.internal && n.mac && n.mac !== '00:00:00:00:00:00') {
                mac = n.mac;
                break;
            }
        }
        if (mac) break;
    }
    return hashId([
        'transub-advanced-v1',
        os.hostname(),
        os.platform(),
        os.arch(),
        mac,
        typeof os.userInfo === 'function' ? (os.userInfo().username || '') : '',
    ]);
}

function computeMachineFingerprint() {
    const token = getStableMachineToken();
    if (token) {
        return hashId([FINGERPRINT_VERSION, os.platform(), os.arch(), token]);
    }
    return computeLegacyMachineFingerprint();
}

function deviceStorePaths() {
    const out = [];
    const seen = new Set();
    const push = (dir) => {
        const root = String(dir || '').trim();
        if (!root) return;
        const resolved = path.resolve(root);
        if (seen.has(resolved)) return;
        seen.add(resolved);
        out.push(path.join(resolved, DEVICE_FILE));
    };
    try { push(getWritableRoot()); } catch (_) { /* ignore */ }
    try { push(getLegacyUserDataRoot()); } catch (_) { /* ignore */ }
    return out;
}

function readDeviceFile(filePath) {
    try {
        if (!filePath || !fs.existsSync(filePath)) return null;
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const deviceId = String(parsed?.deviceId || '').trim();
        if (!deviceId) return null;
        return {
            deviceId,
            createdAt: parsed?.createdAt || null,
            version: parsed?.version || 1,
            path: filePath,
        };
    } catch (_) {
        return null;
    }
}

function readStoredDeviceRecord() {
    const records = deviceStorePaths().map(readDeviceFile).filter(Boolean);
    if (!records.length) return null;
    // Prefer oldest createdAt so path moves keep the original bind identity.
    records.sort((a, b) => {
        const ta = Date.parse(a.createdAt || '') || Number.MAX_SAFE_INTEGER;
        const tb = Date.parse(b.createdAt || '') || Number.MAX_SAFE_INTEGER;
        return ta - tb;
    });
    return records[0];
}

function writeStoredDeviceId(deviceId, createdAt = null) {
    const id = String(deviceId || '').trim();
    if (!id) return;
    const payload = `${JSON.stringify({
        version: 2,
        deviceId: id,
        createdAt: createdAt || new Date().toISOString(),
        fingerprint: FINGERPRINT_VERSION,
    }, null, 2)}\n`;
    for (const filePath of deviceStorePaths()) {
        try {
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            fs.writeFileSync(filePath, payload, 'utf8');
        } catch (_) { /* ignore single-path write failure */ }
    }
}

/**
 * Prefer persisted deviceId (dual-written). If missing, compute stable fingerprint and persist.
 * Always re-dual-write so AppData / install dir stay in sync after path moves.
 */
function getAdvancedDeviceId() {
    const stored = readStoredDeviceRecord();
    if (stored?.deviceId) {
        writeStoredDeviceId(stored.deviceId, stored.createdAt);
        return stored.deviceId;
    }
    const id = computeMachineFingerprint();
    writeStoredDeviceId(id);
    return id;
}

function getDeviceLabel() {
    try {
        return `${os.hostname()} (${os.platform()})`.slice(0, 64);
    } catch (_) {
        return 'device';
    }
}

/**
 * Support / diagnostics blob (no secrets). Safe to copy for unbind tickets.
 */
function getLicenseSupportDiagnostics({ licenseId = '', outTradeNo = '' } = {}) {
    let deviceId = '';
    try { deviceId = getAdvancedDeviceId(); } catch (_) { deviceId = ''; }
    return {
        deviceId,
        deviceLabel: getDeviceLabel(),
        licenseId: String(licenseId || '').trim(),
        outTradeNo: String(outTradeNo || '').trim(),
        platform: os.platform(),
        arch: os.arch(),
        hostname: (() => { try { return os.hostname(); } catch (_) { return ''; } })(),
        fingerprintVersion: FINGERPRINT_VERSION,
        hasMachineToken: !!getStableMachineToken(),
        storePaths: deviceStorePaths(),
    };
}

module.exports = {
    DEVICE_FILE,
    FINGERPRINT_VERSION,
    getAdvancedDeviceId,
    getDeviceLabel,
    computeMachineFingerprint,
    computeLegacyMachineFingerprint,
    getStableMachineToken,
    getLicenseSupportDiagnostics,
    deviceStorePaths,
};
