import type { CornerRadiusPreset, MotionPreset, SurfaceStyle } from '../../engine';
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

      <div className="pt-2 border-t border-slate-200/80 space-y-3">
        <div>
          <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">
            Motion &amp; Transition Effects
          </span>
          <SegmentedControl<MotionPreset>
            ariaLabel="Motion preset"
            size="sm"
            value={layout.motionPreset}
            onChange={(motionPreset) =>
              updateConfig((prev) => ({ ...prev, layout: { ...prev.layout, motionPreset } }))
            }
            options={[
              { value: 'none', label: 'None' },
              { value: 'subtle', label: 'Subtle' },
              { value: 'smooth', label: 'Smooth' },
              { value: 'energetic', label: 'Energetic' },
            ]}
          />
        </div>

        <div
          className={`space-y-2.5 transition-opacity ${
            layout.motionPreset === 'none' ? 'opacity-50 pointer-events-none' : ''
          }`}
        >
          <ToggleSwitch
            label="Card Hover Lift"
            description="Subtle elevation and border highlight on hover"
            checked={layout.cardHoverLift}
            onChange={(cardHoverLift) =>
              updateConfig((prev) => ({ ...prev, layout: { ...prev.layout, cardHoverLift } }))
            }
          />

          <ToggleSwitch
            label="Route Entrance Transitions"
            description="Smooth fade-slide when switching GHL pages"
            checked={layout.routeTransitions}
            onChange={(routeTransitions) =>
              updateConfig((prev) => ({ ...prev, layout: { ...prev.layout, routeTransitions } }))
            }
          />

          <ToggleSwitch
            label="Button Micro-Interactions"
            description="Tactile hover lift and press feedback on buttons"
            checked={layout.buttonMicroInteractions}
            onChange={(buttonMicroInteractions) =>
              updateConfig((prev) => ({
                ...prev,
                layout: { ...prev.layout, buttonMicroInteractions },
              }))
            }
          />

          <ToggleSwitch
            label="Sidebar Hover Slide"
            description="Gentle horizontal nudge on sidebar nav links"
            checked={layout.navHoverSlide}
            onChange={(navHoverSlide) =>
              updateConfig((prev) => ({ ...prev, layout: { ...prev.layout, navHoverSlide } }))
            }
          />
        </div>
      </div>
    </div>
  );
}
