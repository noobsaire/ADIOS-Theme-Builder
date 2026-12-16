# AD-IOS Theme Builder — Project Summary

Quick reference for current architecture, live GoHighLevel (GHL) ground-truth findings, and next engineering priorities.

## What This Repo Is

- **Product**: Visual white-label theme builder for GHL (React 19 + Vite 6 + TypeScript 5 + Zustand 5 + Tailwind v4) with a framework-agnostic compiler (`src/engine/`) and a Node hosting server (`server/index.mjs`) deployed via Docker + Traefik.
- **Core risk**: Preview-to-production divergence — GHL's Vue SPA DOM and CSS are outside our control, so every selector and style rule must be backed by live captures or fixtures.
- **Test baseline**: `npm run typecheck` and `npm test` (4 test suites, 35 tests) green.
- **Payload baseline** (`a71cb7d`, default theme, compact): `~43 KB` production CSS (`79` rules, `137` `!important`, `26` `:has()`), `~35 KB` hosted JS, `~245 KB` 5-theme bundle.

## Live GHL Ground-Truth Audit (2026-12-17)

Read-only Chrome DevTools audit across **CLEAN** (`data-ag-theme: null`) and **THEMED** (`data-ag-theme: ad-ios-nebula-3`) sub-accounts on `app.ad-ios.com` at `1920x889` (**12/12** routes loaded, **0** timeouts, **0** invalid selectors):

- **Selector health**: **46 / 174** selectors verified (`count > 0`), **110** matched `0` on every screen (`UNVERIFIED` removal candidates), **18** login selectors untested (authenticated session). Full table in [`diagnostics/SUMMARY.md`](diagnostics/SUMMARY.md); per-route captures in [`diagnostics/`](diagnostics/).
- **Sanitized DOM fixtures**: 6 Classic-shell HTML fixtures captured from CLEAN with all visible text masked to `xxxx`, URLs/values blanked, and location IDs scrubbed (`LOC_PLACEHOLDER`) in [`fixtures/classic/`](fixtures/classic/).
- **Classic/Modern hybrid reality**: Both sub-accounts render the Classic shell (`#sidebar-v2` + `header.hl_header` + `.sidebar-v2-location > section.w-full`), while embedding HighRise/NaiveUI micro-frontends (`.pmd-app__side-dock-main-surface`, `.app-shell`, `.hr-wrapper-container`, `.hr-card`, `.hr-button--primary*`, `.n-button--primary-type`, `.crm-opportunities-*`).
- **Known Issue #6 confirmed**: `detectLayout()` misclassified **6/6** THEMED routes as `data-ag-layout="modern"` because `.app-shell` and `.hr-wrapper-container` exist inside the Classic shell.
- **Gaps not yet captured**: `settings/profile` redirected to `/dashboard` on both accounts; `/login` was not visited; `opportunityCard` and `conversationsOutbound` matched `0` on the audited sub-accounts; no non-`#sidebar-v2` ("New UI") shell account was audited.

## Top Priorities (See [`docs/ROADMAP.md`](docs/ROADMAP.md))

1. **Fixture-based production preview** (Issue #1) — render production CSS against [`fixtures/classic/`](fixtures/classic/) instead of reduced `preview` selectors.
2. **Selector cleanup & health UI** (Issue #2) — verify remaining gaps (`/login`, settings, deal cards, outbound bubbles), prune dead `UNVERIFIED` selectors, and surface `diagnose()` in the UI.
3. **Deduplicate multi-theme CSS** (Issue #3) — split shared structural CSS from per-theme `--ag-*` token blocks.
4. **Fix hosted caching & CSS duplication** (Issue #4) — replace per-minute `?v=` cache-busting with content-hashed immutable assets and a single CSS source of truth.
5. **Narrow `MutationObserver` & fix `detectLayout()`** (Issues #5 & #6) — stop observing `#app` wholesale and detect layout from the actual sidebar shell.

## Reference Map

| File | What It Covers |
| --- | --- |
| [`README.md`](README.md) | Setup, commands, GHL install/export flow, Docker/Traefik env vars |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Compiler pipeline, runtime controller, hosting server, selector strategy |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Prioritized backlog (Issues #1–#7), milestones, verification gates |
| [`diagnostics/SUMMARY.md`](diagnostics/SUMMARY.md) | Complete 174-selector audit table across 12 live GHL captures |
| [`fixtures/classic/`](fixtures/classic/) | Sanitized GHL HTML fixtures for preview & computed-style tests |
| [`AGENTS.md`](AGENTS.md) | Hard GHL engineering constraints and verification checklist |
