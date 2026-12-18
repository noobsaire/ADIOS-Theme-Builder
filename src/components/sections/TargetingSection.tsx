import { useEffect, useState } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { extractLocationId } from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ToggleSwitch } from '../ui/ToggleSwitch';

export function TargetingSection() {
  const targeting = useThemeStore((s) => s.config.targeting);
  const domain = useThemeStore((s) => s.config.brand.domain);
  const updateConfig = useThemeStore((s) => s.updateConfig);
  const [rawInput, setRawInput] = useState(targeting.locationId);

  useEffect(() => {
    if (extractLocationId(rawInput) !== targeting.locationId) {
      setRawInput(targeting.locationId);
    }
  }, [targeting.locationId, rawInput]);

  const handleLocationInput = (val: string) => {
    setRawInput(val);
    const extracted = extractLocationId(val);
    updateConfig((prev) => ({
      ...prev,
      targeting: { ...prev.targeting, locationId: extracted },
    }));
  };

  return (
    <div className="space-y-3.5">
      <div>
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">
          Where this theme applies
        </span>
        <SegmentedControl<'all' | 'single'>
          ariaLabel="Targeting scope"
          value={targeting.mode === 'single' ? 'single' : 'all'}
          onChange={(mode) =>
            updateConfig((prev) => ({ ...prev, targeting: { ...prev.targeting, mode } }))
          }
          options={[
            { value: 'all', label: 'All Sub-Accounts' },
            { value: 'single', label: 'One Sub-Account' },
          ]}
        />
      </div>

      {targeting.mode === 'single' ? (
        <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/40 p-3">
          <label className="block">
            <span className="block text-[11.5px] font-semibold text-slate-800 mb-1">
              Location ID or Sub-Account URL
            </span>
            <input
              type="text"
              value={rawInput}
              onChange={(e) => handleLocationInput(e.target.value)}
              placeholder="Paste Location ID or https://app.gohighlevel.com/v2/location/..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-mono text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
            />
          </label>

          {targeting.locationId ? (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>
                Targeting Location ID:{' '}
                <code className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono">
                  {targeting.locationId}
                </code>
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-1.5 text-[11px] text-slate-600">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-blue-600" />
              <span>
                Open any sub-account in GHL and copy the ID after <code>/v2/location/</code> (or paste the entire URL). Single-location themes automatically override an All Sub-Accounts base theme in multi-theme bundles.
              </span>
            </div>
          )}

          <label className="block">
            <span className="block text-[11px] font-medium text-slate-700 mb-1">
              Client Label (optional)
            </span>
            <input
              type="text"
              value={targeting.subAccountLabel}
              onChange={(e) =>
                updateConfig((prev) => ({
                  ...prev,
                  targeting: { ...prev.targeting, subAccountLabel: e.target.value },
                }))
              }
              placeholder="e.g., Rivera Dental VIP"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </label>
        </div>
      ) : (
        <div className="space-y-2.5">
          <ToggleSwitch
            label="Style Agency View"
            description="Apply theme to /agency_dashboard and agency settings"
            checked={targeting.applyToAgency}
            onChange={(applyToAgency) =>
              updateConfig((prev) => ({
                ...prev,
                targeting: { ...prev.targeting, applyToAgency },
              }))
            }
          />
          <ToggleSwitch
            label="Style Login Page"
            description="Apply branded login screen on /login"
            checked={targeting.applyToLogin}
            onChange={(applyToLogin) =>
              updateConfig((prev) => ({
                ...prev,
                targeting: { ...prev.targeting, applyToLogin },
              }))
            }
          />
        </div>
      )}

      <div className="pt-2 border-t border-slate-100">
        <ToggleSwitch
          label="Restrict to Custom App Domain only"
          description={
            domain
              ? `Only activate when hosted on ${domain} (leave off to run on app.gohighlevel.com too)`
              : 'Set a Custom App Domain in Brand first to enable hostname restriction'
          }
          checked={targeting.restrictToDomain}
          onChange={(restrictToDomain) =>
            updateConfig((prev) => ({
              ...prev,
              targeting: { ...prev.targeting, restrictToDomain },
            }))
          }
        />
      </div>
    </div>
  );
}
