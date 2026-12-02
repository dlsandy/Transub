/**
 * Build update-manifest.json + full win.zip from dist/win-unpacked.
 *
 * Default (--mode=full): only ship Transub-{ver}-win.zip + update-manifest.
 *   Block digests are computed from the unpacked file tree (no per-block zips).
 *   Auto-update falls back to the full zip when block archives are absent.
 *
 * Optional (--mode=blocks): also build per-block / delta zips for incremental CDN.
 *
 * Usage:
 *   node tools/generate-update-manifest.js
 *   node tools/generate-update-manifest.js --unpacked=dist/win-unpacked --out=dist
 *   node tools/generate-update-manifest.js --mode=blocks --prev-unpacked=../prev/win-unpacked
 *
 * PREV_UNPACKED / PREV_MANIFEST env also accepted (PREV_MANIFEST only used for deltaFromVersion label).
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const {
    BLOCK_NAMES,
    buildManifestFromDir,
    buildBlockManifestSkeleton,
    collectBlockFileLists,
    defaultIgnoreRel,
    deltaZipName,
    finalizeManifestBlocks,
    manifestAssetName,
    normalizeRelPath,
    readJsonFile,
    sha256File,
    walkFiles,
} = require('../electron/update-manifest-core');
const {
    standardZipName,
    legacyStandardZipName,
} = require('../electron/release-artifact-names');

const ROOT = path.resolve(__dirname, '..');
const VERSION = require(path.join(ROOT, 'package.json')).version;

function parseArgs(argv) {
    const out = {
        unpacked: path.join(ROOT, 'dist', 'win-unpacked'),
        outDir: path.join(ROOT, 'dist'),
        mode: 'full',
        prevUnpacked: String(process.env.PREV_UNPACKED || '').trim(),
        prevManifest: String(process.env.PREV_MANIFEST || '').trim(),
    };
    for (const arg of argv) {
        if (arg.startsWith('--unpacked=')) out.unpacked = path.resolve(ROOT, arg.slice(11));
        else if (arg.startsWith('--out=')) out.outDir = path.resolve(ROOT, arg.slice(6));
        else if (arg.startsWith('--mode=')) {
            const m = String(arg.slice(7) || '').trim().toLowerCase();
            if (m === 'full' || m === 'blocks') out.mode = m;
            else throw new Error(`Invalid --mode=${m} (use full|blocks)`);
        } else if (arg === '--with-block-zips') {
            out.mode = 'blocks';
        } else if (arg.startsWith('--prev-unpacked=')) {
            out.prevUnpacked = path.resolve(ROOT, arg.slice(16));
        } else if (arg.startsWith('--prev-manifest=')) {
            // Kept for labeling / CI convenience; file digests are not published.
            out.prevManifest = path.resolve(ROOT, arg.slice(16));
        }
    }
    return out;
}

function ensureTar() {
    const r = spawnSync('tar', ['--version'], { encoding: 'utf8' });
    if (r.status !== 0) {
        throw new Error('tar is required to build block / full update zips');
    }
}

function createZipFromFileList(outZip, baseDir, relFiles) {
    const cleaned = [...new Set(
        (Array.isArray(relFiles) ? relFiles : [])
            .map((r) => normalizeRelPath(r))
            .filter(Boolean),
    )];
    if (!cleaned.length) return false;
    if (fs.existsSync(outZip)) fs.unlinkSync(outZip);
    const listFile = `${outZip}.filelist.txt`;
    // Use forward-slash relative paths only — never archive as "." or the zip will
    // embed "./..." entries that break Windows Explorer extraction.
    fs.writeFileSync(listFile, `${cleaned.join('\n')}\n`, 'utf8');
    try {
        const r = spawnSync(
            'tar',
            ['-a', '-c', '-f', outZip, '-C', baseDir, '-T', listFile],
            { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
        );
        if (r.status !== 0) {
            throw new Error(`tar zip failed: ${r.stderr || r.stdout || r.status}`);
        }
    } finally {
        try { fs.unlinkSync(listFile); } catch { /* ignore */ }
    }
    assertZipHasNoDotSlashPrefix(outZip);
    return true;
}

/** Windows Explorer fails to extract zips whose entries start with "./". */
function assertZipHasNoDotSlashPrefix(zipPath) {
    const r = spawnSync('tar', ['-tf', zipPath], {
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
    });
    if (r.status !== 0) {
        throw new Error(`tar -tf failed for ${zipPath}: ${r.stderr || r.stdout || r.status}`);
    }
    const sample = String(r.stdout || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 40);
    const bad = sample.find((line) => line === '.' || line === './' || line.startsWith('./'));
    if (bad) {
        throw new Error(
            `Zip embeds "./" entry paths (breaks Explorer extract): ${path.basename(zipPath)} → ${bad}`,
        );
    }
}

