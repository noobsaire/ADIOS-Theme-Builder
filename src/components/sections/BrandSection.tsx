import { useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { useThemeStore } from '../../state/themeStore';

export function BrandSection() {
  const brand = useThemeStore((s) => s.config.brand);
  const updateConfig = useThemeStore((s) => s.updateConfig);
  const [logoStatus, setLogoStatus] = useState<'idle' | 'ok' | 'error'>('idle');

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
          Agency / Business name
        </span>
        <input
          type="text"
          value={brand.name}
          onChange={(e) =>
            updateConfig((prev) => ({
              ...prev,
              brand: { ...prev.brand, name: e.target.value },
            }))
          }
          placeholder="AD-IOS Digital"
          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[12.5px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
        />
      </label>

      <label className="block">
        <span className="flex items-center justify-between text-[11.5px] font-medium text-slate-700 mb-1">
          <span>Logo URL (PNG or SVG)</span>
          {brand.logoUrl && logoStatus === 'ok' && (
            <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-600">
              <CheckCircle2 className="h-3 w-3" /> Loaded
            </span>
          )}
          {brand.logoUrl && logoStatus === 'error' && (
            <span className="inline-flex items-center gap-1 text-[10.5px] text-amber-600">
              <AlertCircle className="h-3 w-3" /> Fallback monogram active
            </span>
          )}
        </span>
        <input
          type="url"
          value={brand.logoUrl}
          onChange={(e) => {
            setLogoStatus('idle');
            updateConfig((prev) => ({
              ...prev,
              brand: { ...prev.brand, logoUrl: e.target.value },
            }));
          }}
          placeholder="https://yoursite.com/logo.svg"
          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[12.5px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
        />
        {brand.logoUrl && (
          <img
            src={brand.logoUrl}
            alt=""
            className="hidden"
            onLoad={() => setLogoStatus('ok')}
            onError={() => setLogoStatus('error')}
          />
        )}
      </label>

      <label className="block">
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
          Custom App Domain
        </span>
        <input
          type="text"
          value={brand.domain}
          onChange={(e) =>
            updateConfig((prev) => ({
              ...prev,
              brand: { ...prev.brand, domain: e.target.value },
            }))
          }
          placeholder="app.ad-ios.io"
          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[12.5px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
        />
        <span className="block text-[10.5px] text-slate-500 mt-1">
          Shown in the preview browser bar and Login page. Optional hostname restriction can be toggled in Targeting.
        </span>
      </label>
    </div>
  );
}
