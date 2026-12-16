import { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Bot,
  Calendar,
  ChevronDown,
  CreditCard,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  Kanban,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  MoreHorizontal,
  Phone,
  Rocket,
  Search,
  Settings,
  Star,
  Users,
  Workflow,
} from 'lucide-react';
import {
  computeThemeTokens,
  GHL_FLYOUT_SUBROUTES,
  GHL_SELECTORS,
  type GhlPartKey,
  type MenuItemConfig,
} from '../../engine';
import { useThemeStore, type PreviewRoute } from '../../state/themeStore';
import { DashboardScreen } from './screens/DashboardScreen';
import { OpportunitiesScreen } from './screens/OpportunitiesScreen';
import { ConversationsScreen } from './screens/ConversationsScreen';
import { CalendarsScreen } from './screens/CalendarsScreen';
import { ContactsScreen } from './screens/ContactsScreen';
import { AgencyScreen } from './screens/AgencyScreen';
import { LoginScreen } from './screens/LoginScreen';

const ICON_MAP: Record<string, typeof LayoutDashboard> = {
  launchpad: Rocket,
  dashboard: LayoutDashboard,
  conversations: MessageSquare,
  calendars: Calendar,
  contacts: Users,
  opportunities: Kanban,
  payments: CreditCard,
  'ai-agents': Bot,
  marketing: Megaphone,
  automation: Workflow,
  sites: Globe,
  'media-storage': FolderOpen,
  reputation: Star,
  reporting: BarChart3,
  settings: Settings,
};

const ROUTE_TITLES: Record<PreviewRoute, string> = {
  dashboard: 'Dashboard',
  conversations: 'Conversations',
  calendars: 'Calendars',
  contacts: 'Contacts',
  opportunities: 'Opportunities',
  agency: 'Agency Overview',
  login: 'Sign In',
};

const PART_TO_KEY: Record<string, GhlPartKey> = {
  sidebar: 'sidebar',
  'sidebar-nav': 'sidebarNavList',
  'nav-item': 'navItem',
  header: 'topHeader',
  'header-actions': 'headerActions',
  canvas: 'dashboardMain',
  card: 'cardSurface',
  'opp-board': 'opportunitiesBoard',
  'opp-stage-header': 'opportunityStageHeader',
  'opp-card': 'opportunityCard',
  'msg-outbound': 'conversationsOutbound',
  'btn-primary': 'primaryButton',
  'login-root': 'loginRoot',
  'login-card': 'loginCard',
};

