# P4 Design — Content-Hashed Hosted Delivery, Per-Subaccount CSS Isolation & Deploy to Live

**Date:** 2026-12-18  
**Milestone:** Roadmap P4 (Issue #4)  
**Scope:** `src/engine/compileHostedJs.ts`, `src/engine/compileJs.ts`, `server/index.mjs`, `src/components/modals/ExportModal.tsx`, unit/E2E tests, and documentation.

---

## 1. Intent & Why

Today's hosted script pipeline has three compounding problems in GoHighLevel (GHL):

1. **Broken caching & refetch churn:** `server/index.mjs` overwrites mutable `/scripts/<slug>.js` and `/scripts/<slug>.css` in place. The `ghl-js` loader appends `?v=Math.floor(Date.now() / 60000)`, forcing a fresh download every 60 seconds even when nothing changed, while `css-import` and `fast-head` bake in a publish timestamp (`?v=<timestamp>`) that goes stale on republish unless the user re-pastes into GHL.
2. **Triple CSS delivery & layout flicker:** `compileHostedScript()` embeds the full CSS inside `<slug>.js`, emits `<slug>.css` as a sidecar, and caches CSS unversioned in `localStorage`. Pairing `css-import` with `ghl-js` (or using `fast-head`) downloads and applies competing copies of the stylesheet.
3. **Cross-subaccount CSS exposure:** Multi-theme bundles ship every sub-account's CSS in a single stylesheet. Even with `html[data-ag-theme="<key>"]` scoping, every sub-account downloads other sub-accounts' overrides, and any unscoped custom CSS bleeds across sub-accounts.

The goal of P4 is to match the simplicity of a one-time GHL install + **"Deploy to live"** workflow (where republishing updates GHL without re-pasting), while delivering:
- **True per-subaccount CSS isolation** that mirrors `IframePortal.tsx` 1:1 (only the active sub-account's stylesheet is mounted in the DOM).
- **Faster loads** via immutable, content-hashed browser caching and hash-versioned `localStorage` instant paint.
- **Fewer console and layout issues** via a single authoritative CSS delivery path per install mode and zero-downtime asset retention across deploys.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Publish immutable, content-hashed assets behind a tiny stable `/scripts/<slug>.js` entry point:
  - JS-only runtime: `/scripts/<slug>.runtime.<jsHash>.js` (`Cache-Control: public, max-age=31536000, immutable`).
  - Per-theme CSS: `/scripts/<slug>.<themeKey>.<cssHash>.css` (`Cache-Control: public, max-age=31536000, immutable`).
- Keep `/scripts/<slug>.js` stable and lightweight (`Cache-Control: public, max-age=60, must-revalidate` + `ETag`) so existing GHL installs keep working with zero re-pasting.
- Enforce **one authoritative CSS delivery path per install mode**:
  - **Custom JS (Recommended — 1-paste):** Loads only the active sub-account's hashed CSS via the runtime + hash-versioned `localStorage` cache.
  - **2-Line Split (Optional — Custom CSS `@import` + JS-Only Runtime):** Serves `/scripts/<slug>.css` (`ETag`-revalidated, no stale `?v=`) and sets `data-css-mode="external"` on the JS loader so the runtime never injects `<style>` or reads/writes `localStorage` CSS.
- Mount only the active theme's CSS in Custom JS mode; swap on SPA sub-account change and unmount on unthemed routes or `destroy()`.
- Retain the previous release's hashed files across one publish cycle so already-open GHL tabs do not hit 404 console errors during a deploy; remove all files for `<slug>` on `DELETE /api/scripts/<slug>`.
- Upgrade `ExportModal.tsx` Hosted tab to a clear **"Deploy to live"** workflow showing deployed status, active hashes, and clean install modes.

### Non-Goals
- No Chrome extension (explicitly out of scope).
- No new GHL runtime UI features in this milestone (live menu counts, notification pop-ups, favourites, multi-language/RTL, device-size preview come after P4).
- No changes to `compileThemeCss()` or `compileBundleCss()` CSS output (P3's `compileBundleCss()` continues powering Direct Custom CSS paste and the optional `/scripts/<slug>.css` sidecar).

### Anti-Goals
- Never embed CSS inside `.runtime.<hash>.js`.
- Never allow an install mode to load both `@import` CSS and runtime-injected `<style>` CSS simultaneously.
- Never break existing GHL installs that already load `/scripts/<slug>.js`.
- Never remove `localStorage` caching before measuring GHL startup FOUC; version and invalidate it explicitly by content hash instead.
- Never add new global variables beyond `window.__ADIOS_THEME_CONTROLLER__` and the existing per-slug loader guard (`window.__adiosLoader_<slug>`).

---

## 3. Constraints

- **Framework-independent engine:** `src/engine/` must have zero React imports. Because `ExportModal.tsx` compiles hosted output synchronously inside `useMemo`, content hashing in `src/engine/` must be **synchronous** and zero-dependency (e.g., a small pure-TS SHA-256 helper producing 12-char lowercase hex digests matching Node's `crypto.createHash('sha256')`).
- **Zero-dependency server:** `server/index.mjs` uses only Node built-ins (`node:http`, `node:fs/promises`, `node:path`, `node:zlib`, `node:crypto`).
- **Traefik routing boundary:** Preserve public `/scripts/*` (CORS + CORP + gzip) and Basic-Auth `/api/scripts`.
- **GHL cascade behavior:** HighRise/NaiveUI micro-frontends append `<style>` tags to `<head>` dynamically after load; `compileJs.ts`'s `keepHostedStyleLast()` must continue keeping the active hosted `<style id="adios-hosted-css-<slug>">` last in `document.head`.
- **GHL White Label box syntax:** Agency Custom JS executes inside a `<script>` wrapper (so `ghl-js` is an IIFE); Agency Custom CSS accepts `@import url(...)` at the top.

---

## 4. Approaches Considered

### Approach A (Picked): Single Custom JS Entry + Immutable Hashed Runtime & Per-Theme CSS
- Stable `/scripts/<slug>.js` points to immutable `<slug>.runtime.<hash>.js` and per-theme `<slug>.<themeKey>.<hash>.css`.
- In Custom JS mode (default), only the active sub-account's CSS is fetched/mounted (swapped on sub-account navigation, unmounted on unthemed routes), backed by hash-versioned `localStorage` for ~0ms repeat paint.
- Optional 2-Line Split mode (`@import` + JS with `data-css-mode="external"`) remains available with zero CSS duplication.
- **Trade-off:** Brand-new uncached browsers wait ~100–300ms on first load before caching; server manages per-theme hashed files + 1-release retention.
- **Why picked:** Only approach that delivers true per-subaccount CSS isolation matching `IframePortal.tsx` 1:1 (including unscoped custom CSS), cuts a 5-theme sub-account's CSS payload from ~60.8 KB to ~14.6 KB, eliminates double-CSS flicker, and works with a single GHL Custom JS paste + "Deploy to live".

### Approach B: Single Custom JS Entry + One Shared Hashed Bundle CSS
- Same immutable split, but emits one P3 `:is()` CSS file (`<slug>.<hash>.css`) for the whole bundle.
- **Trade-off:** Simpler file layout and no extra fetch when hopping sub-accounts, *but* every sub-account downloads every other sub-account's CSS and unscoped custom CSS still bleeds across sub-accounts.

### Approach C: Render-Blocking `@import` + JS-Only Runtime (No `localStorage`)
- Agency pastes both `@import` (Custom CSS) and loader (Custom JS); runtime never manages CSS.
- **Trade-off:** Zero-JS first paint, *but* two GHL paste locations, agency-global CSS (weakest isolation), and `@import` cannot use immutable content-hashed URLs without re-pasting on every deploy.

---

## 5. Architecture & Behavior

### 5.1 Asset Layout & Caching Headers (`server/index.mjs`)

For a published slug `<slug>`, `SCRIPTS_DIR` stores:

| File | Cache-Control | Purpose |
| --- | --- | --- |
| `<slug>.js` | `public, max-age=60, must-revalidate` + weak `ETag` | Stable bootstrapper (small manifest + loader). Backwards-compatible entry URL. |
| `<slug>.css` | `public, max-age=60, must-revalidate` + weak `ETag` | Optional stable sidecar (compiled single-theme or P3 bundle CSS) for 2-Line Split `@import` and legacy URLs. |
| `<slug>.runtime.<jsHash>.js` | `public, max-age=31536000, immutable` + `ETag` | Pure JS runtime (`compileBundleJs()`), zero embedded CSS. |
| `<slug>.<themeKey>.<cssHash>.css` | `public, max-age=31536000, immutable` + `ETag` | Pure single-theme CSS (`compileThemeCss()`, `@import` fonts stripped), one per theme in the deploy. |
| `<slug>.meta.json` | Not served publicly | Publish metadata, active hashes, theme list, and `previousFiles` for retention. |

**Filename validation (`server/index.mjs`):**
- Slug and `themeKey` each match `^[a-z0-9][a-z0-9-]{0,63}$`; `<hash>` matches `^[a-f0-9]{12}$`.
- Public `/scripts/<file>` accepts:
  - Stable: `<slug>.js` or `<slug>.css`
  - Immutable runtime: `<slug>.runtime.<hash>.js`
  - Immutable theme CSS: `<slug>.<themeKey>.<hash>.css`
- Immutable URLs receive `public, max-age=31536000, immutable` regardless of query string.

**Atomic publish & 1-release retention:**
1. Validate payload sizes (raise `MAX_BODY_BYTES` to `2 * 1024 * 1024` for multi-theme bundles; keep `MAX_CODE_BYTES = 750 * 1024` per individual file).
2. Compute/verify 12-char SHA-256 hex hashes server-side (`node:crypto`) so filenames always match content bytes.
3. Write all new immutable `.runtime.<jsHash>.js` and `.<themeKey>.<cssHash>.css` files atomically (temp file + `rename`) **before** updating `<slug>.js` / `<slug>.css`.
4. Atomically replace `<slug>.js` (and `<slug>.css` if provided).
5. Read existing `<slug>.meta.json` (if any) to collect the prior release's active hashed files into `previousFiles`. Delete any hashed files on disk belonging to `<slug>` that are in neither `currentFiles` nor `previousFiles`.
6. Write updated `<slug>.meta.json`.
7. On `DELETE /api/scripts/<slug>`, delete `<slug>.js`, `<slug>.css`, `<slug>.meta.json`, and all hashed `<slug>.runtime.*.js` and `<slug>.*.*.css` files for that slug.

### 5.2 API Contract (`/api/scripts`)

- **`POST /api/scripts`** accepts:
  ```json
  {
    "slug": "ad-ios-bundle",
    "loaderJs": "/* stable bootstrapper */",
    "runtimeJs": "/* pure runtime JS */",
    "runtimeHash": "a1b2c3d4e5f6",
    "themeAssets": [
      { "key": "ad-ios-crisp", "css": "/* single-theme CSS */", "cssHash": "112233445566", "fontUrls": ["https://..."] }
    ],
    "sidecarCss": "/* optional P3 bundle or single-theme CSS */",
    "meta": { "themeName": "...", "mode": "bundle", "targetSummary": "...", "locationId": "..." }
  }
  ```
  - Server verifies `runtimeHash` and each `cssHash` against the received UTF-8 content (rejecting with `400` on mismatch, or computing if omitted) so the loader's embedded URLs and written filenames can never diverge.
  - Backwards-compatibility: if a legacy request sends `{ slug, code, css, meta }` without `loaderJs`/`runtimeJs`, either reject clearly with `400` or support legacy write — **decision:** `ExportModal.tsx` is the sole caller of `POST /api/scripts`, so switching directly to the new payload shape (with clear `400` validation errors) keeps `server/index.mjs` clean.
- **`GET /api/scripts`** returns each slug's `url`, `cssUrl`, `runtimeUrl`, `runtimeHash`, `runtimeBytes`, `loaderBytes`, `cssBytes`, `themes` (`[{ key, cssUrl, cssHash, cssBytes }]`), `updatedAt`, `themeName`, `mode`, `targetSummary`, `locationId`.

### 5.3 Bootstrapper & Runtime Lifecycle (`compileHostedJs.ts` + `compileJs.ts`)

**What `compileHostedScript()` produces:**
- `runtimeJs`: pure JS from `compileBundleJs(resolvedThemes, { compact, sourceId: slug, hostedCssManifest })` where each theme entry in `compileBundleJs()` optionally carries `{ cssUrl, cssHash, fontUrls }` (resolved against `origin`, or relative to the bootstrapper's own script origin at runtime so the bundle works on any host!).
  - **Origin resolution:** The stable `/scripts/<slug>.js` bootstrapper resolves `origin` from `document.currentScript.src` (falling back to the configured `publicBaseUrl`), so published files remain portable across domains/staging.
- `themeAssets`: one `{ key, css, cssHash, cssFilename, cssBytes, fontUrls }` per unique theme, compiled via `compileThemeCss()` with `@import` font rules stripped.
- `sidecarCss`: `compileThemeCss()` (single theme) or `compileBundleCss()` (bundle), stripped of `@import` font rules, for Mode 2 (`@import`).
- `loaderJs` (saved as `/scripts/<slug>.js`): tiny (~1.5 KB) IIFE that:
  1. Detects `cssMode`: `'external'` if `document.currentScript?.getAttribute('data-css-mode') === 'external'`, otherwise `'managed'`.
  2. Resolves `baseDir` from `document.currentScript.src` (falling back to `origin + '/scripts/'`).
  3. Passes the `{ slug, cssMode, baseDir }` context to the runtime (e.g., via `data-adios-source` / `data-css-mode` attributes on the injected `<script>` element or a lightweight queue on `window.__ADIOS_THEME_CONTROLLER__` / script dataset — avoiding extra globals).
  4. Injects `<script id="adios-hosted-runtime-<slug>-<jsHash>" src="<baseDir><slug>.runtime.<jsHash>.js" defer></script>` (skipping if already present).

**How `compileJs.ts` manages per-subaccount CSS:**
- Each source bucket registered via `register(list, { sourceId })` can carry `cssMode: 'managed' | 'external'` and per-theme `hostedCss: { cssUrl, cssHash, fontUrls }`.
- In `applyAttributes()` (and on `register()`):
  - **When `cssMode === 'external'`:** Do not create/update/remove `<style id="adios-hosted-css-<slug>">`, do not read/write `localStorage` CSS cache, and still inject Google Fonts `<link>`s if not already loaded.
  - **When `cssMode === 'managed'` and `activeTheme` has `hostedCss`:**
    1. Ensure Google Fonts preconnects + `<link data-adios-font="...">` tags for `activeTheme.hostedCss.fontUrls`.
    2. Check `<style id="adios-hosted-css-<slug>">`: if `styleEl.getAttribute('data-css-hash') === hostedCss.cssHash`, keep it and ensure `keepHostedStyleLast()` runs.
    3. Otherwise check `localStorage.getItem('adios_theme_cache_' + slug + '_' + activeTheme.key)`: if JSON `{ hash, css }` has `hash === hostedCss.cssHash`, write `css` to `styleEl`, set `data-css-hash`, and call `keepHostedStyleLast()` immediately (0ms).
    4. Otherwise `fetch(hostedCss.cssUrl)` (immutable HTTP-cached), guard against stale async responses (`if (destroyed || activeKey !== targetKey || currentReqId !== reqId) return`), mount `css` into `styleEl`, set `data-css-hash`, call `keepHostedStyleLast()`, and persist `{ hash, css, fontUrls }` to `localStorage.setItem('adios_theme_cache_' + slug + '_' + activeTheme.key, ...)`.
    5. **CSP / network fallback (engineering call):** If `fetch(hostedCss.cssUrl)` fails (e.g., if GHL's `Content-Security-Policy` `connect-src` blocks cross-origin fetches to the theme host), fall back automatically to mounting `<link id="adios-hosted-css-<slug>" rel="stylesheet" href="<cssUrl>" data-css-hash="<cssHash>">` (which uses `style-src`, already proven to work in GHL). `keepHostedStyleLast()`, unthemed-route cleanup, and `destroy()` must manage both `<style>` and `<link>` elements matching `[id^="adios-hosted-css-"]`.
  - **When `!activeTheme` (unthemed route/sub-account) or `activeTheme` belongs to a different source:**
    - Remove any managed `[id^="adios-hosted-css-<slug>"]` (`<style>` or `<link>`) whose source is not active, so zero CSS leaks onto unthemed views.
  - **On `destroy()`:**
    - Cancel in-flight CSS fetches (via request-id counter) and remove all managed `[id^="adios-hosted-css-*"]` (`<style>` or `<link>`) elements.

### 5.4 Install Snippets (`buildLoaderSnippet()`) & `ExportModal.tsx`

| Mode | Where Pasted in GHL | CSS Authority | Behavior |
| --- | --- | --- | --- |
| **`ghl-js` (Default / Recommended)** | Agency → White Label → **Custom JS** | Runtime-managed per-theme hashed CSS + hash-versioned `localStorage` | Reads `adios_active_theme_<scopeKey>` → `adios_theme_cache_<slug>_<themeKey>` for ~0ms repeat paint (sets `data-ag-theme` + `<style id="adios-hosted-css-<slug>" data-css-hash="...">` + fonts), adds `preconnect`, loads `<origin>/scripts/<slug>.js` (no `?v=` minute cache-buster). |
| **`split-css` + `split-js` (Optional 2-Line Split)** | **Custom CSS** (`@import`) + **Custom JS** (`data-css-mode="external"`) | `@import url("<origin>/scripts/<slug>.css");` (ETag-revalidated, no `?v=`) | JS snippet sets `s.setAttribute('data-css-mode', 'external')` and loads `/scripts/<slug>.js` with zero `localStorage` CSS reads/writes and zero `<style>` injection. |
| **`html-tag`** | Custom `<head>` / Tracking Code | Same as `ghl-js` | `<script src="<origin>/scripts/<slug>.js" fetchpriority="high" defer></script>`. |

- **Retired:**
  - `fast-head` (which previously loaded both `<link rel="stylesheet">` and CSS-bearing `.js`).
  - The Hosted-tab single-file `Download <slug>.js` button (since `<slug>.js` is now a ~1.5 KB bootstrapper referencing hashed files, and the VPS is proxied behind Cloudflare CDN via **Deploy to live**). The raw **Custom CSS** and **Custom JS** tabs retain their `.css`/`.js` download buttons for manual paste.
- **Cloudflare CDN Proxy Compatibility:** Immutable hashed assets (`max-age=31536000, immutable`) are automatically edge-cached by Cloudflare without manual purges, while stable entry pointers (`/scripts/<slug>.js` and `/scripts/<slug>.css`) use `public, max-age=60, must-revalidate` + `ETag` so Cloudflare revalidates updates automatically within 60 seconds.
- **`ExportModal.tsx` Hosted tab:**
  - Primary button labeled **"Deploy to live"** (shows last deployed time, runtime hash, per-theme CSS count & sizes, and confirms existing GHL installs update automatically without re-pasting).
  - Clean tab strip: **1-Paste Custom JS (Recommended)**, **2-Line Split (`@import` + JS)**, **`<script>` Tag**, **Inspect Source**.
  - Hosted Scripts list on VPS displays runtime + per-theme CSS sizes and quick-copy buttons for the 1-Paste loader and optional `@import`.

---

## 6. What's Left to the Builder

- Pure-TS synchronous SHA-256 helper implementation (e.g., `src/engine/hash.ts` with unit test verifying output matches `node:crypto` SHA-256).
- Exact bootstrapper-to-runtime handoff mechanism (e.g., `dataset` attributes on the injected runtime `<script>` tag or a `register` option) as long as it introduces no new global variables and supports multiple concurrent slugs.
- Unit tests (`src/engine/__tests__/`, server tests for `server/index.mjs` publish/retention/headers/delete) and Playwright E2E coverage verifying:
  - Per-subaccount CSS swap on route change and unmount on unthemed routes.
  - Hash-versioned `localStorage` hit vs. invalidation on hash change.
  - `data-css-mode="external"` never injects `<style>` or touches `localStorage` CSS.
- Updating `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/STATUS.md`, and `README.md` with the new P4 behavior and measured payload deltas.
