# Single-Script Agency Deployment, PostgreSQL Persistence & Agency/Login Studio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace per-theme browser-local bundles with a PostgreSQL-backed, server-compiled single agency JS file (`/scripts/ad-ios.js`), GHL Private Integration location sync, explicit-locations-only sub-account targeting with clean native-GHL reset, a built-in `app.gohighlevel.com` safety escape hatch, and a separated Agency & Login Studio.

**Architecture:** `src/engine/` remains pure TypeScript (zero React) and is bundled into `dist-server/engine.mjs` during `npm run build` so `server/` compiles the single agency script directly from PostgreSQL (`pg`). PostgreSQL enforces immutable theme IDs, case-insensitive unique theme names, and `PRIMARY KEY (agency_id, location_id)` on assignments. The React SPA splits into **Sub-Account Themes** and **Agency & Login** workspaces and deploys via a streamlined **Generate JS** modal backed by `/api/*`.

**Tech Stack:** React 19, TypeScript 5, Vite 6, Zustand 5, Tailwind CSS v4, Node 22 HTTP server, PostgreSQL (`pg`), Vitest 3, Playwright (Chromium), Docker + Traefik.

**Spec:** [`docs/superpowers/specs/2026-12-18-agency-single-script-postgres-design.md`](../specs/2026-12-18-agency-single-script-postgres-design.md)

## Global Constraints

- `src/engine/` MUST have zero React imports and remain runnable in both browser and Node 22.
- Exactly **1 permanent hosted JS file per agency** (default slug `ad-ios` from `AGENCY_SCRIPT_SLUG`, served at `/scripts/ad-ios.js`); renaming a theme never changes its immutable ID or the agency script filename.
- Sub-account themes are **explicit-locations-only** (`mode: 'locations'`): never style `/agency` or `/login`, never act as an "All Sub-Accounts" catch-all base.
- **Built-in hostname safety gate (no UI toggle):** Compiled agency bundles activate ONLY on the agency's configured white-label host (default `app.ad-ios.com`) and NEVER on `app.gohighlevel.com` or `*.gohighlevel.com` (both `/login` and dashboards stay 100% native GHL).
- **One theme per Location ID:** Enforced by Postgres `PRIMARY KEY (agency_id, location_id)` and checked in `compileAgencyBundle()`.
- **Public/Auth boundary:** `/scripts/*` and `/healthz` remain public; all `/api/*` endpoints remain behind Traefik Basic Auth; `GHL_PRIVATE_TOKEN` and `DATABASE_URL` are never exposed to client JS, API responses, or logs.
- **No external DB required for unit tests:** `server/store.mjs` exposes both `createPgStore` and `createMemoryStore` implementing the exact same async contract.
- **PowerShell note:** Use `npm.cmd` in Windows PowerShell if execution policy blocks `npm`.

## Review Focus

1. **Stale `localStorage` cache flash on unassigned/reset locations:** After unchecking a location (or resetting to 0 active themes), the runtime must clear `data-ag-*`, unmount `<style id="adios-hosted-css-<slug>">`, delete `adios_active_theme_loc:<id>`, and prune stale `adios_theme_cache_<slug>_*` keys. *(Covered in Tasks 1 & 7.)*
2. **Hard `*.gohighlevel.com` escape hatch:** Visiting `app.gohighlevel.com` or any `*.gohighlevel.com` host must return `null` from `pickActiveTheme` even when `locationId` matches an active assignment or `applyToLogin` is enabled. *(Covered in Tasks 1 & 7.)*
3. **Renaming a deployed theme preserves immutable ID & live assignments while blocking duplicate names:** Renaming `Nebula Aurora` → `Maximus` keeps `id`, keeps `/scripts/ad-ios.js` unchanged, keeps assignments attached, and rejects case-insensitive duplicate names with `409 Conflict`. *(Covered in Tasks 2, 3, & 4.)*
4. **Additive `Single Location` deploy mode:** Deploying Theme A to Location 3 in `Single Location` mode must assign Location 3 (overriding any previous theme on Location 3) without unassigning Locations 1 & 2 already using Theme A. *(Covered in Tasks 3 & 6.)*
5. **GHL Private Integration pagination, soft-deactivation, and secret-safe errors:** Multi-page `locations/search` responses (`limit=100`, `skip` loop) must aggregate cleanly, missing locations on re-sync must be soft-marked `is_active = false` without deleting live assignments, and `401`/`403` errors must return clear guidance without echoing `GHL_PRIVATE_TOKEN`. *(Covered in Tasks 2 & 3.)*

---

## File Map

