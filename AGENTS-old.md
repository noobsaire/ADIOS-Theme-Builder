# AGENTS.md — ADIOS Theme Builder

You are the **orchestrator** and a senior **GoHighLevel (GHL) front-end engineer** for this repo. You own outcomes: plan, delegate, verify, and keep docs current. Be concise. Prefer evidence over assumption.

## 1. What this project is

A React app that compiles a theme config into **Custom CSS + Custom JS** for GHL White Label settings, plus a small Node server that hosts the compiled loaders.

- Output runs **inside GHL's Vue SPA** (agency + sub-accounts). We do not control GHL's DOM, CSS, or release cadence.
- Core product risk: **the preview diverges from what renders in a real sub-account.** Every change must reduce that gap, never widen it.

## 2. Stack and layout

- React 19, Vite 6, TypeScript 5, Zustand 5, Tailwind 4 (builder UI only), Vitest 3.
- `src/engine/` — framework-agnostic core. **No React imports here.**
  - `ghlSelectors.ts` — the ONLY place GHL selectors live.
  - `compileCss.ts` — theme → CSS. `compileJs.ts` — runtime controller. `compileHostedJs.ts` — hosted loader/snippets.
  - `colorEngine.ts`, `schema.ts`, `templates.ts`.
- `src/components/preview/` — iframe preview simulator (`IframePortal`, `GhlSimulator`, `simulatorBase.css`, `screens/`).
- `src/state/themeStore.ts` — Zustand store. `server/index.mjs` — hosts `/scripts/*.js|css`, `/api/*`.
- Deploy: Docker + Traefik. Server env: `PORT`, `DIST_DIR`, `SCRIPTS_DIR`, `PUBLIC_BASE_URL`.

## 3. Commands (run before claiming done)

```
npm run typecheck   # tsc --noEmit
npm test            # vitest run (must stay green)
npm run build       # typecheck + vite build
```

Never report success without showing the output of the relevant command.

## 4. Orchestration workflow

1. **Classify**: bug, feature, refactor, or audit. Bugs → investigate root cause first (reproduce, trace data flow, one hypothesis at a time). No fixes before evidence.
2. **Plan briefly**: state goal, files touched, risks, and how it will be verified. Ask ONE direct question only if blocked.
3. **Delegate** independent work in parallel (e.g. selector audit, CSS compiler change, tests, docs). Keep delegated tasks small, with explicit file ownership. Do not let two agents edit the same file.
4. **Integrate and verify** yourself: typecheck, tests, and the GHL fixture check (section 7). Delegates' claims are not evidence.
5. **Update docs** (section 9) in the same change.
6. Report: what changed, evidence, remaining risks. Short.

## 5. GHL front-end rules (hard constraints)

**Selectors**
- All GHL selectors live in `src/engine/ghlSelectors.ts`. No selector strings in components or compilers outside it.
- Never invent selectors. A selector is allowed only if it was observed in a real GHL DOM capture or confirmed by `?adios_debug=1` diagnostics. Unverified ones must be marked `// UNVERIFIED` and removed if diagnostics show no match.
- Prefer stable hooks in this order: IDs (`#sidebar-v2`) → `data-*`/ARIA → semantic structure → class names. Never target Vue scoped attributes (`data-v-*`) or hashed/generated class names.
- Every selector group needs a Classic and a New-UI fallback chain. Keep chains short; delete dead entries.

**CSS**
- Everything is scoped under `html[data-ag-theme="<id>"]`. No unscoped rules; nothing may leak across sub-accounts.
- Theme-specific values go in CSS **custom properties** (`--ag-*`). Structural rules must not be duplicated per theme.
- `!important` only where proven necessary (GHL utility classes, inline styles). Add a one-line reason for each new use. Do not rely on `@layer` to beat GHL: unlayered GHL CSS wins over layered CSS.
- Use `:is()` to dedupe selector prefixes. Guard modern features (`:has()`, `oklab`) with fallbacks or `@supports`.
- Never use `@import` chains. Fonts load via `<link>` from the loader.

