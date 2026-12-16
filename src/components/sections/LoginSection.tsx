import type { LoginLayout } from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { ToggleSwitch } from '../ui/ToggleSwitch';
import { VisualOptionCard } from '../ui/VisualOptionCard';

const LOGIN_LAYOUTS: { id: LoginLayout; title: string; desc: string }[] = [
  { id: 'split-brand', title: 'Split Brand', desc: 'Gradient brand hero + clean form' },
  { id: 'glass-card', title: 'Glass Card', desc: 'Centered frosted card on mesh' },
  { id: 'full-gradient', title: 'Full Gradient', desc: 'Immersive brand gradient canvas' },
  { id: 'photo-split', title: 'Photo Split', desc: 'Editorial image panel + form' },
  { id: 'obsidian-dark', title: 'Obsidian Dark', desc: 'Sleek dark-mode agency portal' },
  { id: 'pass-card', title: 'Pass Card', desc: 'Compact executive access card' },
  { id: 'minimal-horizon', title: 'Minimal Horizon', desc: 'Ultra-clean monochrome canvas' },
  { id: 'stacked-showcase', title: 'Stacked Showcase', desc: 'Top brand banner + floating form' },
];

export function LoginSection() {
  const login = useThemeStore((s) => s.config.login);
  const primary = useThemeStore((s) => s.config.palette.primary);
  const accent = useThemeStore((s) => s.config.palette.accent);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  return (
    <div className="space-y-4">
      <ToggleSwitch
        label="Customize Login Page"
        description="Branded agency sign-in screen for your white-label portal"
        checked={login.enabled}
        onChange={(enabled) =>
          updateConfig((prev) => ({ ...prev, login: { ...prev.login, enabled } }))
        }
      />

      {login.enabled && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {LOGIN_LAYOUTS.map((opt) => (
              <VisualOptionCard
                key={opt.id}
                selected={login.layout === opt.id}
                title={opt.title}
                description={opt.desc}
                onClick={() =>
                  updateConfig((prev) => ({ ...prev, login: { ...prev.login, layout: opt.id } }))
                }
                preview={
                  <div
                    className="h-12 w-full rounded-lg overflow-hidden border border-slate-200/80 flex"
                    style={{
                      background:
                        opt.id === 'obsidian-dark'
                          ? '#090D1A'
                          : opt.id === 'minimal-horizon'
                            ? '#F8FAFC'
                            : `linear-gradient(135deg, ${primary}, ${accent})`,
                    }}
                  >
                    {opt.id === 'split-brand' || opt.id === 'photo-split' ? (
                      <>
                        <div className="w-1/2 h-full p-1.5 flex flex-col justify-end">
                          <div className="h-1 w-8 rounded bg-white/80" />
                        </div>
                        <div className="w-1/2 h-full bg-white p-1.5 flex flex-col justify-center gap-1">
                          <div className="h-1.5 w-full rounded bg-slate-200" />
                          <div className="h-2 w-full rounded" style={{ backgroundColor: primary }} />
                        </div>
                      </>
                    ) : opt.id === 'stacked-showcase' ? (
                      <div className="w-full h-full flex flex-col">
                        <div className="h-5 w-full" />
                        <div className="flex-1 bg-white mx-2 -mt-2 rounded-t-md shadow-xs border border-slate-200" />
                      </div>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-2">
                        <div
                          className={`h-8 w-12 rounded-md border p-1 flex flex-col justify-center gap-1 ${
                            opt.id === 'obsidian-dark'
                              ? 'bg-slate-900/90 border-white/15'
                              : 'bg-white/90 border-white/60'
                          }`}
                        >
                          <div className="h-1 w-full rounded bg-slate-300" />
                          <div className="h-1.5 w-full rounded" style={{ backgroundColor: primary }} />
                        </div>
                      </div>
                    )}
                  </div>
                }
              />
            ))}
          </div>

          <label className="block">
            <span className="block text-[11.5px] font-medium text-slate-700 mb-1">Headline</span>
            <input
              type="text"
              value={login.headline}
              onChange={(e) =>
                updateConfig((prev) => ({ ...prev, login: { ...prev.login, headline: e.target.value } }))
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-[11.5px] font-medium text-slate-700 mb-1">Subheadline</span>
            <input
              type="text"
              value={login.subheadline}
              onChange={(e) =>
                updateConfig((prev) => ({
                  ...prev,
                  login: { ...prev.login, subheadline: e.target.value },
                }))
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
              Background Photo URL (optional)
            </span>
            <input
              type="url"
              value={login.photoUrl}
              onChange={(e) =>
                updateConfig((prev) => ({ ...prev, login: { ...prev.login, photoUrl: e.target.value } }))
              }
              placeholder="https://images.unsplash.com/..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </label>

          <ToggleSwitch
            label="Hide HighLevel Powered-By Footer"
            checked={login.hideFooter}
            onChange={(hideFooter) =>
              updateConfig((prev) => ({ ...prev, login: { ...prev.login, hideFooter } }))
            }
          />
        </>
      )}
    </div>
  );
}
