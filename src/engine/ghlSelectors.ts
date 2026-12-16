export type GhlPartKey =
  | 'sidebar'
  | 'sidebarNavList'
  | 'navItem'
  | 'navItemActive'
  | 'navIcon'
  | 'topHeader'
  | 'headerActions'
  | 'dashboardMain'
  | 'cardSurface'
  | 'opportunitiesBoard'
  | 'opportunityStageHeader'
  | 'opportunityCard'
  | 'conversationsOutbound'
  | 'primaryButton'
  | 'loginRoot'
  | 'loginCard'
  | 'loginFooter'
  | 'piiTargets';

export interface GhlSelectorEntry {
  label: string;
  description: string;
  classic: readonly string[];
  modern: readonly string[];
  preview: readonly string[];
}

export const GHL_SELECTORS: Record<GhlPartKey, GhlSelectorEntry> = {
  sidebar: {
    label: 'Sidebar Container',
    description: 'Left navigation rail across Classic and New Design Experience.',
    classic: ['#sidebar-v2', '.hl_nav-header', '.sidebar-v2-location', 'nav.hl_nav-header'],
    modern: ['[data-testid="sidebar"]', '.v2-sidebar', 'aside.hl-v2-nav', '.hl_nav-sidebar-modern'],
    preview: ['[data-ghl-part="sidebar"]'],
  },
  sidebarNavList: {
    label: 'Sidebar Nav List',
    description: 'Scrollable list holding primary GHL navigation links.',
    classic: ['#sidebar-v2 .lead-connector', '.hl_nav-header nav', '.hl_nav-header-without-footer'],
    modern: ['[data-testid="sidebar"] nav', '.v2-sidebar-nav', '.hl-v2-nav-list'],
    preview: ['[data-ghl-part="sidebar-nav"]'],
  },
  navItem: {
    label: 'Navigation Item',
    description: 'Individual sidebar or top-bar menu links.',
    classic: ['#sidebar-v2 a.nav-link', '.hl_nav-header a', '#sidebar-v2 .menu-item'],
    modern: ['[data-testid="sidebar"] a', '.v2-sidebar-item', '.hl-v2-nav-item'],
    preview: ['[data-ghl-part="nav-item"]'],
  },
  navItemActive: {
    label: 'Active Nav Item',
    description: 'Currently active route link in sidebar or top bar.',
    classic: ['#sidebar-v2 a.active', '.hl_nav-header a.router-link-active', '#sidebar-v2 .active'],
    modern: ['[data-testid="sidebar"] a[aria-current="page"]', '.v2-sidebar-item.is-active', '.hl-v2-nav-item.active'],
    preview: ['[data-ghl-part="nav-item"][data-active="true"]'],
  },
  navIcon: {
    label: 'Navigation Icon',
    description: 'Icon wrapper inside each navigation link.',
    classic: ['#sidebar-v2 a img', '#sidebar-v2 a svg', '.hl_nav-header .nav-icon'],
    modern: ['[data-testid="sidebar"] .nav-icon', '.v2-sidebar-item svg', '.hl-v2-nav-icon'],
    preview: ['[data-ghl-part="nav-icon"]'],
  },
  topHeader: {
    label: 'Top Header Bar',
    description: 'Global GHL top bar holding route title and quick utility buttons.',
    classic: ['.hl_header', 'header.hl_header', '#header-v2'],
    modern: ['[data-testid="top-header"]', '.v2-header', 'header.hl-v2-header'],
    preview: ['[data-ghl-part="header"]'],
  },
  headerActions: {
    label: 'Header Utility Actions',
    description: 'Right-hand icon cluster where the Privacy Eye toggle mounts.',
    classic: ['.hl_header--controls', '.hl_header .hl_header--picker', '.hl_header-right'],
    modern: ['[data-testid="header-actions"]', '.v2-header-actions', '.hl-v2-header-controls'],
    preview: ['[data-ghl-part="header-actions"]'],
  },
  dashboardMain: {
    label: 'Dashboard Canvas',
    description: 'Primary page background and dashboard grid container.',
    classic: ['.hl_wrapper', '#dashboard-wrapper', '.dashboard-container', 'section.hl_wrapper--inner'],
    modern: ['[data-testid="main-content"]', '.v2-main-canvas', 'main.hl-v2-main'],
    preview: ['[data-ghl-part="canvas"]'],
  },
  cardSurface: {
    label: 'Dashboard & KPI Cards',
    description: 'Metric widgets, charts, and content panels.',
    classic: ['.hl-card', '.hl_dashboard--card', '.card.hl_card', '.grid-stack-item-content'],
    modern: ['[data-testid="dashboard-card"]', '.v2-card', '.n-card', '.hl-v2-widget'],
    preview: ['[data-ghl-part="card"]'],
  },
  opportunitiesBoard: {
    label: 'Opportunities Board',
    description: 'Pipeline Kanban container.',
    classic: ['.hl_opportunities', '#opportunities-board', '.opportunities-scroll'],
    modern: ['[data-testid="opportunities-board"]', '.v2-opportunities-board', '.hl-v2-kanban'],
    preview: ['[data-ghl-part="opp-board"]'],
  },
  opportunityStageHeader: {
    label: 'Pipeline Stage Header',
    description: 'Column header bar for each opportunity stage.',
    classic: ['.hl_opportunities .stage-header', '.opportunities-column-header', '.card-header.stage-title'],
    modern: ['[data-testid="stage-header"]', '.v2-stage-header', '.hl-v2-kanban-header'],
    preview: ['[data-ghl-part="opp-stage-header"]'],
  },
  opportunityCard: {
    label: 'Opportunity Deal Card',
    description: 'Individual deal card inside a pipeline column.',
    classic: ['.hl_opportunities .opportunitiesCard', '.hl_opportunity-card', '.opportunity-card'],
    modern: ['[data-testid="opportunity-card"]', '.v2-opportunity-card', '.hl-v2-deal-card'],
    preview: ['[data-ghl-part="opp-card"]'],
  },
  conversationsOutbound: {
    label: 'Outbound Message Bubble',
    description: 'Outgoing SMS/chat bubbles in Conversations.',
    classic: ['.message-bubble.outbound', '.messages-single.--outbound', '.hl_conversations--message-outbound'],
    modern: ['[data-testid="message-outbound"]', '.v2-msg-outbound', '.hl-v2-bubble-out'],
    preview: ['[data-ghl-part="msg-outbound"]'],
  },
  primaryButton: {
    label: 'Primary CTA Buttons',
    description: 'Primary action buttons across GHL screens.',
    classic: ['.btn.btn-primary', '.hl-btn-primary', 'button.btn-success'],
    modern: ['.n-button--primary-type', '[data-testid="primary-btn"]', '.hl-v2-btn-primary'],
    preview: ['[data-ghl-part="btn-primary"]'],
  },
  loginRoot: {
    label: 'Login Page Canvas',
    description: 'Full-viewport login wrapper.',
    classic: ['.hl_login', '#app .hl_login--body', 'section.hl_login'],
    modern: ['[data-testid="login-page"]', '.v2-login-root', '.hl-v2-auth-shell'],
    preview: ['[data-ghl-part="login-root"]'],
  },
  loginCard: {
    label: 'Login Form Card',
    description: 'Authentication card containing email/password inputs.',
    classic: ['.hl_login--body .card', '.hl_login .login-card-heading', '.hl_login-card'],
    modern: ['[data-testid="login-card"]', '.v2-login-card', '.hl-v2-auth-card'],
    preview: ['[data-ghl-part="login-card"]'],
  },
  loginFooter: {
    label: 'Login Powered-By Footer',
    description: 'HighLevel / LeadConnector footer links on the login screen.',
    classic: ['.hl_login--footer', '.login-footer-links', '.foot-note'],
    modern: ['[data-testid="login-footer"]', '.v2-login-footer', '.hl-v2-auth-footer'],
    preview: ['[data-ghl-part="login-footer"]'],
  },
  piiTargets: {
    label: 'Privacy-Sensitive PII',
    description: 'Contact names, emails, phones, and monetary figures blurred by the Privacy Eye.',
    classic: [
      '.contact-name',
      '.contact-email',
      '.contact-phone',
      '.opportunitiesCard .card-title',
      '.monetary-value',
      '.hl_conversations--contact-name',
    ],
    modern: [
      '[data-testid="contact-name"]',
      '[data-testid="contact-email"]',
      '[data-testid="contact-phone"]',
      '[data-testid="deal-value"]',
      '.v2-pii-field',
    ],
    preview: ['[data-ghl-pii="true"]'],
  },
};

