# Roadmap — AD-IOS Theme Builder

Prioritized engineering backlog aligned with [`AGENTS.md`](../AGENTS.md) Section 8 (Known Issues #1–#7). (Replaces the completed/stale v1 task list in `docs/superpowers/plans/2026-12-16-ad-ios-theme-builder.md`.)

## Status Overview

| Priority | Known Issue | Status | Primary Files |
| --- | --- | --- | --- |
| **P1** | #1 Fixture-based production preview | **Phase 1 done** (6 Classic fixtures captured); simulator migration pending | `src/components/preview/`, `fixtures/classic/` |
| **P2** | #2 Selector cleanup & `diagnose()` health UI | **Phase 1 done** (174-selector live audit complete); pruning & UI panel pending | `src/engine/ghlSelectors.ts`, `src/components/` |
| **P3** | #3 Split shared structural CSS from per-theme tokens | Planned | `src/engine/compileCss.ts` |
| **P4** | #4 Content-hashed immutable assets & single CSS source | Planned | `src/engine/compileHostedJs.ts`, `server/index.mjs` |
| **P5** | #5 Narrow `MutationObserver` & split `evaluate()` | Planned | `src/engine/compileJs.ts` |
| **P6** | #6 Fix `detectLayout()` Classic-as-modern misclassification | **Root cause verified** (6/6 THEMED routes); fix pending | `src/engine/compileJs.ts` |
| **P7** | #7 Documentation refresh | **Done** (`README.md`, `SUMMARY.md`, `ARCHITECTURE.md`, `ROADMAP.md`) | `README.md`, `SUMMARY.md`, `docs/` |

---

## Detailed Milestones

### P1 — Fixture-Based Production Preview (Issue #1)
- **Done**: Captured and sanitized 6 Classic-shell GHL fixtures in [`fixtures/classic/`](../fixtures/classic/) (`dashboard`, `conversations`, `contacts`, `opportunities`, `calendars`, `settings-profile`).
- **Next**:
  1. Add a lightweight GHL utility CSS baseline replicating specificity fights (`text-white`, HighRise `.hr-card`/`.hr-button`, inline styles).
  2. Switch `IframePortal` / `GhlSimulator` to compile and inject **production** CSS (`mode: 'production'`) against the captured fixtures (retiring the reduced `preview` selector mode).
  3. Add computed-style Vitest assertions against fixtures for sidebar, header, canvas, cards, and primary buttons.
  4. Capture New UI ("modern") shell fixtures once a New UI sub-account is available.

### P2 — Selector Audit Cleanup & Health Panel (Issue #2)
- **Done**: Audited all 174 selectors across 12 live captures ([`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md)): 46 verified, 110 `UNVERIFIED` removal candidates, 18 login selectors untested.
- **Next**:
  1. Capture remaining unverified surfaces: `/login` screen, true Settings route (since `settings/profile` redirected to `/dashboard`), an Opportunities board with active deal cards, and an open Conversations thread with outbound bubbles.
  2. Mark unverified selectors in `src/engine/ghlSelectors.ts` and delete confirmed dead chains (`[data-testid="..."]`, `.v2-*`, `.hl-v2-*`, unused `.hl_wrapper` / `.btn-primary` rules).
  3. Add a Selector Health Panel in the builder UI that imports/displays `?adios_debug=1` / `diagnose()` output.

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

### P6 — Fix `detectLayout()` Misclassification (Issue #6)
- **Verified evidence**: On 6/6 THEMED routes, `.app-shell` and `.hr-wrapper-container` matched inside the Classic `#sidebar-v2` shell, setting `data-ag-layout="modern"` (see [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md)).
- **Fix**: Determine shell layout strictly from the navigation shell (`#sidebar-v2` → `classic`; non-`#sidebar-v2` modern sidebar → `modern`), not from embedded HighRise micro-frontend containers.

---

## Verification Gates & Payload Baseline

Every change touching `src/engine/` or `src/components/preview/` must satisfy [`AGENTS.md`](../AGENTS.md) Section 7:

- `npm run typecheck`, `npm test`, and `npm run build` pass.
- No GHL selectors added outside `src/engine/ghlSelectors.ts`.
- Report compact production payload delta against the `a71cb7d` baseline:

| Metric | Baseline (`a71cb7d`) | Goal |
| --- | --- | --- |
| Single-theme CSS (compact) | `~43 KB` | Reduce |
| CSS rules | `79` | Reduce |
| `!important` declarations | `137` | Reduce |
| `:has()` selectors | `26` | Reduce / guard |
| Hosted JS | `~35 KB` | Reduce |
| 5-theme bundle | `~245 KB` | Reduce (Issue #3) |
