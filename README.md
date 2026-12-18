# AD-IOS Theme Builder

A React + TypeScript white-label theme studio for **GoHighLevel (GHL)** that compiles theme configurations into scoped **Custom CSS + Custom JS** (or self-contained hosted loader scripts) for GHL agency and sub-account portals.

## Stack & Layout

- **Builder UI**: React 19, Vite 6, TypeScript 5, Zustand 5, Tailwind CSS v4 (builder UI only), Vitest 3, Playwright (Chromium E2E).
- **Core Engine (`src/engine/`)**: Framework-agnostic TypeScript compiler (no React imports) — schema, templates, OKLAB/WCAG color math, centralized GHL selector registry (`ghlSelectors.ts`), and CSS/JS/hosted compilers.
- **Live Preview (`src/components/preview/`)**: Same-origin iframe (`IframePortal`) rendering 5 Classic GHL route fixtures (`fixtures/classic/`) with `ghlBaseline.css`, live production CSS, and the compiled production JS runtime via an `AppUtils` shim. Conversations and Opportunities include sanitized live-captured outbound message and deal card fragments for styling preview and coverage.
- **Hosting Server (`server/index.mjs`)**: Lightweight Node HTTP server serving the built SPA, Basic-Auth-protected `/api/scripts` publish endpoints, and public CORS-enabled `/scripts/*.js|css` assets for GHL.

## Quick Start

> **Windows PowerShell note**: If execution policy blocks `npm.ps1`, use `npm.cmd` (e.g. `npm.cmd test`).

```bash
npm install
npx playwright install chromium  # One-time browser binary for E2E tests
npm run dev                      # Start local Vite dev server
npm run typecheck                # tsc --noEmit
npm test                         # vitest run
npm run test:e2e                 # Playwright Chromium computed-style + runtime tests
npm run build                    # tsc --noEmit && vite build
```

## Exporting & Installing in GoHighLevel

Open **Export** in the builder header (`src/components/modals/ExportModal.tsx`). You can export a **Single Theme** or a **Multi-Theme Bundle** (where exact `Location ID` themes override an `All Sub-Accounts` base theme).

### Option A — Hosted Script & Deploy to Live (Recommended)

1. Click **Deploy to live** in the **Hosted** tab (`POST /api/scripts`), which writes immutable content-hashed assets (`/scripts/<slug>.runtime.<hash>.js` and per-theme `/scripts/<slug>.<themeKey>.<hash>.css`, cached `immutable` for Cloudflare Edge CDN) behind a tiny stable `/scripts/<slug>.js` bootstrapper (`ETag` + `max-age=60, must-revalidate`).
2. Paste your chosen single-CSS-path snippet once into **GHL Agency → Settings → Company → White Label** (future **Deploy to live** updates propagate automatically without re-pasting):
   - **1-Paste Custom JS *(Recommended)***: Mounts only the active sub-account's hashed CSS (with hash-versioned `localStorage` 0ms repeat paint and `<link>` CSP fallback), swaps cleanly on sub-account switch, and unmounts on unthemed routes.
   - **2-Line Split *(Optional)***: `@import url("<origin>/scripts/<slug>.css");` in Custom CSS paired with a `data-css-mode="external"` JS loader in Custom JS (zero duplicate `<style>` injection).
   - **`<script>` Tag**: `<script src="<origin>/scripts/<slug>.js" fetchpriority="high" defer></script>` for custom head injection.

### Option B — Direct Custom CSS & Custom JS Paste

1. Switch to the **Custom CSS** tab and paste into **GHL Agency → Settings → Company → White Label → Custom CSS**.
2. Switch to the **Custom JS** tab and paste into **GHL Agency → Settings → Company → White Label → Custom JS**.

## Live Diagnostics in GHL

Append `?adios_debug=1` to any GHL URL or run in the browser DevTools console:

```js
window.__ADIOS_THEME_CONTROLLER__.diagnose()
```

This waits up to 10 s for `#sidebar-v2` nav links to hydrate, then logs the active route context, active theme key, `AppUtils` availability, computed sidebar colors, and a selector match table across all `GHL_SELECTORS` groups.

To import the selector match table into the builder, run `JSON.stringify(await window.__ADIOS_THEME_CONTROLLER__.diagnose())` in GHL DevTools and paste the returned JSON into the builder’s **Selector Health** panel.

## Deployment (Docker + Traefik)

Configured in [`Dockerfile`](Dockerfile) and [`docker-compose.yml`](docker-compose.yml):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Internal HTTP port for `server/index.mjs` |
| `DIST_DIR` | `/app/dist` | Built Vite SPA directory |
| `SCRIPTS_DIR` | `/data/scripts` | Persisted hosted `.js`, `.css`, and `.meta.json` files (bind-mounted `./scripts:/data/scripts`) |
| `PUBLIC_BASE_URL` | `https://themes.ad-ios.com` | Public origin embedded in generated loader URLs |
| `TRAEFIK_BASIC_AUTH_USERS` | *(from `.env`)* | Bcrypt credentials for Traefik Basic Auth (see [`.env.example`](.env.example)) |

Traefik routes `/scripts/*` publicly (priority 200, no Basic Auth) so GHL sub-accounts can load theme assets cross-origin, while the builder UI and `/api/scripts` remain behind Basic Auth. Health check: `GET /healthz`.

## Documentation

| Document | Purpose |
| --- | --- |
| [`docs/STATUS.md`](docs/STATUS.md) | Executive project & ground-truth status snapshot |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Compiler pipeline, runtime controller, hosting server, selector strategy, and preview gap |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Prioritized engineering backlog (Known Issues #1–#7) and verification gates |
| [`diagnostics/SUMMARY.md`](diagnostics/SUMMARY.md) | Live GHL selector audit table (CLEAN + THEMED across 6 routes) |
| [`AGENTS.md`](AGENTS.md) | Engineering rules, GHL constraints, and verification checklist |
