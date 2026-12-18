# Architecture — AD-IOS Theme Builder

Authoritative technical reference for the compiler engine, runtime controller, PostgreSQL persistence, GHL sync, hosting server, selector strategy, and preview simulator. (Supersedes the v1 spec in `docs/superpowers/specs/2026-12-16-ad-ios-theme-builder-design.md`.)

## 1. System Overview

```
Builder SPA (src/components/, src/state/themeStore.ts, src/api/agencyApi.ts)
   │
   ├── Workspaces: Sub-Account Themes (SettingsRail, ThemeLibraryModal, DeployModal, ExportModal)
   │               Agency & Login Studio (AgencyStudioRail)
   ├── Live Preview ──► PreviewWorkspace + IframePortal + Classic GHL Fixtures + ghlBaseline.css
   │
   └── Compiler Engine (src/engine/, framework-agnostic, no React imports)
          ├── compileCss.ts       ──► Scoped CSS (html[data-ag-theme="<key>"])
          ├── compileJs.ts        ──► SPA Runtime Controller (window.__ADIOS_THEME_CONTROLLER__)
          └── compileHostedJs.ts  ──► Single-agency bundle (compileAgencyBundle) & loaders
                                         │
                        tools/build-engine.mjs ──► dist-server/engine.mjs
                                         │
                                         ▼
Node Server (server/index.mjs)
   ├── server/store.mjs          ──► PostgreSQL (createPgStore) / Memory fallback (createMemoryStore)
   ├── server/ghlClient.mjs      ──► GHL Private Integration sync (/locations/search)
   ├── server/agencyCompiler.mjs ──► Serialized atomic release writer + DeploymentSummary DTO
   │
   ├── /healthz                  ──► Internal / Docker healthcheck
   ├── /api/*                    ──► Authenticated REST API (Basic Auth via Traefik)
   ├── /scripts/*                ──► Public CORS + ETag + gzip hosted assets (Traefik priority 200)
   └── /*                        ──► Built Vite SPA from dist/ (Basic Auth via Traefik)
```

### Key Boundaries

- **[`src/engine/`](../src/engine/)**: Zero React imports. Pure TypeScript modules (`schema.ts`, `templates.ts`, `colorEngine.ts`, `ghlSelectors.ts`, `hash.ts`, `compileCss.ts`, `compileJs.ts`, `compileHostedJs.ts`, `index.ts`). Bundled to Node ESM at `dist-server/engine.mjs` by [`tools/build-engine.mjs`](../tools/build-engine.mjs) (`npm run build:engine`, chained into `npm run build`).
- **[`src/state/themeStore.ts`](../src/state/themeStore.ts) & [`src/api/agencyApi.ts`](../src/api/agencyApi.ts)**: Zustand store and typed REST client coordinating workspace mode (`subaccount` vs `agency`), server bootstrap hydration, PostgreSQL-backed saved themes, synced GHL locations, location-to-theme assignments, undo/redo history, and legacy `localStorage` import.
- **[`src/components/`](../src/components/)**: Split into **Sub-Account Themes** (`SettingsRail.tsx`, [`ThemeLibraryModal.tsx`](../src/components/modals/ThemeLibraryModal.tsx), [`DeployModal.tsx`](../src/components/modals/DeployModal.tsx) + [`deployDiff.ts`](../src/components/modals/deployDiff.ts), [`ExportModal.tsx`](../src/components/modals/ExportModal.tsx)) and **Agency & Login Studio** ([`AgencyStudioRail.tsx`](../src/components/AgencyStudioRail.tsx)).
- **[`server/`](../server/)**: Zero-framework Node HTTP server ([`server/index.mjs`](../server/index.mjs)) composed with [`server/store.mjs`](../server/store.mjs), [`server/ghlClient.mjs`](../server/ghlClient.mjs), and [`server/agencyCompiler.mjs`](../server/agencyCompiler.mjs).

### PostgreSQL Schema (`server/store.mjs`)

When `DATABASE_URL` is configured, `createPgStore()` initializes and queries four relational tables via `pg` `Pool` (when `DATABASE_URL` is unset, `createMemoryStore()` provides the identical async contract in memory for local development and tests):

