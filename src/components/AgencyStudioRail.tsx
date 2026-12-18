import { useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Info,
  LogIn,
  PanelTop,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  AGENCY_BRAND,
  deriveHarmonizedPalette,
  FONT_OPTIONS,
  GRADIENT_PRESETS,
  normalizeAgencyDomain,
  type AgencyStyleConfig,
  type CornerRadiusPreset,
  type GradientIntensity,
  type GradientType,
  type LoginLayout,
  type SurfaceStyle,
} from '../engine';
import { useThemeStore } from '../state/themeStore';
import { AccordionCard } from './ui/AccordionCard';
import { ColorField } from './ui/ColorField';
import { SegmentedControl } from './ui/SegmentedControl';
import { ToggleSwitch } from './ui/ToggleSwitch';
import { VisualOptionCard } from './ui/VisualOptionCard';

const LOGIN_LAYOUTS: readonly { id: LoginLayout; title: string; desc: string }[] = [
  { id: 'split-brand', title: 'Split Brand', desc: 'Gradient brand hero + clean form' },
  { id: 'glass-card', title: 'Glass Card', desc: 'Centered frosted card on mesh' },
  { id: 'full-gradient', title: 'Full Gradient', desc: 'Immersive brand gradient canvas' },
  { id: 'photo-split', title: 'Photo Split', desc: 'Editorial image panel + form' },
  { id: 'obsidian-dark', title: 'Obsidian Dark', desc: 'Sleek dark-mode agency portal' },
  { id: 'pass-card', title: 'Pass Card', desc: 'Compact executive access card' },
  { id: 'minimal-horizon', title: 'Minimal Horizon', desc: 'Ultra-clean monochrome canvas' },
  { id: 'stacked-showcase', title: 'Stacked Showcase', desc: 'Top brand banner + floating form' },
];

type AgencySectionKey = 'brand' | 'login' | 'agency';

interface FontPickerProps {
  fontId: string;
  onChange: (fontId: string) => void;
}

