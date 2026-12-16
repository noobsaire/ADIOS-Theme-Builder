import { GHL_FLYOUT_SUBROUTES, GHL_SELECTORS } from './ghlSelectors';
import { extractLocationId, slugifyThemeId, type ThemeConfig } from './schema';

export interface CompileJsOptions {
  compact?: boolean;
}

function safeSerializeJson(data: unknown): string {
  return JSON.stringify(data)
    .replace(/<\/script/gi, '<\\/script')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildRuntimePayload(themes: ThemeConfig[]) {
  return themes.map((cfg) => ({
    key: slugifyThemeId(cfg.id || cfg.name, 'adios-theme'),
    name: cfg.name,
    brand: {
      name: cfg.brand.name,
      logoUrl: cfg.brand.logoUrl,
      domain: cfg.brand.domain,
    },
    targeting: {
      mode: cfg.targeting.mode,
      locationId: extractLocationId(cfg.targeting.locationId),
      applyToAgency: cfg.targeting.applyToAgency,
      applyToLogin: cfg.targeting.applyToLogin,
      restrictToDomain: cfg.targeting.restrictToDomain,
    },
    layout: {
      navMode: cfg.layout.navMode,
      hoverFlyouts: cfg.layout.hoverFlyouts,
    },
    welcomeBanner: {
      enabled: cfg.welcomeBanner.enabled,
      layout: cfg.welcomeBanner.layout,
      design: cfg.welcomeBanner.design,
      height: cfg.welcomeBanner.height,
      subtitle: cfg.welcomeBanner.subtitle,
      showClock: cfg.welcomeBanner.showClock,
      iconOnlyLinks: cfg.welcomeBanner.iconOnlyLinks,
      photoUrl: cfg.welcomeBanner.photoUrl,
    },
    login: {
      enabled: cfg.login.enabled,
      layout: cfg.login.layout,
      headline: cfg.login.headline,
      subheadline: cfg.login.subheadline,
      hideFooter: cfg.login.hideFooter,
    },
    privacyEyeEnabled: cfg.buttonsPrivacy.privacyEyeEnabled,
    menuItems: cfg.menuItems.map((m, idx) => ({
      id: m.id,
      defaultLabel: m.defaultLabel,
      label: m.label,
      visible: m.visible,
      badge: m.badge,
      order: idx,
    })),
  }));
}

function compactJs(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('//'))
    .join('\n');
}

