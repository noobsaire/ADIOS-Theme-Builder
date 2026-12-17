import { useEffect, useMemo, useRef, useState } from 'react';
import {
  compileThemeCss,
  computeThemeTokens,
  FONT_OPTIONS,
  getSelectorList,
  GHL_SELECTORS,
  slugifyThemeId,
  type GhlPartKey,
  type ThemeConfig,
} from '../../engine';
import type { PreviewRoute } from '../../state/themeStore';
import {
  FIXTURE_HTML,
  getPlaceholderImgSrc,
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
];

export function IframePortal({
  config,
  previewRoute,
  privacyActive,
  inspectorMode,
  onNavigate,
  onInspectPart,
}: IframePortalProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [docReady, setDocReady] = useState(false);

  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const onInspectPartRef = useRef(onInspectPart);
  onInspectPartRef.current = onInspectPart;

  const tokens = useMemo(() => computeThemeTokens(config), [config]);
  const compiledCss = useMemo(
    () => compileThemeCss(config, tokens),
    [config, tokens]
  );
  const activeFont = useMemo(
    () => FONT_OPTIONS.find((f) => f.id === config.fontId) ?? FONT_OPTIONS[0],
    [config.fontId]
  );
  const themeKey = useMemo(
    () => slugifyThemeId(config.id || config.name, 'adios-theme'),
    [config.id, config.name]
  );

  // Initialize the same-origin iframe document ONCE (zero reloads on theme mutations)
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const doc = iframe.contentDocument;
    if (!doc) return;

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

    const handleClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const anchor = target?.closest?.('a');
      if (!anchor) return;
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
    };
  }, []);

  // Mount verbatim Classic GHL HTML fixture when route changes & inject placeholder <img> srcs
  useEffect(() => {
    if (!docReady) return;
    const doc = iframeRef.current?.contentDocument;
    const mountEl = doc?.getElementById('adios-fixture-mount');
    if (!mountEl) return;

    mountEl.innerHTML = FIXTURE_HTML[previewRoute];
    injectPlaceholderImages(mountEl, config.brand.logoUrl);
    onInspectPartRef.current?.(null);
  }, [docReady, previewRoute]);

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

  // Sync live compiled production CSS and root data-ag-* attributes at 60fps
  useEffect(() => {
    if (!docReady) return;
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;

    const styleEl = doc.getElementById('adios-compiled-theme');
    if (styleEl) {
      styleEl.textContent = compiledCss;
    }

    const html = doc.documentElement;
    html.setAttribute('data-ag-theme', themeKey);
    html.setAttribute('data-ag-scope', 'location');
    html.setAttribute('data-ag-topbar', config.layout.navMode === 'topbar' ? 'true' : 'false');
    html.setAttribute('data-ag-privacy', privacyActive ? 'on' : 'off');
    html.setAttribute('data-ag-inspector', inspectorMode ? 'on' : 'off');
  }, [
    docReady,
    compiledCss,
    themeKey,
    previewRoute,
    config.layout.navMode,
    privacyActive,
    inspectorMode,
  ]);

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