export function GhlSimulator() {
  const config = useThemeStore((s) => s.config);
  const previewRoute = useThemeStore((s) => s.previewRoute);
  const ghlLayout = useThemeStore((s) => s.ghlLayout);
  const privacyActive = useThemeStore((s) => s.privacyActive);
  const inspectorMode = useThemeStore((s) => s.inspectorMode);
  const setPreviewRoute = useThemeStore((s) => s.setPreviewRoute);
  const togglePrivacy = useThemeStore((s) => s.togglePrivacy);

  const tokens = useMemo(() => computeThemeTokens(config), [config]);

  const [moreOpen, setMoreOpen] = useState(false);
  const [flyout, setFlyout] = useState<{ key: string; label: string; x: number; y: number } | null>(
    null
  );
  const [inspectedPart, setInspectedPart] = useState<string | null>(null);

  const visibleItems = useMemo(
    () => config.menuItems.filter((item) => item.visible),
    [config.menuItems]
  );

  const initials = (config.brand.name || 'AD')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const handleMouseOverCapture = (e: React.MouseEvent) => {
    if (!inspectorMode) {
      if (inspectedPart) setInspectedPart(null);
      return;
    }
    const target = (e.target as HTMLElement | null)?.closest?.('[data-ghl-part]');
    const part = target?.getAttribute('data-ghl-part') ?? null;
    if (part !== inspectedPart) setInspectedPart(part);
  };

  if (previewRoute === 'login') {
    return (
      <div
        onMouseOverCapture={handleMouseOverCapture}
        style={{ width: '100%', height: '100%', overflow: 'auto' }}
      >
        <LoginScreen config={config} tokens={tokens} initials={initials} />
        {inspectorMode && inspectedPart && <InspectorPill part={inspectedPart} />}
      </div>
    );
  }

  const renderIcon = (item: MenuItemConfig, isActive: boolean) => {
    const Icon = ICON_MAP[item.id] ?? LayoutDashboard;
    const size =
      config.menuStyle.iconSize === 'sm' ? 14 : config.menuStyle.iconSize === 'lg' ? 18 : 16;
    const boxSize =
      config.menuStyle.iconSize === 'sm' ? 22 : config.menuStyle.iconSize === 'lg' ? 28 : 25;

    const style = config.menuStyle.iconStyle;
    if (style === 'tiles') {
      return (
        <span
          data-ghl-part="nav-icon"
          className="sim-nav-icon"
          style={{
            width: boxSize,
            height: boxSize,
            backgroundColor: item.color,
            color: '#FFFFFF',
          }}
        >
          <Icon size={size - 2} />
        </span>
      );
    }
    if (style === 'tiles3d') {
      return (
        <span
          data-ghl-part="nav-icon"
          className="sim-nav-icon"
          style={{
            width: boxSize,
            height: boxSize,
            background: `linear-gradient(145deg, ${item.color}, #0F172A)`,
            color: '#FFFFFF',
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.42), 0 3px 8px ${item.color}55`,
          }}
        >
          <Icon size={size - 2} />
        </span>
      );
    }

    let color = tokens.sidebarMuted;
    if (style === 'brand') color = isActive && config.menuStyle.activeIndicator === 'glow' ? tokens.onPrimary : tokens.primary;
    else if (style === 'spectrum') color = isActive && config.menuStyle.activeIndicator === 'glow' ? tokens.onPrimary : item.color;
    else if (isActive) color = config.menuStyle.activeIndicator === 'glow' ? tokens.onPrimary : tokens.sidebarActiveText;

    return (
      <span
        data-ghl-part="nav-icon"
        className="sim-nav-icon"
        style={{ width: boxSize - 4, height: boxSize - 4, color }}
      >
        <Icon size={size} />
      </span>
    );
  };

  const handleNavHover = (item: MenuItemConfig, e: React.MouseEvent<HTMLButtonElement>) => {
    if (!config.layout.hoverFlyouts) return;
    if (!GHL_FLYOUT_SUBROUTES[item.id]) {
      setFlyout(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    setFlyout({
      key: item.id,
      label: item.label,
      x: config.layout.navMode === 'topbar' ? rect.left : rect.right + 6,
      y: config.layout.navMode === 'topbar' ? rect.bottom + 6 : rect.top,
    });
  };

  const handleNavClick = (item: MenuItemConfig) => {
    const targetRoute = (item.route as PreviewRoute) || 'dashboard';
    setPreviewRoute(targetRoute);
    setMoreOpen(false);
    setFlyout(null);
  };

  const isTopBar = config.layout.navMode === 'topbar';
  const topVisible = visibleItems.slice(0, 6);
  const topOverflow = visibleItems.slice(6);

  return (
    <div
      className={`sim-shell ${isTopBar ? 'sim-topbar-mode' : ''}`}
      onMouseOverCapture={handleMouseOverCapture}
      onMouseLeave={() => setFlyout(null)}
    >
      {/* Top Navigation Bar Mode */}
      {isTopBar ? (
        <nav data-ghl-part="sidebar" className="sim-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 6 }}>
            <div className="sim-brand-logo">
              {config.brand.logoUrl ? (
                <img src={config.brand.logoUrl} alt={config.brand.name} />
              ) : (
                initials
              )}
            </div>
            <span style={{ fontWeight: 700, fontSize: 12.5, whiteSpace: 'nowrap' }}>
              {config.brand.name || 'AD-IOS Digital'}
            </span>
          </div>

          <div data-ghl-part="sidebar-nav" className="sim-topbar-items">
            {topVisible.map((item) => {
              const isActive =
                previewRoute === item.route &&
                (item.id === previewRoute || (previewRoute === 'dashboard' && item.id === 'dashboard'));
              return (
                <button
                  key={item.id}
                  type="button"
                  data-ghl-part="nav-item"
                  data-active={isActive ? 'true' : 'false'}
                  className="sim-nav-item"
                  onClick={() => handleNavClick(item)}
                  onMouseEnter={(e) => handleNavHover(item, e)}
                >
                  {renderIcon(item, isActive)}
                  <span>{item.label}</span>
                  {item.badge && <span className="sim-nav-badge">{item.badge}</span>}
                </button>
              );
            })}

            {topOverflow.length > 0 && (
              <button
                type="button"
                className="sim-nav-item"
                onClick={() => setMoreOpen((v) => !v)}
              >
                <MoreHorizontal size={15} />
                <span>More</span>
                <ChevronDown size={13} />
              </button>
            )}
          </div>

          {moreOpen && topOverflow.length > 0 && (
            <div className="sim-more-menu">
              {topOverflow.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="sim-flyout-link"
                  onClick={() => handleNavClick(item)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </nav>
      ) : (
        <>
          {/* New Design Experience Leftmost Recents Rail */}
          {ghlLayout === 'modern' && (
            <div className="sim-modern-rail" aria-label="Recent sub-accounts">
              <div
                className="sim-rail-avatar"
                style={{ background: tokens.brandGradient }}
                title={config.brand.name}
              >
                {initials}
              </div>
              <div className="sim-rail-avatar" style={{ background: '#0EA5E9' }} title="Rivera Dental">
                RD
              </div>
              <div className="sim-rail-avatar" style={{ background: '#10B981' }} title="Northstar Solar">
                NS
              </div>
              <div className="sim-rail-avatar" style={{ background: '#F59E0B' }} title="Apex Legal">
                AL
              </div>
            </div>
          )}

          {/* Sidebar */}
          <aside data-ghl-part="sidebar" className="sim-sidebar">
            <div className="sim-brand-head">
              <div className="sim-brand-logo">
                {config.brand.logoUrl ? (
                  <img src={config.brand.logoUrl} alt={config.brand.name} />
                ) : (
                  initials
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 12.5,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {config.brand.name || 'AD-IOS Digital'}
                </div>
                <div style={{ fontSize: 10, color: tokens.sidebarMuted }}>
                  {previewRoute === 'agency' ? 'Agency View' : 'Sub-Account'}
                </div>
              </div>
            </div>

            <div className="sim-switcher">
              <div style={{ minWidth: 0 }}>
                <div
                  data-ghl-pii="true"
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {config.targeting.subAccountLabel || 'Rivera Dental Studio'}
                </div>
                <div style={{ fontSize: 9.5, color: tokens.sidebarMuted }}>
                  {config.targeting.locationId || 'Austin, TX'}
                </div>
              </div>
              <ChevronDown size={13} style={{ color: tokens.sidebarMuted, flexShrink: 0 }} />
            </div>

            <div className="sim-search">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Search size={12} /> Search
              </span>
              <span style={{ fontSize: 9.5, opacity: 0.7 }}>⌘K</span>
            </div>

            <nav data-ghl-part="sidebar-nav" className="sim-nav-list">
              {ghlLayout === 'modern' && <div className="sim-nav-group">Core CRM</div>}
              {visibleItems.map((item, index) => {
                const isActive =
                  previewRoute === item.route &&
                  (item.id === previewRoute || (previewRoute === 'dashboard' && item.id === 'dashboard'));
                return (
                  <div key={item.id}>
                    {ghlLayout === 'modern' && index === 6 && (
                      <div className="sim-nav-group">Growth & AI</div>
                    )}
                    {ghlLayout === 'modern' && index === 11 && (
                      <div className="sim-nav-group">Workspace</div>
                    )}
                    <button
                      type="button"
                      data-ghl-part="nav-item"
                      data-active={isActive ? 'true' : 'false'}
                      className="sim-nav-item"
                      onClick={() => handleNavClick(item)}
                      onMouseEnter={(e) => handleNavHover(item, e)}
                    >
                      {renderIcon(item, isActive)}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.label}
                      </span>
                      {item.badge && <span className="sim-nav-badge">{item.badge}</span>}
                    </button>
                  </div>
                );
              })}
            </nav>
          </aside>
        </>
      )}

      {/* Hover Flyout Popover */}
      {flyout && GHL_FLYOUT_SUBROUTES[flyout.key] && (
        <div
          className="sim-flyout"
          style={{ left: Math.min(flyout.x, 540), top: Math.min(flyout.y, 440) }}
          onMouseLeave={() => setFlyout(null)}
        >
          <div className="sim-flyout-title">{flyout.label}</div>
          {GHL_FLYOUT_SUBROUTES[flyout.key].map((sub) => (
            <button
              key={sub.path}
              type="button"
              className="sim-flyout-link"
              onClick={() => setFlyout(null)}
            >
              {sub.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Content Area */}
      <div className="sim-main-col">
        <header data-ghl-part="header" className="sim-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 14.5 }}>
              {ROUTE_TITLES[previewRoute]}
            </span>
            {ghlLayout === 'modern' && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: tokens.primarySoft,
                  color: tokens.primary,
                }}
              >
                New Design
              </span>
            )}
          </div>

          <div data-ghl-part="header-actions" className="sim-header-actions">
            {config.buttonsPrivacy.privacyEyeEnabled && (
              <button
                type="button"
                onClick={togglePrivacy}
                title="Toggle Privacy PII Blur"
                className={`sim-icon-btn ${privacyActive ? 'active' : ''}`}
                aria-label="Toggle Privacy Blur"
              >
                {privacyActive ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            )}
            <button type="button" className="sim-icon-btn" aria-label="Dialer">
              <Phone size={14} />
            </button>
            <button type="button" className="sim-icon-btn" aria-label="Notifications">
              <Bell size={14} />
            </button>
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 999,
                background: tokens.brandGradient,
                color: tokens.onPrimary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: 11,
              }}
            >
              OM
            </div>
          </div>
        </header>

        <div data-ghl-part="canvas" className="sim-canvas">
          {previewRoute === 'dashboard' && (
            <DashboardScreen
              config={config}
              tokens={tokens}
              onNavigate={(r) => setPreviewRoute(r)}
            />
          )}
          {previewRoute === 'opportunities' && (
            <OpportunitiesScreen config={config} tokens={tokens} />
          )}
          {previewRoute === 'conversations' && (
            <ConversationsScreen tokens={tokens} />
          )}
          {previewRoute === 'calendars' && <CalendarsScreen tokens={tokens} />}
          {previewRoute === 'contacts' && <ContactsScreen tokens={tokens} />}
          {previewRoute === 'agency' && <AgencyScreen config={config} tokens={tokens} />}
        </div>
      </div>

      {inspectorMode && inspectedPart && <InspectorPill part={inspectedPart} />}
    </div>
  );
}

function InspectorPill({ part }: { part: string }) {
  const key = PART_TO_KEY[part];
  const entry = key ? GHL_SELECTORS[key] : null;
  return (
    <div className="sim-inspector-badge">
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: 999,
          background: '#38BDF8',
          display: 'inline-block',
        }}
      />
      <span>{entry ? entry.label : part}</span>
      {entry && (
        <span style={{ opacity: 0.72, fontFamily: 'monospace', fontSize: 10 }}>
          {entry.classic[0]} · {entry.modern[0]}
        </span>
      )}
    </div>
  );
}
