import type { BannerDesign, BannerHeight, BannerLayout } from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ToggleSwitch } from '../ui/ToggleSwitch';
import { VisualOptionCard } from '../ui/VisualOptionCard';

const LAYOUT_CARDS: { id: BannerLayout; title: string; desc: string }[] = [
  { id: 'split', title: 'Split', desc: 'Greeting left, clock & links right' },
  { id: 'centered', title: 'Centered', desc: 'Centered hero with links below' },
  { id: 'compact', title: 'Compact', desc: 'Slim single-row welcome strip' },
  { id: 'spotlight', title: 'Spotlight', desc: 'Clock badge left, greeting right' },
  { id: 'dock', title: 'Floating Dock', desc: 'Glass quick-action dock pill' },
  { id: 'editorial', title: 'Editorial', desc: 'Bold left-aligned agency header' },
];

const DESIGN_CARDS: { id: BannerDesign; title: string }[] = [
  { id: 'brand-gradient', title: 'Brand Gradient' },
  { id: 'aurora-mesh', title: 'Aurora Mesh' },
  { id: 'frosted-glass', title: 'Frosted Glass' },
  { id: 'midnight-grid', title: 'Midnight Grid' },
  { id: 'soft-tint', title: 'Soft Tint' },
  { id: 'waves', title: 'Waves' },
  { id: 'horizon', title: 'Horizon Glow' },
  { id: 'photo', title: 'Photo URL' },
];

