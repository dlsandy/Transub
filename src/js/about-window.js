/**
 * About Transub window renderer.
 */
(function () {
    const electron = window.__ELECTRON__;
    const OFFICIAL_SITE_URL = 'https://www.transub.cc/';
    const GITHUB_RELEASES_URL = 'https://github.com/dlsandy/Transub/releases';
    const GITCODE_RELEASES_URL = 'https://gitcode.com/AndyDai/Transub/releases';
    const AFDIAN_PURCHASE_URL = 'https://afdian.com/item/41fef1a28bf211f189e252540025c377';

    async function fillVersion() {
        const el = document.getElementById('aboutVersion');
        if (!el) return;
        let ver = '';
        try {
            const res = await electron?.getAppVersion?.();
            ver = String(res?.version || '').trim().replace(/^v/i, '');
        } catch (_) { /* ignore */ }
        el.textContent = ver ? `版本 ${ver}` : '版本 —';
    }

    function setAfdianVisible(visible) {
        const btn = document.getElementById('aboutAfdianBtn');
        if (!btn) return;
        btn.hidden = !visible;
    }

    async function fillAdvancedStatus() {
        const el = document.getElementById('aboutAdvancedStatus');
        if (!el) return;
        try {
            const res = await electron?.transubAdvancedGetStatus?.();
            if (!res?.ok) {
                el.textContent = 'Pro：未检测';
                setAfdianVisible(true);
                return;
            }
            const s = res.status || {};
            if (s.entitled) {
                el.textContent = s.devUnlock
                    ? 'Pro：已解锁（开发）'
                    : 'Pro：已解锁';
                setAfdianVisible(false);
            } else {
                el.textContent = 'Pro：未解锁（设置 → Pro 购买/激活）';
                setAfdianVisible(true);
            }
        } catch (_) {
            el.textContent = 'Pro：—';
            setAfdianVisible(true);
        }
    }

    async function openUrl(url) {
        try {
            await electron?.openExternal?.(url);
        } catch (_) { /* ignore */ }
    }

    function applyTheme(theme) {
        const dark = String(theme || '').trim().toLowerCase() === 'dark';
        document.documentElement.classList.toggle('main-theme-dark', dark);
    }

    async function syncTheme() {
        try {
            const res = await electron?.transubGetAppTheme?.();
            applyTheme(res?.theme);
        } catch (_) { /* ignore */ }
        try {
            electron?.onAppThemeChanged?.((payload) => {
                applyTheme(payload?.theme);
            });
        } catch (_) { /* ignore */ }
    }

    function selectAboutTab(tabId) {
        const id = String(tabId || 'app').trim() || 'app';
        document.querySelectorAll('[data-about-tab]').forEach((btn) => {
            const selected = btn.getAttribute('data-about-tab') === id;
            btn.setAttribute('aria-selected', selected ? 'true' : 'false');
            btn.tabIndex = selected ? 0 : -1;
        });
        document.querySelectorAll('[data-about-panel]').forEach((panel) => {
            const active = panel.getAttribute('data-about-panel') === id;
            panel.classList.toggle('is-active', active);
            if (active) panel.removeAttribute('hidden');
            else panel.setAttribute('hidden', '');
        });
    }

    function bindTabs() {
        const tablist = document.querySelector('.about-tabs');
        if (!tablist) return;
        tablist.addEventListener('click', (event) => {
            const btn = event.target?.closest?.('[data-about-tab]');
            if (!btn || !tablist.contains(btn)) return;
            selectAboutTab(btn.getAttribute('data-about-tab'));
        });
    }

    function bindExternalLinks() {
        document.addEventListener('click', (event) => {
            const target = event.target?.closest?.('[data-url]');
            if (!target) return;
            const url = String(target.getAttribute('data-url') || '').trim();
            if (!url) return;
            event.preventDefault();
            void openUrl(url);
        });
    }

    function bind() {
        document.getElementById('aboutWebsiteBtn')?.addEventListener('click', () => {
            void openUrl(OFFICIAL_SITE_URL);
        });
        document.getElementById('aboutGithubBtn')?.addEventListener('click', () => {
            void openUrl(GITHUB_RELEASES_URL);
        });
        document.getElementById('aboutGitcodeBtn')?.addEventListener('click', () => {
            void openUrl(GITCODE_RELEASES_URL);
        });
        document.getElementById('aboutAfdianBtn')?.addEventListener('click', () => {
            void openUrl(AFDIAN_PURCHASE_URL);
        });
        bindTabs();
        bindExternalLinks();
    }

    void syncTheme();
    void fillVersion();
    void fillAdvancedStatus();
    bind();
}());