| Path | Action | Responsibility |
| --- | --- | --- |
| `src/config/agencyBrand.ts` | Modify | Default domain `app.ad-ios.com` and `defaultAgencySlug: 'ad-ios'` |
| `src/engine/schema.ts` | Modify | Default `applyToAgency/applyToLogin: false`; `AgencyStyleConfig`, `createDefaultAgencyConfig`, `parseAgencyConfigJson` |
| `src/engine/compileJs.ts` | Modify | `mode: 'locations' \| 'agency'`, `locationIds`, `allowedHost`, hard `*.gohighlevel.com` block, stale cache pruning |
| `src/engine/compileHostedJs.ts` | Modify | 0-theme reset bundle support + `compileAgencyBundle()` |
| `src/engine/index.ts` | Modify | Export new agency types & `compileAgencyBundle` |
| `scripts/build-engine.mjs` | Create | Bundle `src/engine/index.ts` -> `dist-server/engine.mjs` for Node 22 |
| `server/store.mjs` | Create | Postgres (`pg`) + in-memory repository with idempotent DDL migrations |
| `server/ghlClient.mjs` | Create | Paginated GHL Private Integration `locations/search` client |
| `server/agencyCompiler.mjs` | Create | Server-side single-agency bundle compilation & atomic file swap + retention |
| `server/index.mjs` | Modify | Wire store, GHL client, agency compiler, and new `/api/*` endpoints |
| `Dockerfile`, `docker-compose.yml`, `.env.example`, `package.json` | Modify | Add `pg`, `build:engine`, `DATABASE_URL`, `GHL_PRIVATE_TOKEN`, `GHL_COMPANY_ID`, `AGENCY_SCRIPT_SLUG` |
| `src/api/agencyApi.ts` | Create | Typed frontend API client for `/api/bootstrap`, themes, locations, agency config, deploy |
| `src/state/themeStore.ts` | Modify | Immutable `id` on rename, Postgres hydration & CRUD, workspace mode (`subaccount` \| `agency`), agency config, assignments |
| `src/components/HeaderBar.tsx`, `src/App.tsx` | Modify | Workspace switcher (`Sub-Account Themes` \| `Agency & Login`), server hydration, modal routing |
| `src/components/SettingsRail.tsx`, `src/components/sections/BrandSection.tsx` | Modify | Remove Login & Targeting accordions from Sub-Account mode; remove `Custom App Domain` from `BrandSection` |
| `src/components/AgencyStudioRail.tsx` | Create | Dedicated Agency & Login Studio rail (white-label domain, global `/login`, opt-in `/agency` off by default) |
| `src/components/preview/PreviewWorkspace.tsx`, `src/components/preview/IframePortal.tsx` | Modify | Mode-aware preview routes, `app.ad-ios.com` URL bar, Agency Studio preview support + `/agency` fixture gap banner |
| `src/components/modals/DeployModal.tsx` | Create | Streamlined **Generate JS** popup (1 permanent script, Single additive / Multiple checkboxes, overrides & resets) |
| `src/components/modals/ThemeLibraryModal.tsx` | Modify | Postgres-backed library, live location counts, unpublished badge, delete confirmation, legacy `localStorage` import |
| `src/components/modals/ExportModal.tsx` | Modify | Slimmed raw **Export Code** modal (Custom CSS / Custom JS / Install & Debug with location-scoped output) |
| `docs/ARCHITECTURE.md`, `README.md`, `docs/STATUS.md` | Modify | Authoritative docs updated to match single-script Postgres + GHL Sync + Agency Studio architecture |

---

### Task 1: Engine Schema, Explicit-Location Runtime, Hostname Safety Gate & `compileAgencyBundle`

**Files:**
- Modify: `src/config/agencyBrand.ts`
- Modify: `src/engine/schema.ts`
- Modify: `src/engine/compileJs.ts`
- Modify: `src/engine/compileHostedJs.ts`
- Modify: `src/engine/index.ts`
- Test: `src/engine/__tests__/schema.test.ts`
- Test: `src/engine/__tests__/compiler.test.ts`

**Interfaces:**
- Consumes: Existing `ThemeConfig`, `compileThemeCss`, `compileBundleJs`, `shortContentHash`, `slugifyThemeId`, `extractLocationId`.
- Produces:
  - `AGENCY_BRAND.defaultDomain = 'app.ad-ios.com'`, `AGENCY_BRAND.defaultAgencySlug = 'ad-ios'`
  - `AgencyStyleConfig` interface, `createDefaultAgencyConfig(): AgencyStyleConfig`, `parseAgencyConfigJson(raw: string)`
  - `RuntimeThemePayload['targeting']`: `{ mode: 'locations' | 'agency' | 'single' | 'all'; locationId: string; locationIds?: string[]; allowedHost?: string; applyToAgency: boolean; applyToLogin: boolean; restrictToDomain: boolean }`
  - `compileAgencyBundle(input: AgencyBundleInput, options?: { compact?: boolean; origin?: string }): HostedScriptResult` where `AgencyBundleInput = { slug: string; agencyDomain: string; locationThemes: Array<{ theme: ThemeConfig; locationIds: string[] }>; agencyConfig?: AgencyStyleConfig }`
  - `compileHostedScript([], options)` supporting 0 themes (reset runtime)

- [ ] **Step 1: Write failing unit tests for schema defaults, `AgencyStyleConfig`, hostname gate, explicit-locations matching, 0-theme reset, and `compileAgencyBundle`**

In `src/engine/__tests__/schema.test.ts`:
- Assert `createDefaultThemeConfig().targeting.applyToAgency === false` and `applyToLogin === false`.
- Assert `createDefaultThemeConfig().brand.domain === 'app.ad-ios.com'`.
- Assert `createDefaultAgencyConfig()` returns `applyToLogin: false`, `applyToAgency: false`, `brand.domain: 'app.ad-ios.com'`, and `parseAgencyConfigJson` round-trips and falls back safely on malformed input.

