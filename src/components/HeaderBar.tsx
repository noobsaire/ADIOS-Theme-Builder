import { useEffect } from 'react';
import { Code2, Compass, FolderHeart, Redo2, Rocket, Save, Undo2 } from 'lucide-react';
import { AGENCY_BRAND } from '../config/agencyBrand';
import { useThemeStore } from '../state/themeStore';

interface HeaderBarProps {
  onOpenLibrary: () => void;
  onOpenHostedScript: () => void;
  onOpenExport: () => void;
  onOpenTour: () => void;
}

export function HeaderBar({
  onOpenLibrary,
  onOpenHostedScript,
  onOpenExport,
  onOpenTour,
}: HeaderBarProps) {
  const themeName = useThemeStore((s) => s.config.name);
  const isDirty = useThemeStore((s) => s.isDirty);
  const canUndo = useThemeStore((s) => s.past.length > 0);
  const canRedo = useThemeStore((s) => s.future.length > 0);
  const savedCount = useThemeStore((s) => s.savedThemes.length);
  const setThemeName = useThemeStore((s) => s.setThemeName);
  const saveTheme = useThemeStore((s) => s.saveTheme);
  const undo = useThemeStore((s) => s.undo);
  const redo = useThemeStore((s) => s.redo);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [undo, redo]);

  return (
    <header className="h-14 shrink-0 sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 px-4 flex items-center justify-between gap-3">
      {/* Left: Brand Mark + Editable Theme Name */}
      <div className="flex items-center gap-3 min-w-0">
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
          <div className="leading-tight hidden sm:block">
            <div className="text-[14px] font-bold tracking-tight text-slate-900">
              {AGENCY_BRAND.appName}
            </div>
            <div className="text-[10.5px] font-medium text-slate-500">
              {AGENCY_BRAND.tagline}
            </div>
          </div>
        </div>

        <span className="h-5 w-px bg-slate-200 hidden md:block" />

        {/* Inline Editable Theme Title */}
        <div className="hidden md:flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1 focus-within:border-blue-500 focus-within:bg-white transition-all">
          <input
            type="text"
            value={themeName}
            aria-label="Active theme name"
            onChange={(e) => setThemeName(e.target.value)}
            className="w-36 lg:w-44 bg-transparent text-[12.5px] font-semibold text-slate-800 focus:outline-none truncate"
          />
          {isDirty && (
            <span
              title="Unsaved changes"
              className="h-2 w-2 rounded-full bg-amber-500 shrink-0"
            />
          )}
        </div>
      </div>

      {/* Right: Actions */}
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
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35 transition-colors cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => saveTheme()}
          title="Save current theme"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[12px] font-semibold text-slate-700 transition-colors cursor-pointer"
        >
          <Save className="h-3.5 w-3.5 text-slate-500" />
          <span className="hidden sm:inline">Save</span>
        </button>

        <button
          type="button"
          onClick={onOpenLibrary}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1.5 text-[12px] font-semibold text-slate-700 transition-colors cursor-pointer"
        >
          <FolderHeart className="h-3.5 w-3.5 text-blue-600" />
          <span>Themes</span>
          {savedCount > 0 && (
            <span className="rounded-full bg-blue-100 px-1.5 py-0.2 text-[10.5px] font-bold text-blue-700">
              {savedCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenTour}
          className="hidden md:inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <Compass className="h-3.5 w-3.5" />
          Quick tour
        </button>

        <button
          type="button"
          onClick={onOpenHostedScript}
          title="Generate self-contained hosted JS (CSS + JS + Sub-Account) on your VPS"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] px-3 py-1.5 text-[12.5px] font-semibold text-white shadow-sm shadow-emerald-600/25 transition-all cursor-pointer"
        >
          <Rocket className="h-3.5 w-3.5" />
          <span>Generate JS</span>
        </button>

        <button
          type="button"
          data-tour-section="export"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] px-3.5 py-1.5 text-[12.5px] font-semibold text-white shadow-sm shadow-blue-600/25 transition-all cursor-pointer"
        >
          <Code2 className="h-4 w-4" />
          <span>Export Code</span>
        </button>
      </div>
    </header>
  );
}
