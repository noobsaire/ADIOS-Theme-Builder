# Roadmap — AD-IOS Theme Builder

Prioritized engineering backlog maintained alongside the repository guidance in [`AGENTS.md`](../AGENTS.md). (Replaces the completed/stale v1 task list in `docs/superpowers/plans/2026-12-16-ad-ios-theme-builder.md`.)

## Status Overview

| Priority | Known Issue | Status | Primary Files |
| --- | --- | --- | --- |
| **P1** | #1 Fixture-based production preview | **Done** (production-only CSS + Classic fixture preview + compiled runtime in iframe + Playwright `test:e2e` suite) | `src/components/preview/`, `fixtures/classic/`, `tests/e2e/` |
| **P2** | #2 Selector cleanup & `diagnose()` health UI | **Panel implemented** (paste/import report workflow); remaining live captures pending | `src/engine/ghlSelectors.ts`, `src/components/preview/` |
| **P3** | #3 Split shared structural CSS from per-theme tokens | Planned | `src/engine/compileCss.ts` |
| **P4** | #4 Content-hashed immutable assets & single CSS source | Planned | `src/engine/compileHostedJs.ts`, `server/index.mjs` |
| **P5** | #5 Narrow `MutationObserver`, PatchManager, Flyouts & lifecycle | **Done** (`PatchManager` restore, `FlyoutManager`, narrowed `#sidebar-v2`/`.hl_header` observer, `destroy()`, source-scoped `register()`) | `src/engine/compileJs.ts`, `src/engine/compileHostedJs.ts` |
| **P6** | #6 Fix `detectLayout()` Classic-as-modern misclassification | **Done** (`detectLayout()` and `data-ag-layout` deleted; Classic shell only) | `src/engine/compileJs.ts`, `src/components/preview/` |
| **P7** | #7 Documentation refresh | **Done** (`README.md`, `docs/STATUS.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`) | `README.md`, `docs/` |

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
- **Done**: Verified `.chat-bubble-outbound` against an active thread, added a sanitized message fragment to the Conversations preview, and covered its production styling in Playwright.
- **Next**: Capture the unauthenticated `/login` screen. `.crm-opportunities-card` is now verified from a populated board; its sanitized fixture and computed-style coverage are in place. The selector health workflow can use the captured opportunity cards as a live comparison.

### P3 — Shared Structural CSS + Per-Theme Token Blocks (Issue #3)
- Refactor `compileBundleCss()` in `src/engine/compileCss.ts` so structural rules are emitted once under `html[data-ag-theme]` (using `--ag-*` custom properties and `:is()`), and each theme emits only its scoped token block + feature-flag overrides.
- Target: drastically reduce the 5-theme bundle from the `~245 KB` baseline and cut redundant `!important` / `:has()` selectors.

### P4 — Content-Hashed Caching & Single CSS Source of Truth (Issue #4)
- Stop shipping CSS twice (inside `<slug>.js` and `<slug>.css`) and remove unversioned `localStorage` CSS caching.
- Version hosted assets in `server/index.mjs` and `compileHostedJs.ts` by **content hash** (`Cache-Control: public, max-age=31536000, immutable`), replacing the per-minute `Math.floor(Date.now() / 60000)` query cache-buster.
- Keep the stable loader entry lightweight and ETag-revalidated, with a small critical token block separable from the full stylesheet.

### P5 — Narrow `MutationObserver`, PatchManager, Flyouts & Lifecycle (Issue #5) — Done
- **Resolution**: Added reversible `PatchManager` (restores original inline styles & `.nav-title` text), lifecycle-managed `FlyoutManager` (`GHL_MENU_ID_MAP` matching, hover-bridge delay, `Escape`/click-outside dismissal, viewport clamping, teardown on disable), narrowed `MutationObserver` to `#sidebar-v2` and `.hl_header` with self-disconnecting `#app` mount fallback + `isPatching` guard, split `applyAttributes()` vs debounced/idle `patchDom()`, added `destroy()` teardown, and implemented source-scoped / `{ replace: true }` `register()` semantics (`compileHostedScript()` passes `sourceId: slug`).

### P6 — Remove `detectLayout()` Misclassification (Issue #6) — Done
- **Resolution**: Deleted `detectLayout()` and `data-ag-layout` from `src/engine/compileJs.ts`, removed the Classic/New UI toggle and `ghlLayout` state from the store and preview components (no CSS consumed `data-ag-layout`, and New UI is out of scope for now). See [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) for the original misclassification evidence.

---

## Verification Gates & Payload Baseline

Every change touching `src/engine/` or `src/components/preview/` must satisfy the testing guidance in [`AGENTS.md`](../AGENTS.md):

- `npm run typecheck`, `npm test`, and `npm run build` pass.
- No GHL selectors added outside `src/engine/ghlSelectors.ts`.
- Report compact production payload delta against the `a71cb7d` baseline:

| Metric | Baseline (`a71cb7d`) | Current (Runtime Lifecycle + E2E) | Goal |
| --- | --- | --- | --- |
| Single-theme CSS (compact) | `~43 KB` | `23.0 KB` (`23,028 B`) | Reduce |
| CSS rules (`{` blocks) | `79` | `77` | Reduce |
| `!important` declarations | `137` | `139` | Reduce |
| `:has()` selectors | `26` | `27` | Reduce / guard |
| Hosted JS | `~35 KB` | `69.9 KB` (`69,879 B`, includes inline CSS + PatchManager/FlyoutManager/lifecycle) | Reduce (Issue #4) |
| 5-theme bundle | `~245 KB` | `162.9 KB` total (`109.4 KB` CSS + `53.5 KB` JS) | Reduce (Issue #3) |
