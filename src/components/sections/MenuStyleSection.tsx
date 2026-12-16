import type { ActiveIndicator, IconSize, IconStyle } from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { SegmentedControl } from '../ui/SegmentedControl';
import { VisualOptionCard } from '../ui/VisualOptionCard';

const SWATCH_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EC4899'];

export function MenuStyleSection() {
  const menuStyle = useThemeStore((s) => s.config.menuStyle);
  const primary = useThemeStore((s) => s.config.palette.primary);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  const iconOptions: { id: IconStyle; title: string; desc: string }[] = [
    { id: 'outline', title: 'Minimal Outline', desc: 'Clean monochrome stroke icons' },
    { id: 'brand', title: 'Brand Color', desc: 'Tinted with your primary color' },
    { id: 'spectrum', title: 'Spectrum', desc: 'Distinct color per GHL module' },
    { id: 'tiles', title: 'Color Tiles', desc: 'White glyphs on flat color badges' },
    { id: 'tiles3d', title: '3D Glossy Tiles', desc: 'Depth-shaded gradient badges' },
  ];

  return (
    <div className="space-y-4">
      <div>
        <span className="block text-[11.5px] font-medium text-slate-700 mb-2">Icon Style</span>
        <div className="grid grid-cols-2 gap-2">
          {iconOptions.map((opt) => (
            <VisualOptionCard
              key={opt.id}
              selected={menuStyle.iconStyle === opt.id}
              title={opt.title}
              description={opt.desc}
              onClick={() =>
                updateConfig((prev) => ({
                  ...prev,
                  menuStyle: { ...prev.menuStyle, iconStyle: opt.id },
                }))
              }
              preview={
                <div className="flex items-center justify-center gap-1.5 py-2.5 px-1 bg-slate-50 rounded-lg border border-slate-100">
                  {SWATCH_COLORS.map((c, idx) => {
                    if (opt.id === 'outline') {
                      return (
                        <span
                          key={idx}
                          className="h-5 w-5 rounded-md border-2 border-slate-400"
                        />
                      );
                    }
                    if (opt.id === 'brand') {
                      return (
                        <span
                          key={idx}
                          className="h-5 w-5 rounded-md border-2"
                          style={{ borderColor: primary }}
                        />
                      );
                    }
                    if (opt.id === 'spectrum') {
                      return (
                        <span
                          key={idx}
                          className="h-5 w-5 rounded-md border-2"
                          style={{ borderColor: c }}
                        />
                      );
                    }
                    if (opt.id === 'tiles') {
                      return (
                        <span
                          key={idx}
                          className="h-5 w-5 rounded-md flex items-center justify-center"
                          style={{ backgroundColor: c }}
                        >
                          <span className="h-2 w-2 rounded-xs bg-white" />
                        </span>
                      );
                    }
                    return (
                      <span
                        key={idx}
                        className="h-5 w-5 rounded-md flex items-center justify-center shadow-sm"
                        style={{
                          background: `linear-gradient(145deg, ${c}, #0F172A)`,
                          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.4), 0 2px 6px ${c}55`,
                        }}
                      >
                        <span className="h-2 w-2 rounded-xs bg-white" />
                      </span>
                    );
                  })}
                </div>
              }
            />
          ))}
        </div>
      </div>

      <div>
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">Icon Size</span>
        <SegmentedControl<IconSize>
          ariaLabel="Menu icon size"
          size="sm"
          value={menuStyle.iconSize}
          onChange={(iconSize) =>
            updateConfig((prev) => ({ ...prev, menuStyle: { ...prev.menuStyle, iconSize } }))
          }
          options={[
            { value: 'sm', label: 'Small' },
            { value: 'md', label: 'Medium' },
            { value: 'lg', label: 'Large' },
          ]}
        />
      </div>

      <div>
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">
          Active Menu Item
        </span>
        <SegmentedControl<ActiveIndicator>
          ariaLabel="Active menu indicator"
          size="sm"
          value={menuStyle.activeIndicator}
          onChange={(activeIndicator) =>
            updateConfig((prev) => ({
              ...prev,
              menuStyle: { ...prev.menuStyle, activeIndicator },
            }))
          }
          options={[
            { value: 'pill', label: 'Pill' },
            { value: 'bar', label: 'Bar' },
            { value: 'tint', label: 'Tint' },
            { value: 'glow', label: 'Glow' },
          ]}
        />
      </div>
    </div>
  );
}
