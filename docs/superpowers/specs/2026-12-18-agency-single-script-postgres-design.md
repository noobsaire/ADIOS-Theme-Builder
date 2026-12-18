# Design Spec: Single-Script Agency Deployment, PostgreSQL Persistence & Agency/Login Studio

**Date:** 2026-12-18  
**Status:** Draft (pending review & approval)  
**Scope:** Full-stack redesign of theme storage, GHL sub-account sync, explicit-location targeting, server-compiled single agency JS hosting, and separated Agency & Login Studio.

---

## 1. Intent & Why

Deploying custom themes to GoHighLevel sub-accounts is currently error-prone and confusing:

1. **Theme renames break the hosted script URL:** Renaming a theme in the header rewrites `config.id`, which changes `/scripts/<slug>.js` and invalidates the loader snippet already pasted in GoHighLevel.
2. **Duplicate Location IDs cause silent conflicts:** Multiple themes can target the same Location ID (or act as competing "All Sub-Accounts" base themes) with no uniqueness enforcement.
3. **Agency View gets unintentionally styled:** Sub-account themes default to `targeting.mode = 'all'` and `applyToAgency = true`, so bundling themes styles `/agency` routes even when the agency wants native GHL for Agency View.
4. **Unassigning/unchecking locations fails to reset to native GHL:** Unchecking all bundle entries silently falls back to `[config]`, base themes override unchecked locations, and stale `localStorage` cache entries can keep painting removed styles.
5. **Browser-only persistence:** Saved themes live solely in `localStorage`, and Location IDs must be manually copy-pasted one by one.

This redesign establishes a single, predictable model: **PostgreSQL on the VPS is the source of truth**, **one permanent JS file per agency** is compiled server-side from Postgres, **sub-account themes target explicit Location IDs only** (at most one theme per Location ID, overriding cleanly on reassignment and resetting cleanly to native GHL on unassignment), **GHL sub-accounts are pulled via a limited-scope Agency Private Integration Token**, and **global Login Page + optional Agency View styling live in a separate Agency & Login Studio**.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **One permanent JS file per agency:** Default slug `ad-ios` (configurable via `AGENCY_SCRIPT_SLUG`), served at `/scripts/ad-ios.js` with immutable content-hashed runtime and per-theme CSS sidecars. Pasted into GHL Agency White-Label Custom JS once; never changes on theme rename, edit, assignment, or reset.
- **PostgreSQL-backed persistence:** Store agency config, saved themes (immutable ID + case-insensitive unique name per agency), synced GHL locations, and strict `1 location -> 0 or 1 theme` assignments.
- **GHL Private Integration location sync:** Server fetches all sub-accounts via `GET https://services.leadconnectorhq.com/locations/search` using a Private Integration Token (`locations.readonly` scope) and `companyId`.
- **Explicit-locations-only sub-account targeting:** No "All Sub-Accounts" catch-all base theme. Only explicitly assigned Location IDs receive a sub-account theme. Unassigned locations always render native default GoHighLevel.
- **Guaranteed reset to native GHL:** Unchecking/unassigning a location (even down to 0 assigned locations) removes its DB assignment, recompiles the single agency JS (emitting a valid 0-theme reset runtime when empty), strips `data-ag-*` attributes, unmounts managed `<style>`, restores patched DOM, and clears stale `localStorage` cache entries.
- **Streamlined "Generate JS" Deploy popup:** Pick a single location or check multiple locations from the synced GHL list, see each location's current theme, clearly preview overrides (`OldTheme -> NewTheme`) and resets (`-> Default GHL`), and deploy live in one click.
- **Built-in White-Label Domain Gate (no toggle):** The compiled agency script activates **only** on the agency's configured white-label custom domain (default `app.ad-ios.com`) and **never** on `app.gohighlevel.com` / `*.gohighlevel.com`. Visiting `app.gohighlevel.com` always renders 100% native default GoHighLevel (both `/login` and dashboards) as a permanent safety escape hatch.
- **Separate Agency & Login Studio:** Move global `/login` styling (for `app.ad-ios.com`) and optional Agency dashboard layout (OFF by default) into a dedicated top-level **Agency & Login** workspace separate from the Sub-Account Theme Builder, compiled into the same single `/scripts/ad-ios.js`.