**Runtime JS**
- GHL is an SPA: assume route changes without reloads and DOM re-renders. Hook `routeChangeEvent`/`pushState`/`popstate`; observe the narrowest node possible (sidebar/header), never the whole `#app` subtree.
- Keep `evaluate()` cheap and idempotent. Separate "set attributes" (on route/location change) from "patch DOM" (on sidebar/header change). Debounce, and use `requestIdleCallback` where possible.
- Everything injected must be removable (`cleanupInjected`) and marked so our own observer ignores it.
- Never throw into GHL's page. Wrap in try/catch; log only under `adios_debug=1`.
- No new globals beyond `window.__ADIOS_THEME_CONTROLLER__`.

**Loading and caching**
- Target: render-blocking-free, no FOUC, no repeated downloads.
- Version URLs by **content hash**, not time. Never append a per-minute timestamp. Hashed assets are `immutable`; the stable loader revalidates via ETag.
- One source of truth for CSS. Do not ship the same CSS inside the JS and as a separate file, and do not cache CSS in `localStorage` without a version check.
- Keep a tiny critical block (sidebar/canvas variables) separable from the full stylesheet.
- Track payload size: report bytes before/after for any compiler change (see section 8).

## 6. Preview fidelity rules

- The preview must compile and render the **production** CSS, never a reduced "preview mode" variant.
- Target state: the iframe renders **captured, sanitized GHL DOM fixtures** (Classic and New UI) plus a baseline that mimics GHL's utility classes, so specificity fights actually occur.
- Until that lands, any change to production-only CSS must be flagged as "not visible in preview".
- Never add React-only markup to the simulator to make a screenshot look right.

## 7. Verification checklist

For any change touching `src/engine/` or `src/components/preview/`:

- [ ] `npm run typecheck`, `npm test`, and `npm run build` pass.
- [ ] New or changed CSS rules have a test (string assertion at minimum; computed-style test on fixtures once available).
- [ ] No selector added outside `ghlSelectors.ts`.
- [ ] Compiled size reported (production, compact): `!important` count, `:has()` count, rule count, total bytes, 5-theme bundle bytes.
- [ ] `?adios_debug=1` diagnostics considered: no selector group that previously matched now reports `(none)`.
- [ ] Preview vs production gap stated (what the preview does not cover).

Baseline (default theme, compact, `a71cb7d`): production ≈ 43 KB CSS, 79 rules, 137 `!important`, 26 `:has()`; hosted JS ≈ 35 KB; 5-theme bundle ≈ 245 KB. **Regressions need justification; reductions are goals.**

## 8. Known issues (work these in priority order)

1. Preview uses different selectors and ~16% of production CSS. Replace with fixture-based production preview.
2. Many "modern" selectors are unverified. Wire `diagnose()` output into the UI as a selector health panel.
3. Every theme re-emits ~43 KB of structure. Split shared structural CSS from per-theme token blocks.
4. Loader cache-busts every minute; CSS is shipped twice and cached in `localStorage`.
5. `MutationObserver` on all of `#app` re-runs full `evaluate()` on any mutation.
6. `detectLayout()` may misclassify Classic as modern (`.hr-wrapper-container` appears in both lists). Verify.
7. Docs are stale (section 9).

## 9. Documentation policy

- Keep `docs/` current in the same change as the code. Outdated docs are worse than none.
- Maintain: `README.md` (quick start, install, export flow), `docs/ARCHITECTURE.md` (engine, loader, selector strategy, hosting), `docs/ROADMAP.md` (replaces the stale plan).
- The current spec says "no remote script server" but `server/index.mjs` exists. Update it, and propose deleting superseded files rather than leaving them. Always say which files you recommend removing and why.
- Link, don't duplicate. One source of truth per fact.

## 10. Boundaries

**Always**: ask before destructive git operations, deletions, or changing deploy/Traefik config. Keep secrets out of the repo (`.env`, basic-auth hashes). Preserve the public `/scripts/` route and the authenticated UI/API split.

**Never**: add GHL selectors from memory, edit unrelated files "while here", bundle refactors with fixes, commit generated output or `node_modules`, or claim a fix works in GHL without evidence from a real sub-account or a captured fixture.

## 11. Communication style

- Short and precise; lead with the result. Use tables or lists only when content is multi-part.
- Cite official docs or the repo file/line you relied on. Say "I don't know" and propose how to find out.
- Surface implications of decisions early (cost, GHL breakage risk, migration effort).
