# P4 Implementation Plan — Content-Hashed Hosted Delivery, Per-Subaccount CSS Isolation & Deploy to Live

## Goal Description

Replace the current mutable hosted script pipeline (`/scripts/<slug>.js` embedding CSS + `/scripts/<slug>.css` sidecar + unversioned `localStorage` + per-minute `?v=` cache-busting) with **content-hashed immutable assets behind a stable entry point**, **per-subaccount CSS isolation** mirroring `IframePortal.tsx` 1:1, **one authoritative CSS delivery path per install mode**, and a **Deploy to live** workflow designed to sit behind Cloudflare Edge CDN.

```mermaid
flowchart LR
  GHL["GHL Custom JS<br/>(1-time paste)"] -->|"0ms repeat paint"| LS["localStorage<br/>adios_theme_cache_<slug>_<key><br/>{ hash, css, fontUrls }"]
  GHL -->|"ETag / max-age=60"| Entry["/scripts/<slug>.js<br/>(tiny ~1.5 KB bootstrapper)"]
  Entry -->|"immutable (1 yr, Cloudflare Edge)"| RT["/scripts/<slug>.runtime.<jsHash>.js<br/>(JS-only runtime, zero CSS)"]
  RT -->|"active sub-account only<br/>immutable (1 yr, Cloudflare Edge)"| CSS["/scripts/<slug>.<themeKey>.<cssHash>.css<br/>(single-theme CSS)"]
  RT -->|"on fetch() CSP failure"| Link["<link rel='stylesheet'><br/>fallback"]
```

Design spec: [2026-12-18-p4-hosted-delivery-design.md](../specs/2026-12-18-p4-hosted-delivery-design.md).

---

## User Review Required

> [!IMPORTANT]
> **API & UI Breaking Changes**
> - `POST /api/scripts` moves from `{ slug, code, css, meta }` to `{ slug, loaderJs, runtimeJs, runtimeHash, themeAssets, sidecarCss, meta }` (`ExportModal.tsx` is the sole caller).
> - `fast-head` (which previously caused double CSS loading) and the Hosted-tab single-file `Download <slug>.js` button are retired. Raw **Custom CSS** and **Custom JS** tabs retain their `.css`/`.js` download buttons.
> - Existing GHL installs already pointing to `/scripts/<slug>.js` remain **100% backwards-compatible** with zero re-pasting.

> [!NOTE]
> **CSP `connect-src` Safeguard**
> Live GHL's `connect-src` policy has not yet been captured. If cross-origin `fetch()` to `themes.ad-ios.com` is blocked by CSP or network error, the runtime automatically falls back to `<link id="adios-hosted-css-<slug>" rel="stylesheet" href="...">` (using `style-src`). Both `<style>` and `<link>` are managed by `keepHostedStyleLast()`, unthemed-route cleanup, and `destroy()`.

---

## Proposed Changes

### 1. Engine — Synchronous SHA-256 Hashing

#### [NEW] `src/engine/hash.ts`
- Zero-dependency, synchronous pure-TypeScript SHA-256 implementation (`sha256Hex(input: string): string` and `shortContentHash(input: string, len = 12): string`) over UTF-8 bytes (`TextEncoder`).
- Required because `ExportModal.tsx` calls `compileHostedScript()` synchronously inside `useMemo`, and `server/index.mjs` verifies the exact same 12-char lowercase hex hash using `node:crypto`.

#### [MODIFY] `src/engine/index.ts`
- Re-export `sha256Hex` and `shortContentHash` from `./hash`.

---

### 2. Engine — Runtime Per-Subaccount Stylesheet Manager

