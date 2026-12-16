import type { CornerRadiusPreset, SurfaceStyle } from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ToggleSwitch } from '../ui/ToggleSwitch';

export function LayoutSection() {
  const layout = useThemeStore((s) => s.config.layout);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  return (
    <div className="space-y-3.5">
      <div>
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">
          Navigation Layout
        </span>
        <SegmentedControl<'sidebar' | 'topbar'>
          ariaLabel="Navigation layout"
          value={layout.navMode}
          onChange={(navMode) =>
            updateConfig((prev) => ({ ...prev, layout: { ...prev.layout, navMode } }))
          }
          options={[
            { value: 'sidebar', label: 'Sidebar Rail' },
            { value: 'topbar', label: 'Top Navigation Bar' },
          ]}
        />
      </div>

      <ToggleSwitch
        label="Hover Flyout Sub-Menus"
        description="Hovering nav items pops out quick GHL sub-routes"
        checked={layout.hoverFlyouts}
        onChange={(hoverFlyouts) =>
          updateConfig((prev) => ({ ...prev, layout: { ...prev.layout, hoverFlyouts } }))
        }
      />

      <ToggleSwitch
        label="Ambient Shimmer Effects"
        description="Subtle light sweep on primary CTAs (motion-safe)"
        checked={layout.ambientShimmer}
        onChange={(ambientShimmer) =>
          updateConfig((prev) => ({ ...prev, layout: { ...prev.layout, ambientShimmer } }))
        }
      />

      <div>
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">Corner Radius</span>
        <SegmentedControl<CornerRadiusPreset>
          ariaLabel="Corner radius"
          size="sm"
          value={layout.cornerRadius}
          onChange={(cornerRadius) =>
            updateConfig((prev) => ({ ...prev, layout: { ...prev.layout, cornerRadius } }))
          }
          options={[
            { value: 'sharp', label: 'Sharp (6px)' },
            { value: 'modern', label: 'Modern (12px)' },
            { value: 'soft', label: 'Soft (18px)' },
          ]}
        />
      </div>

      <div>
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">Card Surface</span>
        <SegmentedControl<SurfaceStyle>
          ariaLabel="Card surface style"
          size="sm"
          value={layout.surfaceStyle}
          onChange={(surfaceStyle) =>
            updateConfig((prev) => ({ ...prev, layout: { ...prev.layout, surfaceStyle } }))
          }
          options={[
            { value: 'flat', label: 'Flat' },
            { value: 'elevated', label: 'Elevated' },
            { value: 'glass', label: 'Frosted Glass' },
          ]}
        />
      </div>
    </div>
  );
}
