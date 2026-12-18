# Roadmap — AD-IOS Theme Builder

Prioritized engineering backlog maintained alongside the repository guidance in [`AGENTS.md`](../AGENTS.md). (Replaces the completed/stale v1 task list in `docs/superpowers/plans/2026-12-16-ad-ios-theme-builder.md`.)

## Status Overview

| Priority | Known Issue | Status | Primary Files |
| --- | --- | --- | --- |
| **P0** | Top Bar Navigation Layout Fix | **Done** (horizontal `.lead-connector` flow, `position: static` `.hl_nav-settings`, collapse button & divider hiding, `58px` `section.w-full` + `.hl_header` offset, Playwright layout test) | `src/engine/compileCss.ts`, `tests/e2e/computed-styles.spec.ts` |
| **P1** | #1 Fixture-based production preview | **Done** (production-only CSS + Classic fixture preview + compiled runtime in iframe + Playwright `test:e2e` suite) | `src/components/preview/`, `fixtures/classic/`, `tests/e2e/` |
| **P2** | #2 Selector cleanup & `diagnose()` health UI | **Done** (Selector Health panel, verified `.chat-bubble-outbound`, `.crm-opportunities-card`, and unauthenticated `/login` selectors + `fixtures/classic/login.html` + `Login` preview route) | `src/engine/ghlSelectors.ts`, `src/components/preview/`, `fixtures/classic/login.html` |
| **P3** | #3 Split shared structural CSS from per-theme tokens | **Done** (shared identical structural sections once with `:is()`; theme tokens/conditional overrides stay scoped) | `src/engine/compileCss.ts` |
| **P4** | #4 Content-hashed immutable assets & single CSS source | **Done** (immutable hashed `.runtime.<hash>.js` + per-theme `.<themeKey>.<hash>.css`, stable `/scripts/<slug>.js`, hash-versioned `localStorage`, CSP `<link>` fallback, 1-release retention, **Deploy to live** UI) | `src/engine/hash.ts`, `src/engine/compileJs.ts`, `src/engine/compileHostedJs.ts`, `server/index.mjs`, `src/components/modals/ExportModal.tsx` |
| **P5** | #5 Narrow `MutationObserver`, PatchManager, Flyouts & lifecycle | **Done** (`PatchManager` restore, `FlyoutManager`, narrowed `#sidebar-v2`/`.hl_header` observer, `destroy()`, source-scoped `register()`) | `src/engine/compileJs.ts`, `src/engine/compileHostedJs.ts` |
| **P6** | #6 Fix `detectLayout()` Classic-as-modern misclassification | **Done** (`detectLayout()` and `data-ag-layout` deleted; Classic shell only) | `src/engine/compileJs.ts`, `src/components/preview/` |
| **P7** | #7 Documentation refresh | **Done** (`README.md`, `docs/STATUS.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`) | `README.md`, `docs/` |
| **P8** | Shared HighRise/NaiveUI primitives, dark-canvas auto-adapt & Motion Studio | **Done** (8 shared `.hr-*`/`.n-*` primitives, `--ag-control-*`/`--ag-focus-ring` auto-adapt, `motionPreset` + 4 GPU-composited effects) | `src/engine/ghlSelectors.ts`, `src/engine/colorEngine.ts`, `src/engine/schema.ts`, `src/engine/compileCss.ts`, `src/components/sections/LayoutSection.tsx` |
| **P9** | **Editor shell & editing workspace (GitHub #2)** | **Done** (viewport-sized desktop split, independently scrolling settings rail, clearer live-editing context, responsive preview controls, keyboard focus and reduced-motion support) | `src/App.tsx`, `src/components/SettingsRail.tsx`, `src/components/AgencyStudioRail.tsx`, `src/components/preview/PreviewWorkspace.tsx`, `src/components/ui/AccordionCard.tsx`, `src/index.css`, `tests/e2e/builder-shell.spec.ts` |
| **P10** | **Editing workflow & preview fidelity (GitHub #3)** | **In progress** (click-to-edit inspector, element-specific colors, and live-verified Contacts Tabulator styling; broader route/content parity remains open) | `src/components/preview/`, `src/components/sections/ElementStylesSection.tsx`, `src/engine/compileCss.ts`, `src/engine/schema.ts`, `tests/e2e/computed-styles.spec.ts` |

---

## Detailed Milestones

### P1 — Fixture-Based Production Preview (Issue #1)
- **Done**:
  - Captured and sanitized Classic-shell GHL fixtures in [`fixtures/classic/`](../fixtures/classic/) (`dashboard`, `conversations`, `contacts`, `opportunities`, `calendars`; removed redirected `settings-profile.html` duplicate).
  - **Task B Step 1**: Removed `mode: 'production' | 'preview'` and `preview` selector chains from [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts), [`src/engine/compileCss.ts`](../src/engine/compileCss.ts), [`src/engine/index.ts`](../src/engine/index.ts), and all callers — compiler now emits production CSS unconditionally.
  - **Task B Step 2**: Migrated [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) and [`PreviewWorkspace.tsx`](../src/components/preview/PreviewWorkspace.tsx) to render the 5 verbatim Classic fixtures inside `#app > .pmd-app--panel-flat > .pmd-app__side-dock-main-surface` with [`ghlBaseline.css`](../src/components/preview/ghlBaseline.css) (mimicking GHL default sidebar/header/Tailwind/HighRise specificity fights without `--ag-*` tokens) and load-time SVG placeholder `src` injection for empty `<img>` tags. Deleted superseded React simulator screens.
  - **Task B Step 3**: Executed compiled production runtime inside [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) via an `AppUtils` shim and added Playwright (Chromium) `npm run test:e2e` suites ([`tests/e2e/computed-styles.spec.ts`](../tests/e2e/computed-styles.spec.ts), [`tests/e2e/runtime-behaviors.spec.ts`](../tests/e2e/runtime-behaviors.spec.ts)) asserting computed styles, non-leakage, and live runtime behaviors across all 5 Classic fixtures.

### P2 — Selector Audit Cleanup & Health Panel (Issue #2)
- **Done**:
  - Completed live GHL audit across 12 captures (full selector table in [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md)).
  - Restructured `src/engine/ghlSelectors.ts` into `shell` (Classic `#sidebar-v2`) and `surfaces` (HighRise/NaiveUI embeds), pruned confirmed dead and New-UI-only selectors, narrowed `dashboardMain` to `.pmd-app__side-dock-main-surface` + `#location-dashboard`, cleaned dead `svg`/`.sidebar-image-icon` nav icon rules, added `<i>` tile handling, and updated `diagnose()` to wait/retry up to 10 s for `#sidebar-v2` links.
- **Done**: Added a builder Selector Health panel that accepts the JSON array returned by `JSON.stringify(await window.__ADIOS_THEME_CONTROLLER__.diagnose())`, validates its shape, and displays match counts and matched selectors. The cross-origin handoff is user copy/paste from GHL DevTools.
- **Done**: Verified `.chat-bubble-outbound` against an active thread, `.crm-opportunities-card` against a populated board, and `loginRoot` / `loginCard` / `loginFooter` against live unauthenticated `https://app.ad-ios.com/`; added sanitized fragments/fixtures (`fixtures/classic/login.html`) and covered all of them in Playwright (`tests/e2e/computed-styles.spec.ts`).

### P3 — Shared Structural CSS + Per-Theme Token Blocks (Issue #3)
- **Done**: `compileBundleCss()` now groups identical generated structural sections under a combined `:is(html[data-ag-theme="…"], …)` root while leaving token blocks, custom CSS, and theme-dependent feature sections scoped to their themes. Bundles containing intentionally global custom CSS retain the original theme-by-theme order so cascade behavior stays unchanged.
- **Measured result**: the reproducible five-template compact CSS bundle fell from `85,204 B` to `60,762 B` (**−24,442 B / −28.7%**). Combined CSS + JS fell from `139,520 B` to `115,078 B` (**−24,442 B / −17.5%**). See the measurement method and full counts below.

### P4 — Content-Hashed Caching, Per-Subaccount Isolation & Single CSS Path (Issue #4) — Done
- **Design & plan:** [2026-12-18-p4-hosted-delivery-design.md](superpowers/specs/2026-12-18-p4-hosted-delivery-design.md) · [2026-12-18-p4-hosted-delivery.md](superpowers/plans/2026-12-18-p4-hosted-delivery.md).
- **Done**:
  - Added synchronous pure-TS SHA-256 hashing ([`src/engine/hash.ts`](../src/engine/hash.ts)) matched by `node:crypto` verification in [`server/index.mjs`](../server/index.mjs).
  - Split hosted delivery into immutable content-hashed assets (`<slug>.runtime.<jsHash>.js` with zero embedded CSS + per-theme `<slug>.<themeKey>.<cssHash>.css`, served with `Cache-Control: public, max-age=31536000, immutable` for Cloudflare Edge CDN) behind a tiny stable `/scripts/<slug>.js` bootstrapper (`ETag` + `max-age=60, must-revalidate`), removing the per-minute `Math.floor(Date.now() / 60000)` query cache-buster.
  - Added runtime per-subaccount stylesheet management in [`src/engine/compileJs.ts`](../src/engine/compileJs.ts) (mounts only the active sub-account's CSS, checks hash-versioned `localStorage`, swaps on sub-account change, unmounts on unthemed routes/`destroy()`, and falls back to `<link rel="stylesheet">` if `fetch()` is blocked by CSP `connect-src`).
  - Enforced **one authoritative CSS delivery path per install mode** (`ghl-js` 1-paste Custom JS vs. `css-import` + `split-js` with `data-css-mode="external"`), retired `fast-head` and the Hosted-tab single-file `.js` download, added 1-release hashed-file retention in `server/index.mjs`, and upgraded `ExportModal.tsx` to a 1-click **Deploy to live** workflow.
  - **Measured P4 hosted result** (5-theme compact bundle): stable entry is `1,298 B`; JS-only immutable runtime is `60,641 B` (zero embedded CSS); each sub-account fetches only its own isolated CSS (`13,917 B – 19,536 B`, vs. `57,553 B` combined sidecar / `60,762 B` P3 bundle). Single-theme compact hosted delivery: `1,260 B` entry + `50,680 B` runtime + `14,045 B` CSS.

### P5 — Narrow `MutationObserver`, PatchManager, Flyouts & Lifecycle (Issue #5) — Done
- **Resolution**: Added reversible `PatchManager` (restores original inline styles & `.nav-title` text), lifecycle-managed `FlyoutManager` (`GHL_MENU_ID_MAP` matching, hover-bridge delay, `Escape`/click-outside dismissal, viewport clamping, teardown on disable), narrowed `MutationObserver` to `#sidebar-v2` and `.hl_header` with self-disconnecting `#app` mount fallback + `isPatching` guard, split `applyAttributes()` vs debounced/idle `patchDom()`, added `destroy()` teardown, and implemented source-scoped / `{ replace: true }` `register()` semantics (`compileHostedScript()` passes `sourceId: slug`).

### P6 — Remove `detectLayout()` Misclassification (Issue #6) — Done
- **Resolution**: Deleted `detectLayout()` and `data-ag-layout` from `src/engine/compileJs.ts`, removed the Classic/New UI toggle and `ghlLayout` state from the store and preview components (no CSS consumed `data-ag-layout`, and New UI is out of scope for now). See [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) for the original misclassification evidence.

### P9 — Editor Shell & Editing Workspace (GitHub Issue #2) — Done
- **Resolution**: Kept the existing Zustand state and fixture iframe, fit the desktop workspace to the available viewport, gave the settings rail independent scrolling, clarified its live-editing context, and kept route and preview controls usable on narrow screens. Added visible keyboard focus, reduced-motion overrides, accordion control relationships, and responsive browser coverage in [`tests/e2e/builder-shell.spec.ts`](../tests/e2e/builder-shell.spec.ts).
- **Scope**: UI shell only. Theme output, saved theme data, compiler, deployment flow, and the click-to-edit inspector work tracked in Issue #3 were not changed.

### P10 — Editing Workflow & Preview Fidelity (GitHub Issue #3) — In Progress
- Clicking a matched preview element selects its closest verified selector, opens and scrolls to the owning editor section, and leaves a visible selection outline while Inspector mode stays on.
- Added independently editable card surface/border, form surface/border, Contacts table header/row-hover/border, and outbound-message colors. Buttons, navigation, and Opportunities retain their existing dedicated controls.
- Verified the Contacts preview's Tabulator structure (`.contacts-table-card`, `.tabulator-header`, `.tabulator-col`, `.tabulator-row`, and `.tabulator-cell`) against both the captured fixture and an authenticated live Contacts route. The live dashboard also confirmed the Classic sidebar, cards, and SVG structure. This is targeted current-interface verification; broader route and release parity still needs ongoing comparison.
- Corrected the captured route fixtures' `viewBox="555-0100"` artifacts, which came from phone-number redaction, to valid square viewBoxes; added fixture validation to prevent malformed sanitized SVG geometry from returning.
- Playwright checks cover clicking a card to open its editor section and live preview updates for bubble and Contacts table colors. No production theme was deployed during this verification.

---

## Next Feature Wave (Prioritized vs. `ghldashboardbuilder.com/builder`)

Prioritized backlog comparing AD-IOS Theme Builder against `ghldashboardbuilder.com/builder` (audited 2026-12-18).

### Already Ahead in AD-IOS Theme Builder
AD-IOS already ships capabilities that are either locked behind paid tiers (`$480–$880`) or absent in the competitor's free builder:
- Full **Menu Editor** (rename, reorder, hide, custom badges, custom link colors)
- **Motion Studio** (`motionPreset` + GPU-composited card lift, route transitions, button micro-interactions, nav hover slide)
- **Gradient Studio** + automatic dark-canvas contrast adaptation (`--ag-control-*`, `--ag-focus-ring`)
- **Custom CSS** (scoped or global)
- **Multi-theme bundles** (All Sub-Accounts base + per-Location ID overrides)
- **Hosted CDN delivery** (content-hashed immutable runtime & per-theme CSS + 1-click **Deploy to live**)

### Prioritized Execution Order

| Priority | Task / Wave | Scope & Rationale |
| --- | --- | --- |
| **P0 (Immediate)** | **Fix Top Bar Navigation Layout** — **Done** | Fixed `navMode === 'topbar'` in `src/engine/compileCss.ts`: converted `#sidebar-v2 > .relative.flex.flex-col` and `.lead-connector` to horizontal `flex-row`, reset `.hl_nav-settings` to `position: static` with a left border, hid `.hl_collapse-button`, compacted logo/switcher/search, hid `.divider`, and offset `.sidebar-v2-location > section.w-full` + `.hl_header` by `58px`. Verified with Vitest + Playwright layout assertions. |
| **P2 (Closeout)** | **Unauthenticated `/login` Audit & Preview Screen** — **Done** | Verified `loginRoot`, `loginCard`, and `loginFooter` against live unauthenticated `https://app.ad-ios.com/`, pruned dead login selectors, added sanitized `fixtures/classic/login.html` + `ghlBaseline.css` login defaults, wired the `Login` preview route, and added Playwright computed-style tests. |
| **Wave 1** | **Menu Favourites & Live Menu Counts** | Pin/star frequent nav items (persisted per user/location) and support live dynamic unread/count badges via narrow DOM observation in `PatchManager`, extending `MenuEditorSection.tsx`. |
| **Wave 2** | **Header Utility Controls & Branded Notification Pop-ups** | Show/hide/customize `.hl_header--controls` utility buttons and add dismissible agency announcement/notification pop-ups mounted cleanly with `destroy()` teardown. |
| **Wave 3** | **Multi-Language & RTL Support + Location-Scoped Language Switcher** | Support 15 languages (including Arabic, Hebrew, and Urdu RTL with `dir="rtl"` layout adjustments), an optional header language toggle, and a Location ID allowlist for where the toggle appears. |
| **Wave 4** | **Welcome Banner & Login Studio Polish** | Banner background modes (`Design`, `Photo` with `light`/`medium`/`dark` darken, custom 2-color gradient) and extra layouts (`Hero`, `Tiles`, `Card`); Login quotes, a "Larger view" visual layout picker modal, and an inline white-label logo setup guide. |
| **Wave 5** | **Shareable Design Links & Guarded Custom JS** | Shareable read-only preview URLs (`?design=...`) and optional guarded Custom JS injection alongside Custom CSS. |
| **Last (Deferred)** | **Additional Templates & New GHL UI Toggle** | Expanding preset templates (32+) and adding an `Old` / `New` HighLevel layout toggle — explicitly deferred to last per user priority and Classic-shell scope. |

---

## Verification Gates & Payload Baseline

Every change touching `src/engine/` or `src/components/preview/` must satisfy the testing guidance in [`AGENTS.md`](../AGENTS.md):

- `npm run typecheck`, `npm test`, and `npm run build` pass.
- No GHL selectors added outside `src/engine/ghlSelectors.ts`.
- Report compact production payload delta against the `a71cb7d` baseline:

| Metric | Baseline (`a71cb7d`) | Pre-P3 baseline (2026-12-18) | Post-P3 | Current (post-P8) |
| --- | --- | --- | --- | --- |
| Single-theme CSS (compact) | `~43 KB` | `14,585 B` (AD-IOS Crisp) | `14,585 B` | `21,319 B` (`+6,734 B`) |
| Single-theme CSS rules (`{` blocks) | `79` | `45` | `45` | `70` (`+25`) |
| Single-theme `!important` declarations | `137` | `67` | `67` | `89` (`+22`) |
| Single-theme `:has()` selectors | `26` | `1` | `1` | `1` (`0`) |
| Hosted JS | `~35 KB` | Not remeasured (P3 changes CSS only) | Not remeasured | — |
| 5-theme bundle CSS (compact) | — | `85,204 B` | `60,762 B` | `76,843 B` (`+16,081 B` vs P3, `−8,361 B` vs pre-P3) |
| 5-theme bundle JS (compact) | — | `54,316 B` | `54,316 B` | `60,030 B` (`+5,714 B`) |
| 5-theme bundle total (CSS + JS) | `~245 KB` | `139,520 B` | `115,078 B` | `136,873 B` (`+21,795 B` vs P3, `−2,647 B` vs pre-P3) |
| 5-theme bundle CSS rules (`{` blocks) | — | `269` | `138` | `170` (`+32`) |

**Measurement method (2026-12-18):** `compileTheme()` / `compileThemeBundle()` with `compact: true`; UTF-8 byte counts from compiler stats. The single-theme sample is AD-IOS Crisp. The bundle uses the first five shipped templates (`TEMPLATES.slice(0, 5)`), with Crisp as the All Sub-Accounts base and the remaining four assigned distinct Single Location IDs. Rule counts are `{` characters in emitted compact CSS; `!important` and `:has()` counts are literal regex matches. These are source payload sizes, not gzip transfer sizes. The single-theme output is unchanged by P3.
