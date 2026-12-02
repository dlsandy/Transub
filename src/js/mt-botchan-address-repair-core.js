/**
 * Restore dropped 坊っちゃん → 少爷 when ZH omitted the address (MKMP-768-class).
 * Cue-pattern only — never title-gated. Keep existing 你/您 as intentional 2nd-person.
 */
(function (global, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (global) {
        global.TransubMtBotchanAddressRepair = api;
    }
}(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function mtBotchanAddressRepairFactory() {
    function isBotchanAddressJa(sourceText) {
        return /(?:お)?(?:坊っ?|ぼっ)ちゃん/u.test(String(sourceText || ''));
    }

    /**
     * @param {string} text
     * @param {string} [sourceText]
     * @returns {{ text: string, changed: boolean }}
     */
    function repairBotchanDroppedAddressZh(text, sourceText = '') {
        let cur = String(text ?? '').trim();
        const src = String(sourceText || '');
        const before = cur;
        if (!cur || !isBotchanAddressJa(src) || /少爷/.test(cur)) {
            return { text: cur, changed: false };
        }
        // Intentional 2nd-person gloss of 坊っちゃん — leave alone
        if (/(?:^|[，,、\s])(?:你|您)(?:在|也|可|要|别|千万|这|那|对|的|啊|呀|呢|吧|吗|？|\?)/u.test(cur)
            || /^(?:你|您)/u.test(cur)) {
            // Still fix clear object drops even when 你 appears elsewhere? Prefer leave.
            // Exception: 「对我可做不出」when JA is 坊っちゃんに対して (wrong pronoun)
            if (/坊っちゃんに対して/.test(src) && /对[我你]/.test(cur)) {
                cur = cur.replace(/对[我你]/, '对少爷');
            }
            return { text: cur, changed: cur !== before };
        }

        // 坊っちゃんも → 少爷也…
        if (/坊っちゃんも/.test(src) && /^也/.test(cur)) {
            cur = `少爷${cur}`;
        }

        // 坊っちゃんに + ditransitive / patient drops
        if (/坊っちゃんに/.test(src)) {
            if (/教给呢/.test(cur)) cur = cur.replace(/教给呢/g, '教给少爷呢');
            else if (/教给(?!少爷)/.test(cur)) cur = cur.replace(/教给(?!少爷)/g, '教给少爷');
            if (/要是被摸话/.test(cur)) cur = cur.replace(/要是被摸话/g, '要是被少爷摸的话');
            else if (/要是被摸/.test(cur) && !/少爷/.test(cur)) {
                cur = cur.replace(/要是被摸/g, '要是被少爷摸');
            }
            if (/对[我你]可做不出/.test(cur)) cur = cur.replace(/对[我你]/, '对少爷');
            if (/私のせいで坊っちゃんに/.test(src) && !/少爷/.test(cur) && /遭了|罪/.test(cur)) {
                cur = cur.includes('少爷') ? cur : `害少爷${cur}`;
            }
        }

        // 坊っちゃんの + possessive / body
        if (/坊っちゃんの/.test(src)) {
            if (/舐めて|舐めても/.test(src) && /舔这里/.test(cur) && !/少爷/.test(cur)) {
                cur = cur.replace(/舔这里/g, '舔少爷这里');
            }
            if (/味/.test(src) && /味道|味/.test(cur) && !/少爷/.test(cur)) {
                cur = cur
                    .replace(/有特有的味道/g, '有少爷的味道')
                    .replace(/特有的味道/g, '少爷的味道')
                    .replace(/有特有的/g, '有少爷特有的');
            }
        }

        // 触っていい — permission toward botchan
        if (/坊っちゃん触っていい|坊っちゃんを?触/.test(src) && /^(?:可以摸|能摸)/.test(cur) && !/少爷/.test(cur)) {
            cur = `${cur}少爷`;
        }

        // Trailing / predicative 坊っちゃん
        if (/(?:格好して|カッコイイ|大切な|あまちゃん坊やは)\s*坊っちゃん|坊っちゃんが\s*$|坊っちゃんです/u.test(src)
            || /カッコイイ坊っちゃん|大切な坊っちゃん|あまちゃん坊やは/.test(src)
            || /人の目につく坊っちゃん/.test(src)) {
            if (/真的很帅/.test(cur) && !/少爷/.test(cur)) {
                cur = cur.replace(/这样的真的很帅/g, '这样的少爷真的很帅');
            }
            if (/这么显眼的啊/.test(cur) && !/少爷/.test(cur)) {
                cur = cur.replace(/这么显眼的啊/g, '这么显眼的少爷啊');
            }
            if (/他可是世界上最重要/.test(cur)) {
                cur = cur.replace(/他可是/, '少爷可是');
            }
            if (/^穿成/.test(cur) && !/少爷/.test(cur) && /坊っちゃん/.test(src)) {
                cur = `少爷${cur}`;
            }
        }

        // 坊っちゃんみたいな → 像少爷这种…
        if (/坊っちゃんみたいな/.test(src) && /^像这种/.test(cur)) {
            cur = cur.replace(/^像这种/, '像少爷这种');
        }

        // 坊っちゃんのこと → 揍少爷 / 打少爷
        if (/坊っちゃんのこと/.test(src) && /不想揍|不想打|不想敲/.test(cur) && !/少爷/.test(cur)) {
            cur = cur.replace(/(不想(?:揍|打|敲))啊/g, '$1少爷啊');
            if (!/少爷/.test(cur)) cur = cur.replace(/(不想(?:揍|打|敲))/g, '$1少爷');
        }

        // 私の/っちの 坊っちゃんは → 我的少爷 / 我家少爷
        if (/(?:私|うち|っち)の坊っちゃんは/.test(src)) {
            if (/^我的可是/.test(cur)) cur = cur.replace(/^我的/, '我的少爷');
            else if (/^我家的必须/.test(cur)) cur = cur.replace(/^我家的/, '我家少爷');
            else if (/^我家的/.test(cur) && !/少爷/.test(cur)) cur = cur.replace(/^我家的/, '我家少爷');
        }

        // Subject 坊っちゃんは / が / って — prepend when no person deixis left
        if (
            !/少爷/.test(cur)
            && /(?:お)?(?:坊っ?|ぼっ)ちゃん(?:は|が|って)/u.test(src)
            && !/^(?:你|您)/u.test(cur)
        ) {
            if (/^我坚信/.test(cur) && /信じております/.test(src) && !/信じておられます/.test(src)) {
                // Speaker believes *about* botchan: 我坚信少爷只要…
                cur = cur.replace(/^我坚信/, '我坚信少爷');
            } else if ((/^坚信/.test(cur) || /^我坚信/.test(cur)) && /信じておられます/.test(src)) {
                // 信じておられます — botchan's own belief narrated respectfully
                // Bare 坚信… + 信じております (speaker humble) stays untouched — see mt-sanitize fixture
                cur = cur.replace(/^我?坚信/, '少爷坚信');
            } else if (/^果然/.test(cur) || /^真的就是/.test(cur) || /^一直这么兴奋/.test(cur)
                || /^看到这么兴奋/.test(cur) || /^请您千万别道歉/.test(cur)
                || /^可以摸$/.test(cur)) {
                if (/^请您千万别道歉/.test(cur)) cur = '少爷请千万别道歉';
                else if (/^看到这么兴奋/.test(cur)) cur = cur.replace(/^看到/, '看到少爷');
                else if (/^一直这么兴奋/.test(cur)) cur = `少爷${cur}`;
                else if (/^可以摸$/.test(cur)) cur = '可以摸少爷';
                else cur = `少爷${cur}`;
            } else if (/興奮して/.test(src) && /兴奋/.test(cur) && !/少爷/.test(cur)) {
                if (/看到/.test(cur)) cur = cur.replace(/看到/, '看到少爷');
                else if (/^一直/.test(cur)) cur = `少爷${cur}`;
            } else if (/声が好き|声が好きなんですか/.test(src) && /喜欢这种声音/.test(cur)) {
                cur = `少爷${cur}`;
            } else if (/特別です|特別ですね/.test(src) && /特别/.test(cur) && !/少爷/.test(cur)) {
                cur = `少爷${cur}`;
            }
        }

        // 坊っちゃんが興奮 — covered above; also mid-cue without leading marker
        if (!/少爷/.test(cur) && /坊っちゃんが興奮/.test(src) && /兴奋/.test(cur)) {
            if (/看到这么兴奋/.test(cur)) cur = cur.replace(/看到这么兴奋/, '看到少爷这么兴奋');
            else if (/一直这么兴奋/.test(cur)) cur = cur.replace(/一直这么兴奋/, '少爷一直这么兴奋');
        }

        return { text: cur, changed: cur !== before };
    }

    return {
        isBotchanAddressJa,
        repairBotchanDroppedAddressZh,
    };
}));
