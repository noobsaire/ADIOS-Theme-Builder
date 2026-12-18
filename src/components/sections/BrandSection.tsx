import { useState } from 'react';
import { AlertCircle, CheckCircle2, Globe } from 'lucide-react';
import { AGENCY_BRAND } from '../../config/agencyBrand';
import { normalizeAgencyDomain } from '../../engine';
import { useThemeStore } from '../../state/themeStore';

export function BrandSection() {
  const brand = useThemeStore((s) => s.config.brand);
  const agencyDomainRaw = useThemeStore((s) => s.agencyConfig.brand.domain);
  const updateConfig = useThemeStore((s) => s.updateConfig);
  const setWorkspaceMode = useThemeStore((s) => s.setWorkspaceMode);
  const [logoStatus, setLogoStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const agencyDomain = normalizeAgencyDomain(agencyDomainRaw, AGENCY_BRAND.defaultDomain);

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
          Agency / Sub-Account Display Name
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
          placeholder={AGENCY_BRAND.defaultAgencyName}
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

      <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-[11px] text-slate-600 leading-snug">
        <Globe className="h-3.5 w-3.5 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          Global white-label domain (
          <code className="font-mono text-slate-700">{agencyDomain}</code>) is owned
          once in{' '}
          <button
            type="button"
            onClick={() => setWorkspaceMode('agency')}
            className="font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
          >
            Agency &amp; Login
          </button>
          .
        </div>
      </div>
    </div>
  );
}
