import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Layers,
  Loader2,
  Rocket,
  Server,
  Target,
  Terminal,
  Trash2,
} from 'lucide-react';
import { AGENCY_BRAND } from '../../config/agencyBrand';
import {
  buildLoaderSnippet,
  compileHostedScript,
  compileTheme,
  compileThemeBundle,
  extractLocationId,
  slugifyThemeId,
  type ThemeConfig,
} from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { ModalDialog } from '../ui/ModalDialog';
import { SegmentedControl } from '../ui/SegmentedControl';

type ExportTab = 'hosted' | 'css' | 'js' | 'guide';
type HostedView = 'ghl-js' | 'split' | 'html-tag' | 'hosted-source';

interface HostedScriptRecord {
  slug: string;
  filename: string;
  url: string;
  bytes: number;
  loaderBytes?: number;
  runtimeFilename?: string;
  runtimeUrl?: string;
  runtimeHash?: string;
  runtimeBytes?: number;
  themes?: Array<{
    key: string;
    name: string;
    cssFilename: string;
    cssUrl: string;
    cssHash: string;
    cssBytes: number;
  }>;
  cssFilename?: string;
  cssUrl?: string;
  cssBytes?: number;
  updatedAt: string;
  themeName: string;
  mode: 'single' | 'bundle';
  targetSummary: string;
  locationId: string;
}

interface ExportModalProps {
  open: boolean;
  initialMode?: 'single' | 'bundle';
  initialTab?: ExportTab;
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

function getDefaultOrigin(): string {
  if (typeof window !== 'undefined') {
    const { hostname, origin } = window.location;
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return origin;
    }
  }
  return AGENCY_BRAND.hostedBaseUrl;
}

