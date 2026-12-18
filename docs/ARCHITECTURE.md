# Architecture — AD-IOS Theme Builder

Authoritative technical reference for the compiler engine, runtime controller, hosting server, selector strategy, and preview simulator. (Supersedes the v1 spec in `docs/superpowers/specs/2026-12-16-ad-ios-theme-builder-design.md`.)

## 1. System Overview

```
Builder SPA (src/components/, src/state/themeStore.ts)
   │
   ├── Live Preview ──► IframePortal + Classic GHL Fixtures + ghlBaseline.css (src/components/preview/)
   │
   └── Compiler Engine (src/engine/, framework-agnostic, no React imports)
          ├── compileCss.ts       ──► Scoped CSS (html[data-ag-theme="<key>"])
          ├── compileJs.ts        ──► SPA Runtime Controller (window.__ADIOS_THEME_CONTROLLER__)
          └── compileHostedJs.ts  ──► Hosted JS bundle + CSS sidecar + loader snippets
                                         │
                                         ▼
                              Node Server (server/index.mjs)
                               ├── /api/scripts (Basic Auth via Traefik)
                               ├── /scripts/*.js|css (Public CORS + ETag + gzip)
                               └── /* (Built Vite SPA from dist/)
```

### Key Boundaries

- **`src/engine/`**: Zero React imports. Pure TypeScript modules (`schema.ts`, `templates.ts`, `colorEngine.ts`, `ghlSelectors.ts`, `compileCss.ts`, `compileJs.ts`, `compileHostedJs.ts`, `index.ts`).
- **`src/state/themeStore.ts`**: Zustand store managing active `ThemeConfig`, undo/redo history, saved local theme library (`localStorage`), and preview state.
- **`server/index.mjs`**: Zero-dependency Node HTTP server handling both the authenticated builder SPA/API and public GHL script hosting.

## 2. Compiler Pipeline

### Schema & Color Engine (`schema.ts`, `colorEngine.ts`)

- `ThemeConfig` covers 12 builder sections (brand identity, colors/gradients, typography, layout/effects, nav style, menu editor, welcome banner, login page, opportunities board, buttons/privacy, targeting/scope, custom CSS).
- `computeThemeTokens()` computes WCAG-checked contrast tokens (`--ag-on-primary`, `--ag-on-accent`, `--ag-on-banner`, auto-adapted sidebar text/hover/active states) and perceptual gradients using `in oklab` with `@supports (background: linear-gradient(in oklab, white, black))` progressive fallback.

### CSS Compiler (`compileCss.ts`)

- Emits CSS scoped exclusively under `html[data-ag-theme="<themeKey>"]` so multiple themes can coexist in GHL's single global Custom CSS box without leaking across sub-accounts.
- Compiles production GHL CSS unconditionally (supports `compact?: boolean`; legacy `preview` mode was retired in Task B).
- Sets `--ag-*` custom properties per theme (`--ag-primary`, `--ag-sidebar-bg`, `--ag-canvas-bg`, `--ag-surface-bg`, `--ag-radius-*`, `--ag-stage-1..5`, etc.).
- `compileThemeCss()` preserves the single-theme output. `compileBundleCss()` groups identical generated structural sections under a combined `:is(html[data-ag-theme="…"], …)` selector, while keeping token blocks, theme-dependent sections, and custom CSS scoped to each theme. If any theme opts into unscoped custom CSS, bundle compilation retains the original theme-by-theme order to preserve the CSS cascade.
- **P3 payload result**: with the first five shipped templates, compact CSS is `60,762 B` versus the pre-P3 `85,204 B` (`−28.7%`); CSS + JS is `115,078 B` versus `139,520 B` (`−17.5%`). The [roadmap](ROADMAP.md) records the reproducible sample and detailed counts.

### Runtime Controller (`compileJs.ts`)

- Registers one or more theme payloads into a single global: `window.__ADIOS_THEME_CONTROLLER__` (`register`, `evaluate`, `diagnose`, `destroy`).
- **Source-scoped `register(list, { replace?, sourceId? })`**:
  - `replace: true` replaces all registered themes (used by live preview updates and tests).
  - `sourceId` replaces only that source bucket (passed automatically by `compileHostedScript()` using the hosted `slug`, so multiple separate hosted `<script>` loaders coexist while re-running the same script replaces its own themes).
  - Calling `register(list)` without options merges by theme `key` into the default bucket for backwards compatibility.
