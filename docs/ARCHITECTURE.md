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

- **`src/engine/`**: Zero React imports. Pure TypeScript modules (`schema.ts`, `templates.ts`, `colorEngine.ts`, `ghlSelectors.ts`, `hash.ts`, `compileCss.ts`, `compileJs.ts`, `compileHostedJs.ts`, `index.ts`).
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

### Hosted Script & Loaders (`compileHostedJs.ts`, `hash.ts`)

- `compileHostedScript()` splits hosted delivery into immutable content-hashed assets (12-char SHA-256 hex digest computed synchronously in `hash.ts` and verified server-side via `node:crypto`) behind a tiny stable `/scripts/<slug>.js` bootstrapper (~1.3 KB):
  - **JS-only runtime** (`<slug>.runtime.<jsHash>.js`): pure `compileBundleJs()` output with **zero embedded CSS**, carrying a per-theme `hostedCssManifest` (`cssFilename`, `cssHash`, `fontUrls`).
  - **Per-theme isolated CSS** (`<slug>.<themeKey>.<cssHash>.css`): one `@import`-free `compileThemeCss()` file per unique theme. On route/sub-account switches, `compileJs.ts` mounts only the active sub-account's stylesheet (`<style id="adios-hosted-css-<slug>" data-css-hash="...">`), checks hash-versioned `localStorage` (`adios_theme_cache_<slug>_<themeKey>`) for 0ms repeat paint, falls back to `<link rel="stylesheet">` if `fetch()` is blocked by CSP `connect-src`, and unmounts the stylesheet on unthemed routes or `destroy()`.
  - **Optional sidecar CSS** (`<slug>.css`): `@import`-free `compileThemeCss()` / `compileBundleCss()` output for 2-Line Split `@import` installs.
- `buildLoaderSnippet()` enforces **one authoritative CSS delivery path per install mode** (no per-minute `Date.now() / 60000` cache-buster, no `fast-head` duplicate CSS):
  - `ghl-js` *(Default / Recommended)*: 1-paste Custom JS loader with hash-versioned `localStorage` 0ms repeat paint + stable `/scripts/<slug>.js`.
  - `css-import` + `split-js` *(Optional 2-Line Split)*: `@import url("<origin>/scripts/<slug>.css");` paired with `data-css-mode="external"` so the runtime skips `<style>` injection and `localStorage` CSS caching.
  - `html-tag`: `<script src="<origin>/scripts/<slug>.js" fetchpriority="high" defer></script>`.

## 3. Hosting Server & Deployment (`server/index.mjs`)

| Route | Auth (Traefik) | Behavior |
| --- | --- | --- |
| `GET /healthz` | Internal / Healthcheck | Returns `200 ok` |
| `GET/HEAD/OPTIONS /scripts/<slug>.(js\|css)` | **Public** (priority 200) | Stable entry pointer / sidecar with CORS, CORP, weak `ETag` (`304`), `gzip`, and `Cache-Control: public, max-age=60, must-revalidate` (Cloudflare CDN auto-revalidates updates without manual purges) |
| `GET/HEAD/OPTIONS /scripts/<slug>.runtime.<hash>.js` & `/scripts/<slug>.<themeKey>.<hash>.css` | **Public** (priority 200) | Immutable content-hashed assets with CORS, CORP, `ETag` (`304`), `gzip`, and `Cache-Control: public, max-age=31536000, immutable` (edge-cached by Cloudflare CDN) |
| `GET /api/scripts` | Basic Auth | Lists published stable slugs with runtime hash/size, per-theme CSS manifests, URLs, and metadata from `SCRIPTS_DIR` |
| `POST /api/scripts` | Basic Auth | Validates slug, per-file size limits (2 MB request body, 750 KB per file), and SHA-256 content hashes; atomically writes hashed files before updating `<slug>.js`/`<slug>.css`; retains 1 prior release's hashed files to prevent mid-deploy 404s and prunes older orphans |
| `DELETE /api/scripts/<slug>` | Basic Auth | Deletes `.js`, `.css`, `.meta.json`, and all hashed `.runtime.*.js` / `.*.*.css` files for that slug |
| `GET /*` | Basic Auth | Serves built SPA from `DIST_DIR` (`immutable` cache for `/assets/*`, `no-cache` for `.html`, SPA fallback to `index.html`) |

