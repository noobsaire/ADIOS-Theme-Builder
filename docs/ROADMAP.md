# Roadmap — AD-IOS Theme Builder

Prioritized engineering backlog aligned with [`AGENTS.md`](../AGENTS.md) Section 8 (Known Issues #1–#7). (Replaces the completed/stale v1 task list in `docs/superpowers/plans/2026-12-16-ad-ios-theme-builder.md`.)

## Status Overview

| Priority | Known Issue | Status | Primary Files |
| --- | --- | --- | --- |
| **P1** | #1 Fixture-based production preview | **Steps 1–2 done** (production-only CSS + Classic fixture preview with GHL baseline); Step 3 Playwright computed-style tests next | `src/components/preview/`, `fixtures/classic/` |
| **P2** | #2 Selector cleanup & `diagnose()` health UI | **Phase 2 done** (restructured to `shell`/`surfaces`, pruned dead/New-UI selectors, async `diagnose()`); UI health panel & unverified surface captures pending | `src/engine/ghlSelectors.ts`, `src/components/` |
| **P3** | #3 Split shared structural CSS from per-theme tokens | Planned | `src/engine/compileCss.ts` |
| **P4** | #4 Content-hashed immutable assets & single CSS source | Planned | `src/engine/compileHostedJs.ts`, `server/index.mjs` |
| **P5** | #5 Narrow `MutationObserver` & split `evaluate()` | Planned | `src/engine/compileJs.ts` |
| **P6** | #6 Fix `detectLayout()` Classic-as-modern misclassification | **Done** (`detectLayout()` and `data-ag-layout` deleted; Classic shell only) | `src/engine/compileJs.ts`, `src/components/preview/` |
| **P7** | #7 Documentation refresh | **Done** (`README.md`, `docs/STATUS.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`) | `README.md`, `docs/` |

---

## Detailed Milestones

### P1 — Fixture-Based Production Preview (Issue #1)
- **Done**:
  - Captured and sanitized Classic-shell GHL fixtures in [`fixtures/classic/`](../fixtures/classic/) (`dashboard`, `conversations`, `contacts`, `opportunities`, `calendars`; removed redirected `settings-profile.html` duplicate).
  - **Task B Step 1**: Removed `mode: 'production' | 'preview'` and `preview` selector chains from [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts), [`src/engine/compileCss.ts`](../src/engine/compileCss.ts), [`src/engine/index.ts`](../src/engine/index.ts), and all callers — compiler now emits production CSS unconditionally.
  - **Task B Step 2**: Migrated [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) and [`PreviewWorkspace.tsx`](../src/components/preview/PreviewWorkspace.tsx) to render the 5 verbatim Classic fixtures inside `#app > .pmd-app--panel-flat > .pmd-app__side-dock-main-surface` with [`ghlBaseline.css`](../src/components/preview/ghlBaseline.css) (mimicking GHL default sidebar/header/Tailwind/HighRise specificity fights without `--ag-*` tokens) and load-time SVG placeholder `src` injection for empty `<img>` tags. Deleted superseded React simulator screens.
- **Next** (Task B Step 3 — Classic shell only; New UI is out of scope for now):
  1. Add Playwright (Chromium) computed-style tests (`npm run test:e2e`) against the fixtures + compiled production CSS asserting sidebar background, nav text color, active nav item, card surface (`.hr-card`), primary button, canvas on `.pmd-app__side-dock-main-surface`, and non-leakage onto modals / `.hr-wrapper-container` outside the canvas.

### P2 — Selector Audit Cleanup & Health Panel (Issue #2)
- **Done**:
  - Completed live GHL audit across 12 captures (full selector table in [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md)).
  - Restructured `src/engine/ghlSelectors.ts` into `shell` (Classic `#sidebar-v2`) and `surfaces` (HighRise/NaiveUI embeds), pruned confirmed dead and New-UI-only selectors, narrowed `dashboardMain` to `.pmd-app__side-dock-main-surface` + `#location-dashboard`, cleaned dead `svg`/`.sidebar-image-icon` nav icon rules, added `<i>` tile handling, and updated `diagnose()` to wait/retry up to 10 s for `#sidebar-v2` links.
- **Next**:
  1. Capture remaining `UNVERIFIED` surfaces: `/login` screen, an Opportunities board with active deal cards, and an open Conversations thread with outbound bubbles.
  2. Add a Selector Health Panel in the builder UI that imports/displays `?adios_debug=1` / `diagnose()` output.

### P3 — Shared Structural CSS + Per-Theme Token Blocks (Issue #3)
- Refactor `compileBundleCss()` in `src/engine/compileCss.ts` so structural rules are emitted once under `html[data-ag-theme]` (using `--ag-*` custom properties and `:is()`), and each theme emits only its scoped token block + feature-flag overrides.
- Target: drastically reduce the 5-theme bundle from the `~245 KB` baseline and cut redundant `!important` / `:has()` selectors.

### P4 — Content-Hashed Caching & Single CSS Source of Truth (Issue #4)
- Stop shipping CSS twice (inside `<slug>.js` and `<slug>.css`) and remove unversioned `localStorage` CSS caching.
- Version hosted assets in `server/index.mjs` and `compileHostedJs.ts` by **content hash** (`Cache-Control: public, max-age=31536000, immutable`), replacing the per-minute `Math.floor(Date.now() / 60000)` query cache-buster.
- Keep the stable loader entry lightweight and ETag-revalidated, with a small critical token block separable from the full stylesheet.

### P5 — Narrow `MutationObserver` & Split `evaluate()` (Issue #5)
- Replace the whole-`#app` `MutationObserver` in `src/engine/compileJs.ts` with targeted observation on `#sidebar-v2` and `.hl_header`.
- Split `evaluate()` into cheap route/location attribute updates (triggered on `pushState`/`popstate`/`routeChangeEvent`) vs debounced DOM patching (`requestIdleCallback` where supported).

### P6 — Remove `detectLayout()` Misclassification (Issue #6) — Done
- **Resolution**: Deleted `detectLayout()` and `data-ag-layout` from `src/engine/compileJs.ts`, removed the Classic/New UI toggle and `ghlLayout` state from the store and preview components (no CSS consumed `data-ag-layout`, and New UI is out of scope for now). See [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) for the original misclassification evidence.

---

## Verification Gates & Payload Baseline

Every change touching `src/engine/` or `src/components/preview/` must satisfy [`AGENTS.md`](../AGENTS.md) Section 7:

- `npm run typecheck`, `npm test`, and `npm run build` pass.
- No GHL selectors added outside `src/engine/ghlSelectors.ts`.
- Report compact production payload delta against the `a71cb7d` baseline:

| Metric | Baseline (`a71cb7d`) | Current (Task B Steps 1–2) | Goal |
| --- | --- | --- | --- |
| Single-theme CSS (compact) | `~43 KB` | `23.0 KB` (`23,028 B`) | Reduce |
| CSS rules | `79` | `74` | Reduce |
| `!important` declarations | `137` | `139` | Reduce |
| `:has()` selectors | `26` | `27` | Reduce / guard |
| Hosted JS | `~35 KB` | `56.5 KB` (`57,808 B`, includes inline CSS) | Reduce (Issue #4) |
| 5-theme bundle | `~245 KB` | `147.4 KB` total (`106.9 KB` CSS) | Reduce (Issue #3) |
