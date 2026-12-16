import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  compileThemeCss,
  computeThemeTokens,
  FONT_OPTIONS,
  slugifyThemeId,
  type ThemeConfig,
} from '../../engine';
import type { GhlLayoutMode, PreviewRoute } from '../../state/themeStore';
import simulatorBaseCss from './simulatorBase.css?raw';

interface IframePortalProps {
  config: ThemeConfig;
  ghlLayout: GhlLayoutMode;
  previewRoute: PreviewRoute;
  privacyActive: boolean;
  inspectorMode: boolean;
  children: ReactNode;
}

export function IframePortal({
  config,
  ghlLayout,
  previewRoute,
  privacyActive,
  inspectorMode,
  children,
}: IframePortalProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [mountNode, setMountNode] = useState<HTMLElement | null>(null);

  const tokens = useMemo(() => computeThemeTokens(config), [config]);
  const compiledCss = useMemo(
    () => compileThemeCss(config, tokens, { mode: 'preview' }),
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

    const initDoc = () => {
      const doc = iframe.contentDocument;
      if (!doc) return;

      if (!doc.getElementById('preview-root')) {
        doc.open();
        doc.write(
          '<!doctype html><html><head><meta charset="utf-8" /></head><body><div id="preview-root"></div></body></html>'
        );
        doc.close();
      }

      if (!doc.getElementById('adios-base-sim')) {
        const baseStyle = doc.createElement('style');
        baseStyle.id = 'adios-base-sim';
        baseStyle.textContent = simulatorBaseCss;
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

      setMountNode(doc.getElementById('preview-root'));
    };

    initDoc();
  }, []);

  // Sync Google Font link only when font changes
  useEffect(() => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    const link = doc.getElementById('adios-font-link') as HTMLLinkElement | null;
    if (link && link.href !== activeFont.googleUrl) {
      link.href = activeFont.googleUrl;
    }
  }, [activeFont.googleUrl, mountNode]);

  // Sync live compiled CSS and root data-ag-* attributes at 60fps
  useEffect(() => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;

    const styleEl = doc.getElementById('adios-compiled-theme');
    if (styleEl) {
      styleEl.textContent = compiledCss;
    }

    const html = doc.documentElement;
    const scope =
      previewRoute === 'login' ? 'login' : previewRoute === 'agency' ? 'agency' : 'location';

    html.setAttribute('data-ag-theme', themeKey);
    html.setAttribute('data-ag-scope', scope);
    html.setAttribute('data-ag-layout', ghlLayout);
    html.setAttribute('data-ag-topbar', config.layout.navMode === 'topbar' ? 'true' : 'false');
    html.setAttribute('data-ag-privacy', privacyActive ? 'on' : 'off');
    html.setAttribute('data-ag-inspector', inspectorMode ? 'on' : 'off');
  }, [compiledCss, themeKey, ghlLayout, previewRoute, config.layout.navMode, privacyActive, inspectorMode, mountNode]);

  return (
    <iframe
      ref={iframeRef}
      title="AD-IOS Live GoHighLevel Preview"
      className="w-full h-full border-0 block bg-white"
    >
      {mountNode ? createPortal(children, mountNode) : null}
    </iframe>
  );
}
