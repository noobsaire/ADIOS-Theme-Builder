import { useMemo } from 'react';
import { RotateCcw, Sparkles, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  computeThemeTokens,
  deriveHarmonizedPalette,
  FONT_OPTIONS,
  GRADIENT_PRESETS,
  type GradientIntensity,
  type GradientType,
} from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { ColorField } from '../ui/ColorField';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ToggleSwitch } from '../ui/ToggleSwitch';

export function ColorsSection() {
  const config = useThemeStore((s) => s.config);
  const updateConfig = useThemeStore((s) => s.updateConfig);
  const resetToTemplateColors = useThemeStore((s) => s.resetToTemplateColors);

  const tokens = useMemo(() => computeThemeTokens(config), [config]);

  const handleHarmonize = () => {
    const h = deriveHarmonizedPalette(config.palette.primary);
    updateConfig((prev) => ({
      ...prev,
      palette: {
        ...prev.palette,
        accent: h.accent,
        hoverText: h.hoverText,
      },
      gradient: {
        ...prev.gradient,
        midpoint: h.midpoint,
      },
    }));
  };

  return (
    <div className="space-y-4">
      {/* Core Palette */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11.5px] font-semibold text-slate-700">Brand Palette</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleHarmonize}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
            >
              <Sparkles className="h-3 w-3" />
              Auto-Harmonize
            </button>
            <button
              type="button"
              onClick={resetToTemplateColors}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200/80 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <ColorField
            label="Primary"
            value={config.palette.primary}
            onChange={(primary) =>
              updateConfig((prev) => ({ ...prev, palette: { ...prev.palette, primary } }))
            }
          />
          <ColorField
            label="Accent"
            value={config.palette.accent}
            onChange={(accent) =>
              updateConfig((prev) => ({ ...prev, palette: { ...prev.palette, accent } }))
            }
          />
          <ColorField
            label="Sidebar"
            value={config.palette.sidebarBg}
            onChange={(sidebarBg) =>
              updateConfig((prev) => ({ ...prev, palette: { ...prev.palette, sidebarBg } }))
            }
          />
          <ColorField
            label="Page Canvas"
            value={config.palette.canvasBg}
            onChange={(canvasBg) =>
              updateConfig((prev) => ({ ...prev, palette: { ...prev.palette, canvasBg } }))
            }
          />
        </div>
        <div className="mt-2.5">
          <ColorField
            label="Active / Hover Text Accent"
            value={config.palette.hoverText}
            onChange={(hoverText) =>
              updateConfig((prev) => ({ ...prev, palette: { ...prev.palette, hoverText } }))
            }
          />
        </div>
      </div>

      {/* WCAG Contrast Health Bar */}
      <div className="rounded-xl border border-slate-200/90 bg-slate-50/75 p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold text-slate-700">Auto-Contrast Health (WCAG)</span>
          <span className="text-[10px] font-medium text-slate-500">
            {tokens.sidebarIsDark ? 'Dark rail' : 'Light rail'}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: 'Button', check: tokens.contrastReport.primaryButton },
            { label: 'Sidebar', check: tokens.contrastReport.sidebarText },
            { label: 'Banner', check: tokens.contrastReport.bannerText },
          ].map(({ label, check }) => (
            <div
              key={label}
              className={`flex flex-col items-center justify-center rounded-lg px-2 py-1.5 text-center border ${
                check.passAA
                  ? 'bg-emerald-50/80 border-emerald-200/80 text-emerald-800'
                  : 'bg-amber-50/80 border-amber-200/80 text-amber-800'
              }`}
            >
              <span className="text-[10px] font-semibold leading-tight opacity-85">{label}</span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold mt-0.5">
                {check.passAA ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
                )}
                {check.ratio}:1
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Gradient Studio */}
      <div className="space-y-2.5 pt-1 border-t border-slate-100">
        <span className="block text-[11.5px] font-semibold text-slate-700">Gradient Studio (OKLAB)</span>

        <SegmentedControl<GradientType>
          ariaLabel="Gradient type"
          size="sm"
          value={config.gradient.type}
          onChange={(type) =>
            updateConfig((prev) => ({ ...prev, gradient: { ...prev.gradient, type } }))
          }
          options={[
            { value: 'linear', label: 'Linear' },
            { value: 'radial', label: 'Radial' },
            { value: 'aurora', label: 'Aurora' },
            { value: 'duotone', label: 'Duotone' },
          ]}
        />

        {(config.gradient.type === 'linear' || config.gradient.type === 'duotone') && (
          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
              <span>Gradient Angle</span>
              <span className="font-mono font-semibold text-slate-800">{config.gradient.angle}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              value={config.gradient.angle}
              onChange={(e) =>
                updateConfig(
                  (prev) => ({
                    ...prev,
                    gradient: { ...prev.gradient, angle: Number(e.target.value) },
                  }),
                  true
                )
              }
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>
        )}

        <ToggleSwitch
          label="3rd Midpoint Color Stop"
          description="Adds richer multi-stop depth to banners and meshes"
          checked={config.gradient.useMidpoint}
          onChange={(useMidpoint) =>
            updateConfig((prev) => ({ ...prev, gradient: { ...prev.gradient, useMidpoint } }))
          }
        />

        {config.gradient.useMidpoint && (
          <ColorField
            label="Midpoint Stop"
            value={config.gradient.midpoint}
            onChange={(midpoint) =>
              updateConfig((prev) => ({ ...prev, gradient: { ...prev.gradient, midpoint } }))
            }
          />
        )}

        <div>
          <span className="block text-[11px] font-medium text-slate-600 mb-1">Intensity</span>
          <SegmentedControl<GradientIntensity>
            ariaLabel="Gradient intensity"
            size="sm"
            value={config.gradient.intensity}
            onChange={(intensity) =>
              updateConfig((prev) => ({ ...prev, gradient: { ...prev.gradient, intensity } }))
            }
            options={[
              { value: 'subtle', label: 'Subtle' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'vivid', label: 'Vivid' },
            ]}
          />
        </div>

        {/* 8 Gradient Presets */}
        <div>
          <span className="block text-[11px] font-medium text-slate-600 mb-1.5">
            One-Click Gradient Presets
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {GRADIENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.name}
                onClick={() =>
                  updateConfig((prev) => ({
                    ...prev,
                    palette: {
                      ...prev.palette,
                      primary: preset.primary,
                      accent: preset.accent,
                    },
                    gradient: {
                      ...prev.gradient,
                      type: preset.type,
                      angle: preset.angle,
                      useMidpoint: preset.useMidpoint,
                      midpoint: preset.midpoint,
                    },
                  }))
                }
                className="group flex flex-col items-center gap-1 rounded-xl border border-slate-200 p-1 hover:border-blue-400 transition-all cursor-pointer"
              >
                <span
                  className="block h-6 w-full rounded-lg shadow-2xs"
                  style={{
                    background: `linear-gradient(${preset.angle}deg, ${preset.primary}, ${
                      preset.useMidpoint ? `${preset.midpoint}, ` : ''
                    }${preset.accent})`,
                  }}
                />
                <span className="text-[9.5px] font-medium text-slate-600 truncate w-full text-center">
                  {preset.name.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Typography */}
      <div className="pt-1 border-t border-slate-100">
        <span className="block text-[11.5px] font-semibold text-slate-700 mb-2">Typography</span>
        <div className="grid grid-cols-2 gap-1.5">
          {FONT_OPTIONS.map((font) => {
            const active = config.fontId === font.id;
            return (
              <button
                key={font.id}
                type="button"
                onClick={() => updateConfig((prev) => ({ ...prev, fontId: font.id }))}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-600/15'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <span
                  className="text-[16px] font-bold text-slate-800 shrink-0"
                  style={{ fontFamily: font.cssFamily }}
                >
                  Aa
                </span>
                <span className="min-w-0">
                  <span className="block text-[11.5px] font-semibold text-slate-900 truncate">
                    {font.label}
                  </span>
                  <span className="block text-[10px] text-slate-500 truncate">{font.sample}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
