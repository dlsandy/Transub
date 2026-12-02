/**
 * Resolve next TDP pack semver (patch bump) from local shared/tdp artifacts.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

function parseSemver(raw) {
    const m = String(raw || '').trim().match(SEMVER_RE);
    if (!m) return null;
    return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

function formatSemver(v) {
    return `${v.major}.${v.minor}.${v.patch}`;
}

function compareSemver(a, b) {
    const pa = parseSemver(a);
    const pb = parseSemver(b);
    if (!pa && !pb) return 0;
    if (!pa) return -1;
    if (!pb) return 1;
    if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
    if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
    if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;
    return 0;
}

function bumpPatch(version) {
    const v = parseSemver(version) || { major: 1, minor: 0, patch: 0 };
    return formatSemver({ major: v.major, minor: v.minor, patch: v.patch + 1 });
}

/**
 * Collect known versions from manifest.json + tdp-X.Y.Z.tpack filenames.
 * @param {string} outDir
 * @returns {string[]}
 */
function collectKnownVersions(outDir) {
    const versions = [];
    const dir = String(outDir || '');
    if (!dir || !fs.existsSync(dir)) return versions;

    const manifestPath = path.join(dir, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
        try {
            const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
            const ver = String(raw?.latest?.version || '').trim();
            if (parseSemver(ver)) versions.push(ver);
        } catch { /* ignore */ }
    }

    const bundledStamp = path.join(dir, 'bundled-version.json');
    if (fs.existsSync(bundledStamp)) {
        try {
            const raw = JSON.parse(fs.readFileSync(bundledStamp, 'utf8'));
            const ver = String(raw?.version || '').trim();
            if (parseSemver(ver)) versions.push(ver);
        } catch { /* ignore */ }
    }

    const names = fs.readdirSync(dir);
    for (const name of names) {
        const m = String(name).match(/^tdp-(\d+\.\d+\.\d+)\.tpack$/i);
        if (m && parseSemver(m[1])) versions.push(m[1]);
    }

    const packsDir = path.join(dir, 'packs');
    if (fs.existsSync(packsDir)) {
        for (const name of fs.readdirSync(packsDir)) {
            const m = String(name).match(/^tdp-(\d+\.\d+\.\d+)\.tpack$/i);
            if (m && parseSemver(m[1])) versions.push(m[1]);
        }
    }

    return versions;
}

function latestKnownVersion(outDir, fallback = '1.0.0') {
    const versions = collectKnownVersions(outDir);
    if (!versions.length) return fallback;
    versions.sort(compareSemver);
    return versions[versions.length - 1];
}

/**
 * Next patch after the highest known local/CDN-staged version.
 * @param {string} outDir
 * @param {string} [fallbackBase='1.0.0']
 */
function resolveBumpedVersion(outDir, fallbackBase = '1.0.0') {
    return bumpPatch(latestKnownVersion(outDir, fallbackBase));
}

function shouldBumpVersion(value) {
    const v = String(value || '').trim().toLowerCase();
    return !v || v === 'bump' || v === 'auto' || v === 'patch';
}

module.exports = {
    parseSemver,
    formatSemver,
    compareSemver,
    bumpPatch,
    collectKnownVersions,
    latestKnownVersion,
    resolveBumpedVersion,
    shouldBumpVersion,
};