## 4. GHL Selector Strategy & Live DOM Ground Truth

- **Single source of truth**: All GHL selectors live exclusively in [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts) (`GHL_SELECTORS`, `GHL_MENU_ID_MAP`, `GHL_FLYOUT_SUBROUTES`), organized by **`shell`** (Classic `#sidebar-v2` + `.hl_header`) and **`surfaces`** (embedded HighRise/NaiveUI micro-frontends). New UI shells are currently out of scope.
- **Selector priority**: Stable IDs (`#sidebar-v2`) → `data-*`/ARIA → semantic structure → class names. Never target Vue scoped attributes (`data-v-*`) or hashed class names.
- **Verified live DOM structure** (captured 2026-12-17 across 12 routes on `app.ad-ios.com`; see [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) for the full audit table and [`fixtures/classic/`](../fixtures/classic/) for sanitized HTML):
  - **Shell hierarchy**: `div#app` → `.pmd-app--panel-flat` → `.pmd-app__side-dock-main-surface` → `div.sidebar-v2-location.<LOCATION_ID>` containing `aside#sidebar-v2`, a wrapper holding `header.hl_header`, and `section.w-full` (main content).
  - **Location ID in class name**: GHL appends the sub-account location ID directly to the `class` list of `.sidebar-v2-location` (must always be scrubbed in fixtures/logs).
  - **Classic shell + embedded micro-frontends**: Inside the Classic `#sidebar-v2` + `.hl_header` shell, GHL mounts HighRise/NaiveUI content (`.hr-card`, `.hr-button--primary*`, `.n-button--primary-type`, `.crm-opportunities-*`, `#location-dashboard`). `.hr-wrapper-container` is excluded from `dashboardMain` because it over-applies to modals, the header power-dialer, onboarding chat, and sidebars.
  - **Issue #6 resolved**: `detectLayout()` and `data-ag-layout` were removed (no CSS consumed them, and New UI is out of scope).
  - **Pruning status**: Dead zero-match and New-UI-only selectors have been pruned from `ghlSelectors.ts`. `loginRoot`, `loginCard`, `loginFooter`, `.chat-bubble-outbound`, and `.crm-opportunities-card` are verified from live captures and covered by sanitized fixtures; legacy conversation and opportunity candidates remain unverified.

## 5. Preview Architecture & Remaining Gap

- [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) renders the 6 captured Classic GHL route fixtures (`fixtures/classic/{dashboard,conversations,contacts,opportunities,calendars,login}.html`) inside `#app > .pmd-app--panel-flat > .pmd-app__side-dock-main-surface`. The Conversations route replaces its empty-thread placeholder with one sanitized outbound bubble fragment; the Opportunities route fills one empty stage with a sanitized live-captured deal card. Routes use [`ghlBaseline.css`](../src/components/preview/ghlBaseline.css) (mimicking GHL default sidebar/header/Tailwind/HighRise rules with zero `--ag-*` tokens), the exact **production** CSS from `compileThemeCss()`, and the exact **compiled runtime JS** from `compileThemeJs()`.
- A minimal `AppUtils` shim on `iframe.contentWindow` (`RouteHelper`, `Utilities`, `Storage`) bridges preview route switches and privacy state without any preview-mode fork in `compileJs.ts`. Live theme edits update via `controller.register(payload, { replace: true })` (zero iframe reloads) and `controller.destroy()` cleans up on unmount.
- Empty `src=""` images from sanitized fixtures receive inline SVG data-URI placeholders at load time without editing fixture files on disk.
- Automated Playwright Chromium tests (`npm run test:e2e`, [`tests/e2e/`](../tests/e2e/)) verify real `getComputedStyle()` across all 5 Classic fixtures plus live runtime behaviors (Welcome Banner, `PatchManager` restore, `FlyoutManager`, Privacy Eye, and controller lifecycle).
- **Remaining gap**: `/agency` has no captured fixture yet. Opportunity, outbound-message, and `/login` styling use verified selectors and sanitized live fragments/fixtures in preview; uncommon card variants still need capture evidence.