export function WelcomeBannerSection() {
  const banner = useThemeStore((s) => s.config.welcomeBanner);
  const primary = useThemeStore((s) => s.config.palette.primary);
  const accent = useThemeStore((s) => s.config.palette.accent);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  const designBg = (d: BannerDesign): string => {
    if (d === 'midnight-grid')
      return `radial-gradient(circle at 80% 20%, ${primary}99, transparent 60%), linear-gradient(135deg, #090D1A, #1E1B4B)`;
    if (d === 'soft-tint') return `linear-gradient(135deg, ${primary}28, ${accent}28)`;
    if (d === 'aurora-mesh')
      return `radial-gradient(circle at 18% 25%, ${primary}, transparent 65%), radial-gradient(circle at 85% 25%, ${accent}, transparent 65%), linear-gradient(135deg, #0F172A, #1E1B4B)`;
    if (d === 'frosted-glass')
      return `linear-gradient(135deg, ${primary}CC, ${accent}B3)`;
    if (d === 'waves')
      return `radial-gradient(120% 80% at 20% 100%, ${accent}99, transparent 55%), linear-gradient(135deg, ${primary}, #0F172A)`;
    if (d === 'horizon')
      return `linear-gradient(180deg, #0F172A 0%, ${primary} 60%, ${accent} 100%)`;
    if (d === 'photo')
      return `linear-gradient(135deg, #1E293B, ${primary}99)`;
    return `linear-gradient(135deg, ${primary}, ${accent})`;
  };

  return (
    <div className="space-y-4">
      <ToggleSwitch
        label="Show Welcome Banner"
        description="Dynamic greeting, live clock & quick-action buttons on Dashboard"
        checked={banner.enabled}
        onChange={(enabled) =>
          updateConfig((prev) => ({
            ...prev,
            welcomeBanner: { ...prev.welcomeBanner, enabled },
          }))
        }
      />

      {banner.enabled && (
        <>
          <div>
            <span className="block text-[11.5px] font-semibold text-slate-700 mb-2">1. Layout</span>
            <div className="grid grid-cols-2 gap-2">
              {LAYOUT_CARDS.map((card) => (
                <VisualOptionCard
                  key={card.id}
                  selected={banner.layout === card.id}
                  title={card.title}
                  description={card.desc}
                  onClick={() =>
                    updateConfig((prev) => ({
                      ...prev,
                      welcomeBanner: { ...prev.welcomeBanner, layout: card.id },
                    }))
                  }
                  preview={
                    <div
                      className="h-11 w-full rounded-lg p-2 flex flex-col justify-center"
                      style={{ background: designBg(banner.design) }}
                    >
                      {card.id === 'centered' ? (
                        <div className="flex flex-col items-center gap-1">
                          <div className="h-1.5 w-14 rounded-full bg-white/90" />
                          <div className="h-1 w-10 rounded-full bg-white/55" />
                          <div className="flex gap-1 mt-0.5">
                            <span className="h-2 w-2 rounded-full bg-white/75" />
                            <span className="h-2 w-2 rounded-full bg-white/75" />
                            <span className="h-2 w-2 rounded-full bg-white/75" />
                          </div>
                        </div>
                      ) : card.id === 'spotlight' ? (
                        <div className="flex items-center gap-2">
                          <div className="h-5 w-8 rounded bg-white/25 border border-white/30" />
                          <div className="flex-1 space-y-1">
                            <div className="h-1.5 w-12 rounded-full bg-white/90" />
                            <div className="h-1 w-8 rounded-full bg-white/60" />
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="space-y-1">
                            <div className="h-1.5 w-12 rounded-full bg-white/90" />
                            <div className="h-1 w-9 rounded-full bg-white/60" />
                          </div>
                          <div className="h-4 w-7 rounded-md bg-white/25 border border-white/30" />
                        </div>
                      )}
                    </div>
                  }
                />
              ))}
            </div>
          </div>

          <div>
            <span className="block text-[11.5px] font-semibold text-slate-700 mb-2">2. Background Design</span>
            <div className="grid grid-cols-2 gap-1.5">
              {DESIGN_CARDS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() =>
                    updateConfig((prev) => ({
                      ...prev,
                      welcomeBanner: { ...prev.welcomeBanner, design: card.id },
                    }))
                  }
                  className={`flex items-center gap-2 rounded-xl border p-1.5 text-left transition-all cursor-pointer ${
                    banner.design === card.id
                      ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-600/15'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <span
                    className="h-7 w-9 shrink-0 rounded-lg border border-black/10"
                    style={{ background: designBg(card.id) }}
                  />
                  <span className="text-[11px] font-medium text-slate-800 truncate">{card.title}</span>
                </button>
              ))}
            </div>
          </div>

          {banner.design === 'photo' && (
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">
                Banner Background Photo URL
              </span>
              <input
                type="url"
                value={banner.photoUrl}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    welcomeBanner: { ...prev.welcomeBanner, photoUrl: e.target.value },
                  }))
                }
                placeholder="https://images.unsplash.com/..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </label>
          )}

          <div>
            <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">Height</span>
            <SegmentedControl<BannerHeight>
              ariaLabel="Banner height"
              size="sm"
              value={banner.height}
              onChange={(height) =>
                updateConfig((prev) => ({
                  ...prev,
                  welcomeBanner: { ...prev.welcomeBanner, height },
                }))
              }
              options={[
                { value: 'compact', label: 'Compact' },
                { value: 'regular', label: 'Regular' },
                { value: 'tall', label: 'Tall' },
              ]}
            />
          </div>

          <label className="block">
            <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
              Subtitle copy <span className="text-slate-400 font-normal">({'{agency}'}, {'{user}'})</span>
            </span>
            <input
              type="text"
              value={banner.subtitle}
              onChange={(e) =>
                updateConfig((prev) => ({
                  ...prev,
                  welcomeBanner: { ...prev.welcomeBanner, subtitle: e.target.value },
                }))
              }
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </label>

          <ToggleSwitch
            label="Show Live Clock"
            checked={banner.showClock}
            onChange={(showClock) =>
              updateConfig((prev) => ({
                ...prev,
                welcomeBanner: { ...prev.welcomeBanner, showClock },
              }))
            }
          />

          <ToggleSwitch
            label="Icon-only Quick Links"
            checked={banner.iconOnlyLinks}
            onChange={(iconOnlyLinks) =>
              updateConfig((prev) => ({
                ...prev,
                welcomeBanner: { ...prev.welcomeBanner, iconOnlyLinks },
              }))
            }
          />
        </>
      )}
    </div>
  );
}
