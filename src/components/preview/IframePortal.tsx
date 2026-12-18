import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildRuntimeThemePayload,
  compileThemeCss,
  compileThemeJs,
  computeThemeTokens,
  extractLocationId,
  FONT_OPTIONS,
  getSelectorList,
  GHL_SELECTORS,
  type GhlPartKey,
  type RuntimeThemePayload,
  type ThemeConfig,
} from '../../engine';
import type { PreviewRoute } from '../../state/themeStore';
import {
  FIXTURE_HTML,
  FIXTURE_ROUTES,
  getPlaceholderImgSrc,
  injectCapturedOpportunityCard,
  injectCapturedOutboundBubble,
  injectPlaceholderImages,
  mapSidebarLinkIdToRoute,
} from './fixtures';
import ghlBaselineCss from './ghlBaseline.css?raw';

export interface InspectedPartInfo {
  part: GhlPartKey;
  label: string;
  selector: string;
}

interface IframePortalProps {
  config: ThemeConfig;
  previewRoute: PreviewRoute;
  privacyActive: boolean;
  inspectorMode: boolean;
  onNavigate?: (route: PreviewRoute) => void;
  onInspectPart?: (info: InspectedPartInfo | null) => void;
  onPrivacyChange?: (active: boolean) => void;
}

interface AdiosThemeController {
  register: (
    list: RuntimeThemePayload[],
    options?: { replace?: boolean; sourceId?: string }
  ) => void;
  evaluate: () => void;
  diagnose: () => Promise<unknown>;
  destroy: () => void;
}

interface PreviewIframeWindow extends Window {
  AppUtils?: {
    RouteHelper: {
      getCurrentRoute: () => { path: string; fullPath: string };
      navigate: (target: { path?: string } | string) => Promise<void>;
    };
    Utilities: {
      getCurrentLocation: () => Promise<{ id: string } | null>;
      getCurrentUser: () => Promise<{ firstName: string; name: string }>;
    };
    Storage: {
      getData: (key: string) => Promise<string | null>;
      setData: (key: string, value: string) => Promise<void>;
    };
  };
  __ADIOS_THEME_CONTROLLER__?: AdiosThemeController;
}

function mapPathToFixtureRoute(rawPath: string): PreviewRoute | null {
  const lower = String(rawPath || '').toLowerCase();
  if (lower.includes('/login')) return 'login';
  if (lower.includes('/conversations')) return 'conversations';
  if (lower.includes('/contacts')) return 'contacts';
  if (lower.includes('/opportunities')) return 'opportunities';
  if (lower.includes('/calendars')) return 'calendars';
  if (lower.includes('/dashboard')) return 'dashboard';
  return null;
}

function getPreviewLocationId(config: ThemeConfig): string {
  if (config.targeting.mode === 'single') {
    return extractLocationId(config.targeting.locationId) || 'LOC_PREVIEW';
  }
  return 'LOC_PREVIEW';
}

function buildPreviewRuntimeConfig(config: ThemeConfig): ThemeConfig {
  if (config.targeting.mode === 'agency') {
    return {
      ...config,
      targeting: {
        ...config.targeting,
        allowedHost: undefined,
        restrictToDomain: false,
      },
    };
  }
  return {
    ...config,
    targeting: {
      ...config.targeting,
      mode: 'all',
      allowedHost: undefined,
      restrictToDomain: false,
    },
  };
}

const INSPECT_ORDER: readonly GhlPartKey[] = [
  'navItemActive',
  'navItemText',
  'navIcon',
  'navItem',
  'sidebarControls',
  'primaryButton',
  'cardSurface',
  'opportunityStageHeader',
  'opportunitiesBoard',
  'headerActions',
  'topHeader',
  'sidebarNavList',
  'sidebar',
  'dashboardMain',
  'loginFooter',
  'loginCard',
  'loginRoot',
];