#### [MODIFY] `src/engine/compileJs.ts`
- Extend `CompileJsOptions` with optional `hostedCssManifest?: Record<string, { cssFilename: string; cssHash: string; fontUrls: string[] }>` (keyed by normalized `themeKey`).
- Extend `register(list, { replace?, sourceId?, cssMode?, baseDir? })` so each source bucket records `cssMode: 'managed' | 'external'` and `baseDir` (resolved at runtime from `document.currentScript` or passed by the bootstrapper without adding new globals).
- Update `keepHostedStyleLast()` to target `[id^="adios-hosted-css-"]` (both `<style>` and `<link>`).
- Add `syncHostedStyles(activeTheme, activeSource)` invoked from `applyAttributes()`:
  - **External mode (`cssMode === 'external'`):** Never mount/remove `<style>` or read/write `localStorage` CSS; still ensure Google Fonts `<link>`s are present for the active theme.
  - **Managed mode (`cssMode === 'managed'`):**
    1. Ensure preconnects + `<link data-adios-font="...">` tags for `activeTheme.hostedCss.fontUrls`.
    2. If existing `[id="adios-hosted-css-<slug>"]` already has `data-css-hash === cssHash`, keep it and call `keepHostedStyleLast()` (0ms no-op).
    3. Else check `localStorage.getItem('adios_theme_cache_' + slug + '_' + activeTheme.key)`: if parsed `{ hash, css }` matches `cssHash`, mount into `<style id="adios-hosted-css-<slug>" data-css-hash="...">` and call `keepHostedStyleLast()` (0ms).
    4. Else `fetch(baseDir + cssFilename)` with a monotonic request-ID race guard: on success, mount `<style>`, update `localStorage`, and call `keepHostedStyleLast()`. On `fetch()` rejection / non-OK response, mount `<link id="adios-hosted-css-<slug>" rel="stylesheet" href="..." data-css-hash="...">` and call `keepHostedStyleLast()`.
  - **Unthemed route or different active source:** Remove managed `[id="adios-hosted-css-<slug>"]` elements for inactive sources so zero CSS leaks onto unthemed views or other sub-accounts.
- Update `destroy()` to increment the fetch request-ID counter (cancelling in-flight mounts) and remove all managed `[id^="adios-hosted-css-"]` elements.

---

### 3. Engine — Hosted Split Compiler & Clean Loader Snippets

#### [MODIFY] `src/engine/compileHostedJs.ts`
- Add `HostedThemeAsset` interface: `{ key: string; name: string; css: string; cssFilename: string; cssHash: string; cssBytes: number; fontUrls: string[] }`.
- Update `HostedScriptResult` to return:
  - `loaderJs`, `loaderBytes` (the ~1.5 KB stable `/scripts/<slug>.js` bootstrapper)
  - `runtimeJs`, `runtimeFilename` (`<slug>.runtime.<jsHash>.js`), `runtimeHash`, `runtimeBytes` (pure JS, zero embedded CSS)
  - `themeAssets: HostedThemeAsset[]` (one per unique theme, compiled via `compileThemeCss()`, `@import` stripped, hashed as `<slug>.<themeKey>.<cssHash>.css`)
  - `sidecarCss`, `sidecarCssHash`, `cssFilename` (`<slug>.css`), `cssBytes` (for optional 2-Line Split `@import` mode)
  - `slug`, `filename` (`<slug>.js`), `targetSummary`, `locationId`
- Generate `loaderJs` (`/scripts/<slug>.js`) to:
  1. Read `cssMode` from `document.currentScript?.getAttribute('data-css-mode') === 'external' ? 'external' : 'managed'`.
  2. Derive `baseDir` from `document.currentScript?.src` (falling back to configured origin + `/scripts/`).
  3. Inject `<script id="adios-hosted-runtime-<slug>-<jsHash>" src="<baseDir><slug>.runtime.<jsHash>.js" data-adios-slug="<slug>" data-adios-css-mode="<cssMode>" data-adios-base-dir="<baseDir>" defer></script>` (deduped by ID).
