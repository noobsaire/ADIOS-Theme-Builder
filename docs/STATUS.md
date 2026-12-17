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
  - Restructured [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts) into `shell` (Classic `#sidebar-v2`) and `surfaces` (HighRise/NaiveUI embeds), pruning confirmed zero-match and New-UI-only selectors while keeping `login*`, `opportunityCard`, and `conversationsOutbound` marked `// UNVERIFIED`.
  - Narrowed `dashboardMain` to `.pmd-app__side-dock-main-surface` + `#location-dashboard` (fixture-verified that `.hr-wrapper-container` over-applies to modals, header power-dialer, onboarding chat, and sidebars).
  - Removed dead `svg` / `.sidebar-image-icon` nav icon rules and added `<i>` custom-link tile handling in [`src/engine/compileCss.ts`](../src/engine/compileCss.ts).
  - Deleted `detectLayout()` and `data-ag-layout` from runtime JS, store, and preview components; updated `diagnose()` to wait/retry up to 10 s for `#sidebar-v2` nav links.

- **Task B (Issue #1 — Steps 1–2 complete, Step 3 pending)**:
  - **Step 1**: Removed `mode` (`'production' | 'preview'`) and synthetic `preview` selectors from [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts), [`src/engine/compileCss.ts`](../src/engine/compileCss.ts), [`src/engine/index.ts`](../src/engine/index.ts), and all callers.
  - **Step 2**: Replaced synthetic React simulator screens (`GhlSimulator.tsx`, `simulatorBase.css`, `screens/*`) with fixture-based rendering in [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) against the 5 verbatim Classic fixtures (`dashboard`, `conversations`, `contacts`, `opportunities`, `calendars`) + [`ghlBaseline.css`](../src/components/preview/ghlBaseline.css) + runtime SVG placeholder `<img>` injection; deleted the redirected `fixtures/classic/settings-profile.html` duplicate.
  - **Preview vs production gap**: Preview now runs 100% production CSS against real Classic GHL HTML, but does not yet execute runtime JS injections (Welcome Banner, Hover Flyouts, Menu Editor reorder/rename/hide) or preview uncaptured routes (`/login`, `/agency`), and `opportunityCard` / `conversationsOutbound` remain `UNVERIFIED` (absent from captured fixtures).

## Top Priorities (See [`docs/ROADMAP.md`](ROADMAP.md))

1. **Computed-style fixture tests** (Issue #1 — Task B Step 3) — Playwright (Chromium) `npm run test:e2e` suite verifying computed styles on Classic fixtures with production CSS.
2. **Selector health UI & remaining captures** (Issue #2) — capture `/login`, active Opportunities deal cards, and open Conversations outbound bubbles; surface `diagnose()` in a builder UI health panel.
3. **Deduplicate multi-theme CSS** (Issue #3) — split shared structural CSS from per-theme `--ag-*` token blocks.
4. **Fix hosted caching & CSS duplication** (Issue #4) — replace per-minute `?v=` cache-busting with content-hashed immutable assets and a single CSS source of truth.
5. **Narrow `MutationObserver` & split `evaluate()`** (Issue #5) — observe `#sidebar-v2` / `.hl_header` instead of all of `#app`.

## Reference Map

| File | What It Covers |
| --- | --- |
| [`README.md`](../README.md) | Setup, commands, GHL install/export flow, Docker/Traefik env vars |
| [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) | Compiler pipeline, runtime controller, hosting server, selector strategy |
| [`docs/ROADMAP.md`](ROADMAP.md) | Prioritized backlog (Issues #1–#7), milestones, verification gates |
| [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) | Complete live GHL selector audit table across 12 captures |
| [`fixtures/classic/`](../fixtures/classic/) | Sanitized GHL HTML fixtures for preview & computed-style tests |
| [`AGENTS.md`](../AGENTS.md) | Hard GHL engineering constraints and verification checklist |
