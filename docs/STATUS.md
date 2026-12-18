# AD-IOS Theme Builder — Project Status

Quick reference for current architecture, live GoHighLevel (GHL) ground-truth findings, completed milestones, and remaining rollout/coverage gaps.

## What This Repo Is

- **Product**: Visual white-label theme studio for GHL (React 19 + Vite 6 + TypeScript 5 + Zustand 5 + Tailwind v4) with a framework-agnostic compiler (`src/engine/`, also bundled to `dist-server/engine.mjs` via [`tools/build-engine.mjs`](../tools/build-engine.mjs)), PostgreSQL persistence + GHL Private Integration sync (`server/store.mjs`, `server/ghlClient.mjs`, `server/agencyCompiler.mjs`), and a Node hosting server ([`server/index.mjs`](../server/index.mjs)) deployed via Docker + Traefik.
- **Delivery model**: One permanent agency hosted script (`/scripts/ad-ios.js`) pasted once into GHL Agency White-Label Custom JS, backed by PostgreSQL theme/location assignments and atomic server-side recompilation.
- **Scope**: Classic shell (`#sidebar-v2` + `.hl_header`) plus embedded HighRise/NaiveUI surfaces. New UI shells are out of scope for now.
- **Core risk**: Preview-to-production divergence — GHL's Vue SPA DOM and CSS are outside our control, so every selector and style rule must be backed by live captures or fixtures.

## Completed Milestones

### Single-Script Agency Deployment + PostgreSQL Persistence + GHL Sync + Agency & Login Studio (Complete)

- **Explicit-location agency compiler & safety gates (`src/engine/`)**:
  - Added `compileAgencyBundle()` in [`src/engine/compileHostedJs.ts`](../src/engine/compileHostedJs.ts) compiling sub-account themes strictly as `mode: 'locations'` with explicit `locationIds` (no catch-all base theme) plus an optional reserved `'agency-global'` entry (`mode: 'agency'`, independently gated by `applyToLogin` and `applyToAgency`).
  - Added a hard built-in hostname safety gate in [`src/engine/compileJs.ts`](../src/engine/compileJs.ts) and `buildLoaderSnippet()`: `app.gohighlevel.com` and `*.gohighlevel.com` **always** stay 100% native GHL on both `/login` and dashboards (even with pre-cached `localStorage` keys), while custom themes activate only on the agency's configured white-label domain (`targeting.allowedHost`, default `app.ad-ios.com`).
  - Fixed `/login` context-detection precedence over `AppUtils.Utilities.getCurrentLocation()`, and added 0-theme reset compilation (`0 sub-accounts (Default GHL reset)`) with stale `adios_active_theme_loc:<id>` and `adios_theme_cache_<slug>_*` pruning.
- **PostgreSQL store, GHL location sync & server API (`server/`, `tools/`)**:
  - Added [`tools/build-engine.mjs`](../tools/build-engine.mjs) (`npm run build:engine`, chained into `npm run build`) outputting `dist-server/engine.mjs`.
  - Added [`server/store.mjs`](../server/store.mjs) (`createPgStore` + `createMemoryStore` fallback) managing `agencies`, `themes` (immutable `thm-<8-hex>` IDs decoupled from display name, case-insensitive `themes_agency_name_unique_idx`), `ghl_locations` (soft-deactivating omitted GHL locations without deleting live assignments), and `location_theme_assignments` (`PRIMARY KEY (agency_id, location_id)`).
  - Added [`server/ghlClient.mjs`](../server/ghlClient.mjs) (`GET https://services.leadconnectorhq.com/locations/search`, `Version: 2021-07-28`, `locations.readonly` scope, `limit=100` pagination) and [`server/agencyCompiler.mjs`](../server/agencyCompiler.mjs) (`publishAgencyBundle()` + serialized per-slug atomic file swaps with 1-prior-release retention and orphan pruning).
  - Extended [`server/index.mjs`](../server/index.mjs) with authenticated `/api/bootstrap`, `/api/themes*`, `/api/locations*`, and `/api/agency*` REST endpoints, automatic recompile on assigned theme deletion, and `GHL_PRIVATE_TOKEN` / `DATABASE_URL` secret redaction.
