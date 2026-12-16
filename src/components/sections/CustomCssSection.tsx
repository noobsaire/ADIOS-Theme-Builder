import { useThemeStore } from '../../state/themeStore';
import { ToggleSwitch } from '../ui/ToggleSwitch';

export function CustomCssSection() {
  const customCss = useThemeStore((s) => s.config.customCss);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  return (
    <div className="space-y-3">
      <ToggleSwitch
        label="Scope to active theme (Recommended)"
        description="Wraps your custom rules inside html[data-ag-theme] so they never leak across sub-accounts"
        checked={customCss.scopeToTheme}
        onChange={(scopeToTheme) =>
          updateConfig((prev) => ({
            ...prev,
            customCss: { ...prev.customCss, scopeToTheme },
          }))
        }
      />

      <label className="block">
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
          Additional CSS rules (live-previewed & exported)
        </span>
        <textarea
          rows={6}
          spellCheck={false}
          value={customCss.code}
          onChange={(e) =>
            updateConfig((prev) => ({
              ...prev,
              customCss: { ...prev.customCss, code: e.target.value },
            }))
          }
          placeholder={`/* Example */\n[data-ghl-part="card"] {\n  border-width: 1.5px;\n}`}
          className="w-full rounded-xl border border-slate-200 bg-slate-900 px-3 py-2.5 text-[11.5px] font-mono text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25 resize-y"
        />
      </label>
    </div>
  );
}
