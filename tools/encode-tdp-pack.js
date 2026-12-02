#!/usr/bin/env node
/**
 * Build / sign TDP language data pack (neutral name .tpack).
 *
 * Usage:
 *   node tools/encode-tdp-pack.js --version=bump
 *   node tools/encode-tdp-pack.js --version=1.0.0 --sign
 *   node tools/encode-tdp-pack.js --version=bump --sign-if-key --manifest-out=dist/tdp/manifest.json
 *
 * Private key: TRANSUB_TDP_PRIVATE_KEY_PKCS8_B64 or .tdp-private.b64
 *
 * Build hook: `npm run ensure:bundled-tdp` uses --version=bump --sign-if-key so every
 * dist build refreshes shared/tdp/tdp-bundled.tpack (L01/P01/D01/O01) into the installer.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const tdpPack = require('../src/js/tdp-pack-core');
const tdpCrypto = require('../src/js/tdp-crypto-core');
const {
    shouldBumpVersion,
    resolveBumpedVersion,
} = require('./tdp-version-bump');

const DEFAULT_TZ1 = path.join(root, 'src', 'js', 'tone-adapt.tz1');
const DEFAULT_AM1 = path.join(root, 'src', 'js', 'av-makers.am1');
const DEFAULT_DOMAIN = path.join(root, 'shared', 'ja-asr-domain-fixes.json');
const DEFAULT_OUT_DIR = path.join(root, 'shared', 'tdp');
const DEFAULT_PRIVATE = path.join(root, '.tdp-private.b64');

function parseArgs(argv) {
    const out = {
        version: 'bump',
        sign: false,
        signIfKey: false,
        outDir: DEFAULT_OUT_DIR,
        manifestOut: '',
        tz1: DEFAULT_TZ1,
        am1: DEFAULT_AM1,
        domain: DEFAULT_DOMAIN,
        minAppVersion: '3.0.0',
        notes: '',
        notesSet: false,
        cdnBase: 'https://www.transub.cc/tdp',
        stageDist: false,
    };
    for (const a of argv) {
        if (a === '--sign') out.sign = true;
        else if (a === '--sign-if-key') out.signIfKey = true;
        else if (a === '--bump' || a === '--version=bump' || a === '--version=auto' || a === '--version=patch') {
            out.version = 'bump';
        }
        else if (a === '--stage-dist') out.stageDist = true;
        else if (a.startsWith('--version=')) out.version = a.slice(10).trim();
        else if (a.startsWith('--out-dir=')) out.outDir = path.resolve(a.slice(10).trim());
        else if (a.startsWith('--manifest-out=')) out.manifestOut = path.resolve(a.slice(15).trim());
        else if (a.startsWith('--tz1=')) out.tz1 = path.resolve(a.slice(6).trim());
        else if (a.startsWith('--am1=')) out.am1 = path.resolve(a.slice(6).trim());
        else if (a.startsWith('--domain=')) out.domain = path.resolve(a.slice(9).trim());
        else if (a.startsWith('--min-app=')) out.minAppVersion = a.slice(10).trim();
        else if (a.startsWith('--notes=')) {
            out.notes = a.slice(8).trim();
            out.notesSet = true;
        }
        else if (a.startsWith('--cdn-base=')) out.cdnBase = a.slice(11).trim().replace(/\/+$/, '');
    }
    if (!out.notesSet) out.notes = defaultUpdateNotes();
    return out;
}

/** Default CDN notes: `Update YYYY-MM-DD HH:mm:ss` (local time). */
function defaultUpdateNotes(now = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    const y = now.getFullYear();
    const m = pad(now.getMonth() + 1);
    const d = pad(now.getDate());
    const hh = pad(now.getHours());
    const mm = pad(now.getMinutes());
    const ss = pad(now.getSeconds());
    return `Update ${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function loadPrivateKeyB64() {
    const env = String(process.env.TRANSUB_TDP_PRIVATE_KEY_PKCS8_B64 || '').trim();
    if (env) return env;
    if (fs.existsSync(DEFAULT_PRIVATE)) {
        return fs.readFileSync(DEFAULT_PRIVATE, 'utf8').trim().split(/\r?\n/)[0].trim();
    }
    return '';
}

function stageDistArtifacts(args, {
    packBuf,
    packName,
    bundledPath,
    manifestPath,
    signed,
}) {
    const distTdp = path.join(root, 'dist', 'tdp');
    fs.mkdirSync(distTdp, { recursive: true });
    fs.mkdirSync(path.join(distTdp, 'packs'), { recursive: true });
    fs.copyFileSync(bundledPath, path.join(distTdp, 'tdp-bundled.tpack'));
    fs.writeFileSync(path.join(distTdp, packName), packBuf);
    fs.writeFileSync(path.join(distTdp, 'packs', packName), packBuf);
    if (signed && manifestPath && fs.existsSync(manifestPath)) {
        fs.copyFileSync(manifestPath, path.join(distTdp, 'manifest.json'));
    }
    // Always write a local build stamp (even when unsigned) so dist consumers know the seed version.
    fs.writeFileSync(
        path.join(distTdp, 'bundled-version.json'),
        `${JSON.stringify({
            version: args.version,
            size: packBuf.length,
            signed: !!signed,
            notes: args.notes,
            builtAt: new Date().toISOString(),
        }, null, 2)}\n`,
        'utf8',
    );
    console.log('dist stage →', distTdp);
}

function main() {
    const args = parseArgs(process.argv.slice(2));
    if (shouldBumpVersion(args.version)) {
        const prev = args.version;
        args.version = resolveBumpedVersion(args.outDir, '1.0.0');
        console.log(`TDP version bump: ${prev || 'bump'} → ${args.version}`);
    }
    if (args.signIfKey && !args.sign) {
        args.sign = !!loadPrivateKeyB64();
        if (args.sign) console.log('TDP sign-if-key: private key found, signing');
        else console.log('TDP sign-if-key: no private key, packing unsigned (installer seed still OK)');
    }
    // Build / ensure:bundled-tdp always stage into dist/tdp unless explicitly disabled.
    if (process.env.TRANSUB_TDP_STAGE_DIST === '0') args.stageDist = false;
    else if (process.env.TRANSUB_TDP_STAGE_DIST === '1') args.stageDist = true;

    for (const [label, p] of [['tz1', args.tz1], ['am1', args.am1], ['domain', args.domain]]) {
        if (!fs.existsSync(p)) {
            console.error(`缺少 ${label}: ${p}`);
            process.exit(1);
        }
    }

    const l01 = fs.readFileSync(args.tz1);
    const p01 = fs.readFileSync(args.am1);
    const domainPairs = JSON.parse(fs.readFileSync(args.domain, 'utf8'));
    if (!Array.isArray(domainPairs)) {
        console.error('domain JSON 必须是数组');
        process.exit(1);
    }
    // Merge adult opaque ASR pairs into D01 so TDP hot-updates carry training ASR.
    let adultPairs = [];
    try {
        const opaque = require('../src/js/mt-opaque-strings');
        adultPairs = typeof opaque.getAsrAdultDomainPairs === 'function'
            ? opaque.getAsrAdultDomainPairs()
            : [];
    } catch (err) {
        console.warn('adult opaque ASR 未合并:', err.message || err);
    }
    const seenFrom = new Set();
    const mergedPairs = [];
    for (const p of [...domainPairs, ...adultPairs]) {
        const from = String(p?.from || '');
        const to = String(p?.to || '');
        if (!from || !to || seenFrom.has(from)) continue;
        seenFrom.add(from);
        mergedPairs.push({ from, to });
    }
    mergedPairs.sort((a, b) => Array.from(b.from).length - Array.from(a.from).length
        || String(a.from).localeCompare(String(b.from), 'ja'));
    const d01 = tdpPack.encodeD01Payload(mergedPairs);

    /** @type {Record<string, Buffer>} */
    const sections = {
        L01: l01,
        P01: p01,
        D01: d01,
    };
    // O01: adult opaque impl (public remotes ship loader+stub only; CDN/installer carry impl).
    const opaqueImplPath = path.join(root, 'src', 'js', 'mt-opaque-strings.impl.js');
    if (fs.existsSync(opaqueImplPath)) {
        sections.O01 = fs.readFileSync(opaqueImplPath);
        console.log(`O01 opaque impl: ${(sections.O01.length / 1024).toFixed(1)} KiB`);
    } else {
        console.warn('O01 skipped: mt-opaque-strings.impl.js missing (public Core tree?)');
    }

    const packBuf = tdpPack.buildPack({
        schemaVersion: 1,
        sections,
    });

    fs.mkdirSync(args.outDir, { recursive: true });
    const packName = `tdp-${args.version}.tpack`;
    const packPath = path.join(args.outDir, packName);
    const bundledPath = path.join(args.outDir, 'tdp-bundled.tpack');
    fs.writeFileSync(packPath, packBuf);
    fs.writeFileSync(bundledPath, packBuf);

    const sha256 = tdpCrypto.sha256HexOfBuffer(packBuf);
    let sig = '';
    if (args.sign) {
        const priv = loadPrivateKeyB64();
        if (!priv) {
            console.error('需要私钥：TRANSUB_TDP_PRIVATE_KEY_PKCS8_B64 或 .tdp-private.b64');
            process.exit(1);
        }
        sig = tdpCrypto.signPackHash(args.version, sha256, priv);
        const verified = tdpCrypto.verifyPackBuffer(packBuf, {
            version: args.version,
            sha256,
            sig,
            size: packBuf.length,
        });
        if (!verified.ok) {
            console.error('自检验签失败:', verified.error);
            process.exit(1);
        }
    }

    const manifest = {
        schemaVersion: 1,
        latest: {
            version: args.version,
            releasedAt: new Date().toISOString(),
            url: `${args.cdnBase}/packs/${packName}`,
            size: packBuf.length,
            sha256,
            sig: sig || '',
            minAppVersion: args.minAppVersion,
            notes: args.notes,
        },
    };

    // Versioned copy for CDN upload staging
    const packsDir = path.join(args.outDir, 'packs');
    fs.mkdirSync(packsDir, { recursive: true });
    fs.writeFileSync(path.join(packsDir, packName), packBuf);

    console.log('pack →', packPath);
    console.log('bundled →', bundledPath);
    console.log('cdn staging →', path.join(packsDir, packName));
    console.log('D01 pairs', mergedPairs.length, `(shared ${domainPairs.length} + adult ${adultPairs.length})`);
    console.log('sha256', sha256);
    console.log('size', packBuf.length);

    let manifestPath = '';
    if (sig) {
        manifestPath = args.manifestOut || path.join(args.outDir, 'manifest.json');
        fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
        fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
        console.log('manifest →', manifestPath);
        console.log('sig', sig);
        console.log(`Upload: ${path.join(packsDir, packName)} + manifest.json → ${args.cdnBase}/`);
    } else {
        console.log('(unsigned — set TRANSUB_TDP_PRIVATE_KEY_PKCS8_B64 or .tdp-private.b64, then --sign)');
        console.log('CDN requires a signed manifest; bundled.tpack is for offline fallback only.');
    }

    // Local seed stamp (unsigned builds still need a bump baseline besides filename).
    fs.writeFileSync(
        path.join(args.outDir, 'bundled-version.json'),
        `${JSON.stringify({
            version: args.version,
            size: packBuf.length,
            signed: !!sig,
            notes: args.notes,
            builtAt: new Date().toISOString(),
            sections: Object.keys(sections),
        }, null, 2)}\n`,
        'utf8',
    );

    if (args.stageDist) {
        stageDistArtifacts(args, {
            packBuf,
            packName,
            bundledPath,
            manifestPath,
            signed: !!sig,
        });
    }
}

module.exports = {
    parseArgs,
    defaultUpdateNotes,
    loadPrivateKeyB64,
};

main();
