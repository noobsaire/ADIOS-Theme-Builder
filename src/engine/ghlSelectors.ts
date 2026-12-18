export type GhlPartKey =
  | 'sidebar'
  | 'sidebarNavList'
  | 'sidebarControls'
  | 'navItem'
  | 'navItemActive'
  | 'navItemText'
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
  | 'secondaryButton'
  | 'inputField'
  | 'selectControl'
  | 'checkboxControl'
  | 'badgeTag'
  | 'dropdownSurface'
  | 'cardHeader'
  | 'contactsTable'
  | 'contactsTableHeader'
  | 'contactsTableRow'
  | 'highriseProvider'
  | 'loginRoot'
  | 'loginCard'
  | 'loginFooter'
  | 'piiTargets';

export interface GhlSelectorEntry {
  label: string;
  description: string;
  shell: readonly string[];
  surfaces: readonly string[];
}

export const GHL_SELECTORS: Record<GhlPartKey, GhlSelectorEntry> = {
  sidebar: {
    label: 'Sidebar Container',
    description: 'Left navigation rail in the Classic #sidebar-v2 shell.',
    shell: [
      '#sidebar-v2',
      '.sidebar-v2-location #sidebar-v2',
      '#sidebar-v2.default-bg-color',
      '#sidebar-v2 .hl_nav-header',
      '#sidebar-v2 .hl_nav-settings',
    ],
    surfaces: [],
  },
  sidebarNavList: {
    label: 'Sidebar Nav List',
    description: 'Scrollable list holding primary GHL navigation links.',
    shell: [
      '#sidebar-v2 .hl_nav-header nav',
      '#sidebar-v2 .hl_nav-settings nav',
      '.hl_nav-header nav',
    ],
    surfaces: [],
  },
  sidebarControls: {
    label: 'Sidebar Switcher & Search',
    description: 'Location switcher, global search trigger, and quick-action controls inside the sidebar.',
    shell: [
      '#sidebar-v2 #location-switcher-sidbar-v2',
      '#sidebar-v2 #globalSearchOpener',
      '#sidebar-v2 #quickActions',
    ],
    surfaces: [],
  },
  navItem: {
    label: 'Navigation Item',
    description: 'Individual sidebar or top-bar menu links.',
    shell: [
      '#sidebar-v2 .hl_nav-header nav a',
      '#sidebar-v2 .hl_nav-settings nav a',
    ],
    surfaces: [],
  },
  navItemActive: {
    label: 'Active Nav Item',
    description: 'Currently active route link in sidebar or top bar.',
    shell: [
      '#sidebar-v2 .hl_nav-header nav a.active',
      '#sidebar-v2 a.active',
    ],
    surfaces: [],
  },
  navItemText: {
    label: 'Navigation Item Text',
    description: 'Text label spans inside each sidebar navigation link (overrides GHL text-white utilities).',
    shell: [
      '#sidebar-v2 nav a .nav-title',
      '#sidebar-v2 .hl_nav-header nav a span:not([class*="badge"]):not([class*="beta"]):not([class*="tag"]):not([class*="bg-"])',
      '#sidebar-v2 .hl_nav-settings nav a span:not([class*="badge"]):not([class*="beta"]):not([class*="tag"]):not([class*="bg-"])',
      '#sidebar-v2 .nav-title',
    ],
    surfaces: [],
  },
  navIcon: {
    label: 'Navigation Icon',
    description: 'Icon element inside each navigation link (excludes agency brand logo).',
    shell: [
      '#sidebar-v2 nav a i',
      '#sidebar-v2 nav a img',
    ],
    surfaces: [],
  },
  topHeader: {
    label: 'Top Header Bar',
    description: 'Global GHL top bar holding route title and quick utility buttons.',
    shell: ['.hl_header', 'header.hl_header'],
    surfaces: [],
  },
  headerActions: {
    label: 'Header Utility Actions',
    description: 'Right-hand icon cluster where the Privacy Eye toggle mounts.',
    shell: ['.hl_header--controls', '.hl_header .hl_header--picker'],
    surfaces: [],
  },
  dashboardMain: {
    label: 'Dashboard Canvas',
    description: 'Primary page background and dashboard grid container.',
    shell: ['.pmd-app__side-dock-main-surface'],
    surfaces: ['#location-dashboard'],
  },
  cardSurface: {
    label: 'Dashboard & KPI Cards',
    description: 'Metric widgets, charts, and content panels.',
    shell: [],
    surfaces: [
      '.grid-stack-item-content',
      '.hr-card',
      '.chart-container.hr-card',
      '.custom-chart-container.hr-card',
    ],
  },
  opportunitiesBoard: {
    label: 'Opportunities Board',
    description: 'Pipeline Kanban container.',
    shell: [],
    surfaces: [
      '.opportunities-scroll',
      '.crm-opportunities-board',
      '.stage-scrollable-container',
      '#OpportunitiesList',
    ],
  },
  opportunityStageHeader: {
    label: 'Pipeline Stage Header',
    description: 'Column header bar for each opportunity stage.',
    shell: [],
    surfaces: [
      '.crm-opportunities-stage-header',
      '.opportunitiesCard.stageHeaderBg',
    ],
  },
  opportunityCard: {
    label: 'Opportunity Deal Card',
    description: 'Individual deal card inside a pipeline column.',
    shell: [],
    surfaces: [
      // Verified in a populated Classic-shell Opportunities board on 2026-12-18.
      '.crm-opportunities-card',
      // UNVERIFIED — not observed in captured deal-card markup
      '.crm-opportunities-card-wrapper .ui-card',
      '.hl_opportunities .opportunitiesCard',
      '.hl_opportunity-card',
      '.opportunity-card',
    ],
  },
  conversationsOutbound: {
    label: 'Outbound Message Bubble',
    description: 'Outgoing SMS/chat bubbles in Conversations.',
    shell: [],
    surfaces: [
      '.chat-bubble-outbound',
      // UNVERIFIED — legacy variants not observed in the captured Classic thread
      '.message-bubble.outbound',
      '.messages-single.--outbound',
      '.hl_conversations--message-outbound',
    ],
  },
  primaryButton: {
    label: 'Primary CTA Buttons',
    description: 'Primary action buttons across GHL screens.',
    shell: [],
    surfaces: [
      '.n-button--primary-type',
      '.hr-button--primary-type',
      '.hr-button--primary',
    ],
  },
  secondaryButton: {
    label: 'Secondary & Default Buttons',
    description: 'Secondary, outline, and default action buttons in HighRise/NaiveUI surfaces.',
    shell: [],
    surfaces: [
      '.hr-button--default-type',
      '.hr-button--secondary',
      '.n-button--default-type',
    ],
  },
  inputField: {
    label: 'Text Inputs & Search Fields',
    description: 'HighRise text input wrappers and inner input elements.',
    shell: [],
    surfaces: [
      '.hr-input',
      '.hr-input__input-el',
    ],
  },
  selectControl: {
    label: 'Select & Dropdown Triggers',
    description: 'HighRise/NaiveUI select and filter dropdown triggers.',
    shell: [],
    surfaces: [
      '.hr-select .hr-base-selection',
      '.hr-base-selection',
    ],
  },
  checkboxControl: {
    label: 'Checkbox Controls',
    description: 'HighRise checkbox wrappers and boxes.',
    shell: [],
    surfaces: [
      '.hr-checkbox',
      '.hr-checkbox-box',
    ],
  },
  badgeTag: {
    label: 'Badges & Status Dots',
    description: 'HighRise notification badges and status indicators.',
    shell: [],
    surfaces: [
      '.hr-badge',
      '.hr-badge--dot',
    ],
  },
  dropdownSurface: {
    label: 'Dropdown Menu Containers',
    description: 'HighRise dropdown trigger and popover containers.',
    shell: [],
    surfaces: [
      '.hr-dropdown__container',
    ],
  },
  cardHeader: {
    label: 'Card Headers & Content',
    description: 'HighRise card header and content wrappers.',
    shell: [],
    surfaces: [
      '.hr-card-header',
      '.hr-card-content',
    ],
  },
  contactsTable: {
    label: 'Contacts Table',
    description: 'Contacts smart-list Tabulator table surface.',
    shell: [],
    surfaces: ['.contacts-table-card', '.contacts-table-card .tabulator-table'],
  },
  contactsTableHeader: {
    label: 'Contacts Table Header',
    description: 'Contacts smart-list Tabulator header and column cells.',
    shell: [],
    surfaces: ['.contacts-table-card .tabulator-header', '.contacts-table-card .tabulator-col'],
  },
  contactsTableRow: {
    label: 'Contacts Table Row',
    description: 'Contacts smart-list Tabulator rows and cells.',
    shell: [],
    surfaces: ['.contacts-table-card .tabulator-row', '.contacts-table-card .tabulator-cell'],
  },
  highriseProvider: {
    label: 'HighRise Config Provider',
    description: 'Root HighRise/NaiveUI config provider hosting --n-* CSS custom properties.',
    shell: [],
    surfaces: [
      '.hr-config-provider',
    ],
  },
  loginRoot: {
    label: 'Login Page Canvas',
    description: 'Full-viewport login wrapper.',
    shell: [
      '.hl_login',
      '#app .hl_login--body',
      'section.hl_login',
    ],
    surfaces: [],
  },
  loginCard: {
    label: 'Login Form Card',
    description: 'Authentication card containing email/password inputs.',
    shell: ['.hl_login--body .card'],
    surfaces: [],
  },
  loginFooter: {
    label: 'Login Powered-By Footer',
    description: 'HighLevel / LeadConnector footer links on the login screen.',
    shell: ['.foot-note'],
    surfaces: [],
  },
  piiTargets: {
    label: 'Privacy-Sensitive PII',
    description: 'Contact names, emails, phones, and monetary figures blurred by the Privacy Eye.',
    shell: ['#location-switcher-sidbar-v2 .hl_switcher-loc-name'],
    surfaces: ['.crm-opportunities-stage-value'],
  },
};

export const GHL_MENU_ID_MAP: Record<string, readonly string[]> = {
  launchpad: ['sb_launchpad'],
  dashboard: ['sb_dashboard'],
  conversations: ['sb_conversations'],
  calendars: ['sb_calendars'],
  contacts: ['sb_contacts'],
  opportunities: ['sb_opportunities'],
  payments: ['sb_payments'],
  'ai-agents': ['sb_ai-agents', 'sb_AI_Agents', 'sb_agent-studio', 'sb_vibe'],
  marketing: ['sb_email-marketing', 'sb_marketing'],
  automation: ['sb_automation'],
  sites: ['sb_sites'],
  'media-storage': ['sb_app-media', 'sb_media-storage'],
  reputation: ['sb_reputation'],
  reporting: ['sb_reporting'],
  settings: ['sb_settings'],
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

export function getSelectorList(key: GhlPartKey): string[] {
  const entry = GHL_SELECTORS[key];
  return [...entry.shell, ...entry.surfaces];
}

export function scopeSelectors(
  prefix: string,
  key: GhlPartKey,
  suffix = ''
): string {
  return getSelectorList(key)
    .map((sel) => `${prefix} ${sel}${suffix}`)
    .join(',\n');
}