export function IframePortal({
  config,
  previewRoute,
  privacyActive,
  inspectorMode,
  onNavigate,
  onInspectPart,
  onPrivacyChange,
}: IframePortalProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [docReady, setDocReady] = useState(false);

  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const onInspectPartRef = useRef(onInspectPart);
  onInspectPartRef.current = onInspectPart;
  const onPrivacyChangeRef = useRef(onPrivacyChange);
  onPrivacyChangeRef.current = onPrivacyChange;

  const configRef = useRef(config);
  configRef.current = config;
  const routeRef = useRef<PreviewRoute>(previewRoute);
  routeRef.current = previewRoute;
  const locationIdRef = useRef<string>(getPreviewLocationId(config));
  locationIdRef.current = getPreviewLocationId(config);
  const privacyRef = useRef<boolean>(privacyActive);
  privacyRef.current = privacyActive;

  const tokens = useMemo(() => computeThemeTokens(config), [config]);
  const isInactiveAgencyLoginPreview =
    config.targeting.mode === 'agency' &&
    previewRoute === 'login' &&
    !config.targeting.applyToLogin;
  const compiledCss = useMemo(
    () => (isInactiveAgencyLoginPreview ? '' : compileThemeCss(config, tokens)),
    [config, tokens, isInactiveAgencyLoginPreview]
  );
  const activeFont = useMemo(
    () => FONT_OPTIONS.find((f) => f.id === config.fontId) ?? FONT_OPTIONS[0],
    [config.fontId]
  );

  // Initialize the same-origin iframe document & AppUtils shim ONCE (zero reloads on theme mutations)
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const doc = iframe.contentDocument;
    const win = iframe.contentWindow as PreviewIframeWindow | null;
    if (!doc || !win) return;

    if (!doc.getElementById('adios-fixture-mount')) {
      doc.open();
      doc.write(
        '<!doctype html><html><head><meta charset="utf-8" /></head>' +
          '<body><div id="app"><div class="pmd-app--panel-flat">' +
          '<div class="pmd-app__side-dock-main-surface" id="adios-fixture-mount"></div>' +
          '</div></div></body></html>'
      );
      doc.close();
    }

    if (!doc.getElementById('adios-ghl-baseline')) {
      const baseStyle = doc.createElement('style');
      baseStyle.id = 'adios-ghl-baseline';
      baseStyle.textContent = ghlBaselineCss;
      doc.head.appendChild(baseStyle);
    }

    if (!doc.getElementById('adios-font-link')) {
      const fontLink = doc.createElement('link');
      fontLink.id = 'adios-font-link';
      fontLink.rel = 'stylesheet';
      doc.head.appendChild(fontLink);
    }

    if (!doc.getElementById('adios-compiled-theme')) {
      const themeStyle = doc.createElement('style');
      themeStyle.id = 'adios-compiled-theme';
      doc.head.appendChild(themeStyle);
    }

    const storageMap = new Map<string, string>();
    win.AppUtils = {
      RouteHelper: {
        getCurrentRoute: () => {
          if (routeRef.current === 'login') {
            return { path: '/login', fullPath: '/login' };
          }
          const meta =
            FIXTURE_ROUTES.find((r) => r.id === routeRef.current) ?? FIXTURE_ROUTES[0];
          const fullPath = `/v2/location/${locationIdRef.current}${meta.path}`;
          return { path: fullPath, fullPath };
        },
        navigate: (target) => {
          const rawPath = typeof target === 'string' ? target : target?.path ?? '';
          const mapped = mapPathToFixtureRoute(rawPath);
          if (mapped) {
            onNavigateRef.current?.(mapped);
          }
          return Promise.resolve();
        },
      },
      Utilities: {
        getCurrentLocation: () =>
          Promise.resolve(routeRef.current === 'login' ? null : { id: locationIdRef.current }),
        getCurrentUser: () => Promise.resolve({ firstName: 'Alex', name: 'Alex Morgan' }),
      },
      Storage: {
        getData: (key) => {
          if (key === 'adios_privacy_blur') {
            return Promise.resolve(privacyRef.current ? 'on' : 'off');
          }
          return Promise.resolve(storageMap.get(key) ?? null);
        },
        setData: (key, value) => {
          storageMap.set(key, value);
          if (key === 'adios_privacy_blur') {
            const next = value === 'on';
            if (privacyRef.current !== next) {
              privacyRef.current = next;
              onPrivacyChangeRef.current?.(next);
            }
          }
          return Promise.resolve();
        },
      },
    };

    const handleClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const anchor = target?.closest?.('a');
      if (!anchor) return;
      if (anchor.closest('#adios-welcome-banner, #adios-hover-flyout')) {
        return;
      }
      e.preventDefault();
      const mapped = mapSidebarLinkIdToRoute(anchor.id);
      if (mapped) {
        onNavigateRef.current?.(mapped);
      }
    };

    doc.addEventListener('click', handleClick);
    setDocReady(true);

    return () => {
      doc.removeEventListener('click', handleClick);
      try {
        win.__ADIOS_THEME_CONTROLLER__?.destroy();
      } catch {
        // Ignore teardown errors if iframe is already detached
      }
    };
  }, []);

  // Mount verbatim Classic GHL HTML fixture when route changes & run/notify production runtime
  useEffect(() => {
    if (!docReady) return;
    const doc = iframeRef.current?.contentDocument;
    const win = iframeRef.current?.contentWindow as PreviewIframeWindow | null;
    const mountEl = doc?.getElementById('adios-fixture-mount');
    if (!doc || !win || !mountEl) return;

    mountEl.innerHTML = FIXTURE_HTML[previewRoute];
    if (previewRoute === 'conversations') {
      injectCapturedOutboundBubble(mountEl);
    }
    if (previewRoute === 'opportunities') {
      injectCapturedOpportunityCard(mountEl);
    }
    injectPlaceholderImages(mountEl, configRef.current.brand.logoUrl);
    onInspectPartRef.current?.(null);

    if (!win.__ADIOS_THEME_CONTROLLER__) {
      const runtimeScript = doc.createElement('script');
      runtimeScript.id = 'adios-compiled-runtime';
      runtimeScript.textContent = compileThemeJs(
        buildPreviewRuntimeConfig(configRef.current)
      );
      doc.head.appendChild(runtimeScript);
    } else {
      win.dispatchEvent(new Event('routeChangeEvent'));
      win.__ADIOS_THEME_CONTROLLER__.evaluate();
    }
  }, [docReady, previewRoute]);

  // Push live theme updates into the running controller without reloading the iframe
  useEffect(() => {
    if (!docReady) return;
    const win = iframeRef.current?.contentWindow as PreviewIframeWindow | null;
    const ctrl = win?.__ADIOS_THEME_CONTROLLER__;
    if (!ctrl) return;

    ctrl.register(
      buildRuntimeThemePayload([buildPreviewRuntimeConfig(config)]),
      { replace: true }
    );
  }, [docReady, config]);

  // Sync brand logo URL onto the mounted fixture without re-mounting HTML
  useEffect(() => {
    if (!docReady) return;
    const doc = iframeRef.current?.contentDocument;
    const mountEl = doc?.getElementById('adios-fixture-mount');
    if (!mountEl) return;

    const trimmed = config.brand.logoUrl.trim();
    mountEl.querySelectorAll('img.agency-logo').forEach((img) => {
      img.setAttribute('src', trimmed || getPlaceholderImgSrc('logo'));
      if (!trimmed) {
        img.setAttribute('data-ag-placeholder', 'logo');
      } else {
        img.removeAttribute('data-ag-placeholder');
      }
    });
  }, [docReady, config.brand.logoUrl]);

  // Sync Google Font link only when font changes
  useEffect(() => {
    if (!docReady) return;
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    const link = doc.getElementById('adios-font-link') as HTMLLinkElement | null;
    if (link && link.href !== activeFont.googleUrl) {
      link.href = activeFont.googleUrl;
    }
  }, [docReady, activeFont.googleUrl]);

  // Sync live compiled production CSS, inspector, and privacy attributes at 60fps
  useEffect(() => {
    if (!docReady) return;
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;

    const styleEl = doc.getElementById('adios-compiled-theme');
    if (styleEl) {
      styleEl.textContent = compiledCss;
    }

    const html = doc.documentElement;
    html.setAttribute('data-ag-privacy', privacyActive ? 'on' : 'off');
    html.setAttribute('data-ag-inspector', inspectorMode ? 'on' : 'off');

    const eyeBtn = doc.getElementById('adios-privacy-eye') as HTMLButtonElement | null;
    if (eyeBtn) {
      const span = eyeBtn.querySelector('span');
      if (span) span.textContent = privacyActive ? 'Privacy: ON' : 'Privacy';
      eyeBtn.style.borderColor = privacyActive
        ? 'var(--ag-primary,#4F46E5)'
        : 'var(--ag-surface-border,#cbd5e1)';
      eyeBtn.style.background = privacyActive
        ? 'var(--ag-primary-soft,rgba(79,70,229,0.12))'
        : 'var(--ag-surface-bg,#fff)';
      eyeBtn.style.color = privacyActive
        ? 'var(--ag-primary,#4F46E5)'
        : 'var(--ag-text-primary,#0f172a)';
    }
  }, [docReady, compiledCss, previewRoute, privacyActive, inspectorMode]);

  // Inspector mode: highlight real GHL_SELECTORS matches on hover
  useEffect(() => {
    if (!docReady) return;
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;

    let lastHighlighted: Element | null = null;
    const clearHighlight = () => {
      if (lastHighlighted) {
        lastHighlighted.removeAttribute('data-ag-inspect-hover');
        lastHighlighted = null;
      }
    };

    if (!inspectorMode) {
      clearHighlight();
      onInspectPartRef.current?.(null);
      return;
    }

    const handleMouseOver = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;

      for (const part of INSPECT_ORDER) {
        const selectors = getSelectorList(part);
        for (const sel of selectors) {
          try {
            const matched = target.closest(sel);
            if (matched) {
              if (matched !== lastHighlighted) {
                clearHighlight();
                matched.setAttribute('data-ag-inspect-hover', 'true');
                lastHighlighted = matched;
              }
              onInspectPartRef.current?.({
                part,
                label: GHL_SELECTORS[part].label,
                selector: sel,
              });
              return;
            }
          } catch {
            // Skip invalid selector defensively
          }
        }
      }

      clearHighlight();
      onInspectPartRef.current?.(null);
    };

    const handleMouseLeave = () => {
      clearHighlight();
      onInspectPartRef.current?.(null);
    };

    doc.addEventListener('mouseover', handleMouseOver);
    doc.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      doc.removeEventListener('mouseover', handleMouseOver);
      doc.removeEventListener('mouseleave', handleMouseLeave);
      clearHighlight();
    };
  }, [docReady, inspectorMode]);

  return (
    <iframe
      ref={iframeRef}
      title="AD-IOS Live GoHighLevel Preview"
      className="w-full h-full border-0 block bg-white"
    />
  );
}
