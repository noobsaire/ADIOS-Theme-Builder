# GHL Ground Truth Diagnostics Summary

## Unauthenticated `/login` Capture (2026-12-18)

- Captured the unauthenticated Classic-shell login screen on `https://app.ad-ios.com/` in a clean, cookieless Playwright Chromium context (`1440x900`).
- Verified `loginRoot` (`.hl_login`, `#app .hl_login--body`, `section.hl_login` — `1/1`), `loginCard` (`.hl_login--body .card` — `1/1`), and `loginFooter` (`.foot-note` — `1/1`).
- Confirmed `.hl_login .login-card-heading` is an inner heading wrapper inside `.card-body` (removed from `loginCard`), and confirmed `.hl_login-card`, `.hl_login--footer`, and `.login-footer-links` matched `0` elements (pruned from `src/engine/ghlSelectors.ts`).
- Saved sanitized login DOM skeleton to [`fixtures/classic/login.html`](../fixtures/classic/login.html) with all text masked and URLs/attributes scrubbed.

## Additional Clean Location Spot-Check (2026-12-18)

- Read-only check in a signed-in clean location reconfirmed the Classic shell: `#sidebar-v2` and `.hl_header` each matched once.
- No `__ADIOS_THEME_CONTROLLER__` was installed in this clean location, so the builder panel’s live GHL handoff could not be exercised against `diagnose()` here.
- On Dashboard, `.pmd-app__side-dock-main-surface` and `#location-dashboard` each matched once; `.grid-stack-item-content` and `.hr-card` each matched 13 times.
- The Opportunities area showed “Create a New Pipeline to Get Started”; no opportunity board or deal-card candidates matched. No pipeline or sample records were created.
- The Conversations inbox had no open thread, and the three existing outbound-message candidates matched zero elements. Outbound-bubble selectors remain unverified because there was no message thread to inspect.
- A direct `/login` visit while authenticated rendered an empty app view with no login form. This is not a valid unauthenticated login capture; login selectors remain unverified.
- This spot-check records aggregate selector counts only. No account IDs, contact data, or raw DOM were saved.

## Populated Location Outbound Thread Spot-Check (2026-12-18)

- A read-only active Conversations thread contained 8 `.chat-bubble-outbound` elements; each was inside `.message-item .message-container.ml-auto` and contained a `.chat-message`.
- The prior candidates `.message-bubble.outbound`, `.messages-single.--outbound`, and `.hl_conversations--message-outbound` each matched 0. The verified semantic selector is `.chat-bubble-outbound`.
- Added one sanitized bubble fragment at [`fixtures/classic/fragments/conversation-outbound.html`](../fixtures/classic/fragments/conversation-outbound.html) for preview and computed-style coverage. Message text, IDs, links, and other attributes were removed.
- The first location had three selectable pipeline boards with 5, 8, and 6 stage headers, respectively, but no deal cards.
- No account IDs, contact names, message contents, or other personal data were saved.

## Active Opportunities Board Spot-Check (2026-12-18)

- A populated Opportunities board rendered 61 `.crm-opportunities-card` elements across 5 stage headers. Board containers `.opportunities-scroll`, `.crm-opportunities-board`, `.stage-scrollable-container`, and `#OpportunitiesList` were present.
- The verified card root was `.crm-opportunities-card`, on a `div` with the classes `opportunitiesCard border border-transparent crm-opportunities-card hr-card`. Its content included `.crm-opportunities-card-header`, `.crm-opportunities-card-name`, `.crm-opportunities-card-assignee`, and `.crm-opportunities-card-fields`.
- Added a sanitized representative card at [`fixtures/classic/fragments/opportunity-card.html`](../fixtures/classic/fragments/opportunity-card.html), inserted in the Opportunities preview for production-CSS computed-style coverage. Personal text and all source attributes other than classes were omitted.
- `.crm-opportunities-card-wrapper .ui-card` and the older `.hl_opportunities`, `.hl_opportunity-card`, and `.opportunity-card` candidates were not observed and remain unverified.
- No account identifiers, deal names, contact names, monetary values, or other personal data were saved.