function recreateFullZip(outZip, unpackedDir) {
    // Include update-manifest.json; only skip internal preserve markers.
    const rels = walkFiles(unpackedDir, {
        ignoreRel: (rel) => {
            const p = normalizeRelPath(rel).toLowerCase();
            return p.endsWith('.__ts_preserve__') || p.includes('.__ts_preserve__/');
        },
    });
    if (!rels.length) {
        throw new Error(`no files under ${unpackedDir}`);
    }
    createZipFromFileList(outZip, unpackedDir, rels);
}

function fileDigestMap(unpackedDir) {
    const root = path.resolve(unpackedDir);
    /** @type {Map<string, string>} */
    const map = new Map();
    for (const rel of walkFiles(root, { ignoreRel: defaultIgnoreRel })) {
        map.set(rel, sha256File(path.join(root, rel)));
    }
    return map;
}

function buildDeltaRelPaths(prevUnpacked, currUnpacked) {
    const prev = fileDigestMap(prevUnpacked);
    const curr = fileDigestMap(currUnpacked);
    const changed = [];
    for (const [rel, sha] of curr.entries()) {
        if (prev.get(rel) === sha) continue;
        changed.push(rel);
    }
    return changed;
}

/** Drop leftover block / delta / legacy full zips so dist only keeps the canonical full zip. */
function removeStaleZipArtifacts(outDir, keepFullZipName, mode) {
    if (!fs.existsSync(outDir)) return;
    const keep = new Set([String(keepFullZipName || '').toLowerCase()]);
    const blockRe = /^transub-.*-win-(shell|app|engine|other|electron|internal|misc|delta)\.zip$/i;
    const legacyFullRe = /^transub-.*-win-标准版\.zip$/i;
    for (const name of fs.readdirSync(outDir)) {
        if (!/\.zip$/i.test(name)) continue;
        const lower = name.toLowerCase();
        if (keep.has(lower)) continue;
        const drop = mode === 'full'
            ? (blockRe.test(name) || legacyFullRe.test(name) || /(?:^|-)win\.zip$/i.test(name))
            : (legacyFullRe.test(name) || (
                /(?:^|-)win\.zip$/i.test(name) && lower !== String(keepFullZipName || '').toLowerCase()
            ));
        if (!drop) continue;
        try {
            fs.unlinkSync(path.join(outDir, name));
            console.log(`[update-manifest] removed stale ${name}`);
        } catch (err) {
            console.warn(`[update-manifest] could not remove ${name}: ${err.message || err}`);
        }
    }
}

function writeEditionMarker(unpackedDir, fullZipName) {
    const editionPath = path.join(unpackedDir, 'resources', 'transub-edition.json');
    fs.mkdirSync(path.dirname(editionPath), { recursive: true });
    fs.writeFileSync(
        editionPath,
        `${JSON.stringify({
            edition: 'standard',
            version: VERSION,
            role: 'first-install',
            label: '标准版',
            autoUpdateUses: fullZipName,
            note: 'Automatic updates compare block digests (shell/app/engine/other), then download the full win.zip (block/delta archives optional).',
        }, null, 2)}\n`,
        'utf8',
    );
}

function buildBlocksModeManifest(args, fullZipName, priorBytes) {
    console.log(`[update-manifest] scanning blocks in ${args.unpacked}`);
    const { byBlock } = collectBlockFileLists(args.unpacked);
    const manifest = buildBlockManifestSkeleton({
        version: VERSION,
        fullZipName,
        fullZipBytes: priorBytes,
    });

    const written = [];
    /** @type {Record<string, { absPath: string, fileCount: number }>} */
    const blockZipPaths = {};

    for (const block of BLOCK_NAMES) {
        const files = (byBlock[block] || []).map((p) => normalizeRelPath(p));
        if (!files.length) {
            console.log(`[update-manifest] skip empty block ${block}`);
            continue;
        }
        const name = `Transub-${VERSION}-win-${block}.zip`;
        const outZip = path.join(args.outDir, name);
        console.log(`[update-manifest] zipping ${block} (${files.length} files) → ${name}`);
        createZipFromFileList(outZip, args.unpacked, files);
        blockZipPaths[block] = { absPath: outZip, fileCount: files.length };
        written.push(name);
    }
    finalizeManifestBlocks(manifest, blockZipPaths);

    let prevLabel = '';
    if (args.prevManifest && fs.existsSync(args.prevManifest)) {
        try {
            prevLabel = String(readJsonFile(args.prevManifest).version || '').trim();
        } catch { /* ignore */ }
    }
    if (args.prevUnpacked && fs.existsSync(path.join(args.prevUnpacked, 'transub.exe'))) {
        console.log(`[update-manifest] building delta vs ${args.prevUnpacked}`);
        const deltaRels = buildDeltaRelPaths(args.prevUnpacked, args.unpacked);
        if (!deltaRels.length) {
            console.log('[update-manifest] no file changes vs prev unpacked; skip delta zip');
        } else {
            const name = deltaZipName(VERSION);
            const outZip = path.join(args.outDir, name);
            console.log(`[update-manifest] zipping delta (${deltaRels.length} files) → ${name}`);
            createZipFromFileList(outZip, args.unpacked, deltaRels);
            const st = fs.statSync(outZip);
            manifest.deltaZip = name;
            manifest.deltaZipBytes = st.size;
            manifest.deltaSha256 = sha256File(outZip);
            manifest.deltaFromVersion = prevLabel || path.basename(path.dirname(args.prevUnpacked));
            written.push(name);
        }
    } else {
        console.log('[update-manifest] no --prev-unpacked / PREV_UNPACKED; skip delta zip');
    }

    return { manifest, written };
}

