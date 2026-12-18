# Top Bar Navigation Fix & P2 `/login` Closeout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the broken `navMode === 'topbar'` horizontal navigation layout in compiled production CSS and close out P2 by verifying `/login` selectors against live unauthenticated GHL, adding a sanitized `/login` fixture + preview route, and covering both with Vitest and Playwright tests.

**Architecture:** All GHL selectors remain centralized in `src/engine/ghlSelectors.ts` and framework-independent compiler logic in `src/engine/compileCss.ts`. The preview renders the verbatim sanitized `fixtures/classic/login.html` inside `IframePortal.tsx` with baseline styles in `ghlBaseline.css` and compiled production CSS/JS.

**Tech Stack:** TypeScript 5, React 19, Zustand 5, Vitest, Playwright (Chromium)

**Spec:** Prioritized backlog in [`docs/ROADMAP.md`](../../ROADMAP.md) (P0 Top Bar Fix & P2 `/login` Closeout).

## Global Constraints

- Keep `src/engine/` completely independent of React (no React imports).
- Centralize all GHL selectors in `src/engine/ghlSelectors.ts`; add only selectors verified from live DOM or diagnostics.
- Scope all generated CSS to `html[data-ag-theme="..."]` and use CSS custom properties for theme values.
- Sanitize all HTML fixtures: zero PII, zero real URLs/emails/tokens, strip `data-v-*` attributes.
- Run `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, and `npm.cmd run test:e2e` before completion.

## Review Focus

- Topbar mode must not leave `.hl_nav-settings` (`position: absolute; bottom: 14px`) overlapping `#sidebar-v2` nav links.
- Topbar mode must offset `.sidebar-v2-location > section.w-full` as well as `.hl_wrapper` and `.hl_header` by `58px`.
- Topbar mode must hide `.hl_collapse-button` and `.divider` / `[id^="sb_divider"]` so vertical dividers do not appear as broken horizontal blocks.
- `loginCard` must target `.hl_login--body .card` (not the inner `.login-card-heading`), and `loginFooter` must target `.foot-note` (pruning dead `.hl_login--footer` / `.login-footer-links`).
- Switching to the `login` preview route must render `section.hl_login` cleanly without `#sidebar-v2` and respond to `Login Page Studio` toggles in real time.

---

### Task 1: Fix Top Bar Navigation Layout (`navMode === 'topbar'`)

**Files:**
- Modify: `src/engine/compileCss.ts:706-781`
- Test: `src/engine/__tests__/compileCss.test.ts`
- Test: `tests/e2e/computed-styles.spec.ts`

**Interfaces:**
- Consumes: `ThemeConfig.layout.navMode` (`'sidebar' | 'topbar'`)
- Produces: Scoped `${root}[data-ag-topbar="true"]` CSS rules in `compileThemeCss()`

- [ ] **Step 1: Write failing Vitest unit test for topbar inner wrapper and `.hl_nav-settings` rules**
- [ ] **Step 2: Run Vitest to verify the new test fails**
  - Run: `npm.cmd test -- src/engine/__tests__/compileCss.test.ts`
- [ ] **Step 3: Update `src/engine/compileCss.ts` section `11. Topbar Navigation Mode`**
  - Convert `#sidebar-v2 > .relative.flex.flex-col` and `.lead-connector` to horizontal `flex-direction: row` with `height: 58px`.
  - Hide `.hl_collapse-button` and `button[aria-label="Collapse sidebar"]`.
  - Hide `.modal:not(.show)` inside `#sidebar-v2`.
  - Compact `.agency-logo-container`, `.agency-logo`, `#location-switcher-sidbar-v2`, `#sidebar-v2 .lead-connector > .mb-4`, and `#globalSearchOpener`.
  - Reset `.hl_nav-settings` to `position: static !important; bottom: auto !important; width: auto !important; height: 100% !important; border-left: 1px solid var(--ag-sidebar-border) !important;`.
  - Hide `.divider` alongside `[id^="sb_divider"]`.
  - Offset `.sidebar-v2-location > section.w-full` and `.hl_header` by `58px`.
- [ ] **Step 4: Run Vitest to verify unit test passes**
- [ ] **Step 5: Add Playwright layout test in `tests/e2e/computed-styles.spec.ts` for Top bar template (`Obsidian Neon`)**

---

### Task 2: Complete P2 — Verified `/login` Selectors, Sanitized Fixture, Preview Route & Playwright Test

**Files:**
- Modify: `src/engine/ghlSelectors.ts` (`loginRoot`, `loginCard`, `loginFooter`)
- Create: `fixtures/classic/login.html`
- Modify: `src/components/preview/ghlBaseline.css`
- Modify: `src/components/preview/fixtures.ts`
- Modify: `src/state/themeStore.ts`
- Modify: `src/components/preview/PreviewWorkspace.tsx`
- Modify: `src/components/preview/IframePortal.tsx`
- Test: `tests/e2e/computed-styles.spec.ts`

**Interfaces:**
- Consumes: `GHL_SELECTORS.loginRoot`, `GHL_SELECTORS.loginCard`, `GHL_SELECTORS.loginFooter`
- Produces: `FixtureRoute` / `PreviewRoute` including `'login'`, `FIXTURE_HTML.login`, and `/login` route mapping in `IframePortal.tsx`

- [ ] **Step 1: Update `src/engine/ghlSelectors.ts` with verified `/login` selectors and prune dead candidates**
- [ ] **Step 2: Create sanitized `fixtures/classic/login.html` from live unauthenticated `https://app.ad-ios.com/` capture**
- [ ] **Step 3: Add default unstyled GHL login baseline rules to `src/components/preview/ghlBaseline.css`**
- [ ] **Step 4: Wire `'login'` route into `fixtures.ts`, `themeStore.ts`, `PreviewWorkspace.tsx`, and `IframePortal.tsx`**
- [ ] **Step 5: Add Playwright test in `tests/e2e/computed-styles.spec.ts` verifying `Login Page Studio` background, card radius, and `hideFooter`**

---

### Task 3: Close Out Docs, Measure Payload & Run Full Verification Gate

**Files:**
- Modify: `diagnostics/SUMMARY.md`
- Modify: `docs/ROADMAP.md`
- Modify: `docs/STATUS.md`
- Modify: `docs/ARCHITECTURE.md`

- [ ] **Step 1: Update `diagnostics/SUMMARY.md` with 2026-12-18 Unauthenticated `/login` Capture and table rows**
- [ ] **Step 2: Update `docs/ROADMAP.md`, `docs/STATUS.md`, and `docs/ARCHITECTURE.md` (mark P0 & P2 Done, update payload metrics)**
- [ ] **Step 3: Run full verification gates (`typecheck`, `test`, `build`, `test:e2e`)**
- [ ] **Step 4: Commit changes with conventional commit messages**
