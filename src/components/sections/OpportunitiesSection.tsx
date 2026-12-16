import type { DealCardStyle, StageHeaderStyle } from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ToggleSwitch } from '../ui/ToggleSwitch';

export function OpportunitiesSection() {
  const opp = useThemeStore((s) => s.config.opportunities);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  return (
    <div className="space-y-3.5">
      <ToggleSwitch
        label="Style Opportunities Board"
        description="Brand pipeline stage headers and Kanban deal cards"
        checked={opp.enabled}
        onChange={(enabled) =>
          updateConfig((prev) => ({
            ...prev,
            opportunities: { ...prev.opportunities, enabled },
          }))
        }
      />

      {opp.enabled && (
        <>
          <div>
            <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">
              Stage Headers
            </span>
            <SegmentedControl<StageHeaderStyle>
              ariaLabel="Stage header style"
              size="sm"
              value={opp.stageHeaderStyle}
              onChange={(stageHeaderStyle) =>
                updateConfig((prev) => ({
                  ...prev,
                  opportunities: { ...prev.opportunities, stageHeaderStyle },
                }))
              }
              options={[
                { value: 'rounded', label: 'Rounded' },
                { value: 'square', label: 'Square' },
                { value: 'pill', label: 'Pill' },
                { value: 'top-line', label: 'Top Line' },
              ]}
            />
          </div>

          <div>
            <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">
              Deal Cards
            </span>
            <SegmentedControl<DealCardStyle>
              ariaLabel="Deal card style"
              size="sm"
              value={opp.dealCardStyle}
              onChange={(dealCardStyle) =>
                updateConfig((prev) => ({
                  ...prev,
                  opportunities: { ...prev.opportunities, dealCardStyle },
                }))
              }
              options={[
                { value: 'accent-edge', label: 'Accent Edge' },
                { value: 'clean-border', label: 'Clean' },
                { value: 'soft-tint', label: 'Soft Tint' },
              ]}
            />
          </div>

          <ToggleSwitch
            label="Progressive Stage Colors"
            description="Interpolates column accents smoothly from Primary to Accent"
            checked={opp.progressiveStageColors}
            onChange={(progressiveStageColors) =>
              updateConfig((prev) => ({
                ...prev,
                opportunities: { ...prev.opportunities, progressiveStageColors },
              }))
            }
          />
        </>
      )}
    </div>
  );
}