- **Workspace separation, Generate JS deploy UX & legacy import (`src/`)**:
  - Added [`src/api/agencyApi.ts`](../src/api/agencyApi.ts) and hydrated [`src/state/themeStore.ts`](../src/state/themeStore.ts) from `/api/bootstrap`.
  - Split the builder header ([`HeaderBar.tsx`](../src/components/HeaderBar.tsx)) and rails into **Sub-Account Themes** vs **Agency & Login Studio** ([`AgencyStudioRail.tsx`](../src/components/AgencyStudioRail.tsx), locking preview to `/login` on `app.ad-ios.com/login` with `/agency` OFF by default).
  - Added **Generate JS** ([`DeployModal.tsx`](../src/components/modals/DeployModal.tsx) + [`deployDiff.ts`](../src/components/modals/deployDiff.ts)) for GHL sync, manual Location ID entry, Single vs Multiple location assignment, override/reset diffing, and 1-time GHL loader snippets; upgraded [`ThemeLibraryModal.tsx`](../src/components/modals/ThemeLibraryModal.tsx) with Postgres status and one-click legacy `localStorage` import; slimmed [`ExportModal.tsx`](../src/components/modals/ExportModal.tsx) to location-scoped raw code inspection.
- **Automated verification**:
  - **Vitest** (`npm test`): 10 test files, 105 tests covering engine schema/color/compilers, `deployDiff`, Zustand store hydration/mutations, `server/store.mjs` (memory + mocked `pg` Pool/client), `server/ghlClient.mjs` (mocked `fetch`), and `server/index.mjs` REST + atomic publish routes.
  - **Playwright Chromium E2E** (`npm run test:e2e`): 4 spec files, 22 tests covering Classic fixture computed styles, Top bar layout, Agency & Login `/login` workspace preview, `PatchManager` / `FlyoutManager` / Welcome Banner / Privacy Eye runtime behaviors, Selector Health diagnostics, P4 CSS isolation/CSP fallback, and single-agency bundle E2E (explicit location assignment, unassigned isolation, theme override swap, 0-theme reset + `localStorage` pruning, `/login` `agency-global`, and `app.gohighlevel.com` escape hatch).

### Remaining Live-Environment Rollout & Coverage Gaps

1. **`/agency` HTML fixture**: `/agency` still has no captured HTML fixture. In **Agency & Login** mode, live preview renders `/login` on `app.ad-ios.com/login` and displays a warning banner when **Style Agency View (`/agency`)** is toggled ON; `/agency` styling must be verified directly on the live white-label domain after deploying.
2. **Live VPS PostgreSQL + GHL Private Integration smoke test**: `createPgStore` and `fetchGhlLocations` are verified in automated suites via mocked `pg` Pool/client and mocked `fetch`. After deploying to the VPS with real `DATABASE_URL`, `GHL_PRIVATE_TOKEN` (`locations.readonly`), and `GHL_COMPANY_ID`, run a live smoke test of `/api/bootstrap`, `/api/locations/sync`, and `/api/agency/deploy`.

---

## Live GHL Ground-Truth Audit & Earlier Milestones