| Table | Purpose & Key Constraints |
| --- | --- |
| `agencies` | Agency identity (`id` PK, `slug` `UNIQUE`, `name`, `ghl_company_id`), `agency_config` (`JSONB`), and last deployment metadata (`last_deployed_at`, `last_runtime_hash`, `last_target_summary`) |
| `themes` | Reusable sub-account themes with immutable `thm-<8-hex>` IDs (`id` PK, `agency_id` FK `ON DELETE CASCADE`, `name`, `config` `JSONB`). Case-insensitive uniqueness per agency enforced by `themes_agency_name_unique_idx` on `(agency_id, LOWER(name))` |
| `ghl_locations` | Synced and manual sub-account directory (`PRIMARY KEY (agency_id, location_id)`, `source` `'ghl' \| 'manual'`, `is_active`, `synced_at`). Omitted GHL locations are soft-deactivated (`is_active = FALSE`) without deleting live assignments |
| `location_theme_assignments` | Authoritative 1:1 sub-account mapping (`PRIMARY KEY (agency_id, location_id)`, `theme_id` FK `REFERENCES themes(id) ON DELETE CASCADE`, `assigned_at`), guaranteeing at most one theme per sub-account |

## 2. Compiler Pipeline

### Schema & Color Engine (`schema.ts`, `colorEngine.ts`)

- `ThemeConfig` covers 12 builder sections (brand identity, colors/gradients, typography, layout/effects, nav style, menu editor, welcome banner, login page, opportunities board, buttons/privacy, targeting/scope, custom CSS). Theme identity (`id`: immutable `thm-<8-hex>`) is decoupled from display `name` so renaming a theme never changes hosted script URLs or breaks `location_theme_assignments`.
- `AgencyStyleConfig` holds agency-level branding (`brand.domain`, default `app.ad-ios.com`), global `/login` styling, and opt-in `/agency` styling (`applyToLogin`, `applyToAgency`, both `false` by default), mapped into the reserved `'agency-global'` `ThemeConfig` by `agencyConfigToThemeConfig()`.
- `computeThemeTokens()` computes WCAG-checked contrast tokens (`--ag-on-primary`, `--ag-on-accent`, `--ag-on-banner`, `--ag-control-*`, `--ag-focus-ring`, auto-adapted sidebar text/hover/active states) and perceptual gradients using `in oklab` with `@supports (background: linear-gradient(in oklab, white, black))` progressive fallback.

### CSS Compiler (`compileCss.ts`)

- Emits CSS scoped exclusively under `html[data-ag-theme="<themeKey>"]` so multiple themes can coexist without leaking across sub-accounts.
- Compiles production GHL CSS unconditionally (supports `compact?: boolean`; legacy `preview` mode was retired in Task B).
- Sets `--ag-*` custom properties per theme (`--ag-primary`, `--ag-sidebar-bg`, `--ag-canvas-bg`, `--ag-surface-bg`, `--ag-radius-*`, `--ag-stage-1..5`, etc.).
- `compileThemeCss()` preserves the single-theme output. `compileBundleCss()` groups identical generated structural sections under a combined `:is(html[data-ag-theme="…"], …)` selector, while keeping token blocks, theme-dependent sections, and custom CSS scoped to each theme. If any theme opts into unscoped custom CSS, bundle compilation retains the original theme-by-theme order to preserve the CSS cascade.
- **P3 payload result**: with the first five shipped templates, compact CSS dropped from `85,204 B` to `60,762 B` (`−28.7%`); CSS + JS dropped from `139,520 B` to `115,078 B` (`−17.5%`). The [roadmap](ROADMAP.md) records the reproducible sample and post-P8 baseline counts.

### Runtime Controller (`compileJs.ts`)

- Registers zero or more theme payloads into a single global: `window.__ADIOS_THEME_CONTROLLER__` (`register`, `evaluate`, `diagnose`, `destroy`).
- **Source-scoped `register(list, { replace?, sourceId?, cssMode?, baseDir? })`**:
  - `replace: true` replaces all registered themes (used by live preview updates and tests).
  - `sourceId` replaces only that source bucket (passed automatically by the hosted bootstrapper using the agency `slug`).
  - Calling `register(list)` without options merges by theme `key` into `__default__`.