- Update `buildLoaderSnippet()` styles to:
  - `'ghl-js'` *(Default / Recommended)*: 0ms repeat-visit paint from `adios_active_theme_<scopeKey>` → `adios_theme_cache_<slug>_<themeKey>` (setting `data-ag-theme` + `<style id="adios-hosted-css-<slug>" data-css-hash="...">` + fonts), preconnect, and `<script src="<origin>/scripts/<slug>.js" defer>` — **removing `?v=Math.floor(Date.now() / 60000)`**.
  - `'css-import'`: `@import url("<origin>/scripts/<slug>.css");` — **removing stale `?v=<timestamp>`**.
  - `'split-js'`: JS-only loader setting `s.setAttribute('data-css-mode', 'external')` before loading `/scripts/<slug>.js` (zero `localStorage` CSS reads/writes, zero `<style>` injection).
  - `'html-tag'`: `<script src="<origin>/scripts/<slug>.js" fetchpriority="high" defer></script>`.
  - Remove `'fast-head'`.

---

### 4. Hosting Server — Immutable Content-Hashed Storage & 1-Release Retention

#### [MODIFY] `server/index.mjs`
- Import `crypto` from `node:crypto` and export server handler helpers (or `createServer` factory) so Vitest can test HTTP routes directly against a temp `SCRIPTS_DIR`.
- Raise `MAX_BODY_BYTES` to `2 * 1024 * 1024` (2 MB) while keeping `MAX_CODE_BYTES = 750 * 1024` per file.
- Update public `/scripts/<file>` route matching:
  - Stable: `/^[a-z0-9][a-z0-9-]{0,63}\.(?:js|css)$/` → `Cache-Control: public, max-age=60, must-revalidate` + weak `ETag`.
  - Immutable runtime: `/^[a-z0-9][a-z0-9-]{0,63}\.runtime\.[a-f0-9]{12}\.js$/` → `Cache-Control: public, max-age=31536000, immutable` + `ETag`.
  - Immutable theme CSS: `/^[a-z0-9][a-z0-9-]{0,63}\.[a-z0-9][a-z0-9-]{0,63}\.[a-f0-9]{12}\.css$/` → `Cache-Control: public, max-age=31536000, immutable` + `ETag`.
- Update `POST /api/scripts`:
  - Validate `slug`, `loaderJs`, `runtimeJs`, `themeAssets[]` (each `key` matching `SLUG_RE`), and optional `sidecarCss`.
  - Compute SHA-256 12-char hex hashes with `crypto.createHash('sha256')`; reject with `400` if client-supplied `runtimeHash` or `cssHash` disagrees with bytes.
  - Write all new immutable `.runtime.<jsHash>.js` and `.<themeKey>.<cssHash>.css` files atomically (`tmp` + `rename`) **before** atomically replacing `<slug>.js` and `<slug>.css`.
  - Read prior `<slug>.meta.json` to preserve the previous release's hashed files in `previousFiles`; prune any hashed files on disk for `<slug>` not in `currentFiles ∪ previousFiles`.
  - Write updated `<slug>.meta.json` with `runtimeFile`, `runtimeHash`, `runtimeBytes`, `loaderBytes`, `themes[]`, `cssFilename`, `cssBytes`, `previousFiles`, `updatedAt`.
- Update `GET /api/scripts` to return only stable `<slug>.js` entries (excluding `.runtime.<hash>.js`) enriched with `runtimeUrl`, `runtimeHash`, `runtimeBytes`, `loaderBytes`, `themes[]`, and `cssUrl`.
- Update `DELETE /api/scripts/<slug>` to remove `<slug>.js`, `<slug>.css`, `<slug>.meta.json`, and all hashed `<slug>.runtime.*.js` and `<slug>.*.*.css` files belonging to `<slug>`.

---

### 5. Builder UI — "Deploy to live" Workflow

#### [MODIFY] `src/components/modals/ExportModal.tsx`
- Rename primary publish button to **Deploy to live** (with live status badge showing last deployed time, runtime hash, per-theme CSS count/sizes, and a note that GHL picks up updates automatically without re-pasting).
- Send `{ slug, loaderJs, runtimeJs, runtimeHash, themeAssets, sidecarCss, meta }` to `POST /api/scripts`.
- Update Hosted view tabs to:
  1. **1-Paste Custom JS (Recommended)** (`ghl-js`)
  2. **2-Line Split (`@import` + JS)** (shows both `css-import` for Custom CSS and `split-js` with `data-css-mode="external"` for Custom JS)
  3. **`<script>` Tag** (`html-tag`)
  4. **Inspect Bundle** (shows `loaderJs` + breakdown of `runtimeFilename` and per-theme `.css` files/hashes)