### Non-Goals
- Multi-agency SaaS UI, agency onboarding flows, or multi-tenant user/RBAC auth (only 1 agency is active for now, though Postgres tables include `agency_id` so adding agencies later requires no schema rewrite).
- Writing Custom JS back into GoHighLevel automatically via GHL API (one-time copy/paste of the permanent loader snippet remains the install method).
- New UI (Highline/Switchyard) selectors or capturing an `/agency` HTML fixture (Classic `#sidebar-v2` + `.hl_header` remains the selector scope).

### Anti-Goals
- Never generate separate `.js` files per theme or change the agency script filename when renaming a theme.
- Never allow two themes to own the same Location ID simultaneously.
- Never let a sub-account theme style `/agency` or `/login`.
- Never silently fall back to `[config]` when zero locations are selected/assigned.
- Never expose `GHL_PRIVATE_TOKEN` or `DATABASE_URL` to browser code, API responses, or public `/scripts/*` files.

---

## 3. Constraints

- **Framework-independent compiler (`src/engine/`):** Must remain zero-React pure TypeScript so both the Vite SPA preview and the Node server execute the exact same compiler.
- **VPS & Traefik routing (`docker-compose.yml`):** Preserve the public `/scripts/*` route (priority 200, no Basic Auth, CORS + ETag + gzip + immutable headers for hashed files) and Basic-Auth-protected builder UI + `/api/*` endpoints.
- **Existing VPS PostgreSQL:** Container joins the external `n8n_default` Docker network and connects to the existing Postgres instance via `DATABASE_URL` in `.env`.
- **Single-user / local-dev ergonomics:** `npm test` and `npm run build` must run without requiring a live Postgres instance or GHL token (via an in-memory store implementation for unit tests and graceful local-dev fallback).
- **Existing local themes migration:** Users who previously saved themes in browser `localStorage` (`adios_theme_library_v1`) must have a non-destructive one-click import path into PostgreSQL.

---

## 4. Approaches Considered

### Approach 1: Server-Compiled Single Agency Bundle + PostgreSQL (Selected)
- PostgreSQL stores agencies, themes, synced GHL locations, and `location_theme_assignments`.
- `src/engine/` is bundled into a lightweight Node ESM artifact (`dist-server/engine.mjs`) during `npm run build` and imported by `server/index.mjs`.
- Whenever assignments change, a deployed theme is deleted, or Agency & Login settings are deployed, the server reads all active state from Postgres inside a transaction, compiles the single agency bundle (`/scripts/<slug>.js` + hashed runtime + per-theme CSS), and atomically swaps the live files.
- **Trade-offs:** Adds `pg` to the runtime image and a small engine build step; in return, deployments are atomic, race-free across tabs/browsers, and server operations (like resetting a location or deleting a theme) automatically keep the live `.js` file consistent without downloading every theme to the browser.

### Approach 2: Browser-Compiled Bundle + PostgreSQL Storage API (Rejected)
- Same Postgres schema and GHL sync, but the server only stores JSON and writes pre-compiled files uploaded by the browser.
- **Trade-offs:** Avoids bundling `src/engine/` for Node, but every unassign/override/delete requires the browser to fetch every assigned theme, compile client-side, and upload full bundles—creating tab race conditions and fragile coupling.

### Scope Choice: Include Separate Agency & Login Studio Now (Option A — Selected)
- Because `LoginSection.tsx`, `/login` fixture preview, and `/login` CSS compilation already exist, removing Login & Agency targeting from Sub-Account Themes and relocating them into a dedicated **Agency & Login** workspace now delivers the complete mental model cleanly without discarding existing login work.

---

## 5. Architecture & Data Model

### 5.1 PostgreSQL Schema

Tables are created idempotently on server startup (via `server/db.mjs` migrations). No external ORM is required; parameterized `pg` queries keep runtime footprint minimal.

