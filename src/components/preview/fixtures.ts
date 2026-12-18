import { GHL_MENU_ID_MAP } from '../../engine';
import dashboardHtml from '../../../fixtures/classic/dashboard.html?raw';
import conversationsHtml from '../../../fixtures/classic/conversations.html?raw';
import contactsHtml from '../../../fixtures/classic/contacts.html?raw';
import opportunitiesHtml from '../../../fixtures/classic/opportunities.html?raw';
import calendarsHtml from '../../../fixtures/classic/calendars.html?raw';
import loginHtml from '../../../fixtures/classic/login.html?raw';
import conversationOutboundFragment from '../../../fixtures/classic/fragments/conversation-outbound.html?raw';
import opportunityCardFragment from '../../../fixtures/classic/fragments/opportunity-card.html?raw';

export type FixtureRoute =
  | 'dashboard'
  | 'conversations'
  | 'contacts'
  | 'opportunities'
  | 'calendars'
  | 'login';

export interface FixtureRouteMeta {
  id: FixtureRoute;
  label: string;
  path: string;
}

export const FIXTURE_ROUTES: readonly FixtureRouteMeta[] = [
  { id: 'dashboard', label: 'Dashboard', path: '/dashboard' },
  { id: 'conversations', label: 'Conversations', path: '/conversations/conversations' },
  { id: 'contacts', label: 'Contacts', path: '/contacts/smart_list/All' },
  { id: 'opportunities', label: 'Opportunities', path: '/opportunities' },
  { id: 'calendars', label: 'Calendars', path: '/calendars/view' },
  { id: 'login', label: 'Login', path: '/login' },
] as const;

export const FIXTURE_HTML: Record<FixtureRoute, string> = {
  dashboard: dashboardHtml,
  conversations: conversationsHtml,
  contacts: contactsHtml,
  opportunities: opportunitiesHtml,
  calendars: calendarsHtml,
  login: loginHtml,
};

function encodeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const NAV_ICON_PATHS: Record<string, string> = {
  sb_launchpad: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/>',
  sb_dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  sb_conversations: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  sb_calendars: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  sb_contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  sb_opportunities: '<rect x="3" y="3" width="5" height="18" rx="1"/><rect x="10" y="3" width="5" height="12" rx="1"/><rect x="17" y="3" width="4" height="15" rx="1"/>',
  sb_payments: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
  sb_settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
};

const DEFAULT_NAV_PATH = '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="12" cy="12" r="3"/>';

const LOGO_PLACEHOLDER_URI = encodeSvgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" width="144" height="36" viewBox="0 0 144 36" fill="none">' +
    '<rect x="2" y="4" width="28" height="28" rx="8" fill="#4F46E5"/>' +
    '<path d="M11 23L16 12L21 23M13 19.5H19" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<text x="38" y="23" fill="#94A3B8" font-family="Inter, system-ui, sans-serif" font-size="14" font-weight="700" letter-spacing="0.04em">AD-IOS</text>' +
  '</svg>'
);

const GENERIC_PLACEHOLDER_URI = encodeSvgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="6"/></svg>'
);

export function getPlaceholderImgSrc(
  kind: 'logo' | 'nav' | 'generic',
  navId?: string
): string {
  if (kind === 'logo') {
    return LOGO_PLACEHOLDER_URI;
  }
  if (kind === 'nav') {
    const inner = (navId && NAV_ICON_PATHS[navId]) || DEFAULT_NAV_PATH;
    return encodeSvgDataUri(
      `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`
    );
  }
  return GENERIC_PLACEHOLDER_URI;
}

export function mapSidebarLinkIdToRoute(elementId: string): FixtureRoute | null {
  if (!elementId) return null;
  for (const route of FIXTURE_ROUTES) {
    const ids = GHL_MENU_ID_MAP[route.id];
    if (ids && ids.includes(elementId)) {
      return route.id;
    }
  }
  return null;
}

export function injectPlaceholderImages(
  root: ParentNode,
  brandLogoUrl?: string
): number {
  let updated = 0;
  const trimmedLogo = brandLogoUrl?.trim() ?? '';
  const imgs = root.querySelectorAll('img');

  imgs.forEach((img) => {
    if (img.classList.contains('agency-logo')) {
      img.setAttribute('src', trimmedLogo || getPlaceholderImgSrc('logo'));
      if (!trimmedLogo) {
        img.setAttribute('data-ag-placeholder', 'logo');
      } else {
        img.removeAttribute('data-ag-placeholder');
      }
      updated += 1;
      return;
    }

    const currentSrc = img.getAttribute('src');
    if (!currentSrc) {
      const linkId = img.closest('a')?.id;
      img.setAttribute(
        'src',
        linkId ? getPlaceholderImgSrc('nav', linkId) : getPlaceholderImgSrc('generic')
      );
      img.setAttribute('data-ag-placeholder', linkId ? 'nav' : 'generic');
      updated += 1;
    }
  });

  return updated;
}

export function injectCapturedOutboundBubble(root: HTMLElement): boolean {
  const emptyState = root.querySelector('#conversations-central-panel-viewer #conversations-empty-state');
  if (!emptyState) return false;

  const panel = root.ownerDocument.createElement('div');
  panel.className =
    'conversation-panel flex-1 min-h-0 overflow-y-auto flex flex-col w-full gap-4 bg-[#F7F9FD]';
  panel.innerHTML = `<div class="relative mx-3 mt-3 bg-[#F7F9FD]"><div><div>${conversationOutboundFragment}</div></div></div>`;
  emptyState.replaceWith(panel);
  return true;
}

export function injectCapturedOpportunityCard(root: HTMLElement): boolean {
  const emptyCards = root.querySelector('.crm-opportunities-stage-cards > div');
  if (!emptyCards) return false;

  emptyCards.innerHTML = opportunityCardFragment;
  return true;
}