export interface FlyoutSubroute {
  label: string;
  path: string;
}

export const GHL_FLYOUT_SUBROUTES: Record<string, readonly FlyoutSubroute[]> = {
  conversations: [
    { label: 'Unread Inbox', path: 'conversations/conversations' },
    { label: 'Manual Actions', path: 'conversations/manual_actions' },
    { label: 'Snippets & Templates', path: 'conversations/templates' },
    { label: 'Trigger Links', path: 'conversations/trigger-links' },
  ],
  calendars: [
    { label: 'Calendar View', path: 'calendars/view' },
    { label: 'Appointment List', path: 'calendars/appointments' },
    { label: 'Calendar Settings', path: 'settings/calendars' },
  ],
  contacts: [
    { label: 'Smart Lists', path: 'contacts/smart_list/All' },
    { label: 'Bulk Actions', path: 'contacts/bulk_actions' },
    { label: 'Restore Deleted', path: 'contacts/restore' },
  ],
  opportunities: [
    { label: 'Pipeline Board', path: 'opportunities/list' },
    { label: 'Manage Pipelines', path: 'opportunities/pipelines' },
    { label: 'Bulk Import Deals', path: 'opportunities/bulk' },
  ],
  marketing: [
    { label: 'Social Planner', path: 'marketing/social-planner' },
    { label: 'Email Campaigns', path: 'marketing/emails/campaigns' },
    { label: 'Email Templates', path: 'marketing/emails/templates' },
    { label: 'Affiliate Manager', path: 'marketing/affiliate-manager' },
  ],
  automation: [
    { label: 'Workflows', path: 'automation/list' },
    { label: 'Campaigns', path: 'automation/campaigns' },
    { label: 'Triggers', path: 'automation/triggers' },
  ],
  sites: [
    { label: 'Funnels', path: 'funnels-websites/funnels' },
    { label: 'Websites', path: 'funnels-websites/websites' },
    { label: 'Forms & Surveys', path: 'funnels-websites/forms' },
    { label: 'Chat Widget', path: 'funnels-websites/chat-widget' },
  ],
  payments: [
    { label: 'Invoices & Estimates', path: 'payments/invoices' },
    { label: 'Orders & Subscriptions', path: 'payments/orders' },
    { label: 'Products & Coupons', path: 'payments/products' },
  ],
  settings: [
    { label: 'Business Profile', path: 'settings/profile' },
    { label: 'My Staff', path: 'settings/staff' },
    { label: 'Pipelines', path: 'settings/pipelines' },
    { label: 'Phone Numbers', path: 'settings/phone_number' },
    { label: 'Integrations', path: 'settings/integrations' },
  ],
};

export function getSelectorList(key: GhlPartKey, mode: 'production' | 'preview'): string[] {
  const entry = GHL_SELECTORS[key];
  if (mode === 'preview') {
    return [...entry.preview];
  }
  return [...entry.classic, ...entry.modern];
}

export function scopeSelectors(
  prefix: string,
  key: GhlPartKey,
  mode: 'production' | 'preview',
  suffix = ''
): string {
  return getSelectorList(key, mode)
    .map((sel) => `${prefix} ${sel}${suffix}`)
    .join(',\n');
}
