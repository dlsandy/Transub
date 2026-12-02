/**
 * Fail if high-risk adult ZH/JA literals appear in public Core paths.
 * Full lexicon lives in mt-opaque-strings.impl.js (NEVER_GIT_TRACK) / TDP O01.
 *
 * Usage: node tools/check-adult-plaintext.js
 */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

/** Paths that may contain adult surfaces (private / pack / train scratch). */
const ALLOW_PATH_RE = [
    /[\\/]mt-opaque-strings\.impl\.js$/i,
    /[\\/]shared[\\/]/i,
    /[\\/]tmp[\\/]/i,
    /[\\/]tools[\\/]_?tmp/i,
    /[\\/]tools[\\/]tmp-/i,
    /[\\/]tests[\\/]fixtures[\\/]mt-train-drafts[\\/]/i,
    /[\\/]node_modules[\\/]/i,
    /[\\/]_advanced[\\/]/i,
    /[\\/]docs[\\/]/i, // local-only; still discourage but not gate here
];

/** Public Core surfaces that must stay clean. */
const SCAN_GLOBS = [
    'src/js/mt-sanitize-core.js',
    'src/js/mt-opaque-strings.js',
    'src/js/mt-opaque-stub.js',
    'src/js/mt-sanitize-intent-core.js',
    'src/js/mt-spoken-short-fill-zh-core.js',
    'src/js/mt-short-fill-core.js',
    'src/js/hymt-translate-core.js',
    'electron/tdp-runtime.js',
    'electron/tdp-auto-check.js',
];

/**
 * High-risk adult lemmas (ZH clinical/slang + JA anatomy).
 * Keep this list short and high-signal — not every soft-AV discourse word.
 */
const DENY = [
    '肉棒', '鸡巴', '鸡鸡', '小穴', '乳头', '自慰', '口活', '精液', '阴蒂', '后庭', '奶子',
    '口交', '内射', '射精',
    'ちんぽ', 'チンポ', 'まんこ', 'おまんこ', 'マンコ', 'フェラ', 'オチンポ',
    'ペニス', 'おちんちん', 'ちんちん',
];

function isAllowed(filePath) {
    const rel = path.relative(root, filePath).replace(/\\/g, '/');
    return ALLOW_PATH_RE.some((re) => re.test(rel) || re.test(filePath));
}

function scanFile(absPath) {
    if (isAllowed(absPath)) return [];
    let text;
    try {
        text = fs.readFileSync(absPath, 'utf8');
    } catch {
        return [];
    }
    const hits = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        // Allow base64 opaque calls and comments that only mention the gate.
        if (/d\(['"][A-Za-z0-9+/=]+['"]\)/.test(line) && !DENY.some((t) => line.includes(t))) {
            continue;
        }
        for (const term of DENY) {
            if (line.includes(term)) {
                hits.push({ line: i + 1, term, preview: line.trim().slice(0, 160) });
            }
        }
    }
    return hits;
}

function main() {
    const allHits = [];
    for (const rel of SCAN_GLOBS) {
        const abs = path.join(root, rel);
        if (!fs.existsSync(abs)) continue;
        const hits = scanFile(abs);
        for (const h of hits) {
            allHits.push({ file: rel, ...h });
        }
    }

    if (!allHits.length) {
        console.log('check:adult-plaintext OK (no high-risk literals in public Core scan set)');
        process.exit(0);
    }

    console.error(`check:adult-plaintext FAILED: ${allHits.length} hit(s)`);
    for (const h of allHits.slice(0, 80)) {
        console.error(`  ${h.file}:${h.line}  [${h.term}]  ${h.preview}`);
    }
    if (allHits.length > 80) {
        console.error(`  … and ${allHits.length - 80} more`);
    }
    console.error('Move surfaces into mt-opaque-strings.impl.js (RE/T/FIX) or encode via d()/re().');
    process.exit(1);
}

main();