- **Targeting & precedence**:
  - Detects context (`location` + `locationId`, `login`, or `agency`) via `window.AppUtils.RouteHelper` / `window.location.pathname` and `window.AppUtils.Utilities.getCurrentLocation()`.
  - Optional hostname restriction (`targeting.restrictToDomain`).
  - `targeting.mode === 'single'` (exact `locationId` match) takes precedence over `targeting.mode === 'all'` base themes.
- **Attributes set on `<html>`**: `data-ag-theme`, `data-ag-scope`, `data-ag-topbar`, `data-ghl-location-id`, and `data-ag-privacy`.
- **Reversible DOM patching (`PatchManager`)**: Records original inline styles (`display`, `flex-direction`, `order`) and `.nav-title` `textContent` before first write (preserving GHL's existing inline `order` values), restoring them when menu items revert, `navMode` toggles to `topbar`, themes switch, routes become unthemed, or `destroy()` runs.
- **DOM injections & `FlyoutManager`** (all marked `data-custom-injected="true"` and torn down cleanly):
  - `#adios-welcome-banner` (dashboard greeting/clock/quick-links)
  - `#adios-privacy-eye` (header PII blur toggle)
  - `#adios-hover-flyout` (lifecycle-managed `FlyoutManager`: matches `GHL_MENU_ID_MAP` IDs before `href`, `160ms` hover-bridge delay, `Escape`/click-outside dismissal, viewport clamping in sidebar & topbar modes, full listener teardown on disable/cleanup)
- **SPA lifecycle & teardown**: Hooks `history.pushState`/`replaceState`, `popstate`, `routeLoaded`, `routeChangeEvent`, and `AppUtils.StoreEvents`. Splits cheap synchronous `applyAttributes()` from debounced/idle `patchDom()`. Uses a narrowed `MutationObserver` on `#sidebar-v2` and `.hl_header` (with a self-disconnecting `#app` mount fallback and an `isPatching` self-mutation guard). `destroy()` disconnects observers, cancels timers, restores `history` hooks and event listeners, tears down injected nodes + patched DOM, clears `data-ag-*`/`data-ghl-location-id`, and deletes `window.__ADIOS_THEME_CONTROLLER__`.
- **Diagnostics**: `window.__ADIOS_THEME_CONTROLLER__.diagnose()` (or `?adios_debug=1`) waits/retries up to 10 s for `#sidebar-v2` nav links to mount, then returns an array of selector group match counts and first matched selectors; context, active theme, `AppUtils` presence, and computed colors are logged separately. The builder Selector Health panel accepts `JSON.stringify(await window.__ADIOS_THEME_CONTROLLER__.diagnose())` pasted from the GHL DevTools console because the pages are on separate origins.

### Hosted Script & Loaders (`compileHostedJs.ts`)

- `compileHostedScript()` bundles Google Fonts `<link>` injection, inline scoped CSS (`<style id="adios-hosted-css-<slug>">`), `localStorage` caching (`adios_theme_cache_<slug>`), and the runtime JS into `<slug>.js`, plus emits `<slug>.css` as a sidecar.
- `buildLoaderSnippet()` generates `ghl-js`, `css-import`, `fast-head`, or `html-tag` install snippets.
- **Known limitations (Issue #4)**:
  - The `ghl-js` loader appends `?v=` + `Math.floor(Date.now() / 60000)` (cache-busting every minute).
  - The same CSS is shipped inside `<slug>.js`, served separately as `<slug>.css`, and cached in `localStorage` without a content-hash version check.

## 3. Hosting Server & Deployment (`server/index.mjs`)

| Route | Auth (Traefik) | Behavior |
| --- | --- | --- |
| `GET /healthz` | Internal / Healthcheck | Returns `200 ok` |
| `GET/HEAD/OPTIONS /scripts/<slug>.(js\|css)` | **Public** (priority 200) | Serves persisted script/CSS with `Access-Control-Allow-Origin: *`, `Cross-Origin-Resource-Policy: cross-origin`, weak `ETag` (`304` support), `gzip` compression, and `Cache-Control` (`max-age=300, stale-while-revalidate=86400` when `?v=` present; `max-age=60, must-revalidate` otherwise) |
| `GET /api/scripts` | Basic Auth | Lists published slugs, sizes, URLs, versions, and metadata from `SCRIPTS_DIR` |
| `POST /api/scripts` | Basic Auth | Validates slug (`^[a-z0-9][a-z0-9-]{0,63}$`) and size limits (1 MB request body, 750 KB JS/CSS), writes atomically via temp file + `rename`, stores `<slug>.meta.json` |
| `DELETE /api/scripts/<slug>` | Basic Auth | Deletes `.js`, `.css`, and `.meta.json` |
| `GET /*` | Basic Auth | Serves built SPA from `DIST_DIR` (`immutable` cache for `/assets/*`, `no-cache` for `.html`, SPA fallback to `index.html`) |

## 4. GHL Selector Strategy & Live DOM Ground Truth

- **Single source of truth**: All GHL selectors live exclusively in [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts) (`GHL_SELECTORS`, `GHL_MENU_ID_MAP`, `GHL_FLYOUT_SUBROUTES`), organized by **`shell`** (Classic `#sidebar-v2` + `.hl_header`) and **`surfaces`** (embedded HighRise/NaiveUI micro-frontends). New UI shells are currently out of scope.
- **Selector priority**: Stable IDs (`#sidebar-v2`) → `data-*`/ARIA → semantic structure → class names. Never target Vue scoped attributes (`data-v-*`) or hashed class names.
- **Verified live DOM structure** (captured 2026-12-17 across 12 routes on `app.ad-ios.com`; see [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) for the full audit table and [`fixtures/classic/`](../fixtures/classic/) for sanitized HTML):
  - **Shell hierarchy**: `div#app` → `.pmd-app--panel-flat` → `.pmd-app__side-dock-main-surface` → `div.sidebar-v2-location.<LOCATION_ID>` containing `aside#sidebar-v2`, a wrapper holding `header.hl_header`, and `section.w-full` (main content).
  - **Location ID in class name**: GHL appends the sub-account location ID directly to the `class` list of `.sidebar-v2-location` (must always be scrubbed in fixtures/logs).
  - **Classic shell + embedded micro-frontends**: Inside the Classic `#sidebar-v2` + `.hl_header` shell, GHL mounts HighRise/NaiveUI content (`.hr-card`, `.hr-button--primary*`, `.n-button--primary-type`, `.crm-opportunities-*`, `#location-dashboard`). `.hr-wrapper-container` is excluded from `dashboardMain` because it over-applies to modals, the header power-dialer, onboarding chat, and sidebars.
  - **Issue #6 resolved**: `detectLayout()` and `data-ag-layout` were removed (no CSS consumed them, and New UI is out of scope).
  - **Pruning status**: Dead zero-match and New-UI-only selectors have been pruned from `ghlSelectors.ts`; `login*` remain unverified. `.chat-bubble-outbound` and `.crm-opportunities-card` are verified from live populated screens; legacy conversation and opportunity selectors remain unverified.

## 5. Preview Architecture & Remaining Gap

- [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) renders the 5 captured Classic GHL route fixtures (`fixtures/classic/{dashboard,conversations,contacts,opportunities,calendars}.html`) inside `#app > .pmd-app--panel-flat > .pmd-app__side-dock-main-surface`. The Conversations route replaces its empty-thread placeholder with one sanitized outbound bubble fragment; the Opportunities route fills one empty stage with a sanitized live-captured deal card. Routes use [`ghlBaseline.css`](../src/components/preview/ghlBaseline.css) (mimicking GHL default sidebar/header/Tailwind/HighRise rules with zero `--ag-*` tokens), the exact **production** CSS from `compileThemeCss()`, and the exact **compiled runtime JS** from `compileThemeJs()`.
- A minimal `AppUtils` shim on `iframe.contentWindow` (`RouteHelper`, `Utilities`, `Storage`) bridges preview route switches and privacy state without any preview-mode fork in `compileJs.ts`. Live theme edits update via `controller.register(payload, { replace: true })` (zero iframe reloads) and `controller.destroy()` cleans up on unmount.
- Empty `src=""` images from sanitized fixtures receive inline SVG data-URI placeholders at load time without editing fixture files on disk.
- Automated Playwright Chromium tests (`npm run test:e2e`, [`tests/e2e/`](../tests/e2e/)) verify real `getComputedStyle()` across all 5 Classic fixtures plus live runtime behaviors (Welcome Banner, `PatchManager` restore, `FlyoutManager`, Privacy Eye, and controller lifecycle).
- **Remaining gap**: `/login` and `/agency` have no captured fixtures yet. Opportunity and outbound-message styling use verified selectors and sanitized live fragments in preview; uncommon card variants still need capture evidence.
