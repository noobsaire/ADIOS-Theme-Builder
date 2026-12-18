import { useState } from 'react';
import {
  Activity,
  Calendar,
  Crosshair,
  Eye,
  EyeOff,
  Kanban,
  LayoutDashboard,
  Lock,
  MessageSquare,
  Monitor,
  Smartphone,
  Tablet,
  Users,
} from 'lucide-react';
import { slugifyThemeId } from '../../engine';
import {
  useThemeStore,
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

export function PreviewWorkspace() {
  const config = useThemeStore((s) => s.config);
  const previewRoute = useThemeStore((s) => s.previewRoute);
  const viewport = useThemeStore((s) => s.viewport);
  const inspectorMode = useThemeStore((s) => s.inspectorMode);
  const privacyActive = useThemeStore((s) => s.privacyActive);
  const setPreviewRoute = useThemeStore((s) => s.setPreviewRoute);
  const setViewport = useThemeStore((s) => s.setViewport);
  const toggleInspector = useThemeStore((s) => s.toggleInspector);
  const togglePrivacy = useThemeStore((s) => s.togglePrivacy);

  const [inspectedPart, setInspectedPart] = useState<InspectedPartInfo | null>(null);
  const [selectorHealthOpen, setSelectorHealthOpen] = useState(false);

  const activeRouteMeta =
    FIXTURE_ROUTES.find((r) => r.id === previewRoute) ?? FIXTURE_ROUTES[0];

  const displayHost =
    config.brand.domain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '') ||
    `${slugifyThemeId(config.brand.name, 'your-agency')}.app`;

  const locationSegment =
    config.targeting.mode === 'single' && config.targeting.locationId
      ? config.targeting.locationId
      : 'LOC_PLACEHOLDER';
  const displayPath =
    previewRoute === 'login'
      ? '/login'
      : `/v2/location/${locationSegment}${activeRouteMeta.path}`;

  const frameWidthClass =
    viewport === 'mobile'
      ? 'w-[390px] max-w-full'
      : viewport === 'tablet'
        ? 'w-[768px] max-w-full'
        : 'w-full max-w-[1160px]';

  return (
    <main className="relative flex-1 min-w-0 flex flex-col bg-[#E8EFF7] lg:h-[calc(100vh-56px)] overflow-hidden">
      {/* Floating Preview Toolbar */}
      <div
        data-tour-section="preview-toolbar"
        className="relative z-40 flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 bg-white/85 backdrop-blur-md border-b border-slate-200/80"
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* Fixture Route Switcher */}
          <div className="inline-flex flex-wrap items-center rounded-xl bg-slate-100 p-1 border border-slate-200/70">
            {FIXTURE_ROUTES.map(({ id, label }) => {
              const Icon = ROUTE_ICONS[id];
              const active = previewRoute === id;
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
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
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
            <Activity className="h-3.5 w-3.5" />
            <span>Selector Health</span>
          </button>

          {/* Privacy Blur Preview Toggle */}
          {config.buttonsPrivacy.privacyEyeEnabled && (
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
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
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
            title="Highlight targeted GHL CSS selector groups on hover"
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium border transition-all cursor-pointer ${
              inspectorMode
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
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
                <Icon className="h-3.5 w-3.5" />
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

            <div className="flex items-center gap-1.5 rounded-lg bg-white border border-slate-200/80 px-3 py-1 text-[11px] font-medium text-slate-600 max-w-[420px] truncate shadow-2xs">
              <Lock className="h-3 w-3 text-emerald-600 shrink-0" />
              <span className="truncate">
                {displayHost}
                <span className="text-slate-400">{displayPath}</span>
              </span>
            </div>

            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 hidden sm:block">
              {viewport}
            </div>
          </div>

          {/* Zero-Flicker Fixture-Based Isolated Iframe */}
          <div className="relative flex-1 min-h-0 bg-white">
            <IframePortal
              config={config}
              previewRoute={previewRoute}
              privacyActive={privacyActive}
              inspectorMode={inspectorMode}
              onNavigate={setPreviewRoute}
              onInspectPart={setInspectedPart}
              onPrivacyChange={(next) => {
                if (next !== privacyActive) togglePrivacy();
              }}
            />

            {inspectorMode && inspectedPart && (
              <div className="pointer-events-none absolute bottom-3 right-3.5 z-20 flex items-center gap-2 rounded-full bg-slate-900/95 px-3 py-1.5 text-[11px] font-semibold text-slate-50 shadow-lg">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-400" />
                <span>{inspectedPart.label}</span>
                <span className="font-mono text-[10px] text-slate-300">
                  {inspectedPart.selector}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