```sql
CREATE TABLE IF NOT EXISTS agencies (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  ghl_company_id TEXT NOT NULL DEFAULT '',
  agency_config JSONB NOT NULL,
  last_deployed_at TIMESTAMPTZ,
  last_runtime_hash TEXT,
  last_target_summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS themes (
  id TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  config JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS themes_agency_name_unique_idx
  ON themes (agency_id, LOWER(name));

CREATE TABLE IF NOT EXISTS ghl_locations (
  agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  location_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'ghl', -- 'ghl' | 'manual'
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (agency_id, location_id)
);

CREATE TABLE IF NOT EXISTS location_theme_assignments (
  agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  location_id TEXT NOT NULL,
  theme_id TEXT NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (agency_id, location_id)
);
```

**Key Invariants:**
- **Immutable Theme IDs:** New themes receive a generated immutable ID (`thm_<8-hex>` or UUID-based slug matching `^[a-z0-9][a-z0-9-]{0,47}$`). Renaming a theme updates `themes.name` and `config.name` only; `themes.id` (which is also `data-ag-theme` key) never changes.
- **Unique Theme Names:** Enforced by `themes_agency_name_unique_idx` (`LOWER(name)`). Attempting to create or rename a theme to an existing name returns `409 Conflict` with a clear UI validation message.
- **One Theme Per Location ID:** Enforced by `PRIMARY KEY (agency_id, location_id)` on `location_theme_assignments`. Reassigning a location uses `INSERT ... ON CONFLICT (agency_id, location_id) DO UPDATE SET theme_id = EXCLUDED.theme_id, assigned_at = NOW()`.
- **Single Default Agency Bootstrap:** On startup, the server ensures row `id = 'default'` exists with `slug = AGENCY_SCRIPT_SLUG || 'ad-ios'`, `ghl_company_id = GHL_COMPANY_ID || ''`, and default `agency_config` (with `applyToLogin: false`, `applyToAgency: false`, `brand.domain: 'app.ad-ios.com'`).

### 5.2 Agency Config Shape (`agencies.agency_config`)