- **Targeting, Hostname Safety Gate & Context Precedence**:
  - **Hard built-in native GHL escape hatch**: `pickActiveTheme()` (and the loader's 0ms pre-paint script) unconditionally exits (`return null` / skips cached CSS) on `app.gohighlevel.com` and any `*.gohighlevel.com` hostname on both `/login` and dashboards—even if stale `localStorage` caches exist on that origin.
  - **White-label domain gate**: Agency-compiled themes set `targeting.allowedHost` (normalized from `agencyConfig.brand.domain`, default `app.ad-ios.com`), activating **only** when `window.location.hostname` matches that configured white-label domain.
  - **Explicit-locations-only sub-account targeting (`mode: 'locations'`) & separated Agency/Login (`mode: 'agency'`)**: Hosted agency bundles emit sub-account themes strictly with `mode: 'locations'` and explicit `locationIds` (no catch-all base theme in the hosted agency workflow), plus an optional reserved `'agency-global'` entry (`mode: 'agency'`) gated independently by `applyToLogin` and `applyToAgency`.
  - **`/login` context-detection precedence**: `detectContext()` evaluates `/^\/login/i.test(path) || (!urlLocId && queryFirst('loginRoot'))` **before** consulting `cachedAppUtilsLoc` (`AppUtils.Utilities.getCurrentLocation()`), and `resolveLocationAsync()` short-circuits on `/^\/login/i`, preventing stale `AppUtils` location state from overriding `'agency-global'` on `/login`.
- **0-theme reset & stale `localStorage` pruning**:
  - When `pickActiveTheme()` returns `null` (including 0-theme reset deploys, unassigned sub-accounts, or disabled `/login`/`/agency` scopes), `applyAttributes()` strips `data-ag-theme`, `data-ag-scope`, `data-ag-topbar`, and `data-ag-privacy`, removes `adios_active_theme_<scopeKey>` (such as `adios_active_theme_loc:<id>`), prunes stale `adios_theme_cache_<slug>_*` entries via `pruneStaleHostedCache()`, tears down `FlyoutManager`/injected nodes/`PatchManager`, and unmounts `<style id="adios-hosted-css-<slug>">`.
- **Attributes set on `<html>`**: `data-ag-theme`, `data-ag-scope`, `data-ag-topbar`, `data-ghl-location-id`, and `data-ag-privacy`.
- **Reversible DOM patching (`PatchManager`)**: Records original inline styles (`display`, `flex-direction`, `order`) and `.nav-title` `textContent` before first write (preserving GHL's existing inline `order` values), restoring them when menu items revert, `navMode` toggles to `topbar`, themes switch, routes become unthemed, or `destroy()` runs.
- **DOM injections & `FlyoutManager`** (all marked `data-custom-injected="true"` and torn down cleanly):
  - `#adios-welcome-banner` (dashboard greeting/clock/quick-links)
  - `#adios-privacy-eye` (header PII blur toggle)
  - `#adios-hover-flyout` (lifecycle-managed `FlyoutManager`: matches `GHL_MENU_ID_MAP` IDs before `href`, `160ms` hover-bridge delay, `Escape`/click-outside dismissal, viewport clamping in sidebar & topbar modes, full listener teardown on disable/cleanup)
- **SPA lifecycle & teardown**: Hooks `history.pushState`/`replaceState`, `popstate`, `routeLoaded`, `routeChangeEvent`, and `AppUtils.StoreEvents`. Splits cheap synchronous `applyAttributes()` from debounced/idle `patchDom()`. Uses a narrowed `MutationObserver` on `#sidebar-v2` and `.hl_header` (with a self-disconnecting `#app` mount fallback and an `isPatching` self-mutation guard). `destroy()` disconnects observers, cancels timers, restores `history` hooks and event listeners, tears down injected nodes + patched DOM, clears `data-ag-*`/`data-ghl-location-id`, and deletes `window.__ADIOS_THEME_CONTROLLER__`.
- **Diagnostics**: `window.__ADIOS_THEME_CONTROLLER__.diagnose()` (or `?adios_debug=1`) waits/retries up to 10 s for `#sidebar-v2` nav links to mount, then returns an array of selector group match counts and first matched selectors; context, active theme, `AppUtils` presence, and computed colors are logged separately. The builder Selector Health panel accepts `JSON.stringify(await window.__ADIOS_THEME_CONTROLLER__.diagnose())` pasted from the GHL DevTools console because the pages are on separate origins.

### Hosted Script & Loaders (`compileHostedJs.ts`, `hash.ts`)

- `compileAgencyBundle()` (and `compileHostedScript()`) splits delivery into immutable content-hashed assets (12-char SHA-256 hex digest computed synchronously in [`hash.ts`](../src/engine/hash.ts) and verified via `node:crypto`) behind a single permanent agency entry point (`/scripts/<slug>.js`, default slug `ad-ios`):
  - **JS-only runtime** (`<slug>.runtime.<jsHash>.js`): pure `compileBundleJsFromPayloads()` output with **zero embedded CSS**, carrying a per-theme `hostedCssManifest` (`cssFilename`, `cssHash`, `fontUrls`). Compiles cleanly even with 0 active themes (`0 sub-accounts (Default GHL reset)`).
  - **Per-theme isolated CSS** (`<slug>.<themeKey>.<cssHash>.css`): one `@import`-free `compileThemeCss()` file per active theme. On route/sub-account switches, `compileJs.ts` mounts only the active sub-account's (or `'agency-global'`) stylesheet (`<style id="adios-hosted-css-<slug>" data-css-hash="...">`), checks hash-versioned `localStorage` (`adios_theme_cache_<slug>_<themeKey>`) for 0ms repeat paint, falls back to `<link rel="stylesheet">` if `fetch()` is blocked by CSP `connect-src`, and unmounts the stylesheet on unassigned routes, 0-theme resets, or `destroy()`.
  - **Optional sidecar CSS** (`<slug>.css`): `@import`-free combined CSS for 2-Line Split `@import` installs (unlinked automatically on 0-theme resets).
- `buildLoaderSnippet()` enforces **one authoritative CSS delivery path per install mode**:
  - `ghl-js` *(Default / Recommended)*: 1-paste Custom JS loader with `*.gohighlevel.com` guard, hash-versioned `localStorage` 0ms repeat paint, and stable `/scripts/<slug>.js`.
  - `css-import` + `split-js` *(Optional 2-Line Split)*: `@import url("<origin>/scripts/<slug>.css");` paired with `data-css-mode="external"` so the runtime skips `<style>` injection and `localStorage` CSS caching.
  - `html-tag`: `<script src="<origin>/scripts/<slug>.js" fetchpriority="high" defer></script>`.

## 3. Hosting Server, API Surface & Deployment (`server/index.mjs`, `server/agencyCompiler.mjs`, `server/ghlClient.mjs`)

| Route | Auth (Traefik) | Behavior |
| --- | --- | --- |
| `GET /healthz` | Internal / Healthcheck | Returns `200 { ok: true, status: "ok", storageMode }` |
| `GET/HEAD/OPTIONS /scripts/<slug>.(js\|css)` | **Public** (priority 200) | Stable agency entry pointer / sidecar with CORS, CORP, weak `ETag` (`304`), `gzip`, and `Cache-Control: public, max-age=60, must-revalidate` |
| `GET/HEAD/OPTIONS /scripts/<slug>.runtime.<hash>.js` & `/scripts/<slug>.<themeKey>.<hash>.css` | **Public** (priority 200) | Immutable content-hashed assets with CORS, CORP, `ETag` (`304`), `gzip`, and `Cache-Control: public, max-age=31536000, immutable` |
| `GET /api/bootstrap` | Basic Auth | Returns `agency`, `themes`, `locations`, `assignments`, `deployment` (`DeploymentSummaryDto`), `ghlConfigured`, `storageMode`, `publicBaseUrl` |
| `GET /api/themes`, `POST /api/themes`, `PUT /api/themes/:id`, `DELETE /api/themes/:id`, `POST /api/themes/import-bulk` | Basic Auth | CRUD + legacy `localStorage` bulk import; deleting a theme assigned to live locations cascades `location_theme_assignments` and automatically recompiles/redeploys the agency bundle |
| `GET /api/locations`, `POST /api/locations/sync`, `POST /api/locations` | Basic Auth | Lists sub-accounts, triggers GHL Private Integration sync, or upserts manual Location IDs |
| `GET /api/agency`, `PUT /api/agency/config`, `POST /api/agency/deploy` | Basic Auth | Reads/updates `agencyConfig` (optional `deploy: true`), applies `assignLocationIds` / `unassignLocationIds`, compiles via `dist-server/engine.mjs`, writes release, and records deployment metadata |
| `GET/POST /api/scripts`, `DELETE /api/scripts/:slug` | Basic Auth | Low-level script registry listing, pre-compiled release upload (2 MB body / 750 KB per-file limits), and deletion |
| `GET /*` | Basic Auth | Serves built SPA from `DIST_DIR` (`immutable` cache for `/assets/*`, `no-cache` for `.html`, SPA fallback to `index.html`) |

### Server-Side Compilation, Atomic Swaps & Security

- **GHL Location Sync (`server/ghlClient.mjs`)**: Calls `GET https://services.leadconnectorhq.com/locations/search` with `Version: 2021-07-28`, `Authorization: Bearer <GHL_PRIVATE_TOKEN>`, and `limit=100` (`skip` pagination up to 50 pages, 15s timeout), requiring only the `locations.readonly` Private Integration scope.
- **Serialized Atomic Publishing (`server/agencyCompiler.mjs`)**: `publishAgencyBundle()` compiles the agency bundle via `dist-server/engine.mjs` and passes it to `writeHostedRelease()`, serialized per `scriptsDir::slug` mutex (`withPublishLock()`). Hashed `.runtime.<hash>.js` and `.<themeKey>.<hash>.css` files are written to sibling temp files and renamed atomically before `<slug>.js` / `<slug>.css` (unlinking `<slug>.css` on 0-theme resets), retaining **1 prior release** (`previousFiles`) to prevent mid-deploy 404s and pruning older orphans.
- **Secret Redaction**: `server/index.mjs`, `server/store.mjs`, and `server/ghlClient.mjs` strip `GHL_PRIVATE_TOKEN`, `DATABASE_URL`, and parsed DB passwords (`[REDACTED]`) from error responses and server logs; unhandled 5xx messages are suppressed unless explicitly allowlisted (`COMPILER_NOT_BUILT`, `COMPILER_INVALID`, `DB_NOT_CONFIGURED`).

## 4. GHL Selector Strategy & Live DOM Ground Truth

- **Single source of truth**: All GHL selectors live exclusively in [`src/engine/ghlSelectors.ts`](../src/engine/ghlSelectors.ts) (`GHL_SELECTORS`, `GHL_MENU_ID_MAP`, `GHL_FLYOUT_SUBROUTES`), organized by **`shell`** (Classic `#sidebar-v2` + `.hl_header`) and **`surfaces`** (embedded HighRise/NaiveUI micro-frontends). New UI shells are currently out of scope.
- **Selector priority**: Stable IDs (`#sidebar-v2`) → `data-*`/ARIA → semantic structure → class names. Never target Vue scoped attributes (`data-v-*`) or hashed class names.
- **Verified live DOM structure** (captured 2026-12-17 across 12 routes on `app.ad-ios.com`; see [`diagnostics/SUMMARY.md`](../diagnostics/SUMMARY.md) for the full audit table and [`fixtures/classic/`](../fixtures/classic/) for sanitized HTML):
  - **Shell hierarchy**: `div#app` → `.pmd-app--panel-flat` → `.pmd-app__side-dock-main-surface` → `div.sidebar-v2-location.<LOCATION_ID>` containing `aside#sidebar-v2`, a wrapper holding `header.hl_header`, and `section.w-full` (main content).
  - **Location ID in class name**: GHL appends the sub-account location ID directly to the `class` list of `.sidebar-v2-location` (must always be scrubbed in fixtures/logs).
  - **Classic shell + embedded micro-frontends**: Inside the Classic `#sidebar-v2` + `.hl_header` shell, GHL mounts HighRise/NaiveUI content (`.hr-card`, `.hr-button--primary*`, `.n-button--primary-type`, `.crm-opportunities-*`, `#location-dashboard`). `.hr-wrapper-container` is excluded from `dashboardMain` because it over-applies to modals, the header power-dialer, onboarding chat, and sidebars.
  - **Issue #6 resolved**: `detectLayout()` and `data-ag-layout` were removed (no CSS consumed them, and New UI is out of scope).
  - **Pruning status**: Dead zero-match and New-UI-only selectors have been pruned from `ghlSelectors.ts`. `loginRoot`, `loginCard`, `loginFooter`, `.chat-bubble-outbound`, and `.crm-opportunities-card` are verified from live captures and covered by sanitized fixtures; legacy conversation and opportunity candidates remain unverified.

## 5. Preview Architecture & Remaining Coverage Gaps

- [`PreviewWorkspace.tsx`](../src/components/preview/PreviewWorkspace.tsx) and [`IframePortal.tsx`](../src/components/preview/IframePortal.tsx) adapt to the active workspace:
  - **Sub-Account Themes**: Renders the 5 sub-account Classic GHL fixtures (`fixtures/classic/{dashboard,conversations,contacts,opportunities,calendars}.html`) with `/v2/location/LOC_PLACEHOLDER/...` on the agency's configured domain (`app.ad-ios.com` by default). Conversations injects one sanitized outbound bubble fragment; Opportunities fills one empty stage with a sanitized live-captured deal card.
  - **Agency & Login Studio**: Locks the preview route to `/login` (`fixtures/classic/login.html`) on `agencyConfig.brand.domain` using `agencyConfigToThemeConfig(agencyConfig)`, shows a native-login status banner when Global Custom Login Page is OFF, and displays an explicit fixture-gap notice when `applyToAgency` is toggled ON.
- Routes use [`ghlBaseline.css`](../src/components/preview/ghlBaseline.css) (zero `--ag-*` tokens), the exact **production** CSS from `compileThemeCss()`, and the exact **compiled runtime JS** from `compileThemeJs()` bridged by a minimal `AppUtils` shim (`RouteHelper`, `Utilities`, `Storage`). Live edits update via `controller.register(payload, { replace: true })` (zero iframe reloads) and `controller.destroy()` cleans up on unmount. Empty `src=""` images receive inline SVG placeholders at load time.
- Automated Playwright Chromium tests (`npm run test:e2e`, [`tests/e2e/`](../tests/e2e/)) verify real `getComputedStyle()`, live runtime behaviors (`PatchManager`, `FlyoutManager`, Welcome Banner, Privacy Eye), and single-agency bundle E2E flows (explicit location assignment, unassigned isolation, theme override swap, 0-theme reset + `localStorage` pruning, `/login` `agency-global`, and the permanent `app.gohighlevel.com` escape hatch).
- **Remaining coverage gaps**:
  1. **`/agency` HTML fixture**: `/agency` has no captured HTML fixture yet; Agency & Login preview renders `/login` on `app.ad-ios.com/login` and flags the `/agency` fixture gap when `applyToAgency` is toggled ON, so `/agency` layout must be verified on the live white-label domain after deploying.
  2. **Live PostgreSQL & GHL Private Integration network verification**: `createPgStore()` and `fetchGhlLocations()` are verified in automated Vitest and Playwright suites via mocked `pg` Pool/client and mocked `fetch`; live VPS PostgreSQL persistence (`DATABASE_URL`) and live GHL Private Integration sync (`GHL_PRIVATE_TOKEN` + `GHL_COMPANY_ID`) must be smoke-tested on deployment.
  3. **Uncommon card variants**: Opportunity, outbound-message, and `/login` styling use verified selectors and sanitized live fragments/fixtures in preview; uncommon card variants still need capture evidence.
