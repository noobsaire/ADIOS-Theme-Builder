# AD-IOS Theme Builder

A React + TypeScript white-label theme studio for **GoHighLevel (GHL)** with PostgreSQL-backed theme/location management, GHL Private Integration sync, and a single permanent hosted agency script (`/scripts/ad-ios.js`) alongside raw location-scoped Custom CSS + Custom JS export.

## Stack & Layout

- **Builder UI**: React 19, Vite 6, TypeScript 5, Zustand 5, Tailwind CSS v4 (builder UI only), Vitest 3, Playwright (Chromium E2E). Split into two workspaces:
  - **Sub-Account Themes** (`SettingsRail.tsx`, `ThemeLibraryModal.tsx`, `DeployModal.tsx` + `deployDiff.ts`, `ExportModal.tsx`)
  - **Agency & Login** (`AgencyStudioRail.tsx`)
- **Core Engine (`src/engine/`)**: Framework-agnostic TypeScript compiler (no React imports) — schema, templates, OKLAB/WCAG color math, centralized GHL selector registry (`ghlSelectors.ts`), and CSS/JS/agency-bundle compilers. Bundled for Node via [`tools/build-engine.mjs`](tools/build-engine.mjs) → `dist-server/engine.mjs`.
- **Live Preview (`src/components/preview/`)**: Same-origin iframe (`IframePortal.tsx`) rendering Classic GHL route fixtures (`fixtures/classic/`) with `ghlBaseline.css`, production CSS, and compiled production JS via an `AppUtils` shim (`dashboard`, `conversations`, `contacts`, `opportunities`, `calendars` for Sub-Account Themes; `/login` on the configured white-label domain for Agency & Login).
- **Hosting & Persistence Server (`server/`)**: Node HTTP server ([`server/index.mjs`](server/index.mjs)) composed with [`server/store.mjs`](server/store.mjs) (`createPgStore` PostgreSQL store + `createMemoryStore` fallback), [`server/ghlClient.mjs`](server/ghlClient.mjs) (GHL location sync), and [`server/agencyCompiler.mjs`](server/agencyCompiler.mjs) (atomic single-agency bundle compiler & release writer), serving the authenticated builder SPA + `/api/*` endpoints and public CORS-enabled `/scripts/*` assets.

## Quick Start

> **Windows PowerShell note**: If execution policy blocks `npm.ps1`, use `npm.cmd` (e.g. `npm.cmd test`).

```bash
npm install
npx playwright install chromium  # One-time browser binary for E2E tests
npm run dev                      # Start local Vite dev server
npm run typecheck                # tsc --noEmit
npm test                         # vitest run
npm run test:e2e                 # Playwright Chromium computed-style + agency bundle E2E tests
npm run build                    # tsc --noEmit && vite build && npm run build:engine
```

To run the production Node server locally after `npm run build` (uses `createMemoryStore` unless `DATABASE_URL` is set):

```bash
node server/index.mjs
```

## 1 Permanent Agency Script (`/scripts/ad-ios.js`) & Deploy Workflow

All hosted sub-account and agency styling compiles into **one permanent agency script** (`/scripts/ad-ios.js`, configurable via `AGENCY_SCRIPT_SLUG`).

1. **One-time GHL install**: Click **Generate JS** in the builder header (`DeployModal.tsx`), copy the **1-Time GHL Loader**, and paste it **once** into **GHL Agency → Settings → Company → White Label → Custom JS**.
   - *Using GHL Custom Navigation (Highline / Switchyard)?* Enable **Reuse legacy custom code** / **Run custom CSS and JS on Highline** under **Settings → Company → White Label → Custom Navigation** so Agency Custom CSS/JS runs.
   - Optional **2-Line Split** (`@import` + `data-css-mode="external"`) and **`<script>` Tag** snippets plus hashed runtime/CSS asset details are available under **Installation Snippets & Assets**.
2. **Save & organize themes in Postgres**: Use **Save** / **Themes** (`ThemeLibraryModal.tsx`). Each theme gets an immutable `thm-<8-hex>` ID decoupled from its display name, so renaming or editing a theme never changes the hosted script URL or breaks assignments.
   - **One-click legacy `localStorage` import**: If saved themes exist in browser `localStorage` (`adios_theme_library_v1`), **Themes** displays an **Import to Postgres** banner to migrate them in one click (`POST /api/themes/import-bulk`).
3. **Sync sub-accounts & deploy anytime**: Click **Generate JS** → **Sync from GHL** (or **+ Add Location ID**), pick **Single Location** (strictly additive) or **Multiple Locations** (full assignment diff), override existing assignments or **Reset** any sub-account back to **Default GHL**, and click **Deploy to Live**.
   - The server recompiles `/scripts/ad-ios.js` atomically with immutable hashed assets (`ad-ios.runtime.<hash>.js` + per-theme `ad-ios.<themeKey>.<hash>.css`, retaining 1 prior release to avoid mid-deploy 404s). **Never re-paste snippets into GHL settings again** — GHL automatically fetches updated styles, and unassigned/reset sub-accounts unload CSS and prune stale `localStorage` caches cleanly.

