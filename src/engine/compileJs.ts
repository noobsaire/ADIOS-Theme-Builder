import { GHL_FLYOUT_SUBROUTES, GHL_MENU_ID_MAP, GHL_SELECTORS } from './ghlSelectors';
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
  const menuIdMapJson = safeSerializeJson(GHL_MENU_ID_MAP);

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
    var MENU_ID_MAP = ${menuIdMapJson};

    function getAppUtils() {
      return window.AppUtils || null;
    }

    function queryFirst(key) {
      var list = SELECTORS[key] || [];
      for (var i = 0; i < list.length; i++) {
        var el = document.querySelector(list[i]);
        if (el) return el;
      }
      return null;
    }

    function queryAllUnique(key) {
      var list = SELECTORS[key] || [];
      var found = [];
      for (var i = 0; i < list.length; i++) {
        var nodes = document.querySelectorAll(list[i]);
        for (var j = 0; j < nodes.length; j++) {
          if (found.indexOf(nodes[j]) === -1) found.push(nodes[j]);
        }
      }
      return found;
    }

    function getCurrentRoutePath() {
      try {
        var utils = getAppUtils();
        if (utils && utils.RouteHelper && typeof utils.RouteHelper.getCurrentRoute === 'function') {
          var route = utils.RouteHelper.getCurrentRoute();
          if (route && (route.fullPath || route.path)) {
            return String(route.fullPath || route.path);
          }
        }
      } catch (e) {}
      return window.location.pathname || '/';
    }

    var cachedAppUtilsLoc = { path: '', id: '' };
    var cachedUserFirstName = '';
    var userLookupStarted = false;

    function resolveLocationAsync(routePath, onChange) {
      var utils = getAppUtils();
      if (!utils || !utils.Utilities || typeof utils.Utilities.getCurrentLocation !== 'function') {
        return;
      }
      if (cachedAppUtilsLoc.path === routePath) return;
      cachedAppUtilsLoc.path = routePath;
      try {
        Promise.resolve(utils.Utilities.getCurrentLocation())
          .then(function (loc) {
            var nextId = loc && loc.id ? String(loc.id) : '';
            if (nextId !== cachedAppUtilsLoc.id) {
              cachedAppUtilsLoc.id = nextId;
              if (typeof onChange === 'function') onChange();
            }
          })
          .catch(function () {});
      } catch (e) {}
    }

    function resolveUserFirstNameAsync(onReady) {
      if (userLookupStarted) return;
      var utils = getAppUtils();
      if (!utils || !utils.Utilities || typeof utils.Utilities.getCurrentUser !== 'function') {
        return;
      }
      userLookupStarted = true;
      try {
        Promise.resolve(utils.Utilities.getCurrentUser())
          .then(function (user) {
            if (!user) return;
            var name = user.firstName || (user.name ? String(user.name).trim().split(/\\s+/)[0] : '');
            if (name && name !== cachedUserFirstName) {
              cachedUserFirstName = String(name);
              if (typeof onReady === 'function') onReady();
            }
          })
          .catch(function () {});
      } catch (e) {}
    }

    function readPrivacyState(cb) {
      var fallback = false;
      try {
        fallback = sessionStorage.getItem('adios_privacy_blur') === 'on';
      } catch (e) {}
      var utils = getAppUtils();
      if (utils && utils.Storage && typeof utils.Storage.getData === 'function') {
        try {
          Promise.resolve(utils.Storage.getData('adios_privacy_blur'))
            .then(function (val) {
              if (val === 'on' || val === 'off') {
                cb(val === 'on');
              } else {
                cb(fallback);
              }
            })
            .catch(function () {
              cb(fallback);
            });
          return;
        } catch (e) {}
      }
      cb(fallback);
    }

    function writePrivacyState(isOn) {
      var val = isOn ? 'on' : 'off';
      try {
        sessionStorage.setItem('adios_privacy_blur', val);
      } catch (e) {}
      var utils = getAppUtils();
      if (utils && utils.Storage && typeof utils.Storage.setData === 'function') {
        try {
          Promise.resolve(utils.Storage.setData('adios_privacy_blur', val)).catch(function () {});
        } catch (e) {}
      }
    }

    function navigateSpa(path) {
      var utils = getAppUtils();
      if (utils && utils.RouteHelper && typeof utils.RouteHelper.navigate === 'function') {
        try {
          Promise.resolve(utils.RouteHelper.navigate({ path: path })).catch(function () {
            window.location.assign(path);
          });
          return;
        } catch (e) {}
      }
      window.location.assign(path);
    }

    function detectContext() {
      var path = getCurrentRoutePath();
      var locMatch = path.match(/\\/(?:v2\\/)?location\\/([^/?#]+)/i);
      var urlLocId = locMatch && locMatch[1] ? locMatch[1] : '';
      var locId = urlLocId || (cachedAppUtilsLoc.path === path ? cachedAppUtilsLoc.id : '');
      if (locId) {
        return { scope: 'location', locationId: locId, path: path };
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

    function keepHostedStyleLast() {
      var head = document.head;
      if (!head) return;
      var styleEl = head.querySelector('style[id^="adios-hosted-css-"]');
      if (styleEl && styleEl.parentNode === head && head.lastElementChild !== styleEl) {
        head.appendChild(styleEl);
      }
    }

    function renderPrivacyButtonContent(btn, isOn) {
      var eyeSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
      btn.innerHTML = eyeSvg + '<span>' + (isOn ? 'Privacy: ON' : 'Privacy') + '</span>';
    }

    function mountPrivacyEye(theme) {
      var existing = document.getElementById('adios-privacy-eye');
      if (!theme.privacyEyeEnabled) {
        if (existing) existing.remove();
        document.documentElement.removeAttribute('data-ag-privacy');
        return;
      }
      if (existing) return;

      var host = queryFirst('headerActions') || queryFirst('topHeader');
      if (!host) return;
      var btn = document.createElement('button');
      btn.id = 'adios-privacy-eye';
      btn.setAttribute('data-custom-injected', 'true');
      btn.type = 'button';
      btn.title = 'Toggle Privacy Blur (AD-IOS)';
      btn.style.cssText = 'display:inline-flex;align-items:center;gap:5px;flex-shrink:0;white-space:nowrap;height:30px;margin-right:8px;padding:0 10px;border-radius:999px;border:1px solid var(--ag-surface-border,#cbd5e1);background:var(--ag-surface-bg,#fff);color:var(--ag-text-primary,#0f172a);font-size:12px;font-weight:600;cursor:pointer;line-height:1;';

      readPrivacyState(function (isOn) {
        document.documentElement.setAttribute('data-ag-privacy', isOn ? 'on' : 'off');
        renderPrivacyButtonContent(btn, isOn);
      });

      btn.addEventListener('click', function () {
        var next = document.documentElement.getAttribute('data-ag-privacy') !== 'on';
        document.documentElement.setAttribute('data-ag-privacy', next ? 'on' : 'off');
        writePrivacyState(next);
        renderPrivacyButtonContent(btn, next);
      });

      if (host.firstChild) {
        host.insertBefore(btn, host.firstChild);
      } else {
        host.appendChild(btn);
      }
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
      var domName = userEl && userEl.textContent ? userEl.textContent.trim().split(/\\s+/)[0] : '';
      var firstName = cachedUserFirstName || domName || 'there';
      var hour = new Date().getHours();
      var greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
      var subtitle = (theme.welcomeBanner.subtitle || '')
        .replace(/\\{agency\\}/g, theme.brand.name || 'your agency')
        .replace(/\\{user\\}/g, firstName);

      var pad = theme.welcomeBanner.height === 'compact' ? '14px 20px' : theme.welcomeBanner.height === 'tall' ? '32px 28px' : '22px 24px';
      var clockText = theme.welcomeBanner.showClock
        ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';
      var sig = [theme.key, firstName, greeting, subtitle, pad, clockText].join('|');

      if (!existing) {
        existing = document.createElement('div');
        existing.id = 'adios-welcome-banner';
        existing.setAttribute('data-custom-injected', 'true');
        container.prepend(existing);
      } else if (existing.getAttribute('data-ag-sig') === sig) {
        return;
      }

      existing.setAttribute('data-ag-sig', sig);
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

    function findNavLabelElement(link) {
      var navTitle = link.querySelector('.nav-title');
      if (navTitle) return navTitle;
      var spans = link.querySelectorAll('span');
      for (var i = 0; i < spans.length; i++) {
        var sp = spans[i];
        var cls = (sp.className || '').toString().toLowerCase();
        if (sp.querySelector('svg, img')) continue;
        if (cls.indexOf('badge') !== -1 || cls.indexOf('beta') !== -1 || cls.indexOf('tag') !== -1 || cls.indexOf('icon') !== -1) {
          continue;
        }
        if ((sp.textContent || '').trim()) return sp;
      }
      return null;
    }

    function applyMenuPatches(theme) {
      var navLists = queryAllUnique('sidebarNavList');
      if (!navLists.length) return;
      var links = [];
      for (var i = 0; i < navLists.length; i++) {
        var navEl = navLists[i];
        if (theme.layout.navMode !== 'topbar') {
          if (navEl.style.display !== 'flex') {
            navEl.style.display = 'flex';
            navEl.style.flexDirection = 'column';
          }
        }
        var found = navEl.querySelectorAll('a');
        for (var j = 0; j < found.length; j++) {
          if (links.indexOf(found[j]) === -1) links.push(found[j]);
        }
      }
      if (!links.length) return;

      theme.menuItems.forEach(function (item) {
        var knownIds = MENU_ID_MAP[item.id] || [];
        var match = null;
        for (var k = 0; k < knownIds.length; k++) {
          var byId = document.getElementById(knownIds[k]);
          if (byId && byId.tagName === 'A') {
            match = byId;
            break;
          }
        }
        if (!match) {
          match = links.find(function (a) {
            var titleEl = a.querySelector('.nav-title');
            var titleTxt = (titleEl ? titleEl.textContent : a.textContent || '').trim().toLowerCase();
            var href = (a.getAttribute('href') || '').toLowerCase();
            return titleTxt === item.defaultLabel.toLowerCase() || href.indexOf('/' + item.id) !== -1;
          });
        }
        if (!match) return;
        match.style.display = item.visible ? '' : 'none';
        match.style.order = String(item.order);
        var labelEl = findNavLabelElement(match);
        if (labelEl && item.label && labelEl.textContent !== item.label) {
          labelEl.textContent = item.label;
        }
      });
    }

    function attachFlyouts(theme, ctx) {
      if (!theme.layout.hoverFlyouts || ctx.scope !== 'location') return;
      var pop = document.getElementById('adios-hover-flyout');
      if (!pop) {
        pop = document.createElement('div');
        pop.id = 'adios-hover-flyout';
        pop.setAttribute('data-custom-injected', 'true');
        pop.style.cssText = 'position:fixed;display:none;min-width:200px;padding:8px;border-radius:12px;background:var(--ag-surface-bg,#fff);border:1px solid var(--ag-surface-border,#e2e8f0);box-shadow:0 16px 36px -12px rgba(15,23,42,0.24);z-index:9999;';
        pop.addEventListener('click', function (ev) {
          var a = ev.target && ev.target.closest ? ev.target.closest('a') : null;
          if (!a) return;
          var href = a.getAttribute('href');
          if (!href) return;
          ev.preventDefault();
          pop.style.display = 'none';
          navigateSpa(href);
        });
        pop.addEventListener('mouseleave', function () {
          pop.style.display = 'none';
        });
        document.body.appendChild(pop);
      }

      var navLists = queryAllUnique('sidebarNavList');
      for (var i = 0; i < navLists.length; i++) {
        var navList = navLists[i];
        if (navList.getAttribute('data-ag-flyout-bound') === '1') continue;
        navList.setAttribute('data-ag-flyout-bound', '1');
        navList.addEventListener('mouseover', function (ev) {
          var link = ev.target && ev.target.closest ? ev.target.closest('a') : null;
          if (!link) return;
          var currentCtx = detectContext();
          if (currentCtx.scope !== 'location' || !currentCtx.locationId) return;
          var href = (link.getAttribute('href') || '').toLowerCase();
          var key = Object.keys(FLYOUTS).find(function (k) { return href.indexOf('/' + k) !== -1; });
          if (!key) return;
          var rect = link.getBoundingClientRect();
          pop.innerHTML = FLYOUTS[key]
            .map(function (sub) {
              return '<a href="/v2/location/' + escapeHtml(currentCtx.locationId) + '/' + escapeHtml(sub.path) + '" style="display:block;padding:7px 10px;border-radius:8px;font-size:12.5px;color:var(--ag-text-primary,#0f172a);text-decoration:none;">' + escapeHtml(sub.label) + '</a>';
            })
            .join('');
          pop.style.left = rect.right + 8 + 'px';
          pop.style.top = rect.top + 'px';
          pop.style.display = 'block';
        });
      }
    }

    function isInsideInjectedNode(node) {
      var cur = node && node.nodeType === 1 ? node : node && node.parentElement ? node.parentElement : null;
      while (cur) {
        if (cur.getAttribute && cur.getAttribute('data-custom-injected') === 'true') return true;
        if (cur.id === 'adios-welcome-banner' || cur.id === 'adios-privacy-eye' || cur.id === 'adios-hover-flyout') {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    }

    function createController() {
      var themes = [];
      var activeKey = '';
      var activeLocationId = null;
      var timer = null;
      var storeEventsBound = false;

      function bindStoreEvents() {
        if (storeEventsBound) return;
        var utils = getAppUtils();
        if (utils && utils.StoreEvents && typeof utils.StoreEvents.register === 'function') {
          try {
            utils.StoreEvents.register(['locations', 'sidebarv2'], schedule);
            storeEventsBound = true;
          } catch (e) {}
        }
      }

      function evaluate() {
        bindStoreEvents();
        keepHostedStyleLast();

        var routePath = getCurrentRoutePath();
        resolveLocationAsync(routePath, schedule);
        resolveUserFirstNameAsync(schedule);

        var ctx = detectContext();
        var layout = detectLayout();
        var html = document.documentElement;

        if (ctx.scope === 'location' && ctx.locationId) {
          if (activeLocationId !== ctx.locationId) {
            activeLocationId = ctx.locationId;
          }
          html.setAttribute('data-ghl-location-id', ctx.locationId);
        } else if (activeLocationId !== null || html.hasAttribute('data-ghl-location-id')) {
          activeLocationId = null;
          html.removeAttribute('data-ghl-location-id');
        }

        var theme = pickActiveTheme(themes, ctx);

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
          var utils = getAppUtils();
          var appUtilsInfo = {
            present: Boolean(utils),
            routeHelper: Boolean(utils && utils.RouteHelper),
            utilities: Boolean(utils && utils.Utilities),
            storage: Boolean(utils && utils.Storage),
            storeEvents: Boolean(utils && utils.StoreEvents),
          };
          var sidebarEl = document.querySelector('#sidebar-v2, [data-testid="sidebar"]');
          var navTitleEl = document.querySelector('#sidebar-v2 .nav-title, [data-testid="sidebar"] nav a span');
          var computed = {
            sidebarBg: sidebarEl ? window.getComputedStyle(sidebarEl).backgroundColor : '(none)',
            navTitleColor: navTitleEl ? window.getComputedStyle(navTitleEl).color : '(none)',
            locationAttr: document.documentElement.getAttribute('data-ghl-location-id') || '(none)',
          };
          var report = Object.keys(SELECTORS).map(function (key) {
            var matched = SELECTORS[key].filter(function (s) { return Boolean(document.querySelector(s)); });
            return { part: key, matchedCount: matched.length, matchedSelector: matched[0] || '(none)' };
          });
          console.group('[AD-IOS Theme Builder Diagnostics]');
          console.log('Context:', ctx, 'Layout:', detectLayout(), 'Active Theme:', activeKey || '(none)', 'Registered:', themes.length);
          console.log('AppUtils:', appUtilsInfo, 'Computed:', computed);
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
      window.addEventListener('routeLoaded', schedule);
      window.addEventListener('routeChangeEvent', schedule);
      document.addEventListener('routeChangeEvent', schedule);

      var observer = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          if (!isInsideInjectedNode(mutations[i].target)) {
            schedule();
            return;
          }
        }
      });

      function attachObserver() {
        if (document.body) {
          observer.observe(document.body, { childList: true, subtree: true });
        }
      }

      if (document.body) {
        attachObserver();
      } else {
        document.addEventListener('DOMContentLoaded', attachObserver);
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
