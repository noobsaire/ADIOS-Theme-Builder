import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Download,
  FileJson,
  Rocket,
  Terminal,
} from 'lucide-react';
import {
  compileTheme,
  extractLocationId,
  normalizeLocationIds,
  type ThemeConfig,
} from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { ModalDialog } from '../ui/ModalDialog';
import { SegmentedControl } from '../ui/SegmentedControl';

type ExportTab = 'css' | 'js' | 'guide';

export interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  onOpenDeploy?: () => void;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExportModal({ open, onClose, onOpenDeploy }: ExportModalProps) {
  const config = useThemeStore((s) => s.config);
  const savedThemes = useThemeStore((s) => s.savedThemes);
  const assignments = useThemeStore((s) => s.assignments);
  const showToast = useThemeStore((s) => s.showToast);

  const [activeTab, setActiveTab] = useState<ExportTab>('css');
  const [compact, setCompact] = useState(true);
  const [testLocationInput, setTestLocationInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const assignedLocationIds = useMemo(() => {
    const fromAssignments = assignments
      .filter((a) => a.themeId === config.id)
      .map((a) => a.locationId);
    const fromSaved =
      savedThemes.find((t) => t.id === config.id)?.assignedLocationIds ?? [];
    return normalizeLocationIds([...fromAssignments, ...fromSaved]);
  }, [assignments, savedThemes, config.id]);

  const parsedTestLocationId = useMemo(
    () => extractLocationId(testLocationInput),
    [testLocationInput]
  );

  const effectiveLocationIds = useMemo(() => {
    if (assignedLocationIds.length > 0) return assignedLocationIds;
    return parsedTestLocationId ? [parsedTestLocationId] : [];
  }, [assignedLocationIds, parsedTestLocationId]);

  const locationScopedConfig = useMemo<ThemeConfig>(
    () => ({
      ...config,
      targeting: {
        mode: 'locations',
        locationId: '',
        locationIds: effectiveLocationIds,
        subAccountLabel: config.targeting.subAccountLabel,
        applyToAgency: false,
        applyToLogin: false,
        restrictToDomain: false,
      },
    }),
    [config, effectiveLocationIds]
  );

  const compiled = useMemo(
    () => compileTheme(locationScopedConfig, { compact }),
    [locationScopedConfig, compact]
  );

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(`Copied ${label} to clipboard`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      showToast('Clipboard blocked — use Download or select text manually');
    }
  };

  const formatKb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Export Raw Theme Code"
      subtitle="Inspect or download raw Custom CSS, location-scoped Custom JS, and Theme JSON."
      headerRight={
        <button
          type="button"
          onClick={() =>
            downloadFile(
              `${config.id || 'ad-ios-theme'}.json`,
              JSON.stringify(config, null, 2),
              'application/json'
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <FileJson className="h-3.5 w-3.5 text-blue-600" />
          Theme JSON
        </button>
      }
    >
      <div className="space-y-4">
        {/* Callout linking to Hosted Deploy */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5">
          <div className="min-w-0 text-[12px] text-emerald-950">
            <strong>Recommended:</strong> Use{' '}
            <span className="font-semibold">Generate JS (Hosted Deploy)</span> for the single-script VPS workflow with Postgres location assignments and automatic Default GHL resets.
          </div>
          {onOpenDeploy && (
            <button
              type="button"
              onClick={onOpenDeploy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11.5px] font-semibold text-white shrink-0 cursor-pointer"
            >
              <Rocket className="h-3.5 w-3.5" />
              Generate JS (Hosted Deploy)
              <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Location Scope & Format Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/75 p-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            {assignedLocationIds.length > 0 ? (
              <div className="text-[12px] text-slate-700">
                <span className="font-semibold text-slate-900">
                  Location-scoped Custom JS:
                </span>{' '}
                {assignedLocationIds.length} assigned sub-account
                {assignedLocationIds.length === 1 ? '' : 's'} (Agency View &amp; Login excluded):{' '}
                <code className="font-mono text-[11px] text-slate-600">
                  {assignedLocationIds.join(', ')}
                </code>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="export-test-location-id"
                  className="text-[11.5px] font-semibold text-slate-700 shrink-0"
                >
                  Test Location ID (optional):
                </label>
                <input
                  id="export-test-location-id"
                  type="text"
                  value={testLocationInput}
                  onChange={(e) => setTestLocationInput(e.target.value)}
                  placeholder="0 assigned locations — paste Location ID or /v2/location/... URL to test"
                  className="flex-1 min-w-[220px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-mono text-slate-800 focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}
            <div className="text-[11px] text-slate-500">
              {assignedLocationIds.length === 0 && testLocationInput.trim() !== '' && !parsedTestLocationId ? (
                <span className="text-amber-700">
                  Enter a valid Location ID (4+ alphanumeric characters) or a GHL /v2/location/... URL.
                </span>
              ) : assignedLocationIds.length === 0 && !parsedTestLocationId ? (
                'Emits mode: "locations" with 0 assigned locations (safe — never leaks onto Agency View or Login).'
              ) : (
                `Emits mode: "locations" for ${effectiveLocationIds.length} Location ID${
                  effectiveLocationIds.length === 1 ? '' : 's'
                } (applyToAgency: false, applyToLogin: false).`
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SegmentedControl<'formatted' | 'compact'>
              ariaLabel="Output format"
              size="sm"
              fullWidth={false}
              value={compact ? 'compact' : 'formatted'}
              onChange={(v) => setCompact(v === 'compact')}
              options={[
                { value: 'formatted', label: 'Formatted' },
                { value: 'compact', label: 'Compact' },
              ]}
            />
            <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-mono text-slate-600">
              CSS {formatKb(compiled.stats.cssBytes)} · JS {formatKb(compiled.stats.jsBytes)}
            </span>
          </div>
        </div>

        {/* Code / Guide Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'css', label: '1. Custom CSS' },
                { id: 'js', label: '2. Custom JS' },
                { id: 'guide', label: 'Install & Debug' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(activeTab === 'css' || activeTab === 'js') && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${config.id || 'ad-ios-theme'}.${activeTab}`,
                    activeTab === 'css' ? compiled.css : compiled.js,
                    activeTab === 'css' ? 'text/css' : 'application/javascript'
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download .{activeTab}
              </button>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    activeTab,
                    activeTab === 'css' ? compiled.css : compiled.js,
                    activeTab.toUpperCase()
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-[11.5px] font-semibold text-white cursor-pointer"
              >
                {copiedKey === activeTab ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy {activeTab.toUpperCase()}
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Tab Body */}
        {activeTab === 'guide' ? (
          <div className="space-y-3 text-[12.5px] text-slate-700 leading-relaxed">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
              <div className="font-bold text-emerald-950">
                Option A: Single-Script Hosted Deploy (Recommended)
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-emerald-950/90">
                <li>
                  Click <strong>Generate JS</strong> in the header to open the Deploy modal.
                </li>
                <li>
                  Copy your permanent <strong>1-Time GHL Loader</strong> once and paste it into{' '}
                  <strong>Agency View → Settings → Company → White Label → Custom JavaScript</strong>.
                </li>
                <li>
                  Assign or unassign sub-accounts anytime in Postgres and click{' '}
                  <strong>Deploy to Live</strong> — GHL picks up updates automatically without re-pasting.
                </li>
              </ol>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="font-bold text-slate-900">
                Option B: Manual Raw Custom CSS + Custom JS
              </div>
              <ol className="list-decimal list-inside space-y-1.5">
                <li>
                  Switch to your <strong>Agency View</strong> in GoHighLevel and open{' '}
                  <strong>Settings → Company → White Label</strong>.
                </li>
                <li>
                  Paste <strong>1. Custom CSS</strong> into the Custom CSS box.
                </li>
                <li>
                  Paste <strong>2. Custom JS</strong> into the Custom JS box (scoped strictly to your assigned sub-account Location IDs) and click <strong>Update Company</strong>.
                </li>
                <li>
                  Hard-refresh your GHL tab (<code>Ctrl+Shift+R</code>).
                </li>
              </ol>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Required if Using GHL Custom Navigation (Project Switchyard / Highline)
              </div>
              <p className="text-[12px] text-amber-950/90">
                GoHighLevel disables Agency Custom CSS &amp; JS by default when Custom Navigation is active. Go to{' '}
                <strong>Agency View → Settings → Company → White Label → Custom Navigation</strong> and toggle ON{' '}
                <strong>Reuse legacy custom code</strong> (or <strong>Run custom CSS and JS on Highline</strong>).
              </p>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-blue-950">
                <Terminal className="h-4 w-4 text-blue-600" />
                GHL AppUtils SPA Runtime &amp; Live Diagnostics
              </div>
              <p className="text-[12px] text-blue-900/90">
                The runtime automatically hooks into GoHighLevel&apos;s official <code>AppUtils</code> API (<code>routeLoaded</code>, <code>routeChangeEvent</code>, <code>RouteHelper</code>, <code>Utilities</code>, <code>Storage</code>, and <code>StoreEvents</code>), tags <code>&lt;html data-ghl-location-id=&quot;...&quot;&gt;</code> on sub-account routes, and falls back gracefully in Agency White-Label Custom JS. Append <code>?adios_debug=1</code> to any GHL URL to log diagnostics, or run{' '}
                <code>JSON.stringify(await window.__ADIOS_THEME_CONTROLLER__.diagnose())</code> in the GHL DevTools Console and paste the returned JSON into the builder&apos;s <strong>Selector Health</strong> panel.
              </p>
            </div>
          </div>
        ) : (
          <pre className="rounded-xl bg-slate-950 text-slate-100 p-4 text-[11.5px] font-mono overflow-auto max-h-[380px] adios-scroll border border-slate-800 whitespace-pre-wrap break-all">
            {activeTab === 'css' ? compiled.css : compiled.js}
          </pre>
        )}
      </div>
    </ModalDialog>
  );
}