Stored as a dedicated JSON object separate from sub-account `ThemeConfig`:
- `brand`: `{ name, logoUrl, domain }` (default domain `app.ad-ios.com`; also updated as default in `src/config/agencyBrand.ts`)
- `palette`, `gradient`, `fontId`, `layout`, `menuStyle`, `menuItems`, `buttonsPrivacy`, `customCss`: styling controls used for the login page and (if enabled) agency dashboard layout
- `login`: existing `LoginConfig` (`enabled`, `layout`, `headline`, `subheadline`, `photoUrl`, `hideFooter`)
- `applyToLogin`: boolean (default `false`; when `true` AND `login.enabled === true`, styles `/login` on the agency's white-label domain)
- `applyToAgency`: boolean (default `false`; strictly opt-in for `/agency` dashboard/settings on the agency's white-label domain)

---

## 6. Compiler & Runtime Behavior (`src/engine/`)

### 6.1 Explicit-Locations, Agency Targeting & Built-In Domain Gate

Extend `RuntimeThemePayload.targeting` in `src/engine/compileJs.ts`:
- `mode`: `'locations' | 'agency' | 'single' | 'all'` (`'single'` and `'all'` kept only for backwards compatibility with legacy tests/exports; the agency compiler exclusively emits `'locations'` and `'agency'`).
- `locationIds?: string[]`: list of explicit Location IDs assigned to a sub-account theme.
- `allowedHost?: string`: normalized agency white-label hostname (e.g. `'app.ad-ios.com'`) emitted on every payload in `compileAgencyBundle`.
- `Restrict to Custom Domain` toggle is **removed** from the UI. Default `schema.ts` targeting sets `applyToAgency: false` and `applyToLogin: false` so nothing can accidentally leak onto Agency View or Login.

**Runtime matching rules (`pickActiveTheme`):**
1. **Hard GoHighLevel escape hatch & white-label domain check (applies to ALL themes in the agency bundle):**
   - Extract `host = (window.location.hostname || '').toLowerCase()`.
   - If `host === 'app.gohighlevel.com'` or `host.endsWith('.gohighlevel.com')`, return `null` unconditionally (both `/login` and all dashboards stay 100% native GHL).
   - If `t.targeting.allowedHost` is set and `host !== t.targeting.allowedHost`, reject candidate. (Live preview inside `IframePortal` omits `allowedHost` so preview runs on `localhost` / `themes.ad-ios.com`.)
2. If `ctx.scope === 'login'`:
   - Match ONLY a theme with `targeting.mode === 'agency' && targeting.applyToLogin` (or legacy `mode === 'all' && applyToLogin`).
   - Sub-account themes (`mode === 'locations'`) **never** match `'login'`.
3. If `ctx.scope === 'agency'`:
   - Match ONLY a theme with `targeting.mode === 'agency' && targeting.applyToAgency` (or legacy `mode === 'all' && applyToAgency`).
   - Sub-account themes (`mode === 'locations'`) **never** match `'agency'`.
4. If `ctx.scope === 'location'`:
   - Match a theme with `targeting.mode === 'locations'` where `targeting.locationIds.includes(ctx.locationId)` (or legacy `mode === 'single'` exact match).
   - Agency themes (`mode === 'agency'`) **never** match `'location'`.
   - If no theme matches `ctx.locationId`, return `null` (native default GoHighLevel).

### 6.2 Zero-Theme Reset & Stale Cache Cleanup

- `compileHostedScript` must accept an empty `themes: []` array (when 0 locations are assigned and Agency/Login styling are both off):
  - Emits `themeAssets: []`, `sidecarCss: ''`, and a valid `runtimeJs` that calls `controller.register([], { sourceId: slug, cssMode, baseDir })`.
- `server/index.mjs` publish logic accepts `themeAssets: []` (removing the current `themeAssets.length === 0 -> 400` rejection for agency deploys).
- When `applyAttributes()` resolves `!theme`:
  1. Removes `data-ag-theme`, `data-ag-scope`, `data-ag-topbar` from `<html>`.
  2. Removes `adios_active_theme_<scopeKey>` from `localStorage`.
  3. Tears down flyouts, welcome banner, privacy eye, and restores all `PatchManager` inline style/text mutations.
  4. Removes `<style id="adios-hosted-css-<slug>">` (or `<link>` fallback) for the active source **and** prunes any stale `adios_theme_cache_<slug>_*` `localStorage` entries whose `themeKey` is no longer registered in that source.
- When switching from Theme A to Theme B on the same Location ID (override), `applyAttributes()` updates `adios_active_theme_loc:<id>` to Theme B's key, fetches/mounts Theme B's hashed CSS file, and replaces the `<style>` element's content immediately.

### 6.3 Agency Compilation Entrypoint

Add `compileAgencyBundle(input, options)` in `src/engine/compileHostedJs.ts`:
- Input:
  - `slug: string` (immutable agency slug, e.g. `ad-ios`)
  - `locationThemes: Array<{ theme: ThemeConfig; locationIds: string[] }>` (only themes with `locationIds.length > 0`)
  - `agencyConfig?: AgencyStyleConfig` (included as a single synthetic `'agency'` payload with reserved key `agency-global` iff `applyToLogin || applyToAgency`)
- Behavior:
  - Deduplicates and validates that no `locationId` appears in more than one entry (throws on conflict as a defense-in-depth guard alongside the Postgres primary key).
  - Compiles one isolated hashed CSS file per active sub-account theme (`<slug>.<themeId>.<cssHash>.css`) plus optional `<slug>.agency-global.<cssHash>.css`.
  - Compiles one single JS runtime (`<slug>.runtime.<runtimeHash>.js`) and one stable entry pointer (`<slug>.js`).
  - Produces a clear `targetSummary` (e.g., `"4 sub-accounts (2 themes) · Login active"`, or `"0 sub-accounts (Default GHL reset)"`).

---

## 7. GHL Private Integration Sync & Server API (`server/`)

### 7.1 Environment Variables

Added to `.env.example` and `docker-compose.yml`:
- `DATABASE_URL` — PostgreSQL connection URI (e.g., `postgresql://user:pass@postgres:5432/adios_themes`)
- `GHL_PRIVATE_TOKEN` — Agency Private Integration Key (scope: `locations.readonly`)
- `GHL_COMPANY_ID` — GoHighLevel Agency/Company ID
- `AGENCY_SCRIPT_SLUG` — Permanent single script slug for this agency (default: `ad-ios`)

### 7.2 GHL Location Sync (`server/ghlClient.mjs`)

- Endpoint: `GET https://services.leadconnectorhq.com/locations/search?companyId=<id>&limit=100&skip=<offset>`
- Headers:
  - `Authorization: Bearer <GHL_PRIVATE_TOKEN>`
  - `Version: 2021-07-28`
  - `Accept: application/json`
- Paginates (`skip += 100`) until a page returns fewer than `limit` items (with a defensive max-pages safety cap of 50 pages / 5,000 locations).
- Extracts `{ locationId: loc.id, name: loc.name || loc.companyName || loc.id, email: loc.email || '' }`.
- Upserts all returned locations into `ghl_locations` (`source = 'ghl'`, `is_active = TRUE`, `synced_at = NOW()`), and marks previously synced `'ghl'` locations absent from the latest response as `is_active = FALSE` (never deleting active assignments automatically so transient GHL API hiccups cannot wipe live themes).
- Returns actionable errors on `401`/`403` (invalid token or missing `locations.readonly` scope) without ever echoing the token value.

### 7.3 Server Module Structure & API Routes

Modularize server cleanly:
- `server/index.mjs` — HTTP router, static SPA serving, public `/scripts/*` delivery (unchanged public contract), and API handlers.
- `server/store.mjs` — Storage abstraction with `createPgStore(databaseUrl)` and `createMemoryStore()` (for tests / no-DB local dev).
- `server/ghlClient.mjs` — GHL Private Integration `locations/search` client with pagination & timeout.
- `server/agencyCompiler.mjs` — Loads `dist-server/engine.mjs` (or accepts injected compiler in tests) and executes atomic publish + 1-prior-release retention in `SCRIPTS_DIR`.

**Authenticated API Endpoints (`/api/*`, behind Traefik Basic Auth):**
- `GET /api/bootstrap` — Returns `{ agency, themes, locations, assignments, deployment, ghlConfigured, storageMode, publicBaseUrl }`.
- `GET /api/themes` — Lists saved themes with `assignedLocationCount` and `assignedLocationIds`.
- `POST /api/themes` — Creates a new saved theme with server-generated immutable `id` (returns `409` on duplicate case-insensitive name).
- `PUT /api/themes/:id` — Updates a saved theme's `name` and `config` (returns `409` on duplicate name). Does **not** auto-publish to live; tracks `updated_at` vs `agency.last_deployed_at` so the UI can show an "Unpublished changes" indicator when a deployed theme has been edited since the last deploy.
- `DELETE /api/themes/:id` — Deletes a saved theme. If it was assigned to any live location, removes those assignments (via `ON DELETE CASCADE`) and immediately recompiles `/scripts/<slug>.js` so those locations cleanly reset to native GHL.
- `POST /api/themes/import-bulk` — One-time helper for migrating existing browser `localStorage` themes into Postgres (auto-deduplicating colliding names with `(Imported)` suffix).
- `GET /api/locations` — Lists `ghl_locations` joined with current assignment (`assignedThemeId`, `assignedThemeName`).
- `POST /api/locations/sync` — Fetches live sub-accounts from GHL API, updates `ghl_locations`, and returns the refreshed list.
- `POST /api/locations` — Manual fallback to add a Location ID + label when GHL token is not configured or for testing.
- `PUT /api/agency/config` — Saves `agency_config` (Agency & Login Studio); if `deploy: true`, immediately recompiles `/scripts/<slug>.js`.
- `POST /api/agency/deploy` — Applies assignment changes (`{ themeId?, assignLocationIds?: string[], unassignLocationIds?: string[], compact?: boolean }`) inside a transaction, compiles the **1 agency script** from Postgres, writes files atomically to `SCRIPTS_DIR`, updates `agencies.last_deployed_at` & `last_runtime_hash`, and returns deployment metadata + permanent loader snippet.
- Legacy `/api/scripts` routes remain functional for backwards compatibility with existing server tests, while the builder UI exclusively uses the single-agency deployment endpoints.

---

## 8. Builder UI & Workflow Changes (`src/`)

### 8.1 Header & Workspace Switcher (`HeaderBar.tsx`, `App.tsx`)
- Add a clean segmented workspace switcher in the header: **`Sub-Account Themes`** | **`Agency & Login`**.
- **Sub-Account Themes mode:**
  - Theme name input edits `config.name` only — `setThemeName` no longer mutates `config.id`.
  - **Save** saves to Postgres (`POST /api/themes` or `PUT /api/themes/:id`), surfacing inline/toast conflict errors if a duplicate name is used.
  - **Themes** opens the Postgres-backed Theme Library showing live deployment counts (`Deployed to 3 locations` / `Not deployed`), Load, Duplicate, Export JSON, Delete (with warning if live), and a one-time "Import local browser themes" banner if legacy `localStorage` themes exist.
  - **Generate JS** opens the redesigned **Deploy to Locations** modal.
  - **Export Code** opens raw Custom CSS / Custom JS / Install & Debug inspection for the current theme.
- **Agency & Login mode:**
  - Shows `Agency & Login Studio` header context and a **Save & Deploy Agency Script** CTA.

### 8.2 Sub-Account Settings Rail (`SettingsRail.tsx`) & Raw Export (`ExportModal.tsx`)
- Remove **`Login Page Studio`** and **`Targeting & Scope`** accordions from Sub-Account mode.
- Remove the redundant `Custom App Domain` field from Sub-Account `BrandSection` *(builder call)* — the white-label domain (`app.ad-ios.com`) is owned once in Agency & Login Studio and shown in the preview URL bar.
- Preview route switcher in Sub-Account mode shows the 5 sub-account routes (`Dashboard`, `Conversations`, `Contacts`, `Opportunities`, `Calendars`)—removing `Login` from sub-account preview so mental boundaries stay crisp.
- **Raw `Export Code` modal** *(builder call)*: Retains raw Custom CSS, Custom JS, and Install & Debug inspection for the current theme. Raw Custom JS compiles with `mode: 'locations'` using the theme's currently assigned Location IDs from Postgres (plus an optional inline test Location ID input if 0 locations are assigned) and never sets `applyToAgency: true` or `applyToLogin: true`.

### 8.3 Agency & Login Studio (`AgencyStudioRail.tsx` + preview integration)
- Separate settings rail when `workspaceMode === 'agency'`:
  1. **Agency Brand & White-Label Domain:** Agency name, logo URL, white-label domain (`app.ad-ios.com`) with a clear note that all custom themes (login, sub-accounts, and optional agency layout) run **only** on this custom domain and never on `app.gohighlevel.com`.
  2. **Global Custom Login Page:** Toggle ON/OFF (`applyToLogin`) + existing `LoginSection` controls (8 layouts, headline, subheadline, photo, hide footer) + Login Palette/Gradient/Font controls.
  3. **Agency Dashboard Layout:** Toggle ON/OFF (`applyToAgency`, **OFF by default**) with clear callout explaining that leaving it OFF preserves native GoHighLevel Agency View; when turned ON, exposes layout/colors/nav controls.
- Preview in Agency & Login mode defaults to the captured `/login` fixture with URL bar showing `app.ad-ios.com/login` (and shows a clear fixture-gap notice when toggling Agency Dashboard preview, since `/agency` has no captured fixture yet).

### 8.4 Redesigned "Generate JS" Deploy Modal (`DeployModal.tsx`)
Triggered by clicking **Generate JS**:
1. **Header & Permanent Agency Script Banner:**
   - Displays the one permanent URL (`https://themes.ad-ios.com/scripts/ad-ios.js`), current live hash/timestamp, and a **"Copy 1-Time GHL Loader"** button (plus expandable tabs for `1-Paste Custom JS`, `2-Line Split`, `<script>` tag, and `Inspect Assets`).
2. **Current Theme Status:**
   - Shows the theme being deployed (e.g. `Maximus`). If unsaved or dirty, clearly notes it will be saved to Postgres before deploying (if untitled/new and name collides, lets you adjust the name inline).
3. **Target Selection Mode:**
   - Segmented toggle: **`Single Location`** | **`Multiple Locations`** (checkboxes).
   - **`Single Location` mode is strictly additive:** Selecting one location and deploying assigns this theme to that location (overriding any previous theme on that location) while leaving all other locations untouched (`unassignLocationIds: []`).
   - **`Multiple Locations` mode** pre-checks all locations currently assigned to this theme: checking new ones adds/overrides, and unchecking previously assigned ones queues them in `unassignLocationIds` to reset to Default GHL.
   - Search bar (filters by Sub-Account Name or Location ID) + **`Sync from GHL`** button (with last-synced timestamp) + optional **`+ Add Location ID`** fallback if GHL token isn't configured.
4. **Location List:**
   - Each row displays Sub-Account Name, monospace Location ID, and current assignment badge:
     - Assigned to **this theme**: green badge (`Current`). In Multiple mode, unchecking displays rose delta pill (`Will reset to Default GHL`).
     - Assigned to **another theme**: neutral badge (`Using: Codebreaker`). Checking/selecting displays amber delta pill (`Overrides Codebreaker → Maximus`).
     - Unassigned: muted badge (`Default GHL`). Checking/selecting displays blue delta pill (`Will assign Maximus`).
   - Quick per-row **`Reset`** action to queue resetting any themed location back to Default GHL directly from the list.
5. **Deploy Footer:**
   - Explicit diff summary before clicking **Deploy to Live**: e.g., *"Assign Maximus to 2 locations (1 override) · Reset 1 location to Default GHL"*.
   - Also allows deploying **0 selected locations** (e.g., when unchecking all of a theme's locations in Multiple mode) so locations cleanly reset to native GHL.

---

## 9. Decisions Left to the Builder

- Exact Postgres migration helper structure (`server/db.mjs` vs inline in `server/store.mjs`).
- Exact Vite/esbuild script command for building `dist-server/engine.mjs` inside `npm run build`.
- Visual styling details (spacing, badges, collapsible loader accordion) within the existing Tailwind design tokens and `ModalDialog` / `SegmentedControl` UI primitives.
- Exact toast/loading states and error copy for transient network errors.

---

## 10. Verification Strategy

- **Unit tests (`vitest`):**
  - `src/engine/__tests__/compiler.test.ts`: explicit `mode: 'locations'` matching, strict non-leakage onto `agency` and `login`, `mode: 'agency'` login/agency domain-restricted matching, 0-theme empty bundle reset runtime (DOM + attribute + `localStorage` cleanup), and duplicate-location guard in `compileAgencyBundle`.
  - `src/state/__tests__/themeStore.test.ts`: renaming theme preserves immutable `id`; workspace mode switching; API hydration & unsaved dirty tracking.
  - `server/__tests__/server.test.ts`: full CRUD for themes (including `409` duplicate name), GHL sync pagination & error handling (with mocked `fetch`), atomic assignment overrides (`Location A: Theme 1 -> Theme 2`), unassign reset + 0-theme recompile, theme delete cascade + recompile, and Agency Studio config deploy into the single `<slug>.js` file.
- **Typecheck & Build:** `npm run typecheck`, `npm run build` (producing both `dist/` and `dist-server/engine.mjs`).
- **E2E (`playwright`):** Verify preview iframe in both Sub-Account and Agency/Login modes, plus runtime reset behavior when a location is unassigned.