### Sub-Account Themes vs. Agency & Login Studio

- **Sub-Account Themes**: Builds reusable sub-account themes that apply **only** to explicitly assigned Location IDs (`mode: 'locations'`). Unassigned sub-accounts stay 100% native GoHighLevel.
- **Agency & Login**: Owns your agency brand, white-label domain (default `app.ad-ios.com`), global **`/login`** styling (`app.ad-ios.com/login`), and opt-in **`/agency`** dashboard styling (**OFF by default** so GHL's Agency View stays clean unless explicitly enabled). Save drafts (`Save Draft`) or publish live (`Save & Deploy Agency Script`).
- **Permanent `app.gohighlevel.com` Safety Escape Hatch**: Custom themes activate **only** on your configured white-label domain (`app.ad-ios.com` by default) and **never** activate on `app.gohighlevel.com` or any `*.gohighlevel.com` subdomain (on both `/login` and dashboards, even with pre-cached `localStorage` keys), leaving native GoHighLevel always accessible as a clean fallback.

### Raw Code Export (`Export Code`)

Click **Export Code** (`ExportModal.tsx`) if you need to inspect or download raw location-scoped Custom CSS, Custom JS (`mode: 'locations'`, strictly excluding Agency View and `/login`), or Theme JSON. For agency-wide management, **Generate JS** is recommended.

## GHL Private Integration Token Setup

To populate sub-accounts automatically via **Sync from GHL** (`POST /api/locations/sync`):

1. In GoHighLevel, open **Agency View → Settings → Private Integrations**.
2. Create a new Private Integration and enable the **`locations.readonly`** scope (the only scope required by `GET https://services.leadconnectorhq.com/locations/search`).
3. Copy the token (`pit-...`) and your Agency / Company ID into your server environment (`GHL_PRIVATE_TOKEN` and `GHL_COMPANY_ID`).

If `GHL_PRIVATE_TOKEN` and `GHL_COMPANY_ID` are not configured yet, you can still add sub-accounts manually in **Generate JS** via **+ Add Location ID** (`POST /api/locations`).

## Live Diagnostics in GHL

Append `?adios_debug=1` to any GHL URL or run in the browser DevTools console:

```js
window.__ADIOS_THEME_CONTROLLER__.diagnose()
```

This waits up to 10 s for `#sidebar-v2` nav links to hydrate, then logs the active route context, active theme key, `AppUtils` availability, computed sidebar colors, and a selector match table across all `GHL_SELECTORS` groups.

To import the selector match table into the builder, run `JSON.stringify(await window.__ADIOS_THEME_CONTROLLER__.diagnose())` in GHL DevTools and paste the returned JSON into the builder’s **Selector Health** panel.

## Deployment (Docker + Traefik + PostgreSQL)

Configured in [`Dockerfile`](Dockerfile), [`docker-compose.yml`](docker-compose.yml), and [`.env.example`](.env.example):

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | *(from `.env`)* | PostgreSQL connection string (`createPgStore`); falls back to `createMemoryStore` if omitted |
| `GHL_PRIVATE_TOKEN` | *(from `.env`)* | GoHighLevel Agency Private Integration Token (`locations.readonly` scope) |
| `GHL_COMPANY_ID` | *(from `.env`)* | GoHighLevel Agency / Company ID for `/locations/search` sync |
| `AGENCY_SCRIPT_SLUG` | `ad-ios` | Permanent single agency script slug (served at `/scripts/<slug>.js`) |
| `PUBLIC_BASE_URL` | `https://themes.ad-ios.com` | Public origin embedded in generated loader URLs and asset manifests |
| `TRAEFIK_BASIC_AUTH_USERS` | *(from `.env`)* | Bcrypt credentials for Traefik Basic Auth (see [`.env.example`](.env.example)) |
| `PORT` | `3000` | Internal HTTP port for `server/index.mjs` |
| `DIST_DIR` | `/app/dist` | Built Vite SPA directory |
| `SCRIPTS_DIR` | `/data/scripts` | Persisted hosted `.js`, `.css`, and `.meta.json` files (bind-mounted `./scripts:/data/scripts`) |

Traefik routes `/scripts/*` publicly (priority 200, no Basic Auth) so GHL sub-accounts can load theme assets cross-origin, while the builder UI and `/api/*` remain behind Basic Auth. Health check: `GET /healthz`.

## Documentation

| Document | Purpose |
| --- | --- |
| [`docs/STATUS.md`](docs/STATUS.md) | Executive project & ground-truth status snapshot |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Compiler pipeline, PostgreSQL persistence, runtime controller, hosting server, selector strategy, and preview gaps |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Prioritized engineering backlog (P0–P8 + next feature waves) and payload baseline |
| [`diagnostics/SUMMARY.md`](diagnostics/SUMMARY.md) | Live GHL selector audit table (CLEAN + THEMED across 6 routes) |
| [`AGENTS.md`](AGENTS.md) | Engineering rules, GHL constraints, and verification checklist |
