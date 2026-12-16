import {
  Building2,
  Code2,
  Crosshair,
  Kanban,
  LayoutGrid,
  ListChecks,
  LogIn,
  Palette,
  PanelTop,
  Shield,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { getTemplateById } from '../engine';
import { useThemeStore, type SectionId } from '../state/themeStore';
import { AccordionCard } from './ui/AccordionCard';
import { ToggleSwitch } from './ui/ToggleSwitch';
import { TemplateSection } from './sections/TemplateSection';
import { BrandSection } from './sections/BrandSection';
import { ColorsSection } from './sections/ColorsSection';
import { LayoutSection } from './sections/LayoutSection';
import { MenuStyleSection } from './sections/MenuStyleSection';
import { MenuEditorSection } from './sections/MenuEditorSection';
import { WelcomeBannerSection } from './sections/WelcomeBannerSection';
import { LoginSection } from './sections/LoginSection';
import { OpportunitiesSection } from './sections/OpportunitiesSection';
import { ButtonsPrivacySection } from './sections/ButtonsPrivacySection';
import { TargetingSection } from './sections/TargetingSection';
import { CustomCssSection } from './sections/CustomCssSection';

interface SettingsRailProps {
  onOpenTemplates: () => void;
}

export function SettingsRail({ onOpenTemplates }: SettingsRailProps) {
  const config = useThemeStore((s) => s.config);
  const openSectionId = useThemeStore((s) => s.openSectionId);
  const setOpenSection = useThemeStore((s) => s.setOpenSection);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  const tpl = getTemplateById(config.templateId);
  const visibleMenuCount = config.menuItems.filter((m) => m.visible).length;

  const isOpen = (id: SectionId) => openSectionId === id;

  return (
    <aside
      aria-label="Theme customization controls"
      className="w-full lg:w-[376px] lg:shrink-0 lg:h-[calc(100vh-56px)] lg:overflow-y-auto adios-scroll px-3.5 py-4 space-y-2.5 bg-[#EEF3F9] border-t lg:border-t-0 lg:border-r border-slate-200/90"
    >
      <AccordionCard
        id="template"
        title="Template"
        subtitle={`${tpl?.name ?? 'Custom'} · ${tpl?.category ?? 'signature'}`}
        icon={<LayoutGrid className="h-4 w-4" />}
        open={isOpen('template')}
        onToggle={() => setOpenSection('template')}
      >
        <TemplateSection onOpenTemplates={onOpenTemplates} />
      </AccordionCard>

      <AccordionCard
        id="brand"
        title="Brand Identity"
        subtitle={`${config.brand.name || 'Agency'} · ${config.brand.domain || 'custom domain'}`}
        icon={<Building2 className="h-4 w-4" />}
        open={isOpen('brand')}
        onToggle={() => setOpenSection('brand')}
      >
        <BrandSection />
      </AccordionCard>

      <AccordionCard
        id="colors"
        title="Colors & Gradient Studio"
        subtitle={`${config.palette.primary} → ${config.palette.accent} · ${config.gradient.type}`}
        icon={<Palette className="h-4 w-4" />}
        open={isOpen('colors')}
        onToggle={() => setOpenSection('colors')}
      >
        <ColorsSection />
      </AccordionCard>

      <AccordionCard
        id="layout"
        title="Layout & Effects"
        subtitle={`${config.layout.navMode === 'topbar' ? 'Top bar' : 'Sidebar'} · ${
          config.layout.hoverFlyouts ? 'Flyouts on' : 'Standard nav'
        }`}
        icon={<PanelTop className="h-4 w-4" />}
        open={isOpen('layout')}
        onToggle={() => setOpenSection('layout')}
      >
        <LayoutSection />
      </AccordionCard>

      <AccordionCard
        id="menuStyle"
        title="Navigation Menu Style"
        subtitle={`${config.menuStyle.iconStyle} · ${config.menuStyle.activeIndicator} active`}
        icon={<Sliders className="h-4 w-4" />}
        open={isOpen('menuStyle')}
        onToggle={() => setOpenSection('menuStyle')}
      >
        <MenuStyleSection />
      </AccordionCard>

      <AccordionCard
        id="menuEditor"
        title="Menu Editor"
        subtitle={`${visibleMenuCount} of ${config.menuItems.length} items visible`}
        icon={<ListChecks className="h-4 w-4" />}
        open={isOpen('menuEditor')}
        onToggle={() => setOpenSection('menuEditor')}
      >
        <MenuEditorSection />
      </AccordionCard>

      <AccordionCard
        id="welcome"
        title="Welcome Banner"
        subtitle={
          config.welcomeBanner.enabled
            ? `${config.welcomeBanner.layout} · ${config.welcomeBanner.design}`
            : 'Disabled'
        }
        icon={<Sparkles className="h-4 w-4" />}
        open={isOpen('welcome')}
        onToggle={() => setOpenSection('welcome')}
        headerAction={
          <ToggleSwitch
            ariaLabel="Toggle welcome banner"
            checked={config.welcomeBanner.enabled}
            onChange={(enabled) =>
              updateConfig((prev) => ({
                ...prev,
                welcomeBanner: { ...prev.welcomeBanner, enabled },
              }))
            }
          />
        }
      >
        <WelcomeBannerSection />
      </AccordionCard>

      <AccordionCard
        id="login"
        title="Login Page Studio"
        subtitle={config.login.enabled ? `${config.login.layout} layout` : 'Default GHL login'}
        icon={<LogIn className="h-4 w-4" />}
        open={isOpen('login')}
        onToggle={() => setOpenSection('login')}
        headerAction={
          <ToggleSwitch
            ariaLabel="Toggle login page customization"
            checked={config.login.enabled}
            onChange={(enabled) =>
              updateConfig((prev) => ({ ...prev, login: { ...prev.login, enabled } }))
            }
          />
        }
      >
        <LoginSection />
      </AccordionCard>

      <AccordionCard
        id="opportunities"
        title="Opportunities Board"
        subtitle={
          config.opportunities.enabled
            ? `${config.opportunities.stageHeaderStyle} headers · ${config.opportunities.dealCardStyle}`
            : 'Default board'
        }
        icon={<Kanban className="h-4 w-4" />}
        open={isOpen('opportunities')}
        onToggle={() => setOpenSection('opportunities')}
        headerAction={
          <ToggleSwitch
            ariaLabel="Toggle opportunities board styling"
            checked={config.opportunities.enabled}
            onChange={(enabled) =>
              updateConfig((prev) => ({
                ...prev,
                opportunities: { ...prev.opportunities, enabled },
              }))
            }
          />
        }
      >
        <OpportunitiesSection />
      </AccordionCard>

      <AccordionCard
        id="buttonsPrivacy"
        title="Buttons & Privacy Tools"
        subtitle={`${config.buttonsPrivacy.buttonStyle} buttons · ${
          config.buttonsPrivacy.privacyEyeEnabled ? 'Privacy Eye on' : 'Privacy Eye off'
        }`}
        icon={<Shield className="h-4 w-4" />}
        open={isOpen('buttonsPrivacy')}
        onToggle={() => setOpenSection('buttonsPrivacy')}
      >
        <ButtonsPrivacySection />
      </AccordionCard>

      <AccordionCard
        id="targeting"
        title="Targeting & Scope"
        subtitle={
          config.targeting.mode === 'single'
            ? `Single location · ${config.targeting.locationId || 'enter ID'}`
            : 'All sub-accounts'
        }
        icon={<Crosshair className="h-4 w-4" />}
        open={isOpen('targeting')}
        onToggle={() => setOpenSection('targeting')}
      >
        <TargetingSection />
      </AccordionCard>

      <AccordionCard
        id="customCss"
        title="Custom CSS Override"
        subtitle={
          config.customCss.code.trim()
            ? `${config.customCss.code.trim().split('\n').length} lines · ${
                config.customCss.scopeToTheme ? 'scoped' : 'global'
              }`
            : 'No custom rules'
        }
        icon={<Code2 className="h-4 w-4" />}
        open={isOpen('customCss')}
        onToggle={() => setOpenSection('customCss')}
      >
        <CustomCssSection />
      </AccordionCard>
    </aside>
  );
}
