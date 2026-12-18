# AD-IOS Theme Builder — Project Status

Quick reference for current architecture, live GoHighLevel (GHL) ground-truth findings, and next engineering priorities.

## What This Repo Is

- **Product**: Visual white-label theme builder for GHL (React 19 + Vite 6 + TypeScript 5 + Zustand 5 + Tailwind v4) with a framework-agnostic compiler (`src/engine/`) and a Node hosting server (`server/index.mjs`) deployed via Docker + Traefik.
- **Scope**: Classic shell (`#sidebar-v2` + `.hl_header`) plus embedded HighRise/NaiveUI surfaces. New UI shells are out of scope for now.
- **Core risk**: Preview-to-production divergence — GHL's Vue SPA DOM and CSS are outside our control, so every selector and style rule must be backed by live captures or fixtures.

## Live GHL Ground-Truth Audit & Registry Status

- **Audit results**: Read-only Chrome DevTools audit across CLEAN and THEMED sub-accounts on `app.ad-ios.com` is recorded in [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) (per-route captures in [`diagnostics/`](../diagnostics/)).
- **Sanitized DOM fixtures**: Classic-shell HTML fixtures captured from CLEAN (text masked, URLs/values blanked, location IDs scrubbed) live in [`fixtures/classic/`](../fixtures/classic/).
- **Task A (Issues #2 & #6) complete**:
  - Restructured [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts) into `shell` (Classic `#sidebar-v2`) and `surfaces` (HighRise/NaiveUI embeds), pruning confirmed zero-match and New-UI-only selectors. `loginRoot` (`.hl_login`, `#app .hl_login--body`, `section.hl_login`), `loginCard` (`.hl_login--body .card`), `loginFooter` (`.foot-note`), `.chat-bubble-outbound`, and `.crm-opportunities-card` are verified and covered by sanitized fixtures.
  - Narrowed `dashboardMain` to `.pmd-app__side-dock-main-surface` + `#location-dashboard` (fixture-verified that `.hr-wrapper-container` over-applies to modals, header power-dialer, onboarding chat, and sidebars).
  - Removed dead `svg` / `.sidebar-image-icon` nav icon rules and added `<i>` custom-link tile handling in [`src/engine/compileCss.ts`](../src/engine/compileCss.ts).
  - Deleted `detectLayout()` and `data-ag-layout` from runtime JS, store, and preview components; updated `diagnose()` to wait/retry up to 10 s for `#sidebar-v2` nav links.

- **Task B (Issue #1 — Complete)**:
  - **Step 1**: Removed `mode` (`'production' | 'preview'`) and synthetic `preview` selectors from [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts), [`src/engine/compileCss.ts`](../src/engine/compileCss.ts), [`src/engine/index.ts`](../src/engine/index.ts), and all callers.
  - **Step 2**: Replaced synthetic React simulator screens (`GhlSimulator.tsx`, `simulatorBase.css`, `screens/*`) with fixture-based rendering in [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) against the 6 verbatim Classic fixtures (`dashboard`, `conversations`, `contacts`, `opportunities`, `calendars`, `login`) + [`ghlBaseline.css`](../src/components/preview/ghlBaseline.css) + runtime SVG placeholder `<img>` injection; deleted the redirected `fixtures/classic/settings-profile.html` duplicate.
  - **Step 3**: Wired the exact compiled production runtime JS into [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) via a minimal `AppUtils` shim (`RouteHelper`, `Utilities`, `Storage`) and added Playwright Chromium suites ([`tests/e2e/computed-styles.spec.ts`](../tests/e2e/computed-styles.spec.ts) and [`tests/e2e/runtime-behaviors.spec.ts`](../tests/e2e/runtime-behaviors.spec.ts)) run via `npm run test:e2e`.
- **Runtime Hardening & Lifecycle (Issue #5 — Complete)**:
  - Added `PatchManager` in [`src/engine/compileJs.ts`](../src/engine/compileJs.ts) recording original inline styles (`display`, `flex-direction`, `order`) and `.nav-title` text before first mutation, restoring them cleanly on revert, `topbar` toggle, theme switch, unthemed routes, or `destroy()`.
  - Replaced `attachFlyouts()` with lifecycle-managed `FlyoutManager` (matches `GHL_MENU_ID_MAP` IDs before `href`, `160ms` hover-bridge delay, `Escape`/click-outside dismissal, full listener/popup teardown on disable, sidebar + topbar viewport clamping).
  - Narrowed `MutationObserver` to `#sidebar-v2` + `.hl_header` with a self-disconnecting `#app` mount fallback and `isPatching` self-mutation guard, split `applyAttributes()` vs debounced/idle `patchDom()`, added `destroy()` teardown, and implemented source-scoped / `{ replace: true }` `register()` semantics (with `compileHostedScript()` passing `sourceId: slug`).
  - **Remaining preview vs production gap**: Preview now executes production CSS + compiled runtime JS on all 6 Classic fixtures (including `/login`) and includes sanitized live outbound-message and opportunity-card fragments; only `/agency` remains outside fixture coverage.
- **P3 (Issue #3 — Complete)**: `compileBundleCss()` groups identical generated structural sections under combined `:is()` theme roots while keeping tokens, theme-dependent overrides, and custom CSS scoped. Intentionally global custom CSS retains the original theme-by-theme cascade order. On the first five shipped templates, compact bundle CSS fell from `85,204 B` to `60,762 B` (`−28.7%`); total CSS + JS fell from `139,520 B` to `115,078 B` (`−17.5%`). Single-theme CSS remains `14,585 B`.

- **P4 (Issue #4 — Complete)**: Split hosted delivery into immutable content-hashed assets (`<slug>.runtime.<jsHash>.js` with zero embedded CSS + per-theme `<slug>.<themeKey>.<cssHash>.css`, `Cache-Control: public, max-age=31536000, immutable` for Cloudflare Edge CDN) behind a tiny stable `/scripts/<slug>.js` bootstrapper (`1.3 KB`, `ETag` + `max-age=60, must-revalidate`). Enforced one authoritative CSS path per install mode (`1-Paste Custom JS` with hash-versioned `localStorage` + `<link>` CSP fallback vs. `2-Line Split` `@import` + `data-css-mode="external"`), added per-subaccount CSS isolation (each sub-account loads only its own `13.9–19.5 KB` CSS instead of a `57.6 KB` 5-theme stylesheet, unmounting on unthemed routes), added 1-release file retention in `server/index.mjs`, and upgraded `ExportModal.tsx` to **Deploy to live**.

- **P8 (Shared HighRise/NaiveUI Primitives, Dark-Canvas Auto-Adapt & Motion Studio — Complete)**: Added 8 fixture-verified HighRise/NaiveUI selector groups (`secondaryButton`, `inputField`, `selectControl`, `checkboxControl`, `badgeTag`, `dropdownSurface`, `cardHeader`, `highriseProvider`) in [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts), derived `--ag-control-*` and `--ag-focus-ring` tokens in [`src/engine/colorEngine.ts`](../src/engine/colorEngine.ts) for automatic dark-canvas adaptation, and added GPU-composited, `prefers-reduced-motion`-safe `MotionPreset` and transition toggles (`cardHoverLift`, `routeTransitions`, `buttonMicroInteractions`, `navHoverSlide`) in [`src/engine/schema.ts`](../src/engine/schema.ts), [`src/engine/compileCss.ts`](../src/engine/compileCss.ts), and [`src/components/sections/LayoutSection.tsx`](../src/components/sections/LayoutSection.tsx).

## Top Priorities (See [`docs/ROADMAP.md`](ROADMAP.md))

1. **Next feature wave (Waves 1–5 → Last)** — Menu Favourites & Live Counts → Header Controls & Notification Pop-ups → Multi-Language/RTL & Location Switcher → Welcome Banner & Login Studio Polish → Shareable Design Links & Guarded Custom JS → Additional Templates & New UI Toggle (last). See [`docs/ROADMAP.md`](ROADMAP.md) for full details.

## Reference Map

| File | What It Covers |
| --- | --- |
| [`README.md`](../README.md) | Setup, commands, GHL install/export flow, Docker/Traefik env vars |
| [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) | Compiler pipeline, runtime controller, hosting server, selector strategy |
| [`docs/ROADMAP.md`](ROADMAP.md) | Prioritized backlog (Issues #1–#7), milestones, verification gates |
| [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) | Complete live GHL selector audit table across 12 captures |
| [`fixtures/classic/`](../fixtures/classic/) | Sanitized GHL HTML fixtures for preview & computed-style tests |
| [`AGENTS.md`](../AGENTS.md) | Hard GHL engineering constraints and verification checklist |