export function ExportModal({
  open,
  initialMode = 'single',
  initialTab = 'css',
  onClose,
}: ExportModalProps) {
  const config = useThemeStore((s) => s.config);
  const savedThemes = useThemeStore((s) => s.savedThemes);
  const updateConfig = useThemeStore((s) => s.updateConfig);
  const showToast = useThemeStore((s) => s.showToast);

  const [exportMode, setExportMode] = useState<'single' | 'bundle'>(initialMode);
  const [activeTab, setActiveTab] = useState<ExportTab>(initialTab);
  const [compact, setCompact] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    savedThemes.map((t) => t.id)
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Hosted JS tab state
  const [customSlug, setCustomSlug] = useState<string>(() =>
    initialMode === 'bundle'
      ? 'ad-ios-bundle'
      : slugifyThemeId(config.id || config.name, 'adios-theme')
  );
  const [slugDirty, setSlugDirty] = useState(false);
  const [hostedView, setHostedView] = useState<HostedView>('ghl-js');
  const [publishing, setPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<{
    url: string;
    filename: string;
    loaderBytes: number;
    runtimeFilename: string;
    runtimeHash: string;
    runtimeBytes: number;
    themeCount: number;
    cssUrl?: string;
    cssFilename?: string;
    cssBytes?: number;
    updatedAt: string;
  } | null>(null);
  const [vpsOffline, setVpsOffline] = useState(false);
  const [vpsError, setVpsError] = useState<string | null>(null);
  const [publicBaseUrl, setPublicBaseUrl] = useState<string>(getDefaultOrigin);
  const [vpsScripts, setVpsScripts] = useState<HostedScriptRecord[]>([]);
  const [loadingScripts, setLoadingScripts] = useState(false);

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

  const effectiveSlug = useMemo(() => {
    const fallback =
      exportMode === 'bundle'
        ? 'ad-ios-bundle'
        : slugifyThemeId(config.id || config.name, 'adios-theme');
    return slugifyThemeId(customSlug || fallback, fallback);
  }, [customSlug, exportMode, config.id, config.name]);

  const compiled = useMemo(() => {
    if (exportMode === 'bundle') {
      return compileThemeBundle(activeBundleThemes, { compact });
    }
    return compileTheme(config, { compact });
  }, [exportMode, activeBundleThemes, config, compact]);

  const hosted = useMemo(() => {
    const themes = exportMode === 'bundle' ? activeBundleThemes : [config];
    return compileHostedScript(themes, {
      slug: effectiveSlug,
      compact,
      origin: publicBaseUrl,
    });
  }, [exportMode, activeBundleThemes, config, effectiveSlug, compact, publicBaseUrl]);

  const ghlJsSnippet = useMemo(
    () =>
      buildLoaderSnippet({
        origin: publicBaseUrl,
        slug: hosted.slug,
        targetSummary: hosted.targetSummary,
        style: 'ghl-js',
      }),
    [publicBaseUrl, hosted.slug, hosted.targetSummary]
  );

  const cssImportSnippet = useMemo(
    () =>
      buildLoaderSnippet({
        origin: publicBaseUrl,
        slug: hosted.slug,
        style: 'css-import',
      }),
    [publicBaseUrl, hosted.slug]
  );

  const splitJsSnippet = useMemo(
    () =>
      buildLoaderSnippet({
        origin: publicBaseUrl,
        slug: hosted.slug,
        targetSummary: hosted.targetSummary,
        style: 'split-js',
      }),
    [publicBaseUrl, hosted.slug, hosted.targetSummary]
  );

  const htmlTagSnippet = useMemo(
    () =>
      buildLoaderSnippet({
        origin: publicBaseUrl,
        slug: hosted.slug,
        style: 'html-tag',
      }),
    [publicBaseUrl, hosted.slug]
  );

  const fetchVpsScripts = useCallback(async () => {
    setLoadingScripts(true);
    try {
      const res = await fetch('/api/scripts', { headers: { Accept: 'application/json' } });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        setVpsOffline(true);
        return;
      }
      const data = await res.json();
      setVpsOffline(false);
      if (typeof data.publicBaseUrl === 'string' && data.publicBaseUrl) {
        setPublicBaseUrl(data.publicBaseUrl);
      }
      if (Array.isArray(data.scripts)) {
        setVpsScripts(data.scripts);
      }
    } catch {
      setVpsOffline(true);
    } finally {
      setLoadingScripts(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      fetchVpsScripts();
    }
  }, [open, fetchVpsScripts]);

  const handleModeChange = (nextMode: 'single' | 'bundle') => {
    setExportMode(nextMode);
    if (!slugDirty) {
      setCustomSlug(
        nextMode === 'bundle'
          ? 'ad-ios-bundle'
          : slugifyThemeId(config.id || config.name, 'adios-theme')
      );
    }
  };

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

  const handlePublishToVps = async () => {
    setPublishing(true);
    setVpsError(null);
    try {
      const res = await fetch('/api/scripts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: hosted.slug,
          loaderJs: hosted.loaderJs,
          runtimeJs: hosted.runtimeJs,
          runtimeHash: hosted.runtimeHash,
          themeAssets: hosted.themeAssets.map((t) => ({
            key: t.key,
            name: t.name,
            css: t.css,
            cssHash: t.cssHash,
          })),
          sidecarCss: hosted.sidecarCss,
          meta: {
            themeName:
              exportMode === 'bundle'
                ? `Bundle (${activeBundleThemes.length} themes)`
                : config.name,
            mode: exportMode,
            targetSummary: hosted.targetSummary,
            locationId: hosted.locationId,
          },
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setVpsOffline(true);
        setVpsError(
          'VPS hosting API is not reachable from local dev. Open on https://themes.ad-ios.com to deploy live to your VPS.'
        );
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setVpsError(data.error || 'Failed to deploy script to VPS.');
        return;
      }
      setVpsOffline(false);
      setPublishResult({
        url: data.url,
        filename: data.filename,
        loaderBytes: data.loaderBytes,
        runtimeFilename: data.runtimeFilename,
        runtimeHash: data.runtimeHash,
        runtimeBytes: data.runtimeBytes,
        themeCount: Array.isArray(data.themes) ? data.themes.length : hosted.themeAssets.length,
        cssUrl: data.cssUrl,
        cssFilename: data.cssFilename,
        cssBytes: data.cssBytes,
        updatedAt: data.updatedAt,
      });
      showToast(`Deployed ${data.filename} live (${data.runtimeHash})`);
      fetchVpsScripts();
    } catch {
      setVpsOffline(true);
      setVpsError(
        'Could not reach /api/scripts. Open on https://themes.ad-ios.com to save directly to VPS.'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteVpsScript = async (slug: string) => {
    try {
      const res = await fetch(`/api/scripts/${encodeURIComponent(slug)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setVpsScripts((prev) => prev.filter((s) => s.slug !== slug));
        if (publishResult?.filename === `${slug}.js`) {
          setPublishResult(null);
        }
        showToast(`Deleted ${slug}.js from VPS`);
      }
    } catch {
      showToast('Failed to delete script from VPS');
    }
  };

  const toggleBundleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const formatKb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
  const hostedOutputText =
    hostedView === 'hosted-source'
      ? hosted.loaderJs
      : hostedView === 'html-tag'
        ? htmlTagSnippet
        : ghlJsSnippet;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Export & Host GoHighLevel Theme"
      subtitle="Generate a self-contained hosted JS file on your VPS (CSS + JS + Sub-Account targeting) or copy raw Custom CSS & JS."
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
              onChange={handleModeChange}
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
              {activeTab === 'hosted'
                ? `Runtime ${formatKb(hosted.runtimeBytes)} · ${hosted.themeAssets.length} CSS`
                : `CSS ${formatKb(compiled.stats.cssBytes)} · JS ${formatKb(compiled.stats.jsBytes)}`}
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

        {/* Code / Hosted / Guide Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'hosted', label: 'Hosted JS (VPS)' },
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
                    ? tab.id === 'hosted'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-white'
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
        {activeTab === 'hosted' ? (
          <div className="space-y-3.5">
            {/* Script Filename + Target Sub-Account Configuration */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Slug / Filename */}
                <div className="space-y-1">
                  <label
                    htmlFor="hosted-script-slug"
                    className="block text-[11.5px] font-semibold text-slate-700"
                  >
                    Hosted Script Filename (saved on VPS)
                  </label>
                  <div className="flex items-center rounded-lg border border-slate-200 bg-white focus-within:border-emerald-500 overflow-hidden">
                    <span className="px-2.5 py-1.5 text-[11px] font-mono text-slate-400 bg-slate-50 border-r border-slate-200 shrink-0">
                      /scripts/
                    </span>
                    <input
                      id="hosted-script-slug"
                      type="text"
                      value={customSlug}
                      onChange={(e) => {
                        setCustomSlug(e.target.value);
                        setSlugDirty(true);
                      }}
                      placeholder="my-client-theme"
                      className="min-w-0 flex-1 px-2.5 py-1.5 text-[12px] font-mono text-slate-800 focus:outline-none"
                    />
                    <span className="px-2 py-1.5 text-[11px] font-mono text-slate-400 bg-slate-50 border-l border-slate-200 shrink-0">
                      .js
                    </span>
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 truncate">
                    URL: {publicBaseUrl}/scripts/{hosted.filename}
                  </div>
                </div>

                {/* Target Sub-Account */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-700">
                    <Target className="h-3.5 w-3.5 text-emerald-600" />
                    Target Sub-Account
                  </div>
                  {exportMode === 'single' ? (
                    <div className="space-y-1.5">
                      <SegmentedControl<'all' | 'single'>
                        ariaLabel="Hosted script target scope"
                        size="sm"
                        value={config.targeting.mode === 'single' ? 'single' : 'all'}
                        onChange={(mode) =>
                          updateConfig((prev) => ({
                            ...prev,
                            targeting: { ...prev.targeting, mode },
                          }))
                        }
                        options={[
                          { value: 'all', label: 'All Sub-Accounts' },
                          { value: 'single', label: 'Specific Location ID' },
                        ]}
                      />
                      {config.targeting.mode === 'single' && (
                        <input
                          type="text"
                          value={config.targeting.locationId}
                          onChange={(e) => {
                            const nextId = extractLocationId(e.target.value);
                            updateConfig((prev) => ({
                              ...prev,
                              targeting: { ...prev.targeting, locationId: nextId },
                            }));
                          }}
                          placeholder="Paste Location ID or full GHL /v2/location/... URL"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-mono text-slate-800 focus:border-emerald-500 focus:outline-none"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11.5px] text-slate-700">
                      <div className="font-semibold text-slate-800">{hosted.targetSummary}</div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">
                        Each bundled theme applies automatically to its configured Location ID.
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Publish Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
                <div className="text-[11px] text-slate-600">
                  Entry: <strong>{formatKb(hosted.loaderBytes)}</strong> · Runtime:{' '}
                  <strong>{formatKb(hosted.runtimeBytes)}</strong>{' '}
                  <code className="font-mono text-[10px] text-slate-500">#{hosted.runtimeHash}</code>{' '}
                  · Isolated CSS:{' '}
                  <strong>
                    {hosted.themeAssets.length} theme{hosted.themeAssets.length === 1 ? '' : 's'}
                  </strong>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={handlePublishToVps}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-sm cursor-pointer"
                  >
                    {publishing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Deploying...
                      </>
                    ) : (
                      <>
                        <Rocket className="h-3.5 w-3.5" />
                        Deploy to live
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Success / Offline / Error Notices */}
              {publishResult && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11.5px] text-emerald-900">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      Live at <code className="font-mono text-emerald-800">{publishResult.url}</code> ·{' '}
                      runtime <code className="font-mono">#{publishResult.runtimeHash}</code> ({formatKb(publishResult.runtimeBytes)}) ·{' '}
                      {publishResult.themeCount} isolated CSS file{publishResult.themeCount === 1 ? '' : 's'} — existing GHL installs update automatically.
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {publishResult.cssUrl && (
                      <a
                        href={publishResult.cssUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                      >
                        Open CSS <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <a
                      href={publishResult.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                    >
                      Open JS <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              )}

              {vpsError && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{vpsError}</span>
                </div>
              )}

              {vpsOffline && !vpsError && (
                <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
                  <Server className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>
                    Local dev preview detected — open the builder on{' '}
                    <code className="font-mono">{AGENCY_BRAND.hostedBaseUrl}</code> to deploy live to your VPS (proxied behind Cloudflare CDN), or use the raw Custom CSS / Custom JS tabs.
                  </span>
                </div>
              )}
            </div>

            {/* Output Loader / Source Viewer */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SegmentedControl<HostedView>
                  ariaLabel="Hosted script output view"
                  size="sm"
                  fullWidth={false}
                  value={hostedView}
                  onChange={setHostedView}
                  options={[
                    { value: 'ghl-js', label: '1-Paste Custom JS (Recommended)' },
                    { value: 'split', label: '2-Line Split (@import + JS)' },
                    { value: 'html-tag', label: '<script> Tag' },
                    { value: 'hosted-source', label: 'Inspect Bundle' },
                  ]}
                />

                {hostedView !== 'split' && (
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `hosted-${hostedView}`,
                        hostedOutputText,
                        hostedView === 'hosted-source'
                          ? hosted.filename
                          : hostedView === 'html-tag'
                            ? '<script> tag'
                            : 'GHL Loader JS'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-[11.5px] font-semibold text-white cursor-pointer"
                  >
                    {copiedKey === `hosted-${hostedView}` ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        {hostedView === 'hosted-source'
                          ? `Copy ${hosted.filename}`
                          : hostedView === 'html-tag'
                            ? 'Copy <script> Tag'
                            : 'Copy GHL Loader JS'}
                      </>
                    )}
                  </button>
                )}
              </div>

              {hostedView === 'split' ? (
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Step 1 — Custom CSS (render-blocking @import)
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText('hosted-split-css', cssImportSnippet, 'CSS @import')}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        {copiedKey === 'hosted-split-css' ? (
                          <>
                            <Check className="h-3 w-3" /> Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy CSS @import
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-slate-950 text-slate-100 p-3 text-[11px] font-mono overflow-auto max-h-[110px] adios-scroll border border-slate-800 whitespace-pre-wrap break-all">
                      {cssImportSnippet}
                    </pre>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Step 2 — Custom JS (external CSS mode, no duplicate style injection)
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText('hosted-split-js', splitJsSnippet, 'External-CSS JS Loader')}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        {copiedKey === 'hosted-split-js' ? (
                          <>
                            <Check className="h-3 w-3" /> Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy JS Loader
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-slate-950 text-slate-100 p-3 text-[11px] font-mono overflow-auto max-h-[170px] adios-scroll border border-slate-800 whitespace-pre-wrap break-all">
                      {splitJsSnippet}
                    </pre>
                  </div>
                </div>
              ) : (
                <>
                  {hostedView === 'hosted-source' && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700 space-y-1">
                      <div className="font-semibold text-slate-800">
                        Immutable Content-Hashed Assets ({hosted.themeAssets.length + 1} files)
                      </div>
                      <div className="font-mono text-[10.5px] text-slate-600">
                        • {hosted.runtimeFilename} ({formatKb(hosted.runtimeBytes)}, JS-only)
                      </div>
                      {hosted.themeAssets.map((asset) => (
                        <div key={asset.key} className="font-mono text-[10.5px] text-slate-600">
                          • {asset.cssFilename} ({formatKb(asset.cssBytes)}, {asset.name})
                        </div>
                      ))}
                    </div>
                  )}
                  <pre className="rounded-xl bg-slate-950 text-slate-100 p-4 text-[11.5px] font-mono overflow-auto max-h-[260px] adios-scroll border border-slate-800 whitespace-pre-wrap break-all">
                    {hostedOutputText}
                  </pre>
                </>
              )}
            </div>

            {/* Saved Scripts on VPS */}
            {!vpsOffline && (
              <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-800">
                    <Server className="h-3.5 w-3.5 text-emerald-600" />
                    Hosted Scripts on VPS ({vpsScripts.length})
                  </div>
                  <span className="text-[10.5px] font-mono text-slate-400">
                    /home/n8n/adios-theme-builder/scripts/
                  </span>
                </div>

                {loadingScripts ? (
                  <div className="text-[11.5px] text-slate-500 py-2">Loading hosted scripts...</div>
                ) : vpsScripts.length === 0 ? (
                  <div className="text-[11.5px] text-slate-500 py-1">
                    No scripts saved on the VPS yet. Click <strong>Generate &amp; Save to VPS</strong> above to publish your first one.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto adios-scroll">
                    {vpsScripts.map((item) => (
                      <div
                        key={item.slug}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-[11.5px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-900">
                              {item.filename}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                              {item.runtimeBytes ? formatKb(item.runtimeBytes) : formatKb(item.bytes)}
                            </span>
                            {item.runtimeHash && (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-mono text-emerald-700">
                                #{item.runtimeHash}
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-500 truncate">
                            {item.themeName} · {item.targetSummary}
                            {item.themes && item.themes.length > 0
                              ? ` · ${item.themes.length} CSS`
                              : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.cssUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                copyText(
                                  `list-css-${item.slug}`,
                                  buildLoaderSnippet({
                                    origin: publicBaseUrl,
                                    slug: item.slug,
                                    style: 'css-import',
                                  }),
                                  `${item.slug}.css @import`
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2 py-1 text-[11px] font-semibold text-emerald-800 cursor-pointer"
                            >
                              {copiedKey === `list-css-${item.slug}` ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" /> @import
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                `list-${item.slug}`,
                                buildLoaderSnippet({
                                  origin: publicBaseUrl,
                                  slug: item.slug,
                                  targetSummary: item.targetSummary,
                                  style: 'ghl-js',
                                }),
                                `${item.filename} loader`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                          >
                            {copiedKey === `list-${item.slug}` ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" /> Loader
                              </>
                            )}
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            title="Open hosted JS file"
                            className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50"
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeleteVpsScript(item.slug)}
                            title={`Delete ${item.filename}`}
                            className="p-1.5 rounded-md border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : activeTab === 'guide' ? (
          <div className="space-y-3 text-[12.5px] text-slate-700 leading-relaxed">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2">
              <div className="font-bold text-emerald-950">Option A: Hosted VPS Split CSS + 0ms Cached JS (Fastest — Zero FOUC)</div>
              <ol className="list-decimal list-inside space-y-1.5 text-emerald-950/90">
                <li>Open the <strong>Hosted JS (VPS)</strong> tab, choose your script filename and target sub-account, and click <strong>Generate &amp; Save to VPS</strong> (publishes minified <code>.js</code> + standalone <code>.css</code>).</li>
                <li>For <strong>instant 0ms repeat loads</strong> with 1 paste: copy <strong>JS Loader (0ms Cache)</strong> into <strong>Agency View → Settings → Company → White Label → Custom JavaScript</strong>.</li>
                <li>For <strong>zero first-load flicker (Zero FOUC)</strong>: also copy <strong>Fast CSS @import</strong> and paste it at the very top of <strong>Agency View → Settings → Company → White Label → Custom CSS</strong> so GHL loads your styles render-blocking in <code>&lt;head&gt;</code>.</li>
                <li>Whenever you update the theme later, click <strong>Generate &amp; Save to VPS</strong> with the same filename — GHL refreshes automatically.</li>
              </ol>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="font-bold text-slate-900">Option B: Manual Custom CSS + Custom JS</div>
              <ol className="list-decimal list-inside space-y-1.5">
                <li>Switch to your <strong>Agency View</strong> in GoHighLevel.</li>
                <li>Open <strong>Settings → Company → White Label</strong>.</li>
                <li>Paste the <strong>Custom CSS</strong> block into the Custom CSS box.</li>
                <li>Paste the <strong>Custom JS</strong> block into the Custom JS box and click <strong>Update Company</strong>.</li>
                <li>Hard-refresh your GHL tab (<code>Ctrl+Shift+R</code>).</li>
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
              <p className="text-[11.5px] text-amber-900/80">
                Note: The VPS Hosted JS loader (<code>&lt;script defer&gt;</code>) is for private <strong>Agency White-Label</strong> use. Public Marketplace Apps require self-contained inline code (use the <strong>1. Custom CSS</strong> and <strong>2. Custom JS</strong> tabs).
              </p>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-blue-950">
                <Terminal className="h-4 w-4 text-blue-600" />
                GHL AppUtils SPA Runtime &amp; Live Diagnostics
              </div>
              <p className="text-[12px] text-blue-900/90">
                The runtime automatically hooks into GoHighLevel&apos;s official <code>AppUtils</code> API (<code>routeLoaded</code>, <code>routeChangeEvent</code>, <code>RouteHelper</code>, <code>Utilities</code>, <code>Storage</code>, and <code>StoreEvents</code>), tags <code>&lt;html data-ghl-location-id=&quot;...&quot;&gt;</code> on sub-account routes, and falls back gracefully in Agency White-Label Custom JS. Append <code>?adios_debug=1</code> to any GHL URL to log diagnostics, or run{' '}
                <code>JSON.stringify(await window.__ADIOS_THEME_CONTROLLER__.diagnose())</code> in the GHL DevTools Console and paste the returned JSON into the builder&apos;s <strong>Selector Health</strong> panel. The returned array reports selector group match counts and the first matched selector; context and computed styles are logged separately.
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