function FontPicker({ fontId, onChange }: FontPickerProps) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {FONT_OPTIONS.map((font) => {
        const active = fontId === font.id;
        return (
          <button
            key={font.id}
            type="button"
            onClick={() => onChange(font.id)}
            aria-pressed={active}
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
  );
}

function renderLoginLayoutPreview(id: LoginLayout, primary: string, accent: string) {
  const background =
    id === 'obsidian-dark'
      ? '#090D1A'
      : id === 'minimal-horizon'
        ? '#F8FAFC'
        : `linear-gradient(135deg, ${primary}, ${accent})`;

  return (
    <div
      className="h-12 w-full rounded-lg overflow-hidden border border-slate-200/80 flex"
      style={{ background }}
    >
      {id === 'split-brand' || id === 'photo-split' ? (
        <>
          <div className="w-1/2 h-full p-1.5 flex flex-col justify-end">
            <div className="h-1 w-8 rounded bg-white/80" />
          </div>
          <div className="w-1/2 h-full bg-white p-1.5 flex flex-col justify-center gap-1">
            <div className="h-1.5 w-full rounded bg-slate-200" />
            <div className="h-2 w-full rounded" style={{ backgroundColor: primary }} />
          </div>
        </>
      ) : id === 'stacked-showcase' ? (
        <div className="w-full h-full flex flex-col">
          <div className="h-5 w-full" />
          <div className="flex-1 bg-white mx-2 -mt-2 rounded-t-md shadow-xs border border-slate-200" />
        </div>
      ) : (
        <div className="w-full h-full flex items-center justify-center p-2">
          <div
            className={`h-8 w-12 rounded-md border p-1 flex flex-col justify-center gap-1 ${
              id === 'obsidian-dark'
                ? 'bg-slate-900/90 border-white/15'
                : 'bg-white/90 border-white/60'
            }`}
          >
            <div className="h-1 w-full rounded bg-slate-300" />
            <div className="h-1.5 w-full rounded" style={{ backgroundColor: primary }} />
          </div>
        </div>
      )}
    </div>
  );
}

export function AgencyStudioRail() {
  const agencyConfig = useThemeStore((s) => s.agencyConfig);
  const updateAgencyConfig = useThemeStore((s) => s.updateAgencyConfig);

  const [openSections, setOpenSections] = useState<Record<AgencySectionKey, boolean>>({
    brand: true,
    login: true,
    agency: false,
  });
  const [logoStatus, setLogoStatus] = useState<'idle' | 'ok' | 'error'>('idle');

  const toggleSection = (key: AgencySectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const effectiveDomain = normalizeAgencyDomain(
    agencyConfig.brand.domain,
    AGENCY_BRAND.defaultDomain
  );
  const loginEnabled = Boolean(agencyConfig.applyToLogin && agencyConfig.login.enabled);
  const agencyEnabled = Boolean(agencyConfig.applyToAgency);

  const updatePalette = (patch: Partial<AgencyStyleConfig['palette']>) => {
    updateAgencyConfig((prev) => ({
      ...prev,
      palette: { ...prev.palette, ...patch },
    }));
  };

  const updateLogin = (patch: Partial<AgencyStyleConfig['login']>) => {
    updateAgencyConfig((prev) => ({
      ...prev,
      login: { ...prev.login, enabled: true, ...patch },
    }));
  };

  const handleHarmonize = () => {
    const h = deriveHarmonizedPalette(agencyConfig.palette.primary);
    updateAgencyConfig((prev) => ({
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
    <aside
      aria-label="Agency and login customization controls"
      className="w-full lg:w-[376px] lg:shrink-0 lg:h-[calc(100vh-56px)] lg:overflow-y-auto adios-scroll px-3.5 py-4 space-y-2.5 bg-[#EEF3F9] border-t lg:border-t-0 lg:border-r border-slate-200/90"
    >
      {/* Compact Live Summary Strip */}
      <div className="rounded-2xl border border-slate-200/90 bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-slate-800">Agency &amp; Login Status</span>
          <code className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-600 truncate max-w-[170px]">
            {effectiveDomain}
          </code>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
              loginEnabled
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                : 'bg-slate-100 text-slate-600 border border-slate-200/80'
            }`}
          >
            Login: {loginEnabled ? 'Active' : 'Off'}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${
              agencyEnabled
                ? 'bg-blue-50 text-blue-700 border border-blue-200/80'
                : 'bg-slate-100 text-slate-600 border border-slate-200/80'
            }`}
          >
            Agency View: {agencyEnabled ? 'Custom' : 'Native GHL'}
          </span>
        </div>
      </div>

      {/* 1. Agency Brand & White-Label Domain */}
      <AccordionCard
        id="agency-brand"
        title="Agency Brand & White-Label Domain"
        subtitle={`${agencyConfig.brand.name || AGENCY_BRAND.defaultAgencyName} · ${effectiveDomain}`}
        icon={<Building2 className="h-4 w-4" />}
        open={openSections.brand}
        onToggle={() => toggleSection('brand')}
      >
        <div className="space-y-3">
          <label className="block">
            <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
              Agency Name
            </span>
            <input
              type="text"
              value={agencyConfig.brand.name}
              onChange={(e) =>
                updateAgencyConfig((prev) => ({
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
              <span>Agency Logo URL (PNG or SVG)</span>
              {agencyConfig.brand.logoUrl && logoStatus === 'ok' && (
                <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-600">
                  <CheckCircle2 className="h-3 w-3" /> Loaded
                </span>
              )}
              {agencyConfig.brand.logoUrl && logoStatus === 'error' && (
                <span className="inline-flex items-center gap-1 text-[10.5px] text-amber-600">
                  <AlertCircle className="h-3 w-3" /> Fallback monogram active
                </span>
              )}
            </span>
            <input
              type="url"
              value={agencyConfig.brand.logoUrl}
              onChange={(e) => {
                setLogoStatus('idle');
                updateAgencyConfig((prev) => ({
                  ...prev,
                  brand: { ...prev.brand, logoUrl: e.target.value },
                }));
              }}
              placeholder="https://yoursite.com/logo.svg"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[12.5px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
            />
            {agencyConfig.brand.logoUrl && (
              <img
                src={agencyConfig.brand.logoUrl}
                alt=""
                className="hidden"
                onLoad={() => setLogoStatus('ok')}
                onError={() => setLogoStatus('error')}
              />
            )}
          </label>

          <label className="block">
            <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
              White-Label Domain
            </span>
            <input
              type="text"
              value={agencyConfig.brand.domain}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              onChange={(e) =>
                updateAgencyConfig((prev) => ({
                  ...prev,
                  brand: { ...prev.brand, domain: e.target.value },
                }))
              }
              onBlur={(e) => {
                const raw = e.target.value;
                const normalized = raw.trim()
                  ? normalizeAgencyDomain(raw, AGENCY_BRAND.defaultDomain)
                  : '';
                if (normalized !== agencyConfig.brand.domain) {
                  updateAgencyConfig((prev) => ({
                    ...prev,
                    brand: { ...prev.brand, domain: normalized },
                  }));
                }
              }}
              placeholder={AGENCY_BRAND.defaultDomain}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[12.5px] font-mono text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
            />
          </label>

          <div
            role="note"
            className="flex items-start gap-2 rounded-xl border border-blue-200/80 bg-blue-50/70 px-3 py-2.5 text-[11px] text-slate-700 leading-snug"
          >
            <ShieldCheck
              className="h-4 w-4 text-blue-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              All custom themes (login, sub-accounts, and optional agency layout) activate{' '}
              <strong>ONLY</strong> on this domain.{' '}
              <code className="font-mono text-slate-800">app.gohighlevel.com</code> always stays
              native GoHighLevel.
            </span>
          </div>
        </div>
      </AccordionCard>

      {/* 2. Global Custom Login Page */}
      <AccordionCard
        id="agency-login"
        title="Global Custom Login Page"
        subtitle={
          loginEnabled ? `${agencyConfig.login.layout} layout` : 'Disabled · Native GHL login'
        }
        icon={<LogIn className="h-4 w-4" />}
        open={openSections.login}
        onToggle={() => toggleSection('login')}
      >
        <div className="space-y-4">
          <ToggleSwitch
            label="Enable Global Custom Login Page"
            description={`Branded sign-in experience on ${effectiveDomain}/login`}
            checked={loginEnabled}
            onChange={(enabled) =>
              updateAgencyConfig((prev) => ({
                ...prev,
                applyToLogin: enabled,
                login: { ...prev.login, enabled: enabled ? true : prev.login.enabled },
              }))
            }
          />

          {loginEnabled ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                {LOGIN_LAYOUTS.map((opt) => (
                  <VisualOptionCard
                    key={opt.id}
                    selected={agencyConfig.login.layout === opt.id}
                    title={opt.title}
                    description={opt.desc}
                    onClick={() => updateLogin({ layout: opt.id })}
                    preview={renderLoginLayoutPreview(
                      opt.id,
                      agencyConfig.palette.primary,
                      agencyConfig.palette.accent
                    )}
                  />
                ))}
              </div>

              <label className="block">
                <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
                  Headline
                </span>
                <input
                  type="text"
                  value={agencyConfig.login.headline}
                  onChange={(e) => updateLogin({ headline: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
                  Subheadline
                </span>
                <input
                  type="text"
                  value={agencyConfig.login.subheadline}
                  onChange={(e) => updateLogin({ subheadline: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
                  Background Photo URL (optional)
                </span>
                <input
                  type="url"
                  value={agencyConfig.login.photoUrl}
                  onChange={(e) => updateLogin({ photoUrl: e.target.value })}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </label>

              <ToggleSwitch
                label="Hide HighLevel Powered-By Footer"
                checked={agencyConfig.login.hideFooter}
                onChange={(hideFooter) => updateLogin({ hideFooter })}
              />

              {/* Login Brand Colors & Gradients */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-slate-700">
                    Login Colors &amp; Gradient
                  </span>
                  <button
                    type="button"
                    onClick={handleHarmonize}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    Auto-Harmonize
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <ColorField
                    label="Primary"
                    value={agencyConfig.palette.primary}
                    onChange={(primary) => updatePalette({ primary })}
                  />
                  <ColorField
                    label="Accent"
                    value={agencyConfig.palette.accent}
                    onChange={(accent) => updatePalette({ accent })}
                  />
                  <ColorField
                    label="Sidebar / Surface"
                    value={agencyConfig.palette.sidebarBg}
                    onChange={(sidebarBg) => updatePalette({ sidebarBg })}
                  />
                  <ColorField
                    label="Canvas"
                    value={agencyConfig.palette.canvasBg}
                    onChange={(canvasBg) => updatePalette({ canvasBg })}
                  />
                </div>

                <div>
                  <span className="block text-[11px] font-medium text-slate-600 mb-1">
                    Gradient Style
                  </span>
                  <SegmentedControl<GradientType>
                    ariaLabel="Login gradient style"
                    size="sm"
                    value={agencyConfig.gradient.type}
                    onChange={(type) =>
                      updateAgencyConfig((prev) => ({
                        ...prev,
                        gradient: { ...prev.gradient, type },
                      }))
                    }
                    options={[
                      { value: 'linear', label: 'Linear' },
                      { value: 'radial', label: 'Radial' },
                      { value: 'aurora', label: 'Aurora' },
                      { value: 'duotone', label: 'Duotone' },
                    ]}
                  />
                </div>

                {(agencyConfig.gradient.type === 'linear' ||
                  agencyConfig.gradient.type === 'duotone') && (
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                      <span>Gradient Angle</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {agencyConfig.gradient.angle}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      aria-label="Gradient angle"
                      value={agencyConfig.gradient.angle}
                      onChange={(e) =>
                        updateAgencyConfig((prev) => ({
                          ...prev,
                          gradient: { ...prev.gradient, angle: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>
                )}

                <ToggleSwitch
                  label="3rd Midpoint Color Stop"
                  description="Adds multi-stop depth to login mesh backgrounds"
                  checked={agencyConfig.gradient.useMidpoint}
                  onChange={(useMidpoint) =>
                    updateAgencyConfig((prev) => ({
                      ...prev,
                      gradient: { ...prev.gradient, useMidpoint },
                    }))
                  }
                />

                {agencyConfig.gradient.useMidpoint && (
                  <ColorField
                    label="Midpoint Stop"
                    value={agencyConfig.gradient.midpoint}
                    onChange={(midpoint) =>
                      updateAgencyConfig((prev) => ({
                        ...prev,
                        gradient: { ...prev.gradient, midpoint },
                      }))
                    }
                  />
                )}

                <div>
                  <span className="block text-[11px] font-medium text-slate-600 mb-1">
                    Intensity
                  </span>
                  <SegmentedControl<GradientIntensity>
                    ariaLabel="Login gradient intensity"
                    size="sm"
                    value={agencyConfig.gradient.intensity}
                    onChange={(intensity) =>
                      updateAgencyConfig((prev) => ({
                        ...prev,
                        gradient: { ...prev.gradient, intensity },
                      }))
                    }
                    options={[
                      { value: 'subtle', label: 'Subtle' },
                      { value: 'balanced', label: 'Balanced' },
                      { value: 'vivid', label: 'Vivid' },
                    ]}
                  />
                </div>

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
                          updateAgencyConfig((prev) => ({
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

              {/* Card Radius & Typography */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div>
                  <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">
                    Login Card Radius
                  </span>
                  <SegmentedControl<CornerRadiusPreset>
                    ariaLabel="Login card corner radius"
                    size="sm"
                    value={agencyConfig.layout.cornerRadius}
                    onChange={(cornerRadius) =>
                      updateAgencyConfig((prev) => ({
                        ...prev,
                        layout: { ...prev.layout, cornerRadius },
                      }))
                    }
                    options={[
                      { value: 'sharp', label: 'Sharp (8px)' },
                      { value: 'modern', label: 'Modern (13px)' },
                      { value: 'soft', label: 'Soft (18px)' },
                    ]}
                  />
                </div>

                <div>
                  <span className="block text-[11.5px] font-semibold text-slate-700 mb-2">
                    Login Typography
                  </span>
                  <FontPicker
                    fontId={agencyConfig.fontId}
                    onChange={(fontId) => updateAgencyConfig((prev) => ({ ...prev, fontId }))}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3 py-2.5 text-[11px] text-slate-600 leading-snug">
              Turn on <strong>Enable Global Custom Login Page</strong> to style{' '}
              <code className="font-mono text-slate-700">{effectiveDomain}/login</code> with your
              agency brand and gradient presets.
            </div>
          )}
        </div>
      </AccordionCard>

      {/* 3. Agency Dashboard Layout (collapsed by default) */}
      <AccordionCard
        id="agency-layout"
        title="Agency Dashboard Layout"
        subtitle={
          agencyEnabled
            ? `${agencyConfig.layout.navMode === 'topbar' ? 'Top bar' : 'Sidebar'} · Custom active`
            : 'OFF · Native GHL Agency View'
        }
        icon={<PanelTop className="h-4 w-4" />}
        open={openSections.agency}
        onToggle={() => toggleSection('agency')}
      >
        <div className="space-y-3.5">
          <ToggleSwitch
            label="Style Agency View (/agency)"
            description="Applies custom navigation and palette to your agency-level dashboard"
            checked={agencyEnabled}
            onChange={(applyToAgency) =>
              updateAgencyConfig((prev) => ({ ...prev, applyToAgency }))
            }
          />

          {!agencyEnabled ? (
            <div className="flex items-start gap-2 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-2.5 text-[11px] text-slate-600 leading-snug">
              <Info className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Recommended: keep OFF to leave GoHighLevel&apos;s Agency View native and
                uncluttered.
              </span>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex items-start gap-2 rounded-xl border border-amber-200/90 bg-amber-50/80 px-3 py-2.5 text-[11px] text-amber-900 leading-snug">
                <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <code className="font-mono">/agency</code> has no captured preview fixture yet.
                  The preview pane stays on <code className="font-mono">/login</code> — verify{' '}
                  <code className="font-mono">/agency</code> directly on{' '}
                  <code className="font-mono">{effectiveDomain}</code> after deploying.
                </span>
              </div>

              <div>
                <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">
                  Navigation Layout
                </span>
                <SegmentedControl<'sidebar' | 'topbar'>
                  ariaLabel="Agency navigation layout"
                  size="sm"
                  value={agencyConfig.layout.navMode}
                  onChange={(navMode) =>
                    updateAgencyConfig((prev) => ({
                      ...prev,
                      layout: { ...prev.layout, navMode },
                    }))
                  }
                  options={[
                    { value: 'sidebar', label: 'Sidebar Rail' },
                    { value: 'topbar', label: 'Top Navigation Bar' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <ColorField
                  label="Sidebar"
                  value={agencyConfig.palette.sidebarBg}
                  onChange={(sidebarBg) => updatePalette({ sidebarBg })}
                />
                <ColorField
                  label="Page Canvas"
                  value={agencyConfig.palette.canvasBg}
                  onChange={(canvasBg) => updatePalette({ canvasBg })}
                />
                <ColorField
                  label="Primary"
                  value={agencyConfig.palette.primary}
                  onChange={(primary) => updatePalette({ primary })}
                />
                <ColorField
                  label="Accent"
                  value={agencyConfig.palette.accent}
                  onChange={(accent) => updatePalette({ accent })}
                />
              </div>

              <ColorField
                label="Active / Hover Text Accent"
                value={agencyConfig.palette.hoverText}
                onChange={(hoverText) => updatePalette({ hoverText })}
              />

              <div>
                <span className="block text-[11.5px] font-medium text-slate-700 mb-1.5">
                  Card Surface
                </span>
                <SegmentedControl<SurfaceStyle>
                  ariaLabel="Agency card surface style"
                  size="sm"
                  value={agencyConfig.layout.surfaceStyle}
                  onChange={(surfaceStyle) =>
                    updateAgencyConfig((prev) => ({
                      ...prev,
                      layout: { ...prev.layout, surfaceStyle },
                    }))
                  }
                  options={[
                    { value: 'flat', label: 'Flat' },
                    { value: 'elevated', label: 'Elevated' },
                    { value: 'glass', label: 'Frosted Glass' },
                  ]}
                />
              </div>

              <div>
                <span className="block text-[11.5px] font-semibold text-slate-700 mb-2">
                  Agency Typography
                </span>
                <FontPicker
                  fontId={agencyConfig.fontId}
                  onChange={(fontId) => updateAgencyConfig((prev) => ({ ...prev, fontId }))}
                />
              </div>

              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <ToggleSwitch
                  label="Scope Custom CSS to agency theme"
                  description="Wraps rules inside html[data-ag-theme='agency-global']"
                  checked={agencyConfig.customCss.scopeToTheme}
                  onChange={(scopeToTheme) =>
                    updateAgencyConfig((prev) => ({
                      ...prev,
                      customCss: { ...prev.customCss, scopeToTheme },
                    }))
                  }
                />

                <label className="block">
                  <span className="block text-[11.5px] font-medium text-slate-700 mb-1">
                    Custom CSS Override (optional)
                  </span>
                  <textarea
                    rows={4}
                    spellCheck={false}
                    value={agencyConfig.customCss.code}
                    onChange={(e) =>
                      updateAgencyConfig((prev) => ({
                        ...prev,
                        customCss: { ...prev.customCss, code: e.target.value },
                      }))
                    }
                    placeholder={`/* Optional agency-level overrides */\n#sidebar-v2 {\n  /* ... */\n}`}
                    className="w-full rounded-xl border border-slate-200 bg-slate-900 px-3 py-2 text-[11.5px] font-mono text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25 resize-y"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      </AccordionCard>
    </aside>
  );
}