## Capture Metadata
- **Accounts audited**: `clean` (no theme active, `data-ag-theme: null`) and `themed` (`data-ag-theme: ad-ios-nebula-3`)
- **Viewport**: 1920x889
- **Shell layout observed**: **Classic** (`#sidebar-v2` + `header.hl_header` + `.sidebar-v2-location`) on **12/12** captures across both accounts.
- **Known Issue #6 (`detectLayout()` misclassification) CONFIRMED**: On **6/6** THEMED routes, `window.__ADIOS_THEME_CONTROLLER__` set `html[data-ag-layout="modern"]` despite rendering the Classic `#sidebar-v2` shell, because GHL embeds `.app-shell` and `.hr-wrapper-container` (HighRise micro-frontends / modal containers) inside the Classic shell.
- **Routes captured**: 6 routes × 2 accounts = **12/12** captures, **0** timeouts, **0** invalid selectors.
- **Route redirect note**: `settings/profile` redirected to `/dashboard` on 2/2 accounts (`clean, themed`), so settings-specific DOM (`.hl_nav-settings`) was not rendered.
- **Unvisited screens**: `/login` was not visited (read-only authenticated session), so `loginRoot`, `loginCard`, and `loginFooter` selectors are marked *Not tested* rather than confirmed dead.
- **Totals**: **46** verified selectors (`count > 0`), **110** dead/UNVERIFIED candidates for removal (`count = 0` on all 12 screens), **18** login selectors untested.

## Selector Audit Table

