import { useMemo, useState } from 'react';
import {
  Activity,
  Calendar,
  Crosshair,
  Eye,
  EyeOff,
  Info,
  Kanban,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Monitor,
  Smartphone,
  Tablet,
  Users,
} from 'lucide-react';
import {
  AGENCY_BRAND,
  agencyConfigToThemeConfig,
  normalizeAgencyDomain,
} from '../../engine';
import {
  useThemeStore,
  type SectionId,
  type PreviewRoute,
  type ViewportMode,
} from '../../state/themeStore';
import { FIXTURE_ROUTES } from './fixtures';
import { IframePortal, type InspectedPartInfo } from './IframePortal';
import { SelectorHealthPanel } from './SelectorHealthPanel';

const ROUTE_ICONS: Record<PreviewRoute, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  conversations: MessageSquare,
  contacts: Users,
  opportunities: Kanban,
  calendars: Calendar,
  login: Lock,
};

const SUBACCOUNT_ROUTES = FIXTURE_ROUTES.filter((r) => r.id !== 'login');
const LOGIN_ROUTE_META =
  FIXTURE_ROUTES.find((r) => r.id === 'login') ?? FIXTURE_ROUTES[0];

const SECTION_LABELS: Record<SectionId, string> = {
  template: 'Template',
  brand: 'Brand Identity',
  colors: 'Colors & Gradient Studio',
  elementStyles: 'Element Styling',
  layout: 'Layout & Effects',
  menuStyle: 'Navigation Menu Style',
  menuEditor: 'Menu Editor',
  welcome: 'Welcome Banner',
  login: 'Login Page',
  opportunities: 'Opportunities Board',
  buttonsPrivacy: 'Buttons & Privacy Tools',
  targeting: 'Targeting',
  customCss: 'Custom CSS Override',
};