- Remove the Hosted-tab `Download <slug>.js` button and `fast-head` tab.
- Update the **Hosted Scripts on VPS** list to show runtime + per-theme CSS summary and quick-copy buttons for the 1-Paste loader and optional `@import`.

---

### 6. Tests & Documentation

#### [MODIFY] `src/engine/__tests__/compiler.test.ts`
- Add unit tests verifying `shortContentHash()` matches `node:crypto` SHA-256.
- Update hosted compiler tests to assert:
  - `runtimeJs` contains **zero** theme CSS rules.
  - `themeAssets` produces one hashed CSS file per theme matching `compileThemeCss()`.
  - `ghl-js` contains no `Date.now() / 60000`, uses hash-versioned `adios_theme_cache_<slug>_<themeKey>`, and `split-js` sets `data-css-mode="external"` with no `localStorage` CSS.

#### [NEW] `server/__tests__/server.test.ts`
- Start `server/index.mjs` handler against an isolated temp `SCRIPTS_DIR` and verify:
  - `POST /api/scripts` writes immutable hashed runtime + per-theme CSS + stable `<slug>.js` and rejects hash mismatches (`400`).
  - `GET /scripts/<slug>.runtime.<hash>.js` and `GET /scripts/<slug>.<themeKey>.<hash>.css` return `Cache-Control: public, max-age=31536000, immutable` and `304` on `If-None-Match`.
  - `GET /scripts/<slug>.js` returns `Cache-Control: public, max-age=60, must-revalidate`.
  - 1-release retention keeps previous hashed files across publish #2 and prunes release #1 on publish #3.
  - `DELETE /api/scripts/<slug>` removes all stable, meta, and hashed files for that slug.

#### [NEW] `tests/e2e/hosted-delivery.spec.ts`
- Playwright Chromium tests verifying in a real browser DOM against Classic GHL fixtures:
  - Per-subaccount CSS isolation: switching from Location A to Location B swaps `<style id="adios-hosted-css-...">` to Location B's CSS; navigating to an unthemed route unmounts it.
  - Hash-versioned `localStorage` hit (no network fetch when hash matches) and explicit invalidation/refetch when `cssHash` changes.
  - `fetch()` failure automatically falls back to `<link id="adios-hosted-css-..." rel="stylesheet">` and cleans it up on unthemed route / `destroy()`.
  - `data-css-mode="external"` never mounts `<style>` and never reads/writes `localStorage` CSS.

#### [MODIFY] Docs (`docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/STATUS.md`, `README.md`)
- Mark P4 Done, document the new asset layout, caching headers, Cloudflare proxy compatibility, single-CSS-path modes, and measured payload deltas against the `a71cb7d` / post-P3 baseline.

---

## Verification Plan

### Automated Tests
Run in PowerShell from `d:\VSCODE Projects\GHL-Customs`:
```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:e2e
npm.cmd run build
```

### Manual Verification
1. Run `npm.cmd run build` and start `server/index.mjs` locally (`node server/index.mjs`) with a local `SCRIPTS_DIR`.
2. Open the Export modal → Hosted tab → click **Deploy to live** on both a single theme and a multi-theme bundle; verify the response headers (`immutable` on hashed files, `max-age=60, must-revalidate` + `ETag` on `<slug>.js`) in browser DevTools Network tab.
3. On live GHL (`app.ad-ios.com`) once deployed behind Cloudflare CDN: paste the **1-Paste Custom JS** snippet once, reload, verify ~0ms repeat paint and zero duplicate `<style>` / 404 console errors, switch between a themed and unthemed sub-account to confirm CSS isolation, then click **Deploy to live** with a color change and confirm GHL updates without re-pasting.
