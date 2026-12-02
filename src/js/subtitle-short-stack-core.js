/**
 * Stack consecutive short dialogue cues (greetings / short turns) with newlines
 * so multi-speaker choruses stay visible and flash-short cues get readable duration.
 * Does not touch soft-AV reactive echo leftovers (those stay echo-dedupe drops).
 */
(function (global) {
    const PUNCT_RE = /[\s\u3000、。！？!?…・·\.\,，．｡『』「」"'“”‘’（）()【】\[\]~～ー−\-♪♫\[\]]+/g;

    /** Soft-AV reactive shorts — still echo-dedupe (do not chorus-stack). */
    const SOFT_AV_REACTIVE_BARE_RE = /^(?:気持ちいい|きもちいい|気持ち良い|キモチイイ|すごい|すご[いっ]|だめ|ダメ|いや[あぁー]*|やめて|もっと|痛い|いたい|好き|すき|いやだ|やだ|はぁ+|あっ+|んあっ?|イッ+|イく|いく)$/u;

    /** Pure moan / breath stacks — noise path owns these. */
    const MOAN_ONLY_BARE_RE = /^(?:[んンうウあアはぁハ嗯啊唔哈哦喔噢呜]+)$/u;

    const ZH_SHORT_POLITE_RE = /^(?:早上好|早安|早啊|你好|您好|大家好|午安|晚安|再见|拜托了|请多指教|好久不见|辛苦了|承蒙关照|谢谢|多谢|好的|是的|对的|没错|没事|没关系|加油|拜托|请多关照)[啊呀哦呢吧了么嘛]?$/u;

    /**
     * Full-string brief JA/ZH greetings & acknowledgements (anchored).
     * Do not use substring hits — 「你好世界」must not match via「你好」.
     */
    const SHORT_TURN_BARE_RE = /^(?:はい+|ええ+|うん+|そう|そうです|そうですね|大丈夫|大丈夫です|お願いします|お願いしま(?:す)?|よろしく(?:お願いします)?|どうぞよろしく|おはよう(?:ございま[すー]*|ございます)?|ようございま[すー]*|ようございます|こんにちは|こんばんは|はじめまして|お疲れ(?:様|さま)?(?:です)?|おつかれ(?:さま(?:です)?)?|すみません|ごめんなさい|ごめん|ありがとう(?:ございます)?|わかりました|失礼(?:します)?|早上好|早安|早啊|你好|您好|大家好|午安|晚安|再见|好的|是的|对的|没错|没事|没关系|谢谢|多谢|拜托|加油)$/u;

    function bareStackText(text) {
        return String(text || '').replace(PUNCT_RE, '');
    }

    /** Strip leading chorus bullet ("- " / "• ") from a single line. */
    function stripStackBullet(text) {
        return String(text || '').replace(/^\s*[-•‧∙]\s+/u, '').trim();
    }

    function formatStackLine(text) {
        const t = stripStackBullet(text);
        return t ? `- ${t}` : '';
    }

    function cueDurationMs(cue) {
        const s = Number(cue?.startMs);
        const e = Number(cue?.endMs);
        if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
        return Math.max(0, e - s);
    }

    function isSoftAvReactiveBare(bare) {
        const t = String(bare || '');
        if (!t || t.length > 14) return false;
        if (/^[んン]+$/u.test(t)) return false;
        return SOFT_AV_REACTIVE_BARE_RE.test(t);
    }

    function isMoanOnlyBare(bare) {
        const t = String(bare || '');
        return !!t && MOAN_ONLY_BARE_RE.test(t);
    }

    /**
     * Short dialogue suitable for newline chorus stacking (JA/ZH greetings + brief turns).
     * Intentionally narrow — arbitrary short lines like「你好世界」must not chorus-stack.
     */
    function isStackableShortDialogue(text, options = {}) {
        const maxChars = Math.max(2, Math.min(24, Number(options.maxChars) || 16));
        const bare = bareStackText(stripStackBullet(text));
        if (!bare || bare.length < 1 || bare.length > maxChars) return false;
        if (isMoanOnlyBare(bare)) return false;
        if (isSoftAvReactiveBare(bare)) return false;
        if (SHORT_TURN_BARE_RE.test(bare)) return true;
        if (ZH_SHORT_POLITE_RE.test(bare)) return true;
        return false;
    }

    function lastStackLine(text) {
        const lines = String(text || '')
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);
        return lines.length ? stripStackBullet(lines[lines.length - 1]) : '';
    }

    /** Exact duplicate lines to keep when merging (早上好 + 早上好 → two bulleted lines). */
    function shouldKeepExactDuplicateLines(prevText, nextText, options = {}) {
        const a = lastStackLine(prevText);
        const b = stripStackBullet(nextText);
        if (!a || !b) return false;
        const na = bareStackText(a);
        const nb = bareStackText(b);
        if (!na || na !== nb) return false;
        if (isSoftAvReactiveBare(na) || isMoanOnlyBare(na)) return false;
        return isStackableShortDialogue(a, options) || isStackableShortDialogue(b, options);
    }

    /** Chorus stack hard cap: never more than two display lines. */
    const DEFAULT_MAX_STACK_LINES = 2;

    function resolveMaxStackLines(options = {}) {
        return Math.max(1, Math.min(2, Number(options.maxLines) || DEFAULT_MAX_STACK_LINES));
    }

    /**
     * Join chorus lines with "- " prefix on each line.
     * 早上好 + 早上好 → "- 早上好\\n- 早上好"（最多两行）
     */
    function joinStackLines(prevText, nextText, options = {}) {
        const maxLines = resolveMaxStackLines(options);
        const parts = [];
        for (const chunk of [prevText, nextText]) {
            for (const line of String(chunk || '').split(/\r?\n/)) {
                const formatted = formatStackLine(line);
                if (formatted) parts.push(formatted);
                if (parts.length >= maxLines) break;
            }
            if (parts.length >= maxLines) break;
        }
        return parts.slice(0, maxLines).join('\n');
    }

    function countStackLines(text) {
        return String(text || '')
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean).length;
    }

    /**
     * Split chorus / multi-line short turns into bare line bodies (bullets stripped).
     * @param {string} text
     * @returns {string[]}
     */
    function splitStackLines(text) {
        return String(text || '')
            .split(/\r?\n/)
            .map((s) => stripStackBullet(String(s || '').trim()))
            .filter(Boolean);
    }

    /**
     * JA stacked shorts (よろしく + はい) whose ZH only kept the first turn —
     * reinject missing trailing glosses. Cue-pattern only.
     * @param {string} zhText
     * @param {string} jaText
     * @param {{ glossLine?: (jaLine: string) => string|null|undefined, maxChars?: number }} [options]
     * @returns {{ text: string, changed: boolean }}
     */
    function repairDroppedShortStackTailZh(zhText, jaText, options = {}) {
        const original = String(zhText ?? '');
        const glossLine = options.glossLine;
        if (typeof glossLine !== 'function') {
            return { text: original, changed: false };
        }
        const jaLines = splitStackLines(jaText);
        const zhLines = splitStackLines(zhText);
        if (jaLines.length < 2 || zhLines.length >= jaLines.length) {
            return { text: original, changed: false };
        }
        if (!jaLines.every((line) => isStackableShortDialogue(line, options))) {
            return { text: original, changed: false };
        }
        // Existing ZH heads must stay short-turn sized (not a long collapsed dialogue)
        if (zhLines.some((line) => bareStackText(line).length > 16)) {
            return { text: original, changed: false };
        }

        const out = [];
        for (let i = 0; i < jaLines.length; i += 1) {
            if (i < zhLines.length && zhLines[i]) {
                out.push(zhLines[i]);
                continue;
            }
            const gloss = String(glossLine(jaLines[i]) || '').trim();
            const body = stripStackBullet(gloss);
            if (!body) return { text: original, changed: false };
            out.push(body);
        }
        const joined = out.map((line) => formatStackLine(line)).filter(Boolean).join('\n');
        if (!joined || joined === original.trim()) {
            return { text: original, changed: false };
        }
        return { text: joined, changed: true };
    }

    /**
     * At the 2-line cap: still absorb identical extras by extending endMs only.
     */
    function canAbsorbExtraIdenticalAtCap(prevCue, nextCue, options = {}) {
        const maxLines = resolveMaxStackLines(options);
        if (countStackLines(prevCue?.text) < maxLines) return false;
        if (!shouldKeepExactDuplicateLines(prevCue?.text, nextCue?.text, options)) return false;
        const identicalGapMs = Math.max(
            1200,
            Math.min(5000, Number(options.identicalGapMs) || 3500),
        );
        const gap = (Number(nextCue?.startMs) || 0) - (Number(prevCue?.endMs) || 0);
        return Number.isFinite(gap) && gap >= -80 && gap <= identicalGapMs;
    }

    /**
     * Whether two adjacent cues should chorus-stack (newline + span timing).
     */
    function shouldStackShortAdjacentPair(prevCue, nextCue, options = {}) {
        const maxGapMs = Math.max(0, Math.min(4000, Number(options.maxGapMs) || 1200));
        const identicalGapMs = Math.max(
            maxGapMs,
            Math.min(5000, Number(options.identicalGapMs) || 2200),
        );
        const maxCueDurMs = Math.max(400, Math.min(4000, Number(options.maxCueDurMs) || 1800));
        const maxMergedDurMs = Math.max(2000, Math.min(20000, Number(options.maxMergedDurMs) || 6500));
        const maxLines = resolveMaxStackLines(options);

        const prevText = String(prevCue?.text || '').trim();
        const nextText = String(nextCue?.text || '').trim();
        if (!prevText || !nextText) return false;
        if (countStackLines(prevText) >= maxLines) return false;

        const prevLast = lastStackLine(prevText);
        const prevBare = bareStackText(prevLast);
        const nextBare = bareStackText(stripStackBullet(nextText));
        if (!prevBare || !nextBare) return false;
        if (isSoftAvReactiveBare(prevBare) || isSoftAvReactiveBare(nextBare)) return false;
        if (isMoanOnlyBare(prevBare) || isMoanOnlyBare(nextBare)) return false;

        const identical = prevBare === nextBare;
        // Last line of a stack vs next must both qualify as short dialogue.
        if (!isStackableShortDialogue(prevLast, options)) return false;
        if (!isStackableShortDialogue(nextText, options)) return false;

        const gap = (Number(nextCue?.startMs) || 0) - (Number(prevCue?.endMs) || 0);
        if (!Number.isFinite(gap) || gap < -80) return false;
        const gapLimit = identical ? identicalGapMs : maxGapMs;
        if (gap > gapLimit) return false;

        const prevDur = cueDurationMs(prevCue);
        const nextDur = cueDurationMs(nextCue);
        // Different short turns: only stack flash-risk cues.
        if (!identical) {
            if (prevDur > maxCueDurMs || nextDur > maxCueDurMs) return false;
        }

        const startMs = Number(prevCue?.startMs);
        const endMs = Number(nextCue?.endMs);
        if (Number.isFinite(startMs) && Number.isFinite(endMs) && (endMs - startMs) > maxMergedDurMs) {
            return false;
        }
        return true;
    }

    /**
     * Stack consecutive short dialogue cues with newlines; span endMs to last cue.
     * @returns {{ cues: object[], stackedPairs: number, stats: object }}
     */
    function stackShortAdjacentCues(cues, options = {}) {
        const list = Array.isArray(cues) ? cues : [];
        if (list.length < 2) {
            return {
                cues: list,
                stackedPairs: 0,
                stats: { before: list.length, after: list.length, stackedPairs: 0 },
            };
        }
        const out = [];
        let stackedPairs = 0;
        let cappedAbsorbed = 0;
        for (const cue of list) {
            if (!out.length) {
                out.push({ ...cue });
                continue;
            }
            const prev = out[out.length - 1];
            if (shouldStackShortAdjacentPair(prev, cue, options)) {
                prev.text = joinStackLines(prev.text, cue.text, options);
                const nextEnd = Number(cue?.endMs);
                if (Number.isFinite(nextEnd)) prev.endMs = nextEnd;
                stackedPairs += 1;
                continue;
            }
            // Already two lines: drop further identical greetings but keep span readable.
            if (canAbsorbExtraIdenticalAtCap(prev, cue, options)) {
                const nextEnd = Number(cue?.endMs);
                if (Number.isFinite(nextEnd)) prev.endMs = Math.max(Number(prev.endMs) || 0, nextEnd);
                cappedAbsorbed += 1;
                continue;
            }
            out.push({ ...cue });
        }
        return {
            cues: out,
            stackedPairs,
            cappedAbsorbed,
            stats: {
                before: list.length,
                after: out.length,
                stackedPairs,
                cappedAbsorbed,
            },
        };
    }

    /**
     * Lockstep JA↔ZH short stacking (equal length lists only).
     * Uses JA text to decide; mirrors line joins onto ZH.
     */
    function stackAlignedShortAdjacentPairs(zhCues, jaCues, options = {}) {
        const zhList = Array.isArray(zhCues) ? zhCues : [];
        const jaList = Array.isArray(jaCues) ? jaCues : [];
        if (!zhList.length || zhList.length !== jaList.length) {
            return {
                zhCues: zhList,
                jaCues: jaList,
                stackedPairs: 0,
                skipped: true,
                reason: zhList.length !== jaList.length ? 'length_mismatch' : 'empty',
                stats: {
                    before: jaList.length,
                    after: jaList.length,
                    stackedPairs: 0,
                },
            };
        }
        const zhOut = [];
        const jaOut = [];
        let stackedPairs = 0;
        let cappedAbsorbed = 0;
        for (let i = 0; i < jaList.length; i += 1) {
            const jaCue = { ...jaList[i] };
            const zhCue = { ...zhList[i] };
            if (!jaOut.length) {
                jaOut.push(jaCue);
                zhOut.push(zhCue);
                continue;
            }
            const prevJa = jaOut[jaOut.length - 1];
            const prevZh = zhOut[zhOut.length - 1];
            // Prefer JA decision; if JA fails but ZH is identical short greeting, still stack.
            const jaPair = shouldStackShortAdjacentPair(prevJa, jaCue, options);
            const zhIdenticalShort = shouldKeepExactDuplicateLines(prevZh?.text, zhCue?.text, options)
                && shouldStackShortAdjacentPair(
                    { ...prevZh, startMs: prevJa.startMs, endMs: prevJa.endMs },
                    { ...zhCue, startMs: jaCue.startMs, endMs: jaCue.endMs },
                    options,
                );
            if (jaPair || zhIdenticalShort) {
                prevJa.text = joinStackLines(prevJa.text, jaCue.text, options);
                prevZh.text = joinStackLines(prevZh.text, zhCue.text, options);
                const nextEnd = Number(jaCue?.endMs);
                if (Number.isFinite(nextEnd)) {
                    prevJa.endMs = nextEnd;
                    prevZh.endMs = nextEnd;
                }
                stackedPairs += 1;
                continue;
            }
            if (
                canAbsorbExtraIdenticalAtCap(prevJa, jaCue, options)
                || canAbsorbExtraIdenticalAtCap(
                    { ...prevZh, startMs: prevJa.startMs, endMs: prevJa.endMs },
                    { ...zhCue, startMs: jaCue.startMs, endMs: jaCue.endMs },
                    options,
                )
            ) {
                const nextEnd = Number(jaCue?.endMs);
                if (Number.isFinite(nextEnd)) {
                    prevJa.endMs = Math.max(Number(prevJa.endMs) || 0, nextEnd);
                    prevZh.endMs = Math.max(Number(prevZh.endMs) || 0, nextEnd);
                }
                cappedAbsorbed += 1;
                continue;
            }
            jaOut.push(jaCue);
            zhOut.push(zhCue);
        }
        return {
            zhCues: zhOut,
            jaCues: jaOut,
            stackedPairs,
            cappedAbsorbed,
            stats: {
                before: jaList.length,
                after: jaOut.length,
                stackedPairs,
                cappedAbsorbed,
            },
        };
    }

    function summarizeShortStack(stats) {
        if (!stats?.stackedPairs) return '无需叠行短句';
        return `短句换行叠行 ${stats.stackedPairs} 处（${stats.before}→${stats.after} 条）`;
    }

    /**
     * Fold a would-be consecutive duplicate into the previous cue as a newline
     * instead of deleting it (noise-remove path). Caps at two lines; further
     * identical greetings only extend endMs.
     * @returns {{ folded: boolean, cue?: object, capped?: boolean }}
     */
    function tryFoldDuplicateIntoPrev(prevCue, nextCue, options = {}) {
        if (!prevCue || !nextCue) return { folded: false };
        if (!shouldKeepExactDuplicateLines(prevCue.text, nextCue.text, options)) {
            return { folded: false };
        }
        // Allow slightly wider gap when folding exact greeting duplicates.
        const foldOpts = {
            ...options,
            identicalGapMs: Math.max(
                Number(options.identicalGapMs) || 2200,
                Number(options.duplicateFoldGapMs) || 3500,
            ),
            maxCueDurMs: Math.max(Number(options.maxCueDurMs) || 1800, 4000),
            maxLines: resolveMaxStackLines(options),
        };
        const nextEnd = Number.isFinite(Number(nextCue.endMs))
            ? Number(nextCue.endMs)
            : prevCue.endMs;

        // Already at two-line cap → absorb timing only.
        if (canAbsorbExtraIdenticalAtCap(prevCue, nextCue, foldOpts)) {
            return {
                folded: true,
                capped: true,
                cue: {
                    ...prevCue,
                    text: joinStackLines(prevCue.text, '', foldOpts) || prevCue.text,
                    endMs: nextEnd,
                },
            };
        }

        if (!shouldStackShortAdjacentPair(prevCue, nextCue, foldOpts)) {
            // Still fold exact short greetings even when duration is long —
            // multi-speaker 早上好 may each be ~1–2s with a short turn gap.
            const gap = (Number(nextCue.startMs) || 0) - (Number(prevCue.endMs) || 0);
            const gapOk = Number.isFinite(gap) && gap >= -80 && gap <= (foldOpts.identicalGapMs || 3500);
            if (!gapOk) return { folded: false };
            if (countStackLines(prevCue.text) >= resolveMaxStackLines(foldOpts)) {
                return {
                    folded: true,
                    capped: true,
                    cue: {
                        ...prevCue,
                        endMs: nextEnd,
                    },
                };
            }
        }
        const folded = {
            ...prevCue,
            text: joinStackLines(prevCue.text, nextCue.text, foldOpts),
            endMs: nextEnd,
        };
        return { folded: true, cue: folded };
    }

    const api = {
        bareStackText,
        stripStackBullet,
        formatStackLine,
        lastStackLine,
        splitStackLines,
        isSoftAvReactiveBare,
        isStackableShortDialogue,
        shouldKeepExactDuplicateLines,
        joinStackLines,
        repairDroppedShortStackTailZh,
        shouldStackShortAdjacentPair,
        canAbsorbExtraIdenticalAtCap,
        stackShortAdjacentCues,
        stackAlignedShortAdjacentPairs,
        summarizeShortStack,
        tryFoldDuplicateIntoPrev,
        DEFAULT_MAX_STACK_LINES,
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubSubtitleShortStack = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this));