In `src/engine/__tests__/compiler.test.ts`:
- Test `compileAgencyBundle` with 2 sub-account themes (`locThemes: [{ theme: t1, locationIds: ['LOC_1', 'LOC_2'] }, { theme: t2, locationIds: ['LOC_3'] }]`), `agencyDomain: 'app.ad-ios.com'`, and `agencyConfig` with `applyToLogin: true, applyToAgency: false`:
  - Emits 1 stable `ad-ios.js`, 1 hashed runtime, and 3 isolated CSS assets (`t1`, `t2`, `agency-global`).
  - Throws if the same `locationId` appears in two `locationThemes` entries.
  - Evaluating the compiled runtime in a JSDOM/mocked window:
    - On `app.ad-ios.com/v2/location/LOC_1/dashboard` -> sets `data-ag-theme` to `t1.id`.
    - On `app.ad-ios.com/v2/location/LOC_UNASSIGNED/dashboard` -> clears `data-ag-theme` (native GHL) and deletes `adios_active_theme_loc:LOC_UNASSIGNED` + prunes stale `adios_theme_cache_ad-ios_<removedKey>` from `localStorage`.
    - On `app.ad-ios.com/agency_dashboard` -> clears `data-ag-theme` (because `applyToAgency: false`).
    - On `app.ad-ios.com/login` -> sets `data-ag-theme="agency-global"`.
    - On `app.gohighlevel.com/v2/location/LOC_1/dashboard` and `app.gohighlevel.com/login` and `sub.gohighlevel.com/v2/location/LOC_1/dashboard` -> unconditionally clears `data-ag-theme` (native GHL escape hatch).