export function PreviewWorkspace() {
  const workspaceMode = useThemeStore((s) => s.workspaceMode);
  const config = useThemeStore((s) => s.config);
  const agencyConfig = useThemeStore((s) => s.agencyConfig);
  const previewRoute = useThemeStore((s) => s.previewRoute);
  const viewport = useThemeStore((s) => s.viewport);
  const inspectorMode = useThemeStore((s) => s.inspectorMode);
  const privacyActive = useThemeStore((s) => s.privacyActive);
  const setPreviewRoute = useThemeStore((s) => s.setPreviewRoute);
  const setViewport = useThemeStore((s) => s.setViewport);
  const focusSection = useThemeStore((s) => s.focusSection);
  const toggleInspector = useThemeStore((s) => s.toggleInspector);
  const togglePrivacy = useThemeStore((s) => s.togglePrivacy);

  const [inspectedPart, setInspectedPart] = useState<InspectedPartInfo | null>(null);
  const [selectorHealthOpen, setSelectorHealthOpen] = useState(false);

  const isAgencyMode = workspaceMode === 'agency';
  const effectiveRoute: PreviewRoute = isAgencyMode
    ? 'login'
    : previewRoute === 'login'
      ? 'dashboard'
      : previewRoute;

  const activeRouteMeta = isAgencyMode
    ? LOGIN_ROUTE_META
    : SUBACCOUNT_ROUTES.find((r) => r.id === effectiveRoute) ?? SUBACCOUNT_ROUTES[0];

  const agencyDomain = normalizeAgencyDomain(
    agencyConfig.brand.domain,
    AGENCY_BRAND.defaultDomain
  );
  const displayHost = agencyDomain;
  const displayPath = isAgencyMode
    ? '/login'
    : `/v2/location/LOC_PLACEHOLDER${activeRouteMeta.path}`;

  const activeConfig = useMemo(
    () => (isAgencyMode ? agencyConfigToThemeConfig(agencyConfig) : config),
    [isAgencyMode, agencyConfig, config]
  );

  const isAgencyLoginEnabled = Boolean(
    agencyConfig.applyToLogin && agencyConfig.login.enabled
  );

  const frameWidthClass =
    viewport === 'mobile'
      ? 'w-[390px] max-w-full'
      : viewport === 'tablet'
        ? 'w-[768px] max-w-full'
        : 'w-full max-w-[1160px]';

  return (
    <main className="relative flex-1 min-w-0 flex flex-col bg-[#E8EFF7] h-[64svh] min-h-[420px] lg:h-full lg:min-h-0 overflow-hidden">
      {/* Floating Preview Toolbar */}
      <div
        data-tour-section="preview-toolbar"
        className="relative z-40 flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 bg-white/85 backdrop-blur-md border-b border-slate-200/80"
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* Fixture Route Switcher */}
          {isAgencyMode ? (
            <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200/70">
              <button
                type="button"
                aria-current="page"
                onClick={() => setPreviewRoute('login')}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium bg-white text-blue-600 shadow-xs ring-1 ring-slate-200/80 cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Login Page (/login)
              </button>
            </div>
          ) : (
            <div className="inline-flex flex-wrap items-center rounded-xl bg-slate-100 p-1 border border-slate-200/70">
              {SUBACCOUNT_ROUTES.map(({ id, label }) => {
                const Icon = ROUTE_ICONS[id];
                const active = effectiveRoute === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPreviewRoute(id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-blue-600 shadow-xs ring-1 ring-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectorHealthOpen((open) => !open)}
            aria-expanded={selectorHealthOpen}
            aria-controls="selector-health-panel"
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium border transition-all cursor-pointer ${
              selectorHealthOpen
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Selector Health</span>
          </button>

          {/* Privacy Blur Preview Toggle (Sub-Account routes only) */}
          {!isAgencyMode && config.buttonsPrivacy.privacyEyeEnabled && (
            <button
              type="button"
              onClick={togglePrivacy}
              aria-pressed={privacyActive}
              title="Toggle Privacy PII Blur (data-ag-privacy)"
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium border transition-all cursor-pointer ${
                privacyActive
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              {privacyActive ? (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Privacy</span>
            </button>
          )}

          {/* Section Inspector */}
          <button
            type="button"
            data-tour-section="inspector"
            onClick={toggleInspector}
            aria-pressed={inspectorMode}
            title="Click a preview element to open its setting; hover to inspect the matching selector"
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium border transition-all cursor-pointer ${
              inspectorMode
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Inspector</span>
          </button>

          {/* Viewport Switcher */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200/70">
            {(
              [
                { id: 'desktop', label: 'Desktop view', icon: Monitor },
                { id: 'tablet', label: 'Tablet view', icon: Tablet },
                { id: 'mobile', label: 'Mobile view', icon: Smartphone },
              ] as { id: ViewportMode; label: string; icon: typeof Monitor }[]
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-label={label}
                title={label}
                onClick={() => setViewport(id)}
                className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                  viewport === id
                    ? 'bg-white text-blue-600 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
        <div
          id="selector-health-panel"
          hidden={!selectorHealthOpen}
          className="absolute left-0 right-0 top-full z-30 max-h-[calc(100vh-80px)] overflow-y-auto shadow-xl"
        >
          <SelectorHealthPanel />
        </div>
      </div>

      {/* Mode-Aware Preview Notices for Agency & Login Studio */}
      {isAgencyMode && (!isAgencyLoginEnabled || agencyConfig.applyToAgency) && (
        <div className="px-4 pt-3 flex flex-col gap-2 max-w-[1160px] w-full mx-auto">
          {!isAgencyLoginEnabled && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-[12px] text-slate-700 shadow-2xs"
            >
              <Info className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
              <span>
                Global Custom Login Page is <strong>OFF</strong> — previewing native GoHighLevel
                login.
              </span>
            </div>
          )}
          {agencyConfig.applyToAgency && (
            <div
              role="note"
              className="flex items-start gap-2 rounded-xl border border-amber-200/90 bg-amber-50/95 px-3.5 py-2 text-[12px] text-amber-900 shadow-2xs"
            >
              <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Live preview shows <code className="font-mono">/login</code> (
                <code className="font-mono">{agencyDomain}/login</code>). Agency Dashboard (
                <code className="font-mono">/agency</code>) does not have a captured HTML fixture
                yet — verify <code className="font-mono">/agency</code> directly on your white-label
                domain after deploying.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Browser Frame Canvas */}
      <div className="flex-1 flex items-center justify-center p-4 lg:p-6 overflow-hidden">
        <div
          className={`${frameWidthClass} h-[620px] lg:h-full max-h-[820px] flex flex-col rounded-2xl bg-white border border-slate-300/80 shadow-[0_22px_55px_-20px_rgba(15,23,42,0.28)] overflow-hidden transition-[width] duration-300 ease-out`}
        >
          {/* Browser Chrome */}
          <div className="h-9 shrink-0 bg-slate-100/95 border-b border-slate-200/90 px-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            </div>

            <div className="flex items-center gap-1.5 rounded-lg bg-white border border-slate-200/80 px-3 py-1 text-[11px] font-medium text-slate-600 max-w-[460px] truncate shadow-2xs">
              <Lock className="h-3 w-3 text-emerald-600 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {displayHost}
                <span className="text-slate-400">{displayPath}</span>
              </span>
            </div>

            <div
              title="Preview rendered from a captured Classic GoHighLevel fixture"
              className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 hidden sm:block"
            >
              Classic fixture · {viewport}
            </div>
          </div>

          {/* Zero-Flicker Fixture-Based Isolated Iframe */}
          <div className="relative flex-1 min-h-0 bg-white">
            <IframePortal
              config={activeConfig}
              previewRoute={effectiveRoute}
              privacyActive={privacyActive}
              inspectorMode={inspectorMode}
              onNavigate={setPreviewRoute}
              onInspectPart={setInspectedPart}
              onSelectPart={(info) => {
                setInspectedPart(info);
                focusSection(info.section);
                requestAnimationFrame(() => {
                  document
                    .querySelector(`[data-tour-section="${info.section}"]`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                });
              }}
              onPrivacyChange={(next) => {
                if (next !== privacyActive) togglePrivacy();
              }}
            />

            {inspectorMode && inspectedPart && (
              <div className="pointer-events-none absolute bottom-3 right-3.5 z-20 flex items-center gap-2 rounded-full bg-slate-900/95 px-3 py-1.5 text-[11px] font-semibold text-slate-50 shadow-lg">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
                <span>{inspectedPart.label} · open {SECTION_LABELS[inspectedPart.section]}</span>
                <span className="font-mono text-[10px] text-slate-300">
                  {inspectedPart.selector}
                </span>
              </div>
            )}
            {inspectorMode && !inspectedPart && (
              <div
                role="status"
                className="pointer-events-none absolute bottom-3 right-3.5 z-20 rounded-full bg-slate-900/95 px-3 py-1.5 text-[11px] font-semibold text-slate-50 shadow-lg"
              >
                Click an element to open its setting
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
