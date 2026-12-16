import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileJson,
  Layers,
  Terminal,
} from 'lucide-react';
import { compileTheme, compileThemeBundle, type ThemeConfig } from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { ModalDialog } from '../ui/ModalDialog';
import { SegmentedControl } from '../ui/SegmentedControl';

interface ExportModalProps {
  open: boolean;
  initialMode?: 'single' | 'bundle';
  onClose: () => void;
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

export function ExportModal({ open, initialMode = 'single', onClose }: ExportModalProps) {
  const config = useThemeStore((s) => s.config);
  const savedThemes = useThemeStore((s) => s.savedThemes);
  const showToast = useThemeStore((s) => s.showToast);

  const [exportMode, setExportMode] = useState<'single' | 'bundle'>(initialMode);
  const [activeTab, setActiveTab] = useState<'css' | 'js' | 'guide'>('css');
  const [compact, setCompact] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    savedThemes.map((t) => t.id)
  );
  const [copiedKey, setCopiedKey] = useState<'css' | 'js' | null>(null);

  const bundleCandidates: ThemeConfig[] = useMemo(() => {
    const map = new Map<string, ThemeConfig>();
    map.set(config.id, config);
    for (const rec of savedThemes) {
      if (!map.has(rec.id)) map.set(rec.id, rec.config);
    }
    return Array.from(map.values());
  }, [config, savedThemes]);

  const activeBundleThemes = useMemo(() => {
    const chosen = bundleCandidates.filter((t) => selectedIds.includes(t.id));
    return chosen.length > 0 ? chosen : [config];
  }, [bundleCandidates, selectedIds, config]);

  const baseThemeCount = activeBundleThemes.filter((t) => t.targeting.mode === 'all').length;

  const compiled = useMemo(() => {
    if (exportMode === 'bundle') {
      return compileThemeBundle(activeBundleThemes, { compact });
    }
    return compileTheme(config, { mode: 'production', compact });
  }, [exportMode, activeBundleThemes, config, compact]);

  const copyCode = async (kind: 'css' | 'js') => {
    const text = kind === 'css' ? compiled.css : compiled.js;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      showToast(`Copied ${kind.toUpperCase()} to clipboard`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      showToast('Clipboard blocked — use Download or select text manually');
    }
  };

  const toggleBundleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const formatKb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Export GoHighLevel Install Code"
      subtitle="Paste into Agency View → Settings → Company → White Label → Custom CSS & Custom JS."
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
        {/* Top Mode & Format Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:w-80">
            <SegmentedControl<'single' | 'bundle'>
              ariaLabel="Export mode"
              value={exportMode}
              onChange={setExportMode}
              options={[
                { value: 'single', label: 'Current Theme' },
                { value: 'bundle', label: `Multi-Theme Bundle (${bundleCandidates.length})` },
              ]}
            />
          </div>

          <div className="flex items-center gap-2">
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
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
              CSS {formatKb(compiled.stats.cssBytes)} · JS {formatKb(compiled.stats.jsBytes)}
            </span>
          </div>
        </div>

        {/* Multi-Theme Bundle Selector */}
        {exportMode === 'bundle' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-800">
                <Layers className="h-4 w-4 text-blue-600" />
                Select themes to bundle together
              </div>
              <span className="text-[11px] text-slate-500">
                Precedence: Exact Location ID overrides All Sub-Accounts base
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto adios-scroll">
              {bundleCandidates.map((t) => {
                const checked = selectedIds.includes(t.id);
                return (
                  <label
                    key={t.id}
                    className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-[12px] cursor-pointer ${
                      checked
                        ? 'border-blue-500 bg-blue-50/60'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleBundleId(t.id)}
                      className="accent-blue-600"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-800 truncate">{t.name}</span>
                      <span className="block text-[10.5px] text-slate-500 font-mono truncate">
                        {t.targeting.mode === 'single'
                          ? `Location: ${t.targeting.locationId || '(unset)'}`
                          : 'Base: All Sub-Accounts'}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            {baseThemeCount > 1 && (
              <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11.5px] text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  You selected {baseThemeCount} "All Sub-Accounts" base themes. Only the first base theme will apply to unmatched locations; keep 1 base theme + any number of Single-Location overrides.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Code / Guide Tabs */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'css', label: '1. Custom CSS' },
                { id: 'js', label: '2. Custom JS' },
                { id: 'guide', label: 'Install & Debug Guide' },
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

          {activeTab !== 'guide' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${exportMode === 'bundle' ? 'ad-ios-bundle' : config.id}.${activeTab}`,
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
                onClick={() => copyCode(activeTab)}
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
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="font-bold text-slate-900">Step-by-step GHL Installation</div>
              <ol className="list-decimal list-inside space-y-1.5">
                <li>Switch to your <strong>Agency View</strong> in GoHighLevel.</li>
                <li>Open <strong>Settings → Company → White Label</strong>.</li>
                <li>Paste the <strong>Custom CSS</strong> block into the Custom CSS box.</li>
                <li>Paste the <strong>Custom JS</strong> block into the Custom JS box and click <strong>Update Company</strong>.</li>
                <li>Hard-refresh your GHL tab (<code>Ctrl+Shift+R</code>).</li>
              </ol>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-blue-950">
                <Terminal className="h-4 w-4 text-blue-600" />
                Live Selector Diagnostics (Classic & New Design Experience)
              </div>
              <p className="text-[12px] text-blue-900/90">
                Append <code>?adios_debug=1</code> to any GHL URL or run{' '}
                <code>window.__ADIOS_THEME_CONTROLLER__.diagnose()</code> in DevTools Console. It logs your detected route scope, Location ID, Classic vs. Modern layout, active theme key, and every matched/unmatched selector fallback chain so calibrating after a GHL update takes minutes.
              </p>
            </div>
          </div>
        ) : (
          <pre className="rounded-xl bg-slate-950 text-slate-100 p-4 text-[11.5px] font-mono overflow-auto max-h-[400px] adios-scroll border border-slate-800 whitespace-pre-wrap break-all">
            {activeTab === 'css' ? compiled.css : compiled.js}
          </pre>
        )}
      </div>
    </ModalDialog>
  );
}