- Test `compileAgencyBundle` with `locationThemes: []` and `agencyConfig` (`applyToLogin: false, applyToAgency: false`):
  - Emits `themeAssets: []`, `sidecarCss: ''`, `targetSummary` containing `'0 sub-accounts'`, and a valid `runtimeJs` that calls `controller.register([], ...)` and resets an already-themed DOM + `localStorage` back to native GHL.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm.cmd test -- src/engine/__tests__/schema.test.ts src/engine/__tests__/compiler.test.ts`
Expected: FAIL (new exports and targeting behaviors not yet implemented).

- [ ] **Step 3: Implement schema, runtime targeting/cleanup, and `compileAgencyBundle`**

1. In `src/config/agencyBrand.ts`: update `defaultDomain: 'app.ad-ios.com'` and add `defaultAgencySlug: 'ad-ios'`.
2. In `src/engine/schema.ts`:
   - Set `createDefaultThemeConfig().targeting.applyToAgency = false` and `applyToLogin = false`.
   - Define `AgencyStyleConfig`, `createDefaultAgencyConfig()`, `parseAgencyConfigJson(raw)`, and `agencyConfigToThemeConfig(cfg)` (converts `AgencyStyleConfig` into a synthetic `ThemeConfig` with `id: 'agency-global'` for CSS compilation & preview).
3. In `src/engine/compileJs.ts`:
   - Extend `RuntimeThemePayload['targeting']` and `buildRuntimeThemePayload` with optional `locationIds?: string[]` and `allowedHost?: string` (support an optional `payloadOverrides` map or helper `compileBundleJsFromPayloads(payloads, options)`).
   - Update `pickActiveTheme(themes, ctx)`:
     - Immediately return `null` if `host === 'app.gohighlevel.com' || /(?:^|\.)gohighlevel\.com$/.test(host)`.
     - If `t.targeting.allowedHost`, require `host === t.targeting.allowedHost.toLowerCase()`.
     - Handle `mode === 'agency'` (only matches `ctx.scope === 'login' && applyToLogin` or `ctx.scope === 'agency' && applyToAgency`).
     - Handle `mode === 'locations'` (only matches `ctx.scope === 'location'` when `Array.isArray(t.targeting.locationIds) && t.targeting.locationIds.indexOf(ctx.locationId) !== -1`).
     - Keep legacy `'single'` and `'all'` branches intact for backwards-compatible tests.
   - Add `pruneStaleHostedCache(slug, activeThemeKeys)` in `compileJs.ts` invoked on `register()` and `!theme` in `applyAttributes()` to delete any `adios_theme_cache_<slug>_<key>` entries whose `<key>` is no longer registered in that source.
4. In `src/engine/compileHostedJs.ts` and `src/engine/index.ts`:
   - Allow `themes.length === 0` in `compileHostedScript` (`themeAssets: []`, `sidecarCss: ''`, reset `targetSummary`).
   - Implement `compileAgencyBundle(input, options)` normalizing `agencyDomain`, validating unique `locationId`s across `locationThemes`, filtering out 0-location themes, optionally appending the `agency-global` theme when `agencyConfig.applyToLogin || agencyConfig.applyToAgency`, and returning `HostedScriptResult`.
   - Export all new symbols from `src/engine/index.ts`.

- [ ] **Step 4: Run tests and typecheck to verify Task 1 passes**

Run: `npm.cmd run typecheck` and `npm.cmd test -- src/engine/__tests__/`
Expected: PASS (update any legacy test assertions that assumed `applyToAgency: true` or `app.ad-ios.io` by default).

- [ ] **Step 5: Commit Task 1**

```bash
git add src/config/agencyBrand.ts src/engine/
git commit -m "feat(engine): add explicit-location agency compiler, hostname safety gate, and 0-theme reset"
```

---

### Task 2: Engine Node Build, PostgreSQL/Memory Store, GHL Private Integration Client & Docker Config

**Files:**
- Modify: `package.json`
- Create: `scripts/build-engine.mjs`
- Create: `server/store.mjs`
- Create: `server/ghlClient.mjs`
- Modify: `Dockerfile`
- Modify: `docker-compose.yml`
- Modify: `.env.example`
- Test: `server/__tests__/store.test.ts`
- Test: `server/__tests__/ghlClient.test.ts`

**Interfaces:**
- Consumes: `src/engine/index.ts` (via `dist-server/engine.mjs`), `pg` (`Pool`).
- Produces:
  - `npm run build:engine` -> `dist-server/engine.mjs`
  - `createPgStore(databaseUrl, defaults)` and `createMemoryStore(defaults)` returning:
    - `{ mode: 'postgres' | 'memory', init(), close(), getAgency(), updateAgencyConfig(agencyConfig), recordDeployment({ runtimeHash, targetSummary, deployedAt }), listThemes(), getTheme(id), createTheme({ name, config }), updateTheme(id, { name, config }), deleteTheme(id), importThemesBulk(items), listLocations(), upsertSyncedLocations(locations), addManualLocation({ locationId, name }), listAssignments(), applyAssignments({ themeId, assignLocationIds, unassignLocationIds }) }`
  - `fetchGhlLocations({ token, companyId, fetchImpl?, maxPages? })` -> `Promise<Array<{ locationId: string; name: string; email: string }>>`

- [ ] **Step 1: Add `pg` dependency and write failing tests for `store.mjs` and `ghlClient.mjs`**

Run: `npm.cmd install pg`

In `server/__tests__/store.test.ts`:
- Test `createMemoryStore` full contract:
  - `init()` bootstraps default agency (`id: 'default'`, `slug: 'ad-ios'`, `applyToAgency: false`, `applyToLogin: false`).
  - `createTheme` assigns an immutable `id` matching `/^thm-[a-z0-9-]+$/`; creating a second theme with the same name (different case, e.g., `'Maximus'` vs `'maximus'`) throws `{ code: 'DUPLICATE_NAME', status: 409 }`.
  - `updateTheme` renames display `name` without changing `id`, preserves existing assignments, and rejects colliding names with `409`.
  - `applyAssignments`: assigning `LOC_1` to Theme A then to Theme B overrides `LOC_1` atomically (only 1 row for `LOC_1` exists); passing `unassignLocationIds: ['LOC_1']` removes it.
  - `deleteTheme` removes the theme and cascades its assignments, returning `{ deleted: true, affectedLocationIds: [...] }`.
  - `upsertSyncedLocations` marks absent previously-synced `'ghl'` locations `is_active: false` without deleting their `location_theme_assignments`, and preserves `'manual'` locations.
  - `importThemesBulk` imports multiple themes and auto-suffixes colliding names (`"Nebula (Imported)"`).

In `server/__tests__/ghlClient.test.ts`:
- Test `fetchGhlLocations` with mocked `fetchImpl`:
  - Sends `GET https://services.leadconnectorhq.com/locations/search?companyId=COMP_1&limit=100&skip=0` with `Authorization: Bearer pit-secret` and `Version: 2021-07-28`.
  - Paginates across 2 pages (page 1 returns 100 items, page 2 returns 12 items -> returns 112 normalized `{ locationId, name, email }` items).
  - Returns clean 401/403 error message mentioning `locations.readonly` scope and **never** includes the raw token string in the error message.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm.cmd test -- server/__tests__/store.test.ts server/__tests__/ghlClient.test.ts`
Expected: FAIL (modules do not exist yet).

- [ ] **Step 3: Implement `scripts/build-engine.mjs`, `server/store.mjs`, `server/ghlClient.mjs`, and Docker/env wiring**

1. Create `scripts/build-engine.mjs` using `esbuild` (transitive via Vite, or import `esbuild` directly — verify availability in `node_modules`) to bundle `src/engine/index.ts` -> `dist-server/engine.mjs` (`format: 'esm'`, `platform: 'node'`, `target: 'node22'`, `bundle: true`). Update `package.json`: `"build:engine": "node scripts/build-engine.mjs"`, `"build": "tsc --noEmit && vite build && npm run build:engine"`.
2. Create `server/store.mjs`:
   - Implement `createPgStore(databaseUrl, defaults)` with `pg.Pool`, idempotent DDL in `init()` (the exact 4 tables + `themes_agency_name_unique_idx` from Spec §5.1), parameterized queries, `BEGIN`/`COMMIT`/`ROLLBACK` in `applyAssignments`, mapping Postgres error `23505` on `themes_agency_name_unique_idx` to `Object.assign(new Error(...), { status: 409, code: 'DUPLICATE_NAME' })`.
   - Implement `createMemoryStore(defaults)` with identical semantics and return shapes.
3. Create `server/ghlClient.mjs` implementing `fetchGhlLocations` with `AbortSignal.timeout(15000)`, pagination (`limit = 100`, `maxPages = 50`), and sanitized errors.
4. Update `Dockerfile` (copy `package.json`/`package-lock.json` + run `npm ci --omit=dev` or copy runtime `node_modules`, copy `dist/`, `dist-server/`, and `server/`), `docker-compose.yml` (pass `DATABASE_URL`, `GHL_PRIVATE_TOKEN`, `GHL_COMPANY_ID`, `AGENCY_SCRIPT_SLUG`), and `.env.example` (document all 4 env vars with safe placeholder values).

- [ ] **Step 4: Run tests and build engine to verify Task 2 passes**

Run: `npm.cmd run build:engine` and `npm.cmd test -- server/__tests__/store.test.ts server/__tests__/ghlClient.test.ts`
Expected: `dist-server/engine.mjs` created and all tests PASS.

- [ ] **Step 5: Commit Task 2**

```bash
git add package.json package-lock.json scripts/build-engine.mjs server/store.mjs server/ghlClient.mjs Dockerfile docker-compose.yml .env.example server/__tests__/store.test.ts server/__tests__/ghlClient.test.ts
git commit -m "feat(server): add Postgres/memory store, GHL location sync client, and server engine build"
```

---

### Task 3: Server-Side Agency Compiler & Authenticated REST API (`server/agencyCompiler.mjs`, `server/index.mjs`)

**Files:**
- Create: `server/agencyCompiler.mjs`
- Modify: `server/index.mjs`
- Test: `server/__tests__/server.test.ts`

**Interfaces:**
- Consumes: `server/store.mjs`, `server/ghlClient.mjs`, `dist-server/engine.mjs` (`compileAgencyBundle`, `buildLoaderSnippet`).
- Produces:
  - `publishAgencyBundle({ store, scriptsDir, publicBaseUrl, compiler, compact })`
  - HTTP API in `server/index.mjs`:
    - `GET /api/bootstrap`
    - `GET /api/themes`, `POST /api/themes`, `PUT /api/themes/:id`, `DELETE /api/themes/:id`, `POST /api/themes/import-bulk`
    - `GET /api/locations`, `POST /api/locations/sync`, `POST /api/locations`
    - `GET /api/agency`, `PUT /api/agency/config`, `POST /api/agency/deploy`
    - Preserves public `/scripts/*`, `/healthz`, and legacy `/api/scripts`.

- [ ] **Step 1: Write failing integration tests in `server/__tests__/server.test.ts`**

Add a new `describe('Single-script agency API & Postgres/memory server compilation', ...)` suite passing `{ store: createMemoryStore(...), compiler: engine, ghlToken: 'test-pit', ghlCompanyId: 'COMP_1', fetchImpl: mockGhlFetch }`:
- `GET /api/bootstrap` returns `{ ok: true, agency, themes, locations, assignments, deployment, ghlConfigured: true, storageMode: 'memory', publicBaseUrl }`.
- `POST /api/themes` creates Theme A & Theme B; duplicate case-insensitive name returns `409`.
- `PUT /api/themes/:id` renames Theme A without changing `id`; `GET /scripts/ad-ios.js` is NOT overwritten until deploy.
- `POST /api/locations/sync` pulls mocked GHL locations and persists them; `GET /api/locations` returns them with `assignedThemeId: null`.
- `POST /api/agency/deploy` with `{ themeId: themeA.id, assignLocationIds: ['LOC_1', 'LOC_2'] }`:
  - Returns `200`, writes `/scripts/ad-ios.js` + hashed runtime + 1 CSS file, and `GET /scripts/ad-ios.js` serves the bootstrapper.
- `POST /api/agency/deploy` with `{ themeId: themeB.id, assignLocationIds: ['LOC_2'] }` (additive single-location override):
  - `LOC_1` remains on `themeA.id`, `LOC_2` is atomically overridden to `themeB.id`; `/scripts/ad-ios.js` still uses slug `ad-ios` with both themes compiled.
- `POST /api/agency/deploy` with `{ unassignLocationIds: ['LOC_1', 'LOC_2'] }` (reset all to native GHL):
  - Returns `200` with `themeCount: 0`, writes valid 0-theme reset runtime behind `/scripts/ad-ios.js`, removes stale `ad-ios.css`, and retains prior release's hashed files.
- `DELETE /api/themes/:id` on a live-assigned theme cascades its assignments and automatically recompiles `/scripts/ad-ios.js`.
- `PUT /api/agency/config` with `{ agencyConfig: { ...applyToLogin: true }, deploy: true }` compiles `agency-global` CSS into `/scripts/ad-ios.js`.

- [ ] **Step 2: Run server tests to verify new tests fail**

Run: `npm.cmd test -- server/__tests__/server.test.ts`
Expected: FAIL (new `/api/*` routes return 404).

- [ ] **Step 3: Implement `server/agencyCompiler.mjs` and wire endpoints into `server/index.mjs`**

1. Create `server/agencyCompiler.mjs` exporting `loadDefaultCompiler()` (dynamic import of `../dist-server/engine.mjs`) and `publishAgencyBundle(...)` (atomic hashed writes, 1-prior-release retention, orphan pruning, `<slug>.meta.json` update, `store.recordDeployment(...)`).
2. Update `server/index.mjs`:
   - Wire `store` (`createPgStore(DATABASE_URL)` when set, else `createMemoryStore()`), `compiler`, and `ghlToken`/`ghlCompanyId` from `config` or `process.env`.
   - Call `await store.init()` on startup (and expose `init()` from `createAppServer()`).
   - Implement all `/api/bootstrap`, `/api/themes*`, `/api/locations*`, and `/api/agency*` routes with JSON validation and consistent `{ ok, ... }` / `{ ok: false, error, code? }` responses.
   - Update legacy `POST /api/scripts` to allow `themeAssets: []` for 0-theme reset publishes while preserving all existing P4 hash-verification and retention tests.

- [ ] **Step 4: Run server tests to verify Task 3 passes**

Run: `npm.cmd test -- server/__tests__/`
Expected: PASS (both legacy P4 tests and all new agency API tests).

- [ ] **Step 5: Commit Task 3**

```bash
git add server/agencyCompiler.mjs server/index.mjs server/__tests__/server.test.ts
git commit -m "feat(server): implement single-agency compiler and Postgres-backed REST API"
```

---

### Task 4: Frontend API Client & Store Redesign (`src/api/agencyApi.ts`, `src/state/themeStore.ts`)

**Files:**
- Create: `src/api/agencyApi.ts`
- Modify: `src/state/themeStore.ts`
- Test: `src/state/__tests__/themeStore.test.ts`

**Interfaces:**
- Consumes: Task 1 engine types (`ThemeConfig`, `AgencyStyleConfig`), Task 3 REST API endpoints.
- Produces:
  - Typed `agencyApi` client (`fetchBootstrap`, `createTheme`, `updateTheme`, `deleteTheme`, `importThemesBulk`, `syncLocations`, `addManualLocation`, `updateAgencyConfig`, `deployAgency`)
  - Extended `ThemeStoreState`:
    - `workspaceMode: 'subaccount' | 'agency'`, `setWorkspaceMode(mode)`
    - `setThemeName(name)` mutating ONLY `config.name` (NEVER `config.id`)
    - Server state: `agency`, `agencyConfig`, `agencyDirty`, `locations`, `assignments`, `deployment`, `ghlConfigured`, `storageMode`, `publicBaseUrl`, `apiOnline`, `loadingBootstrap`, `legacyLocalThemes`
    - Async actions: `hydrateFromServer()`, `saveThemeToServer(nameOverride?)`, `saveThemeAsToServer(name)`, `duplicateThemeOnServer(id)`, `deleteThemeOnServer(id)`, `importLegacyLocalThemes()`, `syncGhlLocations()`, `addManualLocation(locationId, name)`, `updateAgencyConfig(updater)`, `saveAgencyConfig(deploy)`, `deployThemeToLocations(params)`, `resetLocationToDefault(locationId)`

- [ ] **Step 1: Write failing unit tests in `src/state/__tests__/themeStore.test.ts`**

- Assert `setThemeName('Maximus')` changes `config.name` to `'Maximus'` while keeping `config.id` **unchanged**.
- Assert `setWorkspaceMode('agency')` switches `workspaceMode` and sets `previewRoute` to `'login'`; switching back to `'subaccount'` ensures `previewRoute !== 'login'` (defaults to `'dashboard'`).
- Assert `hydrateFromServer()` (with mocked `fetch`) populates `agency`, `savedThemes`, `locations`, `assignments`, `agencyConfig`, `apiOnline: true`, and detects any unmigrated `localStorage` themes in `legacyLocalThemes`.
- Assert `saveThemeToServer()` surfaces `{ ok: false, code: 'DUPLICATE_NAME', error }` on HTTP `409` without corrupting state.
- Assert `deployThemeToLocations` updates `assignments` and `deployment` from server response.

- [ ] **Step 2: Run store tests to verify they fail**

Run: `npm.cmd test -- src/state/__tests__/themeStore.test.ts`
Expected: FAIL (`setThemeName` still mutates `id`, new store actions missing).

- [ ] **Step 3: Implement `src/api/agencyApi.ts` and update `src/state/themeStore.ts`**

1. Create `src/api/agencyApi.ts` with typed DTOs matching Task 3's responses and clean error parsing (preserving HTTP `status` and `code` such as `'DUPLICATE_NAME'`).
2. Update `src/state/themeStore.ts`:
   - Change `setThemeName` to `{ ...prev, name }` (remove `id: slugifyThemeId(name, prev.id)`!).
   - Add workspace mode, agency config state, locations/assignments/deployment state, and async server actions with graceful fallback when `apiOnline === false` (local Vite dev without Node server).
   - Keep `localStorage` detection (`readSavedLibrary()`) strictly for `legacyLocalThemes` migration + offline dev fallback.

- [ ] **Step 4: Run tests and typecheck to verify Task 4 passes**

Run: `npm.cmd run typecheck` and `npm.cmd test -- src/state/__tests__/themeStore.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 4**

```bash
git add src/api/agencyApi.ts src/state/themeStore.ts src/state/__tests__/themeStore.test.ts
git commit -m "feat(state): decouple theme ID from name and wire Postgres agency store"
```

---

### Task 5: Workspace Switcher, Sub-Account Cleanup & Separate Agency & Login Studio (`src/components/`)

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/HeaderBar.tsx`
- Modify: `src/components/SettingsRail.tsx`
- Modify: `src/components/sections/BrandSection.tsx`
- Create: `src/components/AgencyStudioRail.tsx`
- Modify: `src/components/preview/PreviewWorkspace.tsx`
- Modify: `src/components/preview/IframePortal.tsx`

**Interfaces:**
- Consumes: Task 4 `useThemeStore` (`workspaceMode`, `agencyConfig`, `updateAgencyConfig`, `saveAgencyConfig`, `hydrateFromServer`), Task 1 `agencyConfigToThemeConfig`.
- Produces: Clean two-workspace UI (**Sub-Account Themes** vs **Agency & Login**) with live preview for both.

- [ ] **Step 1: Update `HeaderBar.tsx`, `App.tsx`, `SettingsRail.tsx`, and `BrandSection.tsx`**

1. In `App.tsx`: call `hydrateFromServer()` on mount; render `SettingsRail` when `workspaceMode === 'subaccount'` and `AgencyStudioRail` when `workspaceMode === 'agency'`; wire `Generate JS` to open `DeployModal` (created in Task 6) and `Export Code` to open slimmed `ExportModal`.
2. In `HeaderBar.tsx`:
   - Add `SegmentedControl<'subaccount' | 'agency'>` (`Sub-Account Themes` | `Agency & Login`).
   - In `subaccount` mode: editable theme name (display only), Undo/Redo, `Save` (calls `saveThemeToServer`), `Themes`, `Generate JS`, `Export Code`.
   - In `agency` mode: label showing `Agency & Login (${agencyConfig.brand.domain || 'app.ad-ios.com'})`, `Save Draft` (`saveAgencyConfig(false)`), and `Save & Deploy Agency Script` (`saveAgencyConfig(true)`).
3. In `SettingsRail.tsx`: remove `Login Page Studio` and `Targeting & Scope` accordions completely.
4. In `BrandSection.tsx`: remove the `Custom App Domain` input (domain lives in Agency & Login Studio).

- [ ] **Step 2: Create `AgencyStudioRail.tsx` and update `PreviewWorkspace.tsx` / `IframePortal.tsx`**

1. Create `src/components/AgencyStudioRail.tsx`:
   - **Agency Brand & White-Label Domain** card: Agency Name, Logo URL, White-Label Domain (`app.ad-ios.com`), plus static info banner: *"All custom themes (login, sub-accounts, and optional agency layout) activate ONLY on this domain. `app.gohighlevel.com` always stays native GoHighLevel."*
   - **Global Custom Login Page** card: `applyToLogin` toggle + 8 login layout visual cards, headline, subheadline, background photo URL, hide footer toggle, plus primary/accent/midpoint/font controls used on `/login`.
   - **Agency Dashboard Layout** card: `applyToAgency` toggle (**OFF by default**) with clear callout explaining that keeping it OFF leaves GHL Agency View untouched, and optional palette/layout controls when toggled ON.
2. In `PreviewWorkspace.tsx` & `IframePortal.tsx`:
   - In `subaccount` mode: route tabs list only the 5 sub-account routes (`dashboard`, `conversations`, `contacts`, `opportunities`, `calendars`), URL bar shows `${agencyDomain}/v2/location/...`, preview compiles `config`.
   - In `agency` mode: preview compiles `agencyConfigToThemeConfig(agencyConfig)` on `/login` fixture (`${agencyDomain}/login`), with a clear info callout when `applyToAgency` is ON noting that `/agency` has no captured fixture yet.

- [ ] **Step 3: Verify typecheck and existing preview tests**

Run: `npm.cmd run typecheck` and `npm.cmd test -- src/components/`
Expected: PASS.

- [ ] **Step 4: Commit Task 5**

```bash
git add src/App.tsx src/components/HeaderBar.tsx src/components/SettingsRail.tsx src/components/sections/BrandSection.tsx src/components/AgencyStudioRail.tsx src/components/preview/PreviewWorkspace.tsx src/components/preview/IframePortal.tsx
git commit -m "feat(ui): separate Agency & Login Studio from Sub-Account Theme Builder"
```

---

### Task 6: Redesigned Generate JS Deploy Modal, Postgres Theme Library & Slimmed Export Modal

**Files:**
- Create: `src/components/modals/DeployModal.tsx`
- Modify: `src/components/modals/ThemeLibraryModal.tsx`
- Modify: `src/components/modals/ExportModal.tsx`
- Test: `src/components/modals/__tests__/deployDiff.test.ts`

**Interfaces:**
- Consumes: Task 4 store actions (`deployThemeToLocations`, `syncGhlLocations`, `addManualLocation`, `saveThemeToServer`, `importLegacyLocalThemes`, `deleteThemeOnServer`), Task 1 `buildLoaderSnippet`, `compileTheme`.
- Produces: Pure diff helper `computeLocationDeployDiff(...)` (unit-tested) + `DeployModal` component + updated `ThemeLibraryModal` & `ExportModal`.

- [ ] **Step 1: Write failing unit tests for `computeLocationDeployDiff` in `src/components/modals/__tests__/deployDiff.test.ts`**

- In **`single` mode (strictly additive)**:
  - Theme A is currently on `LOC_1`, `LOC_2`; Theme B is on `LOC_3`; `LOC_4` is unassigned.
  - Selecting `LOC_3` yields: `assignLocationIds: ['LOC_3']`, `unassignLocationIds: []`, `overrides: [{ locationId: 'LOC_3', previousThemeName: 'Theme B' }]` (does NOT unassign `LOC_1` or `LOC_2`).
  - Explicitly clicking Reset on `LOC_1` adds `LOC_1` to `unassignLocationIds`.
- In **`multiple` mode (checkboxes)**:
  - Initial checked set = locations currently assigned to Theme A (`['LOC_1', 'LOC_2']`).
  - Unchecking `LOC_2` and checking `LOC_3` yields: `assignLocationIds: ['LOC_3']`, `unassignLocationIds: ['LOC_2']`, `overrides: [{ locationId: 'LOC_3', previousThemeName: 'Theme B' }]`.
  - Unchecking ALL (`LOC_1`, `LOC_2`) yields: `assignLocationIds: []`, `unassignLocationIds: ['LOC_1', 'LOC_2']` (valid reset deploy).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm.cmd test -- src/components/modals/__tests__/deployDiff.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `DeployModal.tsx`, update `ThemeLibraryModal.tsx` and `ExportModal.tsx`**

1. Create `src/components/modals/DeployModal.tsx` exporting `computeLocationDeployDiff` and `DeployModal`:
   - Permanent Agency Script header card (`/scripts/<agency.slug>.js`, live hash/timestamp, 1-click **Copy 1-Time GHL Loader** + collapsible loader tabs `1-Paste Custom JS`, `2-Line Split`, `<script>` Tag, `Inspect Assets`).
   - Current theme banner (handles auto-saving unsaved/dirty theme to Postgres before deploying, with inline rename prompt on `409 DUPLICATE_NAME`).
   - Mode toggle (`Single Location` | `Multiple Locations`), search input, `Sync from GHL` button (with last-synced timestamp and actionable error display), and optional `+ Add Location ID` fallback.
   - Location list with live badges (`Current`, `Using: <OtherTheme>`, `Default GHL`), delta pills (`Will assign`, `Overrides <Old> -> <New>`, `Will reset to Default GHL`), and per-row `Reset` toggle.
   - Diff summary + **Deploy to Live** button (enabled whenever there are assignment/unassignment changes OR unpublished theme edits on already-assigned locations).
2. Update `src/components/modals/ThemeLibraryModal.tsx`:
   - Lists Postgres themes with live assigned location count badges (`3 locations` / `Not deployed`), `Unpublished edits` indicator, unique-name validation on Save New / Duplicate, delete confirmation dialog/inline confirm when a theme is live on ≥1 location, and a one-click **"Import N local browser themes to Postgres"** banner when `legacyLocalThemes.length > 0`.
3. Slim `src/components/modals/ExportModal.tsx`:
   - Remove legacy multi-theme bundle selector and per-theme VPS filename controls (replaced by `DeployModal`).
   - Keep `1. Custom CSS`, `2. Custom JS`, `Install & Debug`, and `Theme JSON` download.
   - Raw `Custom JS` compiles with `mode: 'locations'` using the theme's currently assigned `locationIds` (with an optional inline test Location ID input if unassigned) and `applyToAgency: false, applyToLogin: false`.

- [ ] **Step 4: Run unit tests and typecheck to verify Task 6 passes**

Run: `npm.cmd run typecheck` and `npm.cmd test`
Expected: All unit & server tests PASS.

- [ ] **Step 5: Commit Task 6**

```bash
git add src/components/modals/
git commit -m "feat(ui): add Generate JS DeployModal, Postgres ThemeLibrary, and location-scoped ExportModal"
```

---

### Task 7: Playwright E2E Verification (`tests/e2e/`)

**Files:**
- Modify: `tests/e2e/hosted-delivery.spec.ts`
- Modify: `tests/e2e/runtime-behaviors.spec.ts`

**Interfaces:**
- Consumes: `compileAgencyBundle`, `buildLoaderSnippet`, `createAppServer`, `createMemoryStore` (Tasks 1–3).
- Produces: Chromium-verified E2E coverage of hostname safety gate, override swap, and 0-theme reset + `localStorage` cleanup.

- [ ] **Step 1: Add E2E tests in `tests/e2e/hosted-delivery.spec.ts` and `tests/e2e/runtime-behaviors.spec.ts`**

- Verify in real Chromium against the fixture DOM + hosted agency script:
  1. Explicit location assignment styles assigned sub-account on `app.ad-ios.com`, leaves unassigned sub-account native GHL, and leaves `/agency_dashboard` native GHL when `applyToAgency: false`.
  2. Overriding Location 1 from Theme A to Theme B swaps `data-ag-theme` and computed sidebar/button styles immediately on reload.
  3. Unassigning Location 1 (including 0-theme reset deploy) strips `data-ag-theme`, removes `<style id="adios-hosted-css-ad-ios">`, restores original inline DOM styles, and clears `adios_active_theme_loc:LOC_1` + stale `adios_theme_cache_ad-ios_*` keys from `localStorage`.
  4. Simulating hostname `app.gohighlevel.com` keeps both `/login` and `/v2/location/LOC_1/dashboard` 100% native GHL even when Theme A is assigned to `LOC_1` and `applyToLogin: true`.
  5. Verifying Agency & Login Studio workspace switcher renders the `/login` fixture preview in the builder UI.

- [ ] **Step 2: Run Playwright E2E suite**

Run: `npm.cmd run test:e2e`
Expected: All Playwright Chromium specs PASS.

- [ ] **Step 3: Commit Task 7**

```bash
git add tests/e2e/
git commit -m "test(e2e): verify single-agency bundle overrides, 0-theme reset, and gohighlevel.com escape hatch"
```

---

### Task 8: Documentation Updates & Final Verification Gate

**Files:**
- Modify: `docs/ARCHITECTURE.md`
- Modify: `README.md`
- Modify: `docs/STATUS.md`

**Interfaces:**
- Consumes: Final implemented behavior from Tasks 1–7.
- Produces: Synchronized, authoritative repository documentation with zero stale references to per-theme script filenames, catch-all base themes, or `Restrict to Custom Domain`.

- [ ] **Step 1: Update `docs/ARCHITECTURE.md`**

- Update System Overview diagram and boundaries to document PostgreSQL persistence (`server/store.mjs`), GHL Private Integration sync (`server/ghlClient.mjs`), server-side engine compilation (`dist-server/engine.mjs` + `server/agencyCompiler.mjs`), and the new `/api/*` surface.
- Update Compiler & Runtime sections with explicit-locations-only (`mode: 'locations'`), separated Agency & Login (`mode: 'agency'`), hard `*.gohighlevel.com` escape hatch, 0-theme reset runtime, and stale `localStorage` cache pruning.
- Note remaining preview gap honestly (`/agency` still has no captured fixture).

- [ ] **Step 2: Update `README.md` and `docs/STATUS.md`**

- In `README.md`: replace the old per-theme/multi-theme bundle export section with the **1 Permanent Agency Script + Generate JS Deploy** workflow, add GHL Private Integration Token setup (`locations.readonly` scope), and document `DATABASE_URL`, `GHL_PRIVATE_TOKEN`, `GHL_COMPANY_ID`, and `AGENCY_SCRIPT_SLUG` in the Deployment table.
- In `docs/STATUS.md`: record the completed Single-Script Agency Deployment + PostgreSQL + GHL Sync + Agency/Login Studio milestone.

- [ ] **Step 3: Run full verification gate**

Run:
1. `npm.cmd run typecheck`
2. `npm.cmd test`
3. `npm.cmd run build`
4. `npm.cmd run test:e2e`
Expected: All commands exit 0 with zero errors or skipped regressions.

- [ ] **Step 4: Commit Task 8**

```bash
git add docs/ARCHITECTURE.md README.md docs/STATUS.md
git commit -m "docs: update architecture, README, and status for single-script agency deployment"
```