| part | selector group | verified selectors (count > 0) | dead selectors (count = 0 on every screen) | notes |
| --- | --- | --- | --- | --- |
| `sidebar` | classic | `#sidebar-v2` (12/12, max 1)<br>`.sidebar-v2-location #sidebar-v2` (12/12, max 1)<br>`#sidebar-v2.default-bg-color` (12/12, max 1)<br>`#sidebar-v2 .hl_nav-header` (12/12, max 1)<br>`#sidebar-v2 .hl_nav-settings` (12/12, max 1) | `.sidebar-v2-agency #sidebar-v2`<br>`#sidebar-v2 .default-bg-color`<br>`.sidebar-v2-location #sidebar-v2 .default-bg-color`<br>`.sidebar-v2-agency #sidebar-v2 .default-bg-color`<br>`#sidebar-v2 .hl_nav-header-without-footer` | Dead entries are **UNVERIFIED** candidates for removal |
| `sidebar` | modern | *(none)* | `[data-testid="sidebar"]`<br>`.v2-sidebar`<br>`aside.hl-v2-nav`<br>`.hl_nav-sidebar-modern`<br>`.left-sidebar` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `sidebarNavList` | classic | `#sidebar-v2 .hl_nav-header nav` (12/12, max 1)<br>`#sidebar-v2 .hl_nav-settings nav` (12/12, max 1)<br>`.hl_nav-header nav` (12/12, max 1) | `#sidebar-v2 .hl_nav-header-without-footer nav` | Dead entries are **UNVERIFIED** candidates for removal |
| `sidebarNavList` | modern | *(none)* | `[data-testid="sidebar"] nav`<br>`.v2-sidebar-nav`<br>`.hl-v2-nav-list` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `sidebarControls` | classic | `#sidebar-v2 #location-switcher-sidbar-v2` (12/12, max 1)<br>`#sidebar-v2 #globalSearchOpener` (12/12, max 1)<br>`#sidebar-v2 #quickActions` (12/12, max 1) | `#sidebar-v2 .hl_switcher-container` | Dead entries are **UNVERIFIED** candidates for removal |
| `sidebarControls` | modern | *(none)* | `[data-testid="sidebar"] [data-testid="location-switcher"]`<br>`[data-testid="sidebar"] [data-testid="global-search"]` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `navItem` | classic | `#sidebar-v2 .hl_nav-header nav a` (12/12, max 26)<br>`#sidebar-v2 .hl_nav-settings nav a` (12/12, max 1) | `#sidebar-v2 .hl_nav-header-without-footer nav a`<br>`#sidebar-v2 a.nav-link`<br>`#sidebar-v2 .hl_nav-item a`<br>`#sidebar-v2 .menu-item` | Dead entries are **UNVERIFIED** candidates for removal |
| `navItem` | modern | *(none)* | `[data-testid="sidebar"] a`<br>`.v2-sidebar-item`<br>`.hl-v2-nav-item` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `navItemActive` | classic | `#sidebar-v2 .hl_nav-header nav a.active` (12/12, max 1)<br>`#sidebar-v2 a.active` (12/12, max 1) | `#sidebar-v2 .hl_nav-header-without-footer nav a.active`<br>`#sidebar-v2 .hl_nav-settings nav a.active`<br>`#sidebar-v2 nav a.router-link-active`<br>`#sidebar-v2 nav a.router-link-exact-active`<br>`#sidebar-v2 .hl_nav-item--active a` | Dead entries are **UNVERIFIED** candidates for removal |
| `navItemActive` | modern | *(none)* | `[data-testid="sidebar"] a[aria-current="page"]`<br>`.v2-sidebar-item.is-active`<br>`.hl-v2-nav-item.active` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `navItemText` | classic | `#sidebar-v2 nav a .nav-title` (12/12, max 27)<br>`#sidebar-v2 .hl_nav-header nav a span:not([class*="badge"]):not([class*="beta"]):not([class*="tag"]):not([class*="bg-"])` (12/12, max 35)<br>`#sidebar-v2 .hl_nav-settings nav a span:not([class*="badge"]):not([class*="beta"]):not([class*="tag"]):not([class*="bg-"])` (12/12, max 1)<br>`#sidebar-v2 .nav-title` (12/12, max 27) | `#sidebar-v2 .hl_nav-header-without-footer nav a span:not([class*="badge"]):not([class*="beta"]):not([class*="tag"]):not([class*="bg-"])` | Dead entries are **UNVERIFIED** candidates for removal |
| `navItemText` | modern | *(none)* | `[data-testid="sidebar"] nav a span:not([class*="badge"]):not([class*="beta"])`<br>`.v2-sidebar-item span`<br>`.hl-v2-nav-item span` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `navIcon` | classic | `#sidebar-v2 nav a i` (12/12, max 8)<br>`#sidebar-v2 nav a img` (12/12, max 18) | `#sidebar-v2 nav a svg`<br>`#sidebar-v2 nav a .nav-icon`<br>`#sidebar-v2 nav a .sidebar-image-icon` | Dead entries are **UNVERIFIED** candidates for removal |
| `navIcon` | modern | *(none)* | `[data-testid="sidebar"] .nav-icon`<br>`.v2-sidebar-item svg`<br>`.hl-v2-nav-icon` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `topHeader` | classic | `.hl_header` (12/12, max 1)<br>`header.hl_header` (12/12, max 1) | `#header-v2` | Dead entries are **UNVERIFIED** candidates for removal |
| `topHeader` | modern | *(none)* | `[data-testid="top-header"]`<br>`.v2-header`<br>`header.hl-v2-header` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `headerActions` | classic | `.hl_header--controls` (12/12, max 2)<br>`.hl_header .hl_header--picker` (12/12, max 1) | `.hl_header-right` | Dead entries are **UNVERIFIED** candidates for removal |
| `headerActions` | modern | *(none)* | `[data-testid="header-actions"]`<br>`.v2-header-actions`<br>`.hl-v2-header-controls` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `dashboardMain` | classic | `.hl_wrapper` (4/12, max 1)<br>`#dashboard-wrapper` (4/12, max 1) | `.sidebar-v2-location > .hl_wrapper`<br>`.sidebar-v2-agency > .hl_wrapper`<br>`.dashboard-container`<br>`section.hl_wrapper--inner` | Dead entries are **UNVERIFIED** candidates for removal |
| `dashboardMain` | modern | `#location-dashboard` (4/12, max 1)<br>`.location-dashboard-wrapper` (4/12, max 1)<br>`.hr-wrapper-container` (12/12, max 6)<br>`.pmd-app__side-dock-main-surface` (12/12, max 1) | `[data-testid="main-content"]`<br>`.v2-main-canvas`<br>`main.hl-v2-main` | Dead entries are **UNVERIFIED** candidates for removal; Modern classes (`.hr-wrapper-container`, `.pmd-app__side-dock-main-surface`, `#location-dashboard`) render inside Classic `#sidebar-v2` shell |
| `cardSurface` | classic | `.grid-stack-item-content` (4/12, max 14) | `.hl-card`<br>`.hl_dashboard--card`<br>`.card.hl_card` | Dead entries are **UNVERIFIED** candidates for removal |
| `cardSurface` | modern | `.hr-card` (4/12, max 14)<br>`.chart-container.hr-card` (4/12, max 3)<br>`.custom-chart-container.hr-card` (4/12, max 11) | `[data-testid="dashboard-card"]`<br>`.v2-card`<br>`.n-card`<br>`.hl-v2-widget` | Dead entries are **UNVERIFIED** candidates for removal; HighRise `.hr-card` renders inside Classic `#sidebar-v2` shell |
| `opportunitiesBoard` | classic | `.opportunities-scroll` (1/12, max 1) | `.hl_opportunities`<br>`#opportunities-board` | Dead entries are **UNVERIFIED** candidates for removal |
| `opportunitiesBoard` | modern | `.crm-opportunities-board` (1/12, max 1)<br>`.stage-scrollable-container` (1/12, max 1)<br>`#OpportunitiesList` (2/12, max 1) | `[data-testid="opportunities-board"]`<br>`.v2-opportunities-board`<br>`.hl-v2-kanban` | Dead entries are **UNVERIFIED** candidates for removal; Modern `.crm-opportunities-*` / `#OpportunitiesList` render inside Classic `#sidebar-v2` shell |
| `opportunityStageHeader` | classic | *(none)* | `.hl_opportunities .stage-header`<br>`.opportunities-column-header`<br>`.card-header.stage-title` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `opportunityStageHeader` | modern | `.crm-opportunities-stage-header` (1/12, max 9)<br>`.opportunitiesCard.stageHeaderBg` (1/12, max 9) | `[data-testid="stage-header"]`<br>`.v2-stage-header`<br>`.hl-v2-kanban-header` | Dead entries are **UNVERIFIED** candidates for removal; Modern `.crm-opportunities-*` / `#OpportunitiesList` render inside Classic `#sidebar-v2` shell |
| `opportunityCard` | classic | *(none)* | `.hl_opportunities .opportunitiesCard`<br>`.hl_opportunity-card`<br>`.opportunity-card` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `opportunityCard` | modern | `.crm-opportunities-card` (61, populated-board spot-check) | `[data-testid="opportunity-card"]`<br>`.v2-opportunity-card`<br>`.hl-v2-deal-card`<br>`.crm-opportunities-card-wrapper .ui-card` | Original 12 captures had no cards; the separate populated-board spot-check above verified `.crm-opportunities-card`. Other candidates remain unverified. |
| `conversationsOutbound` | classic | `.chat-bubble-outbound` (8, populated-thread spot-check) | `.message-bubble.outbound`<br>`.messages-single.--outbound`<br>`.hl_conversations--message-outbound` | Original 12 captures had no open thread; separate populated-thread spot-check verified `.chat-bubble-outbound`. These legacy candidates remain unverified. |
| `conversationsOutbound` | modern | *(none)* | `[data-testid="message-outbound"]`<br>`.v2-msg-outbound`<br>`.hl-v2-bubble-out` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `primaryButton` | classic | *(none)* | `.btn.btn-primary:not(.btn-circle)`<br>`.hl-btn-primary`<br>`button.btn-success` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `primaryButton` | modern | `.n-button--primary-type` (3/12, max 1)<br>`.hr-button--primary-type` (2/12, max 3)<br>`.hr-button--primary` (12/12, max 2) | `[data-testid="primary-btn"]`<br>`.hl-v2-btn-primary` | Dead entries are **UNVERIFIED** candidates for removal; HighRise `.hr-button--primary*` renders inside Classic `#sidebar-v2` shell |
| `loginRoot` | classic | `.hl_login` (1)<br>`#app .hl_login--body` (1)<br>`section.hl_login` (1) | *(none)* | Verified 2026-12-18 on unauthenticated `/login` |
| `loginRoot` | modern | *(none)* | `[data-testid="login-page"]`<br>`.v2-login-root`<br>`.hl-v2-auth-shell` | Pruned (New UI out of scope) |
| `loginCard` | classic | `.hl_login--body .card` (1) | `.hl_login .login-card-heading`<br>`.hl_login-card` | `.login-card-heading` is inner heading only; `.hl_login-card` matched 0 (pruned) |
| `loginCard` | modern | *(none)* | `[data-testid="login-card"]`<br>`.v2-login-card`<br>`.hl-v2-auth-card` | Pruned (New UI out of scope) |
| `loginFooter` | classic | `.foot-note` (1) | `.hl_login--footer`<br>`.login-footer-links` | Verified `.foot-note` (1); dead candidates matched 0 (pruned) |
| `loginFooter` | modern | *(none)* | `[data-testid="login-footer"]`<br>`.v2-login-footer`<br>`.hl-v2-auth-footer` | Pruned (New UI out of scope) |
| `piiTargets` | classic | *(none)* | `.contact-name`<br>`.contact-email`<br>`.contact-phone`<br>`.opportunitiesCard .card-title`<br>`.monetary-value`<br>`.hl_conversations--contact-name` | **UNVERIFIED** — all selectors in group matched 0 across all 12 screens (candidates for removal) |
| `piiTargets` | modern | `.crm-opportunities-stage-value` (1/12, max 9)<br>`#location-switcher-sidbar-v2 .hl_switcher-loc-name` (12/12, max 1) | `[data-testid="contact-name"]`<br>`[data-testid="contact-email"]`<br>`[data-testid="contact-phone"]`<br>`[data-testid="deal-value"]`<br>`.v2-pii-field`<br>`a[data-tour="opp-card-name"]`<br>`.crm-opportunities-card-fields td`<br>`.custom-inline-email input`<br>`.custom-inline-phone input`<br>`.panel-resize-slot--contact-details input` | Dead entries are **UNVERIFIED** candidates for removal |