- **Audit results**: Read-only Chrome DevTools audit across CLEAN and THEMED sub-accounts on `app.ad-ios.com` is recorded in [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) (per-route captures in [`diagnostics/`](../diagnostics/)).
- **Sanitized DOM fixtures**: Classic-shell HTML fixtures captured from CLEAN (text masked, URLs/values blanked, location IDs scrubbed) live in [`fixtures/classic/`](../fixtures/classic/).
- **Task A (Issues #2 & #6 — Complete)**:
  - Restructured [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts) into `shell` (Classic `#sidebar-v2`) and `surfaces` (HighRise/NaiveUI embeds), pruning confirmed zero-match and New-UI-only selectors. `loginRoot` (`.hl_login`, `#app .hl_login--body`, `section.hl_login`), `loginCard` (`.hl_login--body .card`), `loginFooter` (`.foot-note`), `.chat-bubble-outbound`, and `.crm-opportunities-card` are verified and covered by sanitized fixtures.
  - Narrowed `dashboardMain` to `.pmd-app__side-dock-main-surface` + `#location-dashboard` (fixture-verified that `.hr-wrapper-container` over-applies to modals, header power-dialer, onboarding chat, and sidebars).
  - Removed dead `svg` / `.sidebar-image-icon` nav icon rules and added `<i>` custom-link tile handling in [`src/engine/compileCss.ts`](../src/engine/compileCss.ts).
  - Deleted `detectLayout()` and `data-ag-layout` from runtime JS, store, and preview components; updated `diagnose()` to wait/retry up to 10 s for `#sidebar-v2` nav links.
- **Task B (Issue #1 — Complete)**:
  - Removed `mode` (`'production' | 'preview'`) and synthetic `preview` selectors so the compiler emits production CSS unconditionally.
  - Replaced synthetic React simulator screens with fixture-based rendering in [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) against the 6 verbatim Classic fixtures (`dashboard`, `conversations`, `contacts`, `opportunities`, `calendars`, `login`) + [`ghlBaseline.css`](../src/components/preview/ghlBaseline.css) + runtime SVG placeholder `<img>` injection.
  - Wired the compiled production runtime JS via a minimal `AppUtils` shim (`RouteHelper`, `Utilities`, `Storage`) and added Playwright Chromium suites ([`tests/e2e/computed-styles.spec.ts`](../tests/e2e/computed-styles.spec.ts) and [`tests/e2e/runtime-behaviors.spec.ts`](../tests/e2e/runtime-behaviors.spec.ts)).
- **Runtime Hardening & Lifecycle (Issue #5 — Complete)**:
  - Added `PatchManager`, lifecycle-managed `FlyoutManager`, narrowed `#sidebar-v2` + `.hl_header` `MutationObserver` (with `#app` fallback and `isPatching` guard), `destroy()` teardown, and source-scoped `register()` semantics in [`src/engine/compileJs.ts`](../src/engine/compileJs.ts).
- **P3 (Issue #3 — Complete)**: `compileBundleCss()` groups identical generated structural sections under combined `:is()` theme roots while keeping tokens, theme-dependent overrides, and custom CSS scoped (on the first five templates, compact bundle CSS dropped from `85,204 B` to `60,762 B`, `−28.7%`).
- **P4 (Issue #4 — Complete)**: Split hosted delivery into immutable content-hashed assets (`<slug>.runtime.<jsHash>.js` with zero embedded CSS + per-theme `<slug>.<themeKey>.<cssHash>.css`, `Cache-Control: public, max-age=31536000, immutable`) behind a tiny stable `/scripts/<slug>.js` bootstrapper (`ETag` + `max-age=60, must-revalidate`) with hash-versioned `localStorage` caching, `<link>` CSP fallback, per-subaccount CSS isolation, and 1-release file retention.
- **P8 (Shared HighRise/NaiveUI Primitives, Dark-Canvas Auto-Adapt & Motion Studio — Complete)**: Added 8 fixture-verified HighRise/NaiveUI selector groups (`secondaryButton`, `inputField`, `selectControl`, `checkboxControl`, `badgeTag`, `dropdownSurface`, `cardHeader`, `highriseProvider`) in [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts), derived `--ag-control-*` and `--ag-focus-ring` tokens in [`src/engine/colorEngine.ts`](../src/engine/colorEngine.ts), and added GPU-composited, `prefers-reduced-motion`-safe `MotionPreset` and transition toggles in [`src/engine/schema.ts`](../src/engine/schema.ts), [`src/engine/compileCss.ts`](../src/engine/compileCss.ts), and [`src/components/sections/LayoutSection.tsx`](../src/components/sections/LayoutSection.tsx).

## Top Priorities (See [`docs/ROADMAP.md`](ROADMAP.md))

1. **Live VPS rollout smoke test & `/agency` capture**: Smoke-test live Postgres + GHL Private Integration sync on deployment, and capture an `/agency` HTML fixture when ready to preview agency-level dashboards.
2. **Next feature wave (Waves 1–5 → Last)**: Menu Favourites & Live Counts → Header Controls & Notification Pop-ups → Multi-Language/RTL & Location Switcher → Welcome Banner & Login Studio Polish → Shareable Design Links & Guarded Custom JS → Additional Templates & New UI Toggle (last). See [`docs/ROADMAP.md`](ROADMAP.md) for full details.

## Reference Map

| File | What It Covers |
| --- | --- |
| [`README.md`](../README.md) | Setup, commands, 1-script agency workflow, GHL Private Token setup, Docker/Traefik/Postgres env vars |
| [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) | Compiler pipeline, PostgreSQL schema, runtime controller, hosting server, selector strategy, coverage gaps |
| [`docs/ROADMAP.md`](ROADMAP.md) | Prioritized backlog (P0–P8 + feature waves), milestones, payload baseline |
| [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) | Complete live GHL selector audit table across 12 captures |
| [`fixtures/classic/`](../fixtures/classic/) | Sanitized GHL HTML fixtures for preview & computed-style tests |
| [`AGENTS.md`](../AGENTS.md) | Hard GHL engineering constraints and verification checklist |
