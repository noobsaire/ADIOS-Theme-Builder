import { GHL_FLYOUT_SUBROUTES, GHL_MENU_ID_MAP, GHL_SELECTORS } from './ghlSelectors';
import {
  extractLocationId,
  normalizeAgencyDomain,
  normalizeLocationIds,
  slugifyThemeId,
  type ThemeConfig,
} from './schema';

export interface HostedThemeCssRef {
  cssFilename: string;
  cssHash: string;
  fontUrls: string[];
}

export interface CompileJsOptions {
  compact?: boolean;
  sourceId?: string;
  hostedCssManifest?: Record<string, HostedThemeCssRef>;
}

function safeSerializeJson(data: unknown): string {
  return JSON.stringify(data)
    .replace(/<\/script/gi, '<\\/script')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export interface RuntimeThemePayload {
  key: string;
  name: string;
  brand: {
    name: string;
    logoUrl: string;
    domain: string;
  };
  targeting: {
    mode: ThemeConfig['targeting']['mode'];
    locationId: string;
    locationIds?: string[];
    allowedHost?: string;
    applyToAgency: boolean;
    applyToLogin: boolean;
    restrictToDomain: boolean;
  };
  layout: {
    navMode: ThemeConfig['layout']['navMode'];
    hoverFlyouts: boolean;
  };
  welcomeBanner: {
    enabled: boolean;
    layout: ThemeConfig['welcomeBanner']['layout'];
    design: ThemeConfig['welcomeBanner']['design'];
    height: ThemeConfig['welcomeBanner']['height'];
    subtitle: string;
    showClock: boolean;
    iconOnlyLinks: boolean;
    photoUrl: string;
  };
  login: {
    enabled: boolean;
    layout: ThemeConfig['login']['layout'];
    headline: string;
    subheadline: string;
    hideFooter: boolean;
  };
  privacyEyeEnabled: boolean;
  menuItems: Array<{
    id: string;
    defaultLabel: string;
    label: string;
    visible: boolean;
    badge: string;
    order: number;
  }>;
  hostedCss?: HostedThemeCssRef;
}

export function buildRuntimeThemePayload(
  themes: ThemeConfig[],
  hostedCssManifest?: Record<string, HostedThemeCssRef>
): RuntimeThemePayload[] {
  return themes.map((cfg) => {
    const key = slugifyThemeId(cfg.id || cfg.name, 'adios-theme');
    const hostedCss = hostedCssManifest?.[key];
    const locationIds = Array.isArray(cfg.targeting.locationIds)
      ? normalizeLocationIds(cfg.targeting.locationIds)
      : undefined;
    const allowedHost =
      typeof cfg.targeting.allowedHost === 'string' && cfg.targeting.allowedHost.trim()
        ? normalizeAgencyDomain(cfg.targeting.allowedHost)
        : undefined;
    return {
      key,
    name: cfg.name,
    brand: {
      name: cfg.brand.name,
      logoUrl: cfg.brand.logoUrl,
      domain: cfg.brand.domain,
    },
    targeting: {
      mode: cfg.targeting.mode,
      locationId: extractLocationId(cfg.targeting.locationId),
      ...(locationIds ? { locationIds } : {}),
      ...(allowedHost ? { allowedHost } : {}),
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
      ...(hostedCss ? { hostedCss } : {}),
    };
  });
}

function compactJs(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('//'))
    .join('\n');
}

export function compileBundleJsFromPayloads(
  payloads: RuntimeThemePayload[],
  options?: CompileJsOptions
): string {
  const payloadJson = safeSerializeJson(payloads);
  const selectorChainsJson = safeSerializeJson(
    Object.fromEntries(
      Object.entries(GHL_SELECTORS).map(([k, v]) => [k, [...v.shell, ...v.surfaces]])
    )
  );
  const flyoutsJson = safeSerializeJson(GHL_FLYOUT_SUBROUTES);
  const menuIdMapJson = safeSerializeJson(GHL_MENU_ID_MAP);
  const sourceIdJson = options?.sourceId ? safeSerializeJson(options.sourceId) : '';

  const script = `/* ==========================================================================
 * AD-IOS Theme Builder — Custom JS Runtime (${payloads.length} theme${payloads.length === 1 ? '' : 's'})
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
    var CURRENT_SCRIPT = document.currentScript || null;
    var SCRIPT_CSS_MODE = CURRENT_SCRIPT && CURRENT_SCRIPT.getAttribute('data-adios-css-mode') === 'external'
      ? 'external'
      : 'managed';
    var SCRIPT_BASE_DIR = (CURRENT_SCRIPT && CURRENT_SCRIPT.getAttribute('data-adios-base-dir')) || '';
    if (!SCRIPT_BASE_DIR && CURRENT_SCRIPT && CURRENT_SCRIPT.src) {
      SCRIPT_BASE_DIR = CURRENT_SCRIPT.src.replace(/[^/?#]+(?:[?#].*)?$/, '');
    }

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
      if (/^\\/login/i.test(String(routePath || ''))) {
        return;
      }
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
      if (/^\\/login/i.test(path) || (!urlLocId && queryFirst('loginRoot'))) {
        return { scope: 'login', locationId: '', path: path };
      }
      var locId = urlLocId || (cachedAppUtilsLoc.path === path ? cachedAppUtilsLoc.id : '');
      if (locId) {
        return { scope: 'location', locationId: locId, path: path };
      }
      return { scope: 'agency', locationId: '', path: path };
    }

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function pickActiveTheme(themes, ctx) {
      var host = (window.location.hostname || '').replace(/\\.+$/, '').toLowerCase();
      if (host === 'app.gohighlevel.com' || /(?:^|\\.)gohighlevel\\.com$/.test(host)) {
        return null;
      }
      var candidates = themes.filter(function (t) {
        if (t.targeting.allowedHost) {
          var allowed = String(t.targeting.allowedHost)
            .replace(/^https?:\\/\\//i, '')
            .split('/')[0]
            .split(':')[0]
            .replace(/\\.+$/, '')
            .toLowerCase();
          if (allowed && host !== allowed) return false;
        } else if (t.targeting.restrictToDomain && t.brand.domain) {
          var expected = t.brand.domain
            .replace(/^https?:\\/\\//i, '')
            .split('/')[0]
            .split(':')[0]
            .replace(/\\.+$/, '')
            .toLowerCase();
          if (expected && host !== expected) return false;
        }
        if (t.targeting.mode === 'agency') {
          if (ctx.scope === 'login') return Boolean(t.targeting.applyToLogin);
          if (ctx.scope === 'agency') return Boolean(t.targeting.applyToAgency);
          return false;
        }
        if (t.targeting.mode === 'locations') {
          if (ctx.scope !== 'location' || !ctx.locationId) return false;
          return Array.isArray(t.targeting.locationIds) && t.targeting.locationIds.indexOf(ctx.locationId) !== -1;
        }
        if (ctx.scope === 'login') return t.targeting.mode === 'all' && t.targeting.applyToLogin;
        if (ctx.scope === 'agency') return t.targeting.mode === 'all' && t.targeting.applyToAgency;
        if (t.targeting.mode === 'single') {
          return Boolean(t.targeting.locationId) && t.targeting.locationId === ctx.locationId;
        }
        return t.targeting.mode === 'all';
      });

      for (var i = 0; i < candidates.length; i++) {
        if (candidates[i].targeting.mode === 'single' || candidates[i].targeting.mode === 'locations') {
          return candidates[i];
        }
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
      var styleEl = head.querySelector('[id^="adios-hosted-css-"]');
      if (styleEl && styleEl.parentNode === head && head.lastElementChild !== styleEl) {
        head.appendChild(styleEl);
      }
    }

    function ensureHostedFonts(fontUrls) {
      if (!Array.isArray(fontUrls) || fontUrls.length === 0) return;
      var head = document.head || document.documentElement;
      if (!head) return;
      var preconnects = [
        { href: 'https://fonts.googleapis.com', crossOrigin: false },
        { href: 'https://fonts.gstatic.com', crossOrigin: true }
      ];
      for (var p = 0; p < preconnects.length; p++) {
        var pc = preconnects[p];
        if (!document.querySelector('link[rel="preconnect"][href="' + pc.href + '"]')) {
          var pcLink = document.createElement('link');
          pcLink.rel = 'preconnect';
          pcLink.href = pc.href;
          if (pc.crossOrigin) pcLink.crossOrigin = '';
          head.appendChild(pcLink);
        }
      }
      for (var i = 0; i < fontUrls.length; i++) {
        var href = fontUrls[i];
        if (href && !document.querySelector('link[data-adios-font="' + href + '"]')) {
          var link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = href;
          link.setAttribute('data-adios-font', href);
          head.appendChild(link);
        }
      }
    }

    function mountHostedStyleText(slug, cssHash, cssText) {
      var head = document.head || document.documentElement;
      if (!head) return;
      var styleId = 'adios-hosted-css-' + slug;
      var existing = document.getElementById(styleId);
      if (existing && existing.tagName !== 'STYLE') {
        existing.remove();
        existing = null;
      }
      if (!existing) {
        existing = document.createElement('style');
        existing.id = styleId;
        head.appendChild(existing);
      }
      existing.setAttribute('data-css-hash', cssHash);
      if (existing.textContent !== cssText) {
        existing.textContent = cssText;
      }
      keepHostedStyleLast();
    }

    function mountHostedLinkFallback(slug, cssHash, cssUrl) {
      var head = document.head || document.documentElement;
      if (!head) return;
      var styleId = 'adios-hosted-css-' + slug;
      var existing = document.getElementById(styleId);
      if (existing && existing.tagName === 'LINK' && existing.getAttribute('data-css-hash') === cssHash) {
        keepHostedStyleLast();
        return;
      }
      if (existing) existing.remove();
      var link = document.createElement('link');
      link.id = styleId;
      link.rel = 'stylesheet';
      link.href = cssUrl;
      link.setAttribute('data-css-hash', cssHash);
      head.appendChild(link);
      keepHostedStyleLast();
    }

    function removeHostedStyle(slug) {
      var el = document.getElementById('adios-hosted-css-' + slug);
      if (el) el.remove();
    }

    function renderPrivacyButtonContent(btn, isOn) {
      var eyeSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
      btn.innerHTML = eyeSvg + '<span>' + (isOn ? 'Privacy: ON' : 'Privacy') + '</span>';
      btn.style.borderColor = isOn ? 'var(--ag-primary,#4F46E5)' : 'var(--ag-surface-border,#cbd5e1)';
      btn.style.background = isOn ? 'var(--ag-primary-soft,rgba(79,70,229,0.12))' : 'var(--ag-surface-bg,#fff)';
      btn.style.color = isOn ? 'var(--ag-primary,#4F46E5)' : 'var(--ag-text-primary,#0f172a)';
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
      btn.style.cssText = 'display:inline-flex;align-items:center;gap:5px;flex-shrink:0;white-space:nowrap;height:30px;margin-right:4px;padding:0 10px;border-radius:999px;border:1px solid var(--ag-surface-border,#cbd5e1);background:var(--ag-surface-bg,#fff);color:var(--ag-text-primary,#0f172a);font-size:12px;font-weight:600;cursor:pointer;line-height:1;';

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

      var anchor = host.querySelector('#template-power-dialer, #hl_header--copilot-icon, #canny_logs-toggle, #recent_activities-toggle, #hl_header--help-icon, .hl_header--dropdown');
      if (anchor && anchor.parentNode === host) {
        host.insertBefore(btn, anchor);
      } else if (host.firstChild) {
        host.insertBefore(btn, host.firstChild);
      } else {
        host.appendChild(btn);
      }
    }

    function sanitizeBannerPhotoUrl(rawUrl) {
      var trimmed = String(rawUrl || '').trim();
      if (!/^(?:https?:\\/\\/|data:image\\/)/i.test(trimmed)) return '';
      return trimmed.replace(/["'()\\\\]/g, '');
    }

    function mountWelcomeBanner(theme, ctx) {
      var existing = document.getElementById('adios-welcome-banner');
      var isDashboard = ctx.scope === 'location' && /\\/dashboard\\b/i.test(ctx.path);
      if (!theme.welcomeBanner.enabled || !isDashboard) {
        if (existing) existing.remove();
        return;
      }
      var mainMatches = queryAllUnique('dashboardMain');
      var container = mainMatches.length ? mainMatches[mainMatches.length - 1] : null;
      if (!container) return;

      var userEl = document.querySelector('.hl_header--profile-name');
      var domName = userEl && userEl.textContent ? userEl.textContent.trim().split(/\\s+/)[0] : '';
      var firstName = cachedUserFirstName || domName || 'there';
      var now = new Date();
      var hour = now.getHours();
      var greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
      var dateLabel = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
      var subtitle = (theme.welcomeBanner.subtitle || '')
        .replace(/\\{agency\\}/g, theme.brand.name || 'your agency')
        .replace(/\\{user\\}/g, firstName);

      var banner = theme.welcomeBanner;
      var pad = banner.height === 'compact' ? '14px 20px' : banner.height === 'tall' ? '32px 28px' : '22px 24px';
      var clockText = banner.showClock
        ? now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';
      var safePhoto = banner.design === 'photo' ? sanitizeBannerPhotoUrl(banner.photoUrl) : '';
      var sig = [
        theme.key,
        ctx.locationId || '',
        firstName,
        greeting,
        dateLabel,
        subtitle,
        pad,
        clockText,
        banner.layout || 'split',
        banner.design || 'aurora-mesh',
        banner.iconOnlyLinks ? '1' : '0',
        safePhoto,
      ].join('|');

      if (!existing) {
        existing = document.createElement('div');
        existing.id = 'adios-welcome-banner';
        existing.setAttribute('data-custom-injected', 'true');
        container.prepend(existing);
      } else if (existing.getAttribute('data-ag-sig') === sig) {
        return;
      }

      if (existing.getAttribute('data-ag-banner-bound') !== '1') {
        existing.setAttribute('data-ag-banner-bound', '1');
        existing.addEventListener('click', function (ev) {
          var link = ev.target && ev.target.closest ? ev.target.closest('a[data-ag-banner-link]') : null;
          if (!link) return;
          var href = link.getAttribute('href');
          if (!href) return;
          ev.preventDefault();
          navigateSpa(href);
        });
      }

      var isLightTint = banner.design === 'soft-tint';
      var isCentered = banner.layout === 'centered';
      var isSpotlight = banner.layout === 'spotlight';
      var isDock = banner.layout === 'dock';
      var bannerBg = safePhoto
        ? 'linear-gradient(135deg,rgba(15,23,42,0.72),rgba(15,23,42,0.45)),url("' + safePhoto + '") center/cover'
        : 'var(--ag-banner-gradient)';
      var bannerFg = isLightTint ? '#0F172A' : 'var(--ag-on-banner,#fff)';
      var pillBg = isLightTint ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.16)';

      var locBase = ctx.locationId ? '/v2/location/' + encodeURIComponent(ctx.locationId) + '/' : '/';
      var quickLinks = [
        {
          label: 'Contacts',
          href: locBase + 'contacts/smart_list/All',
          svg: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
        },
        {
          label: 'Inbox',
          href: locBase + 'conversations/conversations',
          svg: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
        },
        {
          label: 'Calendar',
          href: locBase + 'calendars/view',
          svg: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>',
        },
        {
          label: 'Pipeline',
          href: locBase + 'opportunities/list',
          svg: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="5" height="16" x="3" y="4" rx="1"/><rect width="5" height="10" x="10" y="4" rx="1"/><rect width="5" height="13" x="17" y="4" rx="1"/></svg>',
        },
      ];

      var linksHtml = quickLinks
        .map(function (ql) {
          var linkPad = banner.iconOnlyLinks ? '7px' : '6px 11px';
          return (
            '<a data-ag-banner-link="1" href="' +
            escapeHtml(ql.href) +
            '" title="' +
            escapeHtml(ql.label) +
            '" style="display:inline-flex;align-items:center;gap:5px;padding:' +
            linkPad +
            ';border-radius:999px;background:' +
            pillBg +
            ';color:' +
            bannerFg +
            ';font-size:11.5px;font-weight:600;text-decoration:none;backdrop-filter:blur(6px);line-height:1.2;">' +
            ql.svg +
            (banner.iconOnlyLinks ? '' : '<span>' + escapeHtml(ql.label) + '</span>') +
            '</a>'
          );
        })
        .join('');

      var spotlightClockHtml =
        isSpotlight && clockText
          ? '<div style="padding:10px 14px;border-radius:12px;background:' +
            pillBg +
            ';backdrop-filter:blur(8px);font-weight:800;font-size:18px;line-height:1;">' +
            escapeHtml(clockText) +
            '</div>'
          : '';

      var inlineClockHtml =
        !isSpotlight && clockText
          ? '<span style="font-size:12px;font-weight:700;padding:6px 11px;border-radius:999px;background:' +
            pillBg +
            ';backdrop-filter:blur(6px);line-height:1.2;">' +
            escapeHtml(clockText) +
            '</span>'
          : '';

      var actionsStyle =
        'display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:' +
        (isCentered ? 'center' : 'flex-end') +
        ';' +
        (isDock ? 'padding:6px 8px;border-radius:999px;background:' + pillBg + ';' : '');

      existing.setAttribute('data-ag-sig', sig);
      existing.style.cssText =
        'margin:12px 16px 14px;padding:' +
        pad +
        ';border-radius:var(--ag-radius-card,13px);background:' +
        bannerBg +
        ';color:' +
        bannerFg +
        ';display:flex;flex-direction:' +
        (isCentered ? 'column' : 'row') +
        ';align-items:center;justify-content:' +
        (isCentered ? 'center' : 'space-between') +
        ';text-align:' +
        (isCentered ? 'center' : 'left') +
        ';gap:14px;flex-wrap:wrap;box-shadow:0 12px 30px -12px rgba(15,23,42,0.32);';
      existing.innerHTML =
        spotlightClockHtml +
        '<div style="min-width:0;"><div style="font-size:10.5px;font-weight:700;letter-spacing:0.09em;opacity:0.78;text-transform:uppercase;">' +
        escapeHtml(dateLabel) +
        '</div><div style="font-size:' +
        (banner.height === 'compact' ? '18px' : '21px') +
        ';font-weight:800;letter-spacing:-0.02em;margin-top:2px;">' +
        escapeHtml(greeting + ', ' + firstName) +
        '</div><div style="font-size:12.5px;opacity:0.88;margin-top:3px;">' +
        escapeHtml(subtitle) +
        '</div></div>' +
        '<div style="' +
        actionsStyle +
        '">' +
        inlineClockHtml +
        linksHtml +
        '</div>';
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

    function createPatchManager() {
      var styleRecords = [];
      var textRecords = [];

      function findStyleRecord(el) {
        for (var i = 0; i < styleRecords.length; i++) {
          if (styleRecords[i].el === el) return styleRecords[i];
        }
        return null;
      }

      function findTextRecord(el) {
        for (var i = 0; i < textRecords.length; i++) {
          if (textRecords[i].el === el) return textRecords[i];
        }
        return null;
      }

      function setStyle(el, prop, value, priority) {
        if (!el || !el.style) return;
        var prio = priority || '';
        var rec = findStyleRecord(el);
        if (!rec) {
          rec = { el: el, props: {} };
          styleRecords.push(rec);
        }
        if (!Object.prototype.hasOwnProperty.call(rec.props, prop)) {
          rec.props[prop] = {
            value: el.style.getPropertyValue(prop),
            priority: el.style.getPropertyPriority(prop),
          };
        }
        if (el.style.getPropertyValue(prop) !== String(value) || el.style.getPropertyPriority(prop) !== prio) {
          el.style.setProperty(prop, String(value), prio);
        }
      }

      function restoreStyle(el, prop) {
        if (!el || !el.style) return;
        var rec = findStyleRecord(el);
        if (!rec || !Object.prototype.hasOwnProperty.call(rec.props, prop)) return;
        var orig = rec.props[prop];
        try {
          if (el.isConnected !== false) {
            if (orig.value) {
              el.style.setProperty(prop, orig.value, orig.priority || '');
            } else {
              el.style.removeProperty(prop);
            }
          }
        } catch (e) {}
        delete rec.props[prop];
        if (Object.keys(rec.props).length === 0) {
          var idx = styleRecords.indexOf(rec);
          if (idx >= 0) styleRecords.splice(idx, 1);
        }
      }

      function setText(el, nextText) {
        if (!el) return;
        var rec = findTextRecord(el);
        if (!rec) {
          rec = { el: el, originalText: el.textContent };
          textRecords.push(rec);
        }
        if (el.textContent !== nextText) {
          el.textContent = nextText;
        }
      }

      function restoreText(el) {
        if (!el) return;
        var rec = findTextRecord(el);
        if (!rec) return;
        try {
          if (el.isConnected !== false && el.textContent !== rec.originalText) {
            el.textContent = rec.originalText;
          }
        } catch (e) {}
        var idx = textRecords.indexOf(rec);
        if (idx >= 0) textRecords.splice(idx, 1);
      }

      function restoreAll() {
        for (var i = styleRecords.length - 1; i >= 0; i--) {
          var rec = styleRecords[i];
          var el = rec.el;
          if (el && el.style && el.isConnected !== false) {
            var props = Object.keys(rec.props);
            for (var p = 0; p < props.length; p++) {
              var prop = props[p];
              var orig = rec.props[prop];
              try {
                if (orig.value) {
                  el.style.setProperty(prop, orig.value, orig.priority || '');
                } else {
                  el.style.removeProperty(prop);
                }
              } catch (e) {}
            }
          }
        }
        styleRecords = [];

        for (var j = textRecords.length - 1; j >= 0; j--) {
          var tRec = textRecords[j];
          try {
            if (tRec.el && tRec.el.isConnected !== false && tRec.el.textContent !== tRec.originalText) {
              tRec.el.textContent = tRec.originalText;
            }
          } catch (e) {}
        }
        textRecords = [];
      }

      function pruneDisconnected() {
        for (var i = styleRecords.length - 1; i >= 0; i--) {
          if (!styleRecords[i].el || styleRecords[i].el.isConnected === false) {
            styleRecords.splice(i, 1);
          }
        }
        for (var j = textRecords.length - 1; j >= 0; j--) {
          if (!textRecords[j].el || textRecords[j].el.isConnected === false) {
            textRecords.splice(j, 1);
          }
        }
      }

      return {
        setStyle: setStyle,
        restoreStyle: restoreStyle,
        setText: setText,
        restoreText: restoreText,
        restoreAll: restoreAll,
        pruneDisconnected: pruneDisconnected,
      };
    }

    function applyMenuPatches(theme, patchManager) {
      patchManager.pruneDisconnected();
      var navLists = queryAllUnique('sidebarNavList');
      if (!navLists.length) return;
      var isTopbar = theme.layout.navMode === 'topbar';
      var links = [];
      for (var i = 0; i < navLists.length; i++) {
        var navEl = navLists[i];
        if (!isTopbar) {
          patchManager.setStyle(navEl, 'display', 'flex');
          patchManager.setStyle(navEl, 'flex-direction', 'column');
        } else {
          patchManager.restoreStyle(navEl, 'display');
          patchManager.restoreStyle(navEl, 'flex-direction');
        }
        var found = navEl.querySelectorAll('a');
        for (var j = 0; j < found.length; j++) {
          if (links.indexOf(found[j]) === -1) links.push(found[j]);
        }
      }
      if (!links.length) return;

      var matchedChildren = [];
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
        if (!item.visible) {
          patchManager.setStyle(match, 'display', 'none');
        } else {
          patchManager.restoreStyle(match, 'display');
        }
        patchManager.setStyle(match, 'order', String(item.order));
        if (matchedChildren.indexOf(match) === -1) matchedChildren.push(match);
        var labelEl = findNavLabelElement(match);
        if (labelEl) {
          if (item.label && item.label !== item.defaultLabel) {
            patchManager.setText(labelEl, item.label);
          } else {
            patchManager.restoreText(labelEl);
          }
        }
      });

      for (var n = 0; n < navLists.length; n++) {
        var kids = navLists[n].children;
        for (var c = 0; c < kids.length; c++) {
          var child = kids[c];
          if (matchedChildren.indexOf(child) !== -1) continue;
          if (!isTopbar) {
            if (child.id === 'sb_ask-ai') {
              patchManager.setStyle(child, 'order', '-1');
            } else {
              patchManager.setStyle(child, 'order', String(100 + c));
            }
          } else {
            patchManager.restoreStyle(child, 'order');
          }
        }
      }
    }

    var ID_TO_MENU_KEY = {};
    (function () {
      var keys = Object.keys(MENU_ID_MAP);
      for (var i = 0; i < keys.length; i++) {
        var ids = MENU_ID_MAP[keys[i]] || [];
        for (var j = 0; j < ids.length; j++) {
          ID_TO_MENU_KEY[ids[j]] = keys[i];
        }
      }
    })();

    function resolveFlyoutKey(link) {
      if (!link) return null;
      var id = link.id || '';
      if (id && ID_TO_MENU_KEY[id] && FLYOUTS[ID_TO_MENU_KEY[id]]) {
        return ID_TO_MENU_KEY[id];
      }
      var href = (link.getAttribute('href') || '').toLowerCase();
      if (href) {
        var keys = Object.keys(FLYOUTS);
        for (var i = 0; i < keys.length; i++) {
          if (href.indexOf('/' + keys[i]) !== -1) return keys[i];
        }
      }
      return null;
    }

    function createFlyoutManager() {
      var pop = null;
      var hideTimer = null;
      var boundNavs = [];
      var docListenersBound = false;
      var currentNavMode = 'sidebar';

      function cancelHide() {
        if (hideTimer) {
          clearTimeout(hideTimer);
          hideTimer = null;
        }
      }

      function hide() {
        cancelHide();
        if (pop) pop.style.display = 'none';
      }

      function scheduleHide() {
        cancelHide();
        hideTimer = setTimeout(function () {
          hideTimer = null;
          if (pop) pop.style.display = 'none';
        }, 160);
      }

      function onDocKeydown(ev) {
        if (ev && ev.key === 'Escape') {
          hide();
        }
      }

      function onDocClick(ev) {
        if (!pop || pop.style.display === 'none') return;
        var t = ev && ev.target;
        if (t && pop.contains && pop.contains(t)) return;
        hide();
      }

      function ensurePopup() {
        if (pop && pop.isConnected !== false && document.getElementById('adios-hover-flyout') === pop) {
          return pop;
        }
        var stale = document.getElementById('adios-hover-flyout');
        if (stale) stale.remove();

        pop = document.createElement('div');
        pop.id = 'adios-hover-flyout';
        pop.setAttribute('data-custom-injected', 'true');
        pop.style.cssText = 'position:fixed;display:none;min-width:200px;padding:8px;border-radius:12px;background:var(--ag-surface-bg,#fff);border:1px solid var(--ag-surface-border,#e2e8f0);box-shadow:0 16px 36px -12px rgba(15,23,42,0.24);z-index:9999;';
        pop.style.display = 'none';
        pop.addEventListener('click', function (ev) {
          var a = ev.target && ev.target.closest ? ev.target.closest('a') : null;
          if (!a) return;
          var href = a.getAttribute('href');
          if (!href) return;
          ev.preventDefault();
          hide();
          navigateSpa(href);
        });
        pop.addEventListener('mouseenter', cancelHide);
        pop.addEventListener('mouseleave', scheduleHide);
        if (document.body) document.body.appendChild(pop);
        return pop;
      }

      function positionPopup(link, popup) {
        var rect = link.getBoundingClientRect();
        var left = currentNavMode === 'topbar' ? rect.left : rect.right + 6;
        var top = currentNavMode === 'topbar' ? rect.bottom + 6 : rect.top;
        popup.style.left = left + 'px';
        popup.style.top = top + 'px';
        popup.style.display = 'block';
        var popRect = popup.getBoundingClientRect();
        var vw = window.innerWidth || 1280;
        var vh = window.innerHeight || 800;
        var maxLeft = Math.max(8, vw - (popRect.width || 200) - 8);
        var maxTop = Math.max(8, vh - (popRect.height || 160) - 8);
        var clampedLeft = Math.min(Math.max(8, left), maxLeft);
        var clampedTop = Math.min(Math.max(8, top), maxTop);
        popup.style.left = clampedLeft + 'px';
        popup.style.top = clampedTop + 'px';
      }

      function teardown() {
        cancelHide();
        for (var i = 0; i < boundNavs.length; i++) {
          var entry = boundNavs[i];
          try {
            entry.el.removeEventListener('mouseover', entry.onOver);
            entry.el.removeEventListener('mouseleave', entry.onLeave);
            entry.el.removeAttribute('data-ag-flyout-bound');
          } catch (e) {}
        }
        boundNavs = [];
        if (docListenersBound) {
          document.removeEventListener('keydown', onDocKeydown);
          document.removeEventListener('click', onDocClick);
          docListenersBound = false;
        }
        if (pop) {
          try { pop.remove(); } catch (e) {}
          pop = null;
        }
        var leftover = document.getElementById('adios-hover-flyout');
        if (leftover) leftover.remove();
      }

      function sync(theme, ctx) {
        if (!theme || !theme.layout.hoverFlyouts || ctx.scope !== 'location') {
          teardown();
          return;
        }
        currentNavMode = theme.layout.navMode || 'sidebar';

        for (var d = boundNavs.length - 1; d >= 0; d--) {
          if (boundNavs[d].el.isConnected === false) {
            try {
              boundNavs[d].el.removeEventListener('mouseover', boundNavs[d].onOver);
              boundNavs[d].el.removeEventListener('mouseleave', boundNavs[d].onLeave);
            } catch (e) {}
            boundNavs.splice(d, 1);
          }
        }

        ensurePopup();

        if (!docListenersBound) {
          document.addEventListener('keydown', onDocKeydown);
          document.addEventListener('click', onDocClick);
          docListenersBound = true;
        }

        var navLists = queryAllUnique('sidebarNavList');
        for (var i = 0; i < navLists.length; i++) {
          var navList = navLists[i];
          var alreadyBound = false;
          for (var b = 0; b < boundNavs.length; b++) {
            if (boundNavs[b].el === navList) {
              alreadyBound = true;
              break;
            }
          }
          if (alreadyBound) continue;

          var onOver = function (ev) {
            var link = ev.target && ev.target.closest ? ev.target.closest('a') : null;
            if (!link) return;
            var currentCtx = detectContext();
            if (currentCtx.scope !== 'location' || !currentCtx.locationId) {
              hide();
              return;
            }
            var key = resolveFlyoutKey(link);
            if (!key) {
              hide();
              return;
            }
            cancelHide();
            var livePop = ensurePopup();
            livePop.innerHTML = FLYOUTS[key]
              .map(function (sub) {
                return '<a href="/v2/location/' + escapeHtml(currentCtx.locationId) + '/' + escapeHtml(sub.path) + '" style="display:block;padding:7px 10px;border-radius:8px;font-size:12.5px;color:var(--ag-text-primary,#0f172a);text-decoration:none;">' + escapeHtml(sub.label) + '</a>';
              })
              .join('');
            positionPopup(link, livePop);
          };

          var onLeave = function () {
            scheduleHide();
          };

          navList.setAttribute('data-ag-flyout-bound', '1');
          navList.addEventListener('mouseover', onOver);
          navList.addEventListener('mouseleave', onLeave);
          boundNavs.push({ el: navList, onOver: onOver, onLeave: onLeave });
        }
      }

      return {
        sync: sync,
        hide: hide,
        teardown: teardown,
      };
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

    function getCacheScopeKey(ctx) {
      return ctx.scope === 'location' && ctx.locationId ? 'loc:' + ctx.locationId : ctx.scope;
    }

    function pruneStaleHostedCache(slug, activeThemeKeys) {
      if (!slug || slug === '__default__') return;
      try {
        if (typeof localStorage === 'undefined' || !localStorage) return;
        var prefix = 'adios_theme_cache_' + slug + '_';
        var activeSet = {};
        if (Array.isArray(activeThemeKeys)) {
          for (var a = 0; a < activeThemeKeys.length; a++) {
            activeSet[String(activeThemeKeys[a])] = true;
          }
        }
        var toRemove = [];
        if (typeof localStorage.length === 'number' && typeof localStorage.key === 'function') {
          for (var i = 0; i < localStorage.length; i++) {
            var k = localStorage.key(i);
            if (k && k.indexOf(prefix) === 0 && !activeSet[k.slice(prefix.length)]) {
              toRemove.push(k);
            }
          }
        } else {
          var objKeys = Object.keys(localStorage);
          for (var j = 0; j < objKeys.length; j++) {
            var ok = objKeys[j];
            if (ok && ok.indexOf(prefix) === 0 && !activeSet[ok.slice(prefix.length)]) {
              toRemove.push(ok);
            }
          }
        }
        for (var r = 0; r < toRemove.length; r++) {
          localStorage.removeItem(toRemove[r]);
        }
      } catch (e) {}
    }

    function createController() {
      var sources = [];
      var activeKey = '';
      var activeTheme = null;
      var activeCtx = null;
      var activeLocationId = null;
      var patchTimer = null;
      var idleHandle = null;
      var diagnoseTimer = null;
      var storeEventsBound = false;
      var pendingDiagnosePromise = null;
      var lastDebugSig = '';
      var destroyed = false;
      var isPatching = false;
      var patchManager = createPatchManager();
      var flyoutManager = createFlyoutManager();
      var observedSidebar = null;
      var observedHeader = null;
      var fallbackActive = false;
      var cssFetchSeq = 0;

      function getAllThemes() {
        var flat = [];
        for (var i = 0; i < sources.length; i++) {
          var list = sources[i].themes;
          for (var j = 0; j < list.length; j++) {
            flat.push(list[j]);
          }
        }
        return flat;
      }

      function findSourceForTheme(theme) {
        if (!theme) return null;
        for (var i = 0; i < sources.length; i++) {
          if (sources[i].themes.indexOf(theme) !== -1) return sources[i];
        }
        return null;
      }

      function removeInactiveManagedStyles(activeSlug) {
        for (var i = 0; i < sources.length; i++) {
          var src = sources[i];
          if (src.cssMode === 'managed' && src.sourceId && src.sourceId !== '__default__' && src.sourceId !== activeSlug) {
            removeHostedStyle(src.sourceId);
          }
        }
      }

      function pruneAllSourcesCache() {
        for (var i = 0; i < sources.length; i++) {
          var src = sources[i];
          if (src.sourceId && src.sourceId !== '__default__') {
            var activeKeys = [];
            for (var j = 0; j < src.themes.length; j++) {
              activeKeys.push(src.themes[j].key);
            }
            pruneStaleHostedCache(src.sourceId, activeKeys);
          }
        }
      }

      function syncHostedStyles(theme) {
        if (!theme) {
          cssFetchSeq++;
          removeInactiveManagedStyles('');
          return;
        }
        var bucket = findSourceForTheme(theme);
        var activeSlug = bucket && bucket.cssMode === 'managed' ? bucket.sourceId : '';
        removeInactiveManagedStyles(activeSlug);

        if (!bucket || !theme.hostedCss) return;
        var hc = theme.hostedCss;
        ensureHostedFonts(hc.fontUrls);
        if (bucket.cssMode === 'external') return;

        var slug = bucket.sourceId;
        if (!slug || slug === '__default__') return;
        var existing = document.getElementById('adios-hosted-css-' + slug);
        if (existing && existing.getAttribute('data-css-hash') === hc.cssHash) {
          keepHostedStyleLast();
          return;
        }

        var cacheKey = 'adios_theme_cache_' + slug + '_' + theme.key;
        try {
          var raw = localStorage.getItem(cacheKey);
          if (raw) {
            var parsed = JSON.parse(raw);
            if (parsed && parsed.hash === hc.cssHash && typeof parsed.css === 'string') {
              mountHostedStyleText(slug, hc.cssHash, parsed.css);
              return;
            }
          }
        } catch (e) {}

        var cssUrl = (bucket.baseDir || '') + hc.cssFilename;
        if (!cssUrl) return;
        var reqId = ++cssFetchSeq;
        var targetKey = theme.key;

        if (typeof window.fetch === 'function') {
          window.fetch(cssUrl, { credentials: 'omit' })
            .then(function (res) {
              if (!res.ok) throw new Error('HTTP ' + res.status);
              return res.text();
            })
            .then(function (cssText) {
              if (destroyed || reqId !== cssFetchSeq || activeKey !== targetKey) return;
              mountHostedStyleText(slug, hc.cssHash, cssText);
              try {
                localStorage.setItem(cacheKey, JSON.stringify({
                  hash: hc.cssHash,
                  css: cssText,
                  fontUrls: hc.fontUrls || []
                }));
              } catch (e) {}
            })
            .catch(function () {
              if (destroyed || reqId !== cssFetchSeq || activeKey !== targetKey) return;
              mountHostedLinkFallback(slug, hc.cssHash, cssUrl);
            });
        } else {
          mountHostedLinkFallback(slug, hc.cssHash, cssUrl);
        }
      }

      function bindStoreEvents() {
        if (storeEventsBound || destroyed) return;
        var utils = getAppUtils();
        if (utils && utils.StoreEvents && typeof utils.StoreEvents.register === 'function') {
          try {
            utils.StoreEvents.register(['locations', 'sidebarv2'], onRouteEvent);
            storeEventsBound = true;
          } catch (e) {}
        }
      }

      function cancelScheduledPatch() {
        if (patchTimer) {
          clearTimeout(patchTimer);
          patchTimer = null;
        }
        if (idleHandle !== null && typeof window.cancelIdleCallback === 'function') {
          try { window.cancelIdleCallback(idleHandle); } catch (e) {}
          idleHandle = null;
        }
      }

      var narrowObserver = new MutationObserver(function (mutations) {
        if (destroyed || isPatching) return;
        for (var i = 0; i < mutations.length; i++) {
          if (!isInsideInjectedNode(mutations[i].target)) {
            schedulePatch();
            return;
          }
        }
      });

      var fallbackObserver = new MutationObserver(function () {
        if (destroyed || isPatching) return;
        var prevSidebar = observedSidebar;
        var prevHeader = observedHeader;
        syncObservers();
        if ((observedSidebar && observedSidebar !== prevSidebar) || (observedHeader && observedHeader !== prevHeader)) {
          schedulePatch();
        }
      });

      function syncObservers() {
        if (destroyed) return;
        var nextSidebar = queryFirst('sidebar');
        var nextHeader = queryFirst('topHeader');
        var sidebarChanged = nextSidebar !== observedSidebar || (observedSidebar && observedSidebar.isConnected === false);
        var headerChanged = nextHeader !== observedHeader || (observedHeader && observedHeader.isConnected === false);

        if (sidebarChanged || headerChanged) {
          narrowObserver.disconnect();
          observedSidebar = nextSidebar && nextSidebar.isConnected !== false ? nextSidebar : null;
          observedHeader = nextHeader && nextHeader.isConnected !== false ? nextHeader : null;
          if (observedSidebar) {
            narrowObserver.observe(observedSidebar, { childList: true, subtree: true });
          }
          if (observedHeader) {
            narrowObserver.observe(observedHeader, { childList: true, subtree: true });
          }
        }

        if (observedSidebar && observedHeader) {
          if (fallbackActive) {
            fallbackObserver.disconnect();
            fallbackActive = false;
          }
        } else if (!fallbackActive) {
          var rootEl = document.getElementById('app') || document.body;
          if (rootEl) {
            fallbackObserver.observe(rootEl, { childList: true, subtree: true });
            fallbackActive = true;
          }
        }
      }

      function drainObservers() {
        try {
          if (typeof narrowObserver.takeRecords === 'function') narrowObserver.takeRecords();
          if (typeof fallbackObserver.takeRecords === 'function') fallbackObserver.takeRecords();
        } catch (e) {}
      }

      function applyAttributes() {
        if (destroyed) return;
        bindStoreEvents();

        var routePath = getCurrentRoutePath();
        resolveLocationAsync(routePath, onRouteEvent);
        resolveUserFirstNameAsync(schedulePatch);

        var ctx = detectContext();
        activeCtx = ctx;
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

        var theme = pickActiveTheme(getAllThemes(), ctx);
        activeTheme = theme;
        var cacheScopeKey = 'adios_active_theme_' + getCacheScopeKey(ctx);

        if (!theme) {
          html.removeAttribute('data-ag-theme');
          html.removeAttribute('data-ag-scope');
          html.removeAttribute('data-ag-topbar');
          html.removeAttribute('data-ag-privacy');
          try { localStorage.removeItem(cacheScopeKey); } catch (e) {}
          pruneAllSourcesCache();
          flyoutManager.teardown();
          cleanupInjected();
          patchManager.restoreAll();
          drainObservers();
          activeKey = '';
          syncHostedStyles(null);
          syncObservers();
          return;
        }

        if (activeKey !== theme.key) {
          flyoutManager.teardown();
          cleanupInjected();
          patchManager.restoreAll();
          drainObservers();
          activeKey = theme.key;
        }

        html.setAttribute('data-ag-theme', theme.key);
        html.setAttribute('data-ag-scope', ctx.scope);
        html.setAttribute('data-ag-topbar', theme.layout.navMode === 'topbar' ? 'true' : 'false');
        try { localStorage.setItem(cacheScopeKey, theme.key); } catch (e) {}

        syncHostedStyles(theme);
        syncObservers();
      }

      function patchDom() {
        if (destroyed) return;
        isPatching = true;
        try {
          keepHostedStyleLast();
          if (!activeTheme || !activeCtx) return;
          mountPrivacyEye(activeTheme);
          mountWelcomeBanner(activeTheme, activeCtx);
          applyMenuPatches(activeTheme, patchManager);
          flyoutManager.sync(activeTheme, activeCtx);

          if (window.location.search.indexOf('adios_debug=1') !== -1) {
            var debugSig = activeCtx.path + '|' + activeKey;
            if (debugSig !== lastDebugSig) {
              lastDebugSig = debugSig;
              controller.diagnose();
            }
          }
        } finally {
          drainObservers();
          isPatching = false;
        }
      }

      function evaluate() {
        if (destroyed) return;
        cancelScheduledPatch();
        applyAttributes();
        patchDom();
      }

      function schedulePatch() {
        if (destroyed) return;
        cancelScheduledPatch();
        patchTimer = setTimeout(function () {
          patchTimer = null;
          if (destroyed) return;
          if (typeof window.requestIdleCallback === 'function') {
            idleHandle = window.requestIdleCallback(function () {
              idleHandle = null;
              patchDom();
            }, { timeout: 200 });
          } else {
            patchDom();
          }
        }, 120);
      }

      function onRouteEvent() {
        if (destroyed) return;
        applyAttributes();
        schedulePatch();
      }

      var controller = {
        register: function (list, opts) {
          if (destroyed) return;
          var incoming = Array.isArray(list) ? list.slice() : [];
          var cssMode = opts && opts.cssMode === 'external' ? 'external' : 'managed';
          var baseDir = opts && typeof opts.baseDir === 'string' ? opts.baseDir : '';
          if (opts && opts.replace === true) {
            var nextSourceId = opts.sourceId || '__default__';
            for (var p = 0; p < sources.length; p++) {
              var prevSrc = sources[p];
              if (prevSrc.sourceId && prevSrc.sourceId !== '__default__' && prevSrc.sourceId !== nextSourceId) {
                pruneStaleHostedCache(prevSrc.sourceId, []);
                removeHostedStyle(prevSrc.sourceId);
              }
            }
            sources = [{ sourceId: nextSourceId, cssMode: cssMode, baseDir: baseDir, themes: incoming }];
          } else if (opts && opts.sourceId) {
            var replaced = false;
            for (var i = 0; i < sources.length; i++) {
              if (sources[i].sourceId === opts.sourceId) {
                sources[i] = { sourceId: opts.sourceId, cssMode: cssMode, baseDir: baseDir, themes: incoming };
                replaced = true;
                break;
              }
            }
            if (!replaced) {
              sources.push({ sourceId: opts.sourceId, cssMode: cssMode, baseDir: baseDir, themes: incoming });
            }
          } else {
            var bucket = null;
            for (var b = 0; b < sources.length; b++) {
              if (sources[b].sourceId === '__default__') {
                bucket = sources[b];
                break;
              }
            }
            if (!bucket) {
              bucket = { sourceId: '__default__', cssMode: 'external', baseDir: '', themes: [] };
              sources.push(bucket);
            }
            incoming.forEach(function (item) {
              var idx = bucket.themes.findIndex(function (t) { return t.key === item.key; });
              if (idx >= 0) bucket.themes[idx] = item;
              else bucket.themes.push(item);
            });
          }
          pruneAllSourcesCache();
          evaluate();
        },
        evaluate: evaluate,
        diagnose: function () {
          function hasSidebarLinks() {
            return queryAllUnique('navItem').length > 0;
          }
          function runDiagnoseSnapshot(waitedMs, timedOut) {
            var ctx = detectContext();
            var utils = getAppUtils();
            var appUtilsInfo = {
              present: Boolean(utils),
              routeHelper: Boolean(utils && utils.RouteHelper),
              utilities: Boolean(utils && utils.Utilities),
              storage: Boolean(utils && utils.Storage),
              storeEvents: Boolean(utils && utils.StoreEvents),
            };
            var sidebarEl = queryFirst('sidebar');
            var navTitleEl = queryFirst('navItemText');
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
            console.log('Context:', ctx, 'Active Theme:', activeKey || '(none)', 'Registered:', getAllThemes().length, 'WaitedMs:', waitedMs, 'TimedOut:', timedOut);
            console.log('AppUtils:', appUtilsInfo, 'Computed:', computed);
            console.table(report);
            console.groupEnd();
            return report;
          }
          if (hasSidebarLinks()) {
            return Promise.resolve(runDiagnoseSnapshot(0, false));
          }
          if (pendingDiagnosePromise) {
            return pendingDiagnosePromise;
          }
          var startedAt = Date.now();
          var maxWaitMs = 10000;
          var pollMs = 200;
          pendingDiagnosePromise = new Promise(function (resolve) {
            function poll() {
              diagnoseTimer = null;
              if (destroyed) {
                pendingDiagnosePromise = null;
                resolve([]);
                return;
              }
              var elapsed = Date.now() - startedAt;
              if (hasSidebarLinks()) {
                pendingDiagnosePromise = null;
                resolve(runDiagnoseSnapshot(elapsed, false));
                return;
              }
              if (elapsed >= maxWaitMs) {
                pendingDiagnosePromise = null;
                resolve(runDiagnoseSnapshot(elapsed, true));
                return;
              }
              diagnoseTimer = setTimeout(poll, pollMs);
            }
            diagnoseTimer = setTimeout(poll, pollMs);
          });
          return pendingDiagnosePromise;
        },
        destroy: function () {
          if (destroyed) return;
          destroyed = true;
          cancelScheduledPatch();
          if (diagnoseTimer) {
            clearTimeout(diagnoseTimer);
            diagnoseTimer = null;
          }
          narrowObserver.disconnect();
          fallbackObserver.disconnect();
          fallbackActive = false;
          observedSidebar = null;
          observedHeader = null;

          if (history.pushState === wrappedPush) {
            history.pushState = origPush;
          }
          if (history.replaceState === wrappedReplace) {
            history.replaceState = origReplace;
          }
          window.removeEventListener('popstate', onRouteEvent);
          window.removeEventListener('routeLoaded', onRouteEvent);
          window.removeEventListener('routeChangeEvent', onRouteEvent);
          document.removeEventListener('routeChangeEvent', onRouteEvent);
          document.removeEventListener('DOMContentLoaded', onDomReady);

          flyoutManager.teardown();
          cleanupInjected();
          patchManager.restoreAll();
          cssFetchSeq++;
          removeInactiveManagedStyles('');

          var html = document.documentElement;
          if (html) {
            html.removeAttribute('data-ag-theme');
            html.removeAttribute('data-ag-scope');
            html.removeAttribute('data-ag-topbar');
            html.removeAttribute('data-ag-privacy');
            html.removeAttribute('data-ghl-location-id');
          }

          sources = [];
          activeKey = '';
          activeTheme = null;
          activeCtx = null;
          activeLocationId = null;

          if (window.__ADIOS_THEME_CONTROLLER__ === controller) {
            delete window.__ADIOS_THEME_CONTROLLER__;
          }
        },
      };

      var origPush = history.pushState;
      var wrappedPush = function () {
        var r = origPush.apply(this, arguments);
        onRouteEvent();
        return r;
      };
      history.pushState = wrappedPush;

      var origReplace = history.replaceState;
      var wrappedReplace = function () {
        var r = origReplace.apply(this, arguments);
        onRouteEvent();
        return r;
      };
      history.replaceState = wrappedReplace;

      window.addEventListener('popstate', onRouteEvent);
      window.addEventListener('routeLoaded', onRouteEvent);
      window.addEventListener('routeChangeEvent', onRouteEvent);
      document.addEventListener('routeChangeEvent', onRouteEvent);

      function onDomReady() {
        syncObservers();
      }

      if (document.body) {
        syncObservers();
      } else {
        document.addEventListener('DOMContentLoaded', onDomReady);
      }

      return controller;
    }

    if (!window.__ADIOS_THEME_CONTROLLER__) {
      window.__ADIOS_THEME_CONTROLLER__ = createController();
    }
    window.__ADIOS_THEME_CONTROLLER__.register(INCOMING_THEMES${
      sourceIdJson
        ? `, { sourceId: ${sourceIdJson}, cssMode: SCRIPT_CSS_MODE, baseDir: SCRIPT_BASE_DIR }`
        : ''
    });
  } catch (err) {
    if (window.console && console.warn) {
      console.warn('[AD-IOS Theme Builder] Runtime notice:', err);
    }
  }
})();`;

  return options?.compact ? compactJs(script) : script;
}

export function compileBundleJs(
  themes: ThemeConfig[],
  options?: CompileJsOptions
): string {
  return compileBundleJsFromPayloads(
    buildRuntimeThemePayload(themes, options?.hostedCssManifest),
    options
  );
}

export function compileThemeJs(config: ThemeConfig, options?: CompileJsOptions): string {
  return compileBundleJs([config], options);
}