function buildFullModeManifest(args, fullZipName, priorBytes) {
    console.log(`[update-manifest] computing block digests from files (no block zips)`);
    const manifest = buildManifestFromDir(args.unpacked, {
        version: VERSION,
        fullZipName,
        fullZipBytes: priorBytes,
    });
    // Block zip names stay in the schema for updaters; bytes here are content sizes, not archives.
    manifest.deltaZip = '';
    manifest.deltaZipBytes = 0;
    manifest.deltaSha256 = '';
    manifest.deltaFromVersion = '';
    return { manifest, written: [] };
}

function main() {
    const args = parseArgs(process.argv.slice(2));
    ensureTar();
    if (!fs.existsSync(path.join(args.unpacked, 'transub.exe'))) {
        throw new Error(`Missing transub.exe under ${args.unpacked}`);
    }
    fs.mkdirSync(args.outDir, { recursive: true });

    const fullZipName = standardZipName(VERSION);
    const existingFull = path.join(args.outDir, fullZipName);
    const priorChinese = path.join(args.outDir, legacyStandardZipName(VERSION));
    const priorBytes = fs.existsSync(existingFull)
        ? fs.statSync(existingFull).size
        : (fs.existsSync(priorChinese) ? fs.statSync(priorChinese).size : 0);

    removeStaleZipArtifacts(args.outDir, fullZipName, args.mode);
    writeEditionMarker(args.unpacked, fullZipName);

    const built = args.mode === 'blocks'
        ? buildBlocksModeManifest(args, fullZipName, priorBytes)
        : buildFullModeManifest(args, fullZipName, priorBytes);
    const { manifest } = built;
    const written = built.written.slice();

    const manifestName = manifestAssetName(VERSION);
    const manifestPath = path.join(args.outDir, manifestName);
    const manifestAlso = path.join(args.outDir, 'update-manifest.json');
    const embedded = path.join(args.unpacked, 'resources', 'update-manifest.json');
    fs.mkdirSync(path.dirname(embedded), { recursive: true });

    const embedText = `${JSON.stringify(manifest, null, 2)}\n`;
    fs.writeFileSync(embedded, embedText, 'utf8');
    console.log(`[update-manifest] writing full zip ${fullZipName} (single pass)`);
    if (!fs.existsSync(existingFull) && fs.existsSync(priorChinese)) {
        fs.renameSync(priorChinese, existingFull);
    }
    recreateFullZip(existingFull, args.unpacked);
    manifest.fullZipBytes = fs.statSync(existingFull).size;
    // Re-write dist/embedded JSON after fullZipBytes is known (zip already sealed; bytes in-zip may lag by one build).
    const finalText = `${JSON.stringify(manifest, null, 2)}\n`;
    fs.writeFileSync(manifestPath, finalText, 'utf8');
    fs.writeFileSync(manifestAlso, finalText, 'utf8');
    fs.writeFileSync(embedded, finalText, 'utf8');
    written.push(manifestName, 'update-manifest.json', fullZipName);

    console.log(`[update-manifest] done · v${VERSION} · mode=${args.mode} · format ${manifest.format}`);
    for (const name of written) {
        const abs = path.join(args.outDir, name);
        if (!fs.existsSync(abs)) continue;
        const mb = (fs.statSync(abs).size / (1024 * 1024)).toFixed(1);
        console.log(`  ${name} (${mb} MB)`);
    }
    for (const block of BLOCK_NAMES) {
        const b = manifest.blocks[block];
        if (!b?.sha256) continue;
        console.log(`  block ${block}: files=${b.fileCount} sha=${b.sha256.slice(0, 12)}…`);
    }
}

if (require.main === module) {
    main();
}
