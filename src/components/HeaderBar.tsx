import { useEffect, useState } from 'react';
import {
  Building2,
  Code2,
  Compass,
  FolderHeart,
  Globe,
  Layers,
  Loader2,
  Redo2,
  Rocket,
  Save,
  Undo2,
} from 'lucide-react';
import { AGENCY_BRAND } from '../config/agencyBrand';
import { normalizeAgencyDomain } from '../engine';
import {
  selectHasUnpublishedEdits,
  useThemeStore,
  type WorkspaceMode,
} from '../state/themeStore';
import { SegmentedControl } from './ui/SegmentedControl';

export interface HeaderBarProps {
  onOpenLibrary: () => void;
  onOpenHostedScript: () => void;
  onOpenExport: () => void;
  onOpenDeploy?: () => void;
  onOpenTour: () => void;
}

export function HeaderBar({
  onOpenLibrary,
  onOpenHostedScript,
  onOpenExport,
  onOpenDeploy,
  onOpenTour,
}: HeaderBarProps) {
  const workspaceMode = useThemeStore((s) => s.workspaceMode);
  const setWorkspaceMode = useThemeStore((s) => s.setWorkspaceMode);
  const themeName = useThemeStore((s) => s.config.name);
  const isDirty = useThemeStore((s) => s.isDirty);
  const canUndo = useThemeStore((s) => s.past.length > 0);
  const canRedo = useThemeStore((s) => s.future.length > 0);
  const savedCount = useThemeStore((s) => s.savedThemes.length);
  const legacyLocalCount = useThemeStore((s) => s.legacyLocalThemes.length);
  const apiOnline = useThemeStore((s) => s.apiOnline);
  const storageMode = useThemeStore((s) => s.storageMode);
  const hasUnpublished = useThemeStore(selectHasUnpublishedEdits);
  const setThemeName = useThemeStore((s) => s.setThemeName);
  const saveThemeToServer = useThemeStore((s) => s.saveThemeToServer);
  const undo = useThemeStore((s) => s.undo);
  const redo = useThemeStore((s) => s.redo);
  const showToast = useThemeStore((s) => s.showToast);

  const agencyConfig = useThemeStore((s) => s.agencyConfig);
  const agencyDirty = useThemeStore((s) => s.agencyDirty);
  const agencyUnpublished = useThemeStore((s) => s.agencyUnpublished);
  const saveAgencyConfig = useThemeStore((s) => s.saveAgencyConfig);

  const [savingTheme, setSavingTheme] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingAgency, setSavingAgency] = useState<'draft' | 'deploy' | null>(null);

  useEffect(() => {
    setNameError(null);
  }, [themeName]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (workspaceMode !== 'subaccount') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workspaceMode, undo, redo]);

  const agencyDomain = normalizeAgencyDomain(
    agencyConfig.brand.domain,
    AGENCY_BRAND.defaultDomain
  );
  const agencyHasPending = agencyDirty || agencyUnpublished;

  const handleSaveTheme = async () => {
    if (savingTheme) return;
    setSavingTheme(true);
    setNameError(null);
    try {
      const res = await saveThemeToServer();
      if (!res.ok) {
        if (res.code === 'DUPLICATE_NAME') {
          setNameError(res.error);
        }
        showToast(res.error);
        return;
      }
      if (storageMode === 'postgres') {
        showToast('Saved to Postgres');
      } else if (!apiOnline) {
        showToast('Theme saved');
      } else {
        showToast(`Saved "${res.theme.name}"`);
      }
    } finally {
      setSavingTheme(false);
    }
  };

  const handleSaveAgency = async (deploy: boolean) => {
    if (savingAgency) return;
    setSavingAgency(deploy ? 'deploy' : 'draft');
    try {
      const res = await saveAgencyConfig(deploy);
      if (!res.ok) {
        showToast(res.error);
        return;
      }
      if (deploy) {
        const summary = res.deployment?.targetSummary;
        showToast(
          summary
            ? `Deployed Agency Script: ${summary}`
            : 'Saved and deployed Agency & Login styles'
        );
      } else {
        showToast(
          storageMode === 'postgres'
            ? 'Saved Agency & Login draft to Postgres'
            : 'Saved Agency & Login draft'
        );
      }
    } finally {
      setSavingAgency(null);
    }
  };

  const handleGenerateJs = () => {
    if (onOpenDeploy) onOpenDeploy();
    else onOpenHostedScript();
  };

  return (
    <header className="min-h-14 lg:h-14 shrink-0 sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-4 py-1.5 lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
      {/* Left: Brand Mark + Workspace Switcher + Active Context */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <svg
            width="32"
            height="32"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <defs>
              <linearGradient id="adios-mark" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                <stop stopColor="#2563EB" />
                <stop offset="1" stopColor="#06B6D4" />
              </linearGradient>
            </defs>
            <rect width="32" height="32" rx="9" fill="url(#adios-mark)" />
            <path
              d="M9.5 22L15.2 10H17.3L23 22H20.2L19 19.2H13.5L12.3 22H9.5ZM14.5 16.9H18L16.25 12.9L14.5 16.9Z"
              fill="white"
            />
          </svg>
          <div className="leading-tight hidden xl:block">
            <div className="text-[13.5px] font-bold tracking-tight text-slate-900">
              {AGENCY_BRAND.appName}
            </div>
            <div className="text-[10.5px] font-medium text-slate-500">
              {AGENCY_BRAND.tagline}
            </div>
          </div>
        </div>

        <span className="h-5 w-px bg-slate-200 hidden sm:block" />

        {/* Prominent Workspace Switcher */}
        <div className="shrink-0">
          <SegmentedControl<WorkspaceMode>
            ariaLabel="Workspace mode"
            size="sm"
            fullWidth={false}
            value={workspaceMode}
            onChange={(mode) => {
              setNameError(null);
              setWorkspaceMode(mode);
            }}
            options={[
              {
                value: 'subaccount',
                label: 'Sub-Account Themes',
                icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" />,
              },
              {
                value: 'agency',
                label: 'Agency & Login',
                icon: <Building2 className="h-3.5 w-3.5" aria-hidden="true" />,
              },
            ]}
          />
        </div>

        {workspaceMode === 'subaccount' ? (
          /* Inline Editable Theme Display Name */
          <div
            className={`hidden md:flex items-center gap-1.5 rounded-xl border px-2.5 py-1 transition-all ${
              nameError
                ? 'border-red-400 bg-red-50/50 focus-within:border-red-500'
                : 'border-slate-200/80 bg-slate-50/70 focus-within:border-blue-500 focus-within:bg-white'
            }`}
          >
            <input
              type="text"
              value={themeName}
              aria-label="Active theme name"
              aria-invalid={nameError ? 'true' : undefined}
              title={nameError ?? 'Active theme display name'}
              onChange={(e) => {
                setNameError(null);
                setThemeName(e.target.value);
              }}
              className="w-28 lg:w-36 xl:w-44 bg-transparent text-[12.5px] font-semibold text-slate-800 focus:outline-none truncate"
            />
            {isDirty && (
              <span
                title="Unsaved changes"
                className="h-2 w-2 rounded-full bg-amber-500 shrink-0"
              />
            )}
          </div>
        ) : (
          /* Agency & Login Context Pill */
          <div className="hidden md:flex items-center gap-2 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-1 text-[12px] min-w-0">
            <Globe className="h-3.5 w-3.5 text-blue-600 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-slate-800 shrink-0">Agency &amp; Login</span>
            <span className="text-slate-300 shrink-0" aria-hidden="true">
              ·
            </span>
            <code className="font-mono text-[11.5px] font-medium text-slate-700 truncate max-w-[160px]">
              {agencyDomain}
            </code>
            {agencyHasPending && (
              <span
                title={agencyDirty ? 'Unsaved changes' : 'Saved draft not yet deployed'}
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 shrink-0"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                {agencyDirty ? 'Unsaved' : 'Draft'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Right: Mode-Specific Actions */}
      {workspaceMode === 'subaccount' ? (
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="hidden sm:flex items-center rounded-xl border border-slate-200 bg-slate-50/60 p-0.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={undo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={redo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35 transition-colors cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            disabled={savingTheme}
            onClick={() => void handleSaveTheme()}
            title="Save current theme"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 px-2.5 py-1.5 text-[12px] font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            {savingTheme ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Save</span>
          </button>

          <button
            type="button"
            onClick={onOpenLibrary}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[12px] font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            <FolderHeart className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
            <span>Themes</span>
            {savedCount > 0 && (
              <span className="rounded-full bg-blue-100 px-1.5 py-0.2 text-[10.5px] font-bold text-blue-700">
                {savedCount}
              </span>
            )}
            {legacyLocalCount > 0 && (
              <span
                title={`${legacyLocalCount} local browser theme${
                  legacyLocalCount === 1 ? '' : 's'
                } ready to import`}
                aria-label="Local browser themes available to import"
                className="h-2 w-2 rounded-full bg-amber-500 shrink-0"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenTour}
            className="hidden xl:inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Quick tour
          </button>

          <button
            type="button"
            onClick={handleGenerateJs}
            title="Generate & deploy hosted JS to GHL sub-accounts"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] px-3 py-1.5 text-[12.5px] font-semibold text-white shadow-sm shadow-emerald-600/25 transition-all cursor-pointer"
          >
            <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Generate JS</span>
            {hasUnpublished && (
              <span
                title="Unpublished edits pending deployment"
                className="h-2 w-2 rounded-full bg-amber-300 shrink-0"
              />
            )}
          </button>

          <button
            type="button"
            data-tour-section="export"
            onClick={onOpenExport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] px-3.5 py-1.5 text-[12.5px] font-semibold text-white shadow-sm shadow-blue-600/25 transition-all cursor-pointer"
          >
            <Code2 className="h-4 w-4" aria-hidden="true" />
            <span>Export Code</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenTour}
            className="hidden xl:inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Quick tour
          </button>

          <button
            type="button"
            disabled={savingAgency !== null}
            onClick={() => void handleSaveAgency(false)}
            title="Save Agency & Login draft without deploying live"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 px-3 py-1.5 text-[12px] font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            {savingAgency === 'draft' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            )}
            <span>Save Draft</span>
          </button>

          <button
            type="button"
            disabled={savingAgency !== null}
            onClick={() => void handleSaveAgency(true)}
            title="Save Agency & Login settings and deploy into the agency hosted script"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 active:scale-[0.99] px-3.5 py-1.5 text-[12.5px] font-semibold text-white shadow-sm shadow-emerald-600/25 transition-all cursor-pointer"
          >
            {savingAgency === 'deploy' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Save &amp; Deploy Agency Script</span>
          </button>
        </div>
      )}
    </header>
  );
}
