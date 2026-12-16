import type { ButtonStyle } from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { ColorField } from '../ui/ColorField';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ToggleSwitch } from '../ui/ToggleSwitch';

export function ButtonsPrivacySection() {
  const bp = useThemeStore((s) => s.config.buttonsPrivacy);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  return (
    <div className="space-y-3.5">
      <div>
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">Button Style</span>
        <SegmentedControl<ButtonStyle>
          ariaLabel="Button style"
          size="sm"
          value={bp.buttonStyle}
          onChange={(buttonStyle) =>
            updateConfig((prev) => ({
              ...prev,
              buttonsPrivacy: { ...prev.buttonsPrivacy, buttonStyle },
            }))
          }
          options={[
            { value: 'solid', label: 'Solid' },
            { value: 'gradient', label: 'Gradient' },
            { value: 'outline', label: 'Outline' },
            { value: 'glass', label: 'Glass' },
          ]}
        />
      </div>

      <ToggleSwitch
        label="Sync Button Color with Primary"
        checked={bp.syncButtonWithPrimary}
        onChange={(syncButtonWithPrimary) =>
          updateConfig((prev) => ({
            ...prev,
            buttonsPrivacy: { ...prev.buttonsPrivacy, syncButtonWithPrimary },
          }))
        }
      />

      {!bp.syncButtonWithPrimary && (
        <ColorField
          label="Custom Button Color"
          value={bp.buttonColor}
          onChange={(buttonColor) =>
            updateConfig((prev) => ({
              ...prev,
              buttonsPrivacy: { ...prev.buttonsPrivacy, buttonColor },
            }))
          }
        />
      )}

      <div className="pt-2 border-t border-slate-100">
        <ToggleSwitch
          label="Privacy Eye Header Button"
          description="Adds a 1-click button in GHL's top bar to blur client names, emails, phones, and revenue for screen-shares"
          checked={bp.privacyEyeEnabled}
          onChange={(privacyEyeEnabled) =>
            updateConfig((prev) => ({
              ...prev,
              buttonsPrivacy: { ...prev.buttonsPrivacy, privacyEyeEnabled },
            }))
          }
        />
      </div>
    </div>
  );
}