export function compileBundleJs(
  themes: ThemeConfig[],
  options?: CompileJsOptions
): string {
  const payloadJson = safeSerializeJson(buildRuntimePayload(themes));
  const selectorChainsJson = safeSerializeJson(
    Object.fromEntries(
      Object.entries(GHL_SELECTORS).map(([k, v]) => [k, [...v.classic, ...v.modern]])
    )
  );
  const flyoutsJson = safeSerializeJson(GHL_FLYOUT_SUBROUTES);

  const script = `/* ==========================================================================
 * AD-IOS Theme Builder — Custom JS Runtime (${themes.length} theme${themes.length === 1 ? '' : 's'})
 * Install: GHL Agency -> Settings -> Company -> White Label -> Custom JS
 * Diagnostics: append ?adios_debug=1 to any GHL URL or run:
 *   window.__ADIOS_THEME_CONTROLLER__.diagnose()
 * ========================================================================== */
(function () {
  try {
    var INCOMING_THEMES = ${payloadJson};
    var SELECTORS = ${selectorChainsJson};
    var FLYOUTS = ${flyoutsJson};

    function queryFirst(key) {
      var list = SELECTORS[key] || [];
      for (var i = 0; i < list.length; i++) {
        var el = document.querySelector(list[i]);
        if (el) return el;
      }
      return null;
    }

    function detectContext() {
      var path = window.location.pathname || '/';
      var locMatch = path.match(/\\/(?:v2\\/)?location\\/([^/?#]+)/i);
      if (locMatch && locMatch[1]) {
        return { scope: 'location', locationId: locMatch[1], path: path };
      }
      if (/^\\/login/i.test(path) || queryFirst('loginRoot')) {
        return { scope: 'login', locationId: '', path: path };
      }
      return { scope: 'agency', locationId: '', path: path };
    }

    function detectLayout() {
      if (document.querySelector('[data-testid="sidebar"], .v2-sidebar, aside.hl-v2-nav')) {
        return 'modern';
      }
      return 'classic';
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function pickActiveTheme(themes, ctx) {
      var host = (window.location.hostname || '').toLowerCase();
      var candidates = themes.filter(function (t) {
        if (t.targeting.restrictToDomain && t.brand.domain) {
          var expected = t.brand.domain.replace(/^https?:\\/\\//i, '').split('/')[0].toLowerCase();
          if (expected && host !== expected) return false;
        }
        if (ctx.scope === 'login') return t.targeting.mode === 'all' && t.targeting.applyToLogin;
        if (ctx.scope === 'agency') return t.targeting.mode === 'all' && t.targeting.applyToAgency;
        if (t.targeting.mode === 'single') {
          return Boolean(t.targeting.locationId) && t.targeting.locationId === ctx.locationId;
        }
        return true;
      });

      // Exact single-location override always takes precedence over an All Sub-Accounts base theme
      for (var i = 0; i < candidates.length; i++) {
        if (candidates[i].targeting.mode === 'single') return candidates[i];
      }
      return candidates[0] || null;
    }

    function cleanupInjected() {
      var banner = document.getElementById('adios-welcome-banner');
      if (banner) banner.remove();
      var eye = document.getElementById('adios-privacy-eye');
      if (eye) eye.remove();
      var flyout = document.getElementById('adios-hover-flyout');
      if (flyout) flyout.remove();
    }

    function mountPrivacyEye(theme) {
      var existing = document.getElementById('adios-privacy-eye');
      if (!theme.privacyEyeEnabled) {
        if (existing) existing.remove();
        document.documentElement.removeAttribute('data-ag-privacy');
        return;
      }
      var stored = sessionStorage.getItem('adios_privacy_blur') === 'on';
      document.documentElement.setAttribute('data-ag-privacy', stored ? 'on' : 'off');
      if (existing) return;

      var host = queryFirst('headerActions') || queryFirst('topHeader');
      if (!host) return;
      var btn = document.createElement('button');
      btn.id = 'adios-privacy-eye';
      btn.type = 'button';
      btn.title = 'Toggle Privacy Blur (AD-IOS)';
      btn.textContent = stored ? 'Privacy: ON' : 'Privacy';
      btn.style.cssText = 'margin-left:8px;padding:5px 10px;border-radius:999px;border:1px solid var(--ag-surface-border,#cbd5e1);background:var(--ag-surface-bg,#fff);color:var(--ag-text-primary,#0f172a);font-size:12px;font-weight:600;cursor:pointer;';
      btn.addEventListener('click', function () {
        var next = document.documentElement.getAttribute('data-ag-privacy') !== 'on';
        document.documentElement.setAttribute('data-ag-privacy', next ? 'on' : 'off');
        sessionStorage.setItem('adios_privacy_blur', next ? 'on' : 'off');
        btn.textContent = next ? 'Privacy: ON' : 'Privacy';
      });
      host.appendChild(btn);
    }

    function mountWelcomeBanner(theme, ctx) {
      var existing = document.getElementById('adios-welcome-banner');
      var isDashboard = ctx.scope === 'location' && /\\/dashboard\\b/i.test(ctx.path);
      if (!theme.welcomeBanner.enabled || !isDashboard) {
        if (existing) existing.remove();
        return;
      }
      var container = queryFirst('dashboardMain');
      if (!container) return;

      var userEl = document.querySelector('.hl_header--profile-name, [data-testid="user-name"]');
      var firstName = userEl && userEl.textContent ? userEl.textContent.trim().split(' ')[0] : 'there';
      var hour = new Date().getHours();
      var greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
      var subtitle = (theme.welcomeBanner.subtitle || '')
        .replace(/\\{agency\\}/g, theme.brand.name || 'your agency')
        .replace(/\\{user\\}/g, firstName);

      if (!existing) {
        existing = document.createElement('div');
        existing.id = 'adios-welcome-banner';
        container.prepend(existing);
      }

      var pad = theme.welcomeBanner.height === 'compact' ? '14px 20px' : theme.welcomeBanner.height === 'tall' ? '32px 28px' : '22px 24px';
      var clockText = theme.welcomeBanner.showClock
        ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';

      existing.style.cssText = 'margin-bottom:18px;padding:' + pad + ';border-radius:var(--ag-radius-card,13px);background:var(--ag-banner-gradient);color:var(--ag-on-banner,#fff);display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;box-shadow:0 12px 30px -12px rgba(15,23,42,0.32);';
      existing.innerHTML =
        '<div><div style="font-size:20px;font-weight:700;letter-spacing:-0.01em;">' +
        escapeHtml(greeting + ', ' + firstName) +
        '</div><div style="font-size:13px;opacity:0.88;margin-top:4px;">' +
        escapeHtml(subtitle) +
        '</div></div>' +
        (clockText
          ? '<div style="font-size:13px;font-weight:600;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,0.16);backdrop-filter:blur(8px);">' +
            escapeHtml(clockText) +
            '</div>'
          : '');
    }

    function applyMenuPatches(theme) {
      var navList = queryFirst('sidebarNavList');
      if (!navList) return;
      var links = Array.prototype.slice.call(navList.querySelectorAll('a'));
      if (!links.length) return;
      theme.menuItems.forEach(function (item) {
        var match = links.find(function (a) {
          var txt = (a.textContent || '').trim().toLowerCase();
          var href = (a.getAttribute('href') || '').toLowerCase();
          return txt === item.defaultLabel.toLowerCase() || href.indexOf('/' + item.id) !== -1;
        });
        if (!match) return;
        match.style.display = item.visible ? '' : 'none';
        match.style.order = String(item.order);
        var labelSpan = match.querySelector('span');
        if (labelSpan && item.label && labelSpan.textContent !== item.label) {
          labelSpan.textContent = item.label;
        }
      });
    }

    function attachFlyouts(theme, ctx) {
      if (!theme.layout.hoverFlyouts || ctx.scope !== 'location') return;
      if (document.getElementById('adios-hover-flyout')) return;
      var navList = queryFirst('sidebarNavList');
      if (!navList) return;
      var pop = document.createElement('div');
      pop.id = 'adios-hover-flyout';
      pop.style.cssText = 'position:fixed;display:none;min-width:200px;padding:8px;border-radius:12px;background:var(--ag-surface-bg,#fff);border:1px solid var(--ag-surface-border,#e2e8f0);box-shadow:0 16px 36px -12px rgba(15,23,42,0.24);z-index:9999;';
      document.body.appendChild(pop);

      navList.addEventListener('mouseover', function (ev) {
        var link = ev.target && ev.target.closest ? ev.target.closest('a') : null;
        if (!link) return;
        var href = (link.getAttribute('href') || '').toLowerCase();
        var key = Object.keys(FLYOUTS).find(function (k) { return href.indexOf('/' + k) !== -1; });
        if (!key) return;
        var rect = link.getBoundingClientRect();
        pop.innerHTML = FLYOUTS[key]
          .map(function (sub) {
            return '<a href="/v2/location/' + escapeHtml(ctx.locationId) + '/' + escapeHtml(sub.path) + '" style="display:block;padding:7px 10px;border-radius:8px;font-size:12.5px;color:var(--ag-text-primary,#0f172a);text-decoration:none;">' + escapeHtml(sub.label) + '</a>';
          })
          .join('');
        pop.style.left = rect.right + 8 + 'px';
        pop.style.top = rect.top + 'px';
        pop.style.display = 'block';
      });
      pop.addEventListener('mouseleave', function () {
        pop.style.display = 'none';
      });
    }

    function createController() {
      var themes = [];
      var activeKey = '';
      var timer = null;

      function evaluate() {
        var ctx = detectContext();
        var layout = detectLayout();
        var theme = pickActiveTheme(themes, ctx);
        var html = document.documentElement;

        if (!theme) {
          html.removeAttribute('data-ag-theme');
          html.removeAttribute('data-ag-scope');
          html.removeAttribute('data-ag-layout');
          html.removeAttribute('data-ag-topbar');
          cleanupInjected();
          activeKey = '';
          return;
        }

        if (activeKey !== theme.key) {
          cleanupInjected();
          activeKey = theme.key;
        }

        html.setAttribute('data-ag-theme', theme.key);
        html.setAttribute('data-ag-scope', ctx.scope);
        html.setAttribute('data-ag-layout', layout);
        html.setAttribute('data-ag-topbar', theme.layout.navMode === 'topbar' ? 'true' : 'false');

        mountPrivacyEye(theme);
        mountWelcomeBanner(theme, ctx);
        applyMenuPatches(theme);
        attachFlyouts(theme, ctx);

        if (window.location.search.indexOf('adios_debug=1') !== -1) {
          controller.diagnose();
        }
      }

      function schedule() {
        if (timer) clearTimeout(timer);
        timer = setTimeout(evaluate, 180);
      }

      var controller = {
        register: function (list) {
          list.forEach(function (item) {
            var idx = themes.findIndex(function (t) { return t.key === item.key; });
            if (idx >= 0) themes[idx] = item;
            else themes.push(item);
          });
          evaluate();
        },
        evaluate: evaluate,
        diagnose: function () {
          var ctx = detectContext();
          var report = Object.keys(SELECTORS).map(function (key) {
            var matched = SELECTORS[key].filter(function (s) { return Boolean(document.querySelector(s)); });
            return { part: key, matchedCount: matched.length, matchedSelector: matched[0] || '(none)' };
          });
          console.group('[AD-IOS Theme Builder Diagnostics]');
          console.log('Context:', ctx, 'Layout:', detectLayout(), 'Active Theme:', activeKey || '(none)', 'Registered:', themes.length);
          console.table(report);
          console.groupEnd();
          return report;
        },
      };

      var origPush = history.pushState;
      history.pushState = function () {
        var r = origPush.apply(this, arguments);
        schedule();
        return r;
      };
      var origReplace = history.replaceState;
      history.replaceState = function () {
        var r = origReplace.apply(this, arguments);
        schedule();
        return r;
      };
      window.addEventListener('popstate', schedule);
      var observer = new MutationObserver(schedule);
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
      return controller;
    }

    if (!window.__ADIOS_THEME_CONTROLLER__) {
      window.__ADIOS_THEME_CONTROLLER__ = createController();
    }
    window.__ADIOS_THEME_CONTROLLER__.register(INCOMING_THEMES);
  } catch (err) {
    if (window.console && console.warn) {
      console.warn('[AD-IOS Theme Builder] Runtime notice:', err);
    }
  }
})();`;

  return options?.compact ? compactJs(script) : script;
}

export function compileThemeJs(config: ThemeConfig, options?: CompileJsOptions): string {
  return compileBundleJs([config], options);
}
