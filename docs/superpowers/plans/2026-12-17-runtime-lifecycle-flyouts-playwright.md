# Runtime Patch Manager, Flyout Fix, Preview Runtime + Playwright Harness, and Controller Lifecycle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add reversible DOM patching (`PatchManager`), fix hover flyouts (`FlyoutManager`), implement narrowed observer + `destroy()` + source-scoped `register()` lifecycle in `compileJs.ts`, execute the exact compiled runtime inside `IframePortal`, verify real computed styles and runtime behaviors with Playwright (`npm run test:e2e`), and refresh project documentation.

**Architecture:** Keep the entire GHL runtime self-contained inside `src/engine/compileJs.ts` with zero build-time bundling or preview-mode forks. Wire `IframePortal.tsx` to execute the production runtime via a minimal `AppUtils` shim on `iframe.contentWindow` and push live theme updates via `register(payload, { replace: true })`. Verify both computed styles across all 5 Classic GHL fixtures and live runtime DOM behaviors in Chromium via `@playwright/test`.

**Tech Stack:** TypeScript 5, React 19, Vite 6, Vitest 3, Playwright (`@playwright/test` + Chromium).

**Spec:** [`docs/superpowers/specs/2026-12-17-runtime-lifecycle-flyouts-playwright-design.md`](../specs/2026-12-17-runtime-lifecycle-flyouts-playwright-design.md)

## Global Constraints

- All GHL selectors live exclusively in `src/engine/ghlSelectors.ts`. Never add selector strings outside it.
- `src/engine/` must have zero React imports.
- Every injected DOM node must carry `data-custom-injected="true"` and be removed on cleanup/teardown.
- Runtime must never throw into GHL's page (`try/catch` boundaries; console logging only under `?adios_debug=1` or `diagnose()`).
- No new globals on `window` beyond `window.__ADIOS_THEME_CONTROLLER__`.
- Zero preview-mode forks in `src/engine/compileJs.ts` or `src/engine/ghlSelectors.ts`.
- Verification gate before completion: `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e` must all pass, and compact production payload metrics must be reported against the `a71cb7d` baseline.

## Review Focus

1. **Pre-existing GHL inline `order` values:** Classic GHL sidebar links already carry inline `style="order: 2;"`; restoring a patched link must restore `'2'`, never clear it to `''`. (Pinned in Task 1 & Task 5)
2. **Detached DOM nodes after Vue SPA route swap:** When GHL (or `IframePortal`) replaces `#sidebar-v2` / `.hl_header`, `PatchManager.restoreAll()` must not throw on detached nodes, `FlyoutManager` must prune stale `boundNavs` and rebind new nav lists, and the narrowed `MutationObserver` must detect `!el.isConnected` and rebind to the new `#sidebar-v2` / `.hl_header`. (Pinned in Tasks 1, 2, 3 & 5)
3. **Flyout stale closure after theme switch / disable-re-enable:** Removing `#adios-hover-flyout` on theme switch or disabling `hoverFlyouts` must tear down listeners so re-enabling attaches to the live popup and never mutates a detached element. (Pinned in Tasks 2 & 5)
4. **Multi-script coexistence vs same-script re-registration:** Two hosted scripts with distinct `sourceId`s (`'agency-main'` and `'vip-client'`) must coexist in `window.__ADIOS_THEME_CONTROLLER__`, while re-registering `'agency-main'` replaces only `'agency-main'`'s themes and `register(list, { replace: true })` replaces all themes. (Pinned in Tasks 3 & 5)
5. **Self-triggered `MutationObserver` feedback loops:** `patchDom()` writing `style`/`textContent` or mounting `#adios-privacy-eye` inside `.hl_header` must not re-schedule `patchDom()` infinitely; `isPatching` guard + `isInsideInjectedNode()` must suppress self-mutations. (Pinned in Task 3)

---

### Task 1: Patch Manager with Restore (P0)

**Files:**
- Modify: `src/engine/compileJs.ts`
- Test: `src/engine/__tests__/compiler.test.ts`

**Interfaces:**
- Produces in `src/engine/compileJs.ts` (re-exported via `src/engine/index.ts`):
  - `export interface RuntimeThemePayload` (typed return of `buildRuntimePayload`)
  - `export function buildRuntimeThemePayload(themes: ThemeConfig[]): RuntimeThemePayload[]`
- Produces inside `createController()` in `src/engine/compileJs.ts`:
  - `patchManager`: `{ setStyle(el, prop, value, priority?), restoreStyle(el, prop), setText(el, nextText), restoreText(el), restoreAll() }`

- [ ] **Step 1: Write failing Vitest unit tests for `PatchManager` restore semantics**

Add a `describe('PatchManager restore semantics', ...)` block in `src/engine/__tests__/compiler.test.ts` that compiles a theme with `compileTheme(cfg, { compact: false })`, executes it against a minimal mock DOM (where `#sb_conversations` starts with inline `style.order = '2'`, `style.display = ''`, and `.nav-title` `textContent = 'Conversations'`), and asserts:
1. Hiding, reordering (`order: 0`), and renaming (`label: 'Inbox'`) updates `#sb_conversations` inline styles and `.nav-title` text.
2. Re-registering with `visible: true` and `label: 'Conversations'` (back to `defaultLabel`) restores `style.display` to `''` and `.nav-title` to `'Conversations'`.
3. Switching to `navMode: 'topbar'` restores `navEl.style.display` / `navEl.style.flexDirection` and unmatched sibling `order` values.
4. Navigating to an unthemed route (where `!theme`) restores `#sb_conversations` `style.order` back to its original `'2'` (not `''`), and restores `textContent` to `'Conversations'`.
5. Calling `restoreAll()` when a previously patched element has `isConnected: false` does not throw.
6. `buildRuntimeThemePayload([cfg])` is exported from `src/engine/index.ts` and returns an array with `key`, `targeting`, `layout`, `menuItems`.

- [ ] **Step 2: Run Vitest to verify the new tests fail**

Run: `npx vitest run src/engine/__tests__/compiler.test.ts -t "PatchManager"`
Expected: FAIL (`buildRuntimeThemePayload` not exported / original `order: '2'` and `textContent` not restored).

- [ ] **Step 3: Export `buildRuntimeThemePayload` and implement `createPatchManager()` in `src/engine/compileJs.ts`**

1. Rename/export `buildRuntimePayload` as `export function buildRuntimeThemePayload(themes: ThemeConfig[])` (keeping internal call in `compileBundleJs`).
2. Add `createPatchManager()` inside the runtime IIFE in `src/engine/compileJs.ts`:
   - Maintain a list of style records (`{ el, props: { [prop]: { value, priority } } }`) and text records (`{ el, originalText }`) keyed via linear lookup or `WeakMap` + element array so `restoreAll()` can iterate and prune disconnected nodes (`el.isConnected === false`).
   - `setStyle(el, prop, value, priority)`: record `el.style.getPropertyValue(prop)` and `el.style.getPropertyPriority(prop)` once per `(el, prop)` before first write; only call `el.style.setProperty(prop, value, priority || '')` if current value/priority differs.
   - `restoreStyle(el, prop)`: if recorded, restore via `setProperty(prop, orig.value, orig.priority)` when `orig.value !== ''`, otherwise `el.style.removeProperty(prop)`; delete prop from record.
   - `setText(el, nextText)`: record `el.textContent` once per `el` before first write; only assign if `el.textContent !== nextText`.
   - `restoreText(el)`: if recorded, restore `el.textContent = orig.originalText` and delete record.
   - `restoreAll()`: iterate all tracked style/text records safely inside `try/catch`, restore every property/text on connected elements, and clear all records.
3. Refactor `applyMenuPatches(theme, patchManager)`:
   - Track active style keys `(el, prop)` and active text elements patched during the current pass.
   - Use `patchManager.setStyle` for `navEl` (`display: 'flex'`, `flex-direction: 'column'` in sidebar mode), `match` (`display: 'none'` when `!item.visible`, `order: String(item.order)`), and unmatched siblings (`order: '-1'` for `sb_ask-ai`, `String(100 + c)` otherwise in sidebar mode).
   - Use `patchManager.setText(labelEl, item.label)` when `item.label && item.label !== item.defaultLabel`; otherwise call `patchManager.restoreText(labelEl)`.
   - When `item.visible` is `true`, call `patchManager.restoreStyle(match, 'display')`.
   - When `theme.layout.navMode === 'topbar'`, restore `navEl` `display`/`flex-direction` and unmatched sibling `order` patches from any prior sidebar pass.
   - Call `patchManager.restoreAll()` inside `cleanupInjected()` / when `!theme` or `activeKey !== theme.key`.

- [ ] **Step 4: Run tests and typecheck to verify Task 1 passes**

Run: `npm run typecheck; npx vitest run src/engine/__tests__/compiler.test.ts`
Expected: PASS (0 TS errors, all compiler tests green including new PatchManager tests).

- [ ] **Step 5: Commit Task 1**

```powershell
git add src/engine/compileJs.ts src/engine/__tests__/compiler.test.ts
git commit -m "feat(runtime): add PatchManager with full DOM style and text restore"
```

---

### Task 2: Flyout Manager Fix

**Files:**
- Modify: `src/engine/compileJs.ts`
- Test: `src/engine/__tests__/compiler.test.ts`

**Interfaces:**
- Produces inside `createController()` in `src/engine/compileJs.ts`:
  - `flyoutManager`: `{ sync(theme, ctx), hide(), teardown() }`
  - Reverse lookup helper `resolveFlyoutKey(link)` checking `MENU_ID_MAP` (`link.id`) first, then `href` fallback against `FLYOUTS`.

- [ ] **Step 1: Write failing Vitest unit tests for `FlyoutManager`**

Add a `describe('FlyoutManager lifecycle and matching', ...)` block in `src/engine/__tests__/compiler.test.ts` that runs compiled JS in a mock DOM with `<a id="sb_conversations" href="">` and `<a id="sb_email-marketing" href="">` and asserts:
1. Hovering `#sb_conversations` (even with `href=""`) opens `#adios-hover-flyout` with `Unread Inbox` sub-route targeting `/v2/location/LOC_1/conversations/conversations`.
2. Hovering `#sb_email-marketing` (mapped via `MENU_ID_MAP.marketing`) opens `#adios-hover-flyout` with `Social Planner`.
3. `mouseleave` on `navList` hides `#adios-hover-flyout` after `160ms`; `mouseenter` on `#adios-hover-flyout` within `160ms` cancels the hide timer and keeps it open.
4. Pressing `Escape` on `document` hides `#adios-hover-flyout` immediately.
5. Disabling `hoverFlyouts` removes `#adios-hover-flyout` from DOM, removes `data-ag-flyout-bound`, and removes listeners so subsequent `mouseover` does not reopen a flyout.
6. Re-enabling `hoverFlyouts` after a disable/theme-switch rebinds cleanly and hovering `#sb_conversations` opens the new live `#adios-hover-flyout` (no stale closure).
7. In `topbar` mode, flyout positions below (`top = rect.bottom + 6`, `left = rect.left`) instead of to the right, and clamps within viewport bounds (`innerWidth`, `innerHeight`).

- [ ] **Step 2: Run Vitest to verify the new Flyout tests fail**

Run: `npx vitest run src/engine/__tests__/compiler.test.ts -t "FlyoutManager"`
Expected: FAIL (matching by `href=""` fails, disable does not remove flyout/listeners, no `Escape`/mouseleave handling).

- [ ] **Step 3: Implement `createFlyoutManager()` in `src/engine/compileJs.ts`**

Replace `attachFlyouts(theme, ctx)` with `createFlyoutManager()`:
1. Build a reverse map `ID_TO_MENU_KEY` from `MENU_ID_MAP` once (`sb_email-marketing -> marketing`, etc.).
2. `resolveFlyoutKey(link)`: check `link.id` in `ID_TO_MENU_KEY` (only if `FLYOUTS[key]` exists); fallback to matching `link.getAttribute('href')` against `Object.keys(FLYOUTS)`.
3. Manage state: `pop` (live element or `null`), `hideTimer` (`null`), `boundNavs` (`Array<{ el, onOver, onLeave }>`), `docKeyHandler`, `docClickHandler`, `currentNavMode` (`'sidebar' | 'topbar'`).
4. `cancelHide()` / `scheduleHide()` (`setTimeout(hide, 160)`).
5. `positionPopup(link, pop, navMode)`:
   - Sidebar: `left = rect.right + 6`, `top = rect.top`.
   - Topbar: `left = rect.left`, `top = rect.bottom + 6`.
   - After `pop.style.display = 'block'`, read `pop.getBoundingClientRect()` and clamp `left` to `[8, Math.max(8, window.innerWidth - popRect.width - 8)]` and `top` to `[8, Math.max(8, window.innerHeight - popRect.height - 8)]`.
6. `sync(theme, ctx)`:
   - If `!theme || !theme.layout.hoverFlyouts || ctx.scope !== 'location'`: call `teardown()` and return.
   - Prune any entry in `boundNavs` where `!entry.el.isConnected` (detaching listeners first).
   - Ensure `#adios-hover-flyout` exists and is connected to `document.body`; bind `click`, `mouseenter` (`cancelHide`), `mouseleave` (`scheduleHide`).
   - Bind `keydown` (`Escape` -> `hide()`) and `click` (outside `pop` -> `hide()`) on `document` once while active.
   - For each `navList` in `queryAllUnique('sidebarNavList')` not already in `boundNavs`, attach `mouseover` (resolves flyout key; hides if hovered non-flyout link; cancels hide and shows/positions `pop` if flyout link) and `mouseleave` (`scheduleHide`), mark `data-ag-flyout-bound="1"`, and push to `boundNavs`.
7. `teardown()`:
   - `cancelHide()`.
   - Remove all listeners in `boundNavs`, remove `data-ag-flyout-bound`, clear `boundNavs`.
   - Remove `document` `keydown` and `click` listeners.
   - Remove `pop` (and `document.getElementById('adios-hover-flyout')` if present) and set `pop = null`.
8. Call `flyoutManager.teardown()` inside `cleanupInjected()` and when `!theme` or theme switches.

- [ ] **Step 4: Run tests and typecheck to verify Task 2 passes**

Run: `npm run typecheck; npx vitest run src/engine/__tests__/compiler.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```powershell
git add src/engine/compileJs.ts src/engine/__tests__/compiler.test.ts
git commit -m "fix(runtime): replace flyout binder with lifecycle-managed FlyoutManager"
```

---

### Task 3: Controller Lifecycle (Narrow Observer, Split `evaluate()`, `destroy()`, Option A `register()`)

**Files:**
- Modify: `src/engine/compileJs.ts`
- Modify: `src/engine/compileHostedJs.ts`
- Test: `src/engine/__tests__/compiler.test.ts`

**Interfaces:**
- Modifies `CompileJsOptions` in `src/engine/compileJs.ts`:
  - `export interface CompileJsOptions { compact?: boolean; sourceId?: string; }`
- Modifies `window.__ADIOS_THEME_CONTROLLER__` public API:
  - `register(list: RuntimeThemePayload[], options?: { replace?: boolean; sourceId?: string }): void`
  - `evaluate(): void`
  - `diagnose(): Promise<DiagnoseRow[]>`
  - `destroy(): void`

- [ ] **Step 1: Write failing Vitest unit tests for Controller Lifecycle**

Add a `describe('Controller lifecycle: narrow observer, destroy, and source-scoped register', ...)` block in `src/engine/__tests__/compiler.test.ts` asserting:
1. **Option A `register()` semantics:**
   - `register([t1], { sourceId: 'a' })` + `register([t2], { sourceId: 'b' })` keeps both themes active for their respective locations.
   - Re-calling `register([t1Updated], { sourceId: 'a' })` replaces only `'a'` while preserving `'b'`.
   - Calling `register([t3], { replace: true })` wipes both `'a'` and `'b'`, leaving only `[t3]`.
   - `compileHostedScript([cfg], { slug: 'agency-main' })` emits `sourceId` `"agency-main"` in its `register(...)` call.
2. **Narrow `MutationObserver` + fallback + `isPatching` guard:**
   - When `#sidebar-v2` and `.hl_header` are present at init, the observer attaches to those two nodes (not `#app`).
   - When neither is present at init, the fallback observer attaches to `#app` (or `document.body`), and once `#sidebar-v2` and `.hl_header` appear and a mutation fires, the fallback disconnects and the narrow observer attaches to `#sidebar-v2` and `.hl_header`.
   - Mutations occurring while `isPatching` is true (or inside `data-custom-injected="true"`) do not re-trigger `schedulePatch()`.
3. **`destroy()` teardown:**
   - Disconnects all observers.
   - Restores `history.pushState` and `history.replaceState` to their pre-controller functions.
   - Removes `window` (`popstate`, `routeLoaded`, `routeChangeEvent`) and `document` (`routeChangeEvent`) listeners.
   - Calls `flyoutManager.teardown()`, removes injected nodes, restores patched styles/text via `patchManager.restoreAll()`.
   - Removes `data-ag-theme`, `data-ag-scope`, `data-ag-topbar`, `data-ag-privacy`, `data-ghl-location-id` from `document.documentElement`.
   - Deletes `window.__ADIOS_THEME_CONTROLLER__`.

- [ ] **Step 2: Run Vitest to verify the new lifecycle tests fail**

Run: `npx vitest run src/engine/__tests__/compiler.test.ts -t "Controller lifecycle"`
Expected: FAIL (`destroy` is undefined, `register` ignores options, observer observes `#app` even when `#sidebar-v2` and `.hl_header` exist).

- [ ] **Step 3: Implement narrowed observer, split `applyAttributes()`/`patchDom()`, `destroy()`, and Option A `register()`**

1. In `src/engine/compileJs.ts`:
   - Add `sourceId?: string` to `CompileJsOptions`. At the bottom of the IIFE, emit `register(INCOMING_THEMES, { sourceId: ... })` when `options?.sourceId` is non-empty, else `register(INCOMING_THEMES)`.
   - Replace `var themes = []` with `var sources = []` (`Array<{ sourceId: string; themes: any[] }>`) and helper `getAllThemes()`.
   - Implement `register(list, opts)`:
     - `if (destroyed) return;`
     - `opts && opts.replace === true` → replace entire `sources` with `[{ sourceId: opts.sourceId || '__default__', themes: list.slice() }]`.
     - `opts && opts.sourceId` → replace matching `sourceId` bucket or push new bucket.
     - No options → merge-by-key into `'__default__'` bucket (backwards-compatible).
     - Call `evaluate()`.
   - Split `evaluate()` into `applyAttributes()` (synchronous: context detection, `data-ghl-location-id`, `pickActiveTheme`, `data-ag-theme`/`data-ag-scope`/`data-ag-topbar`, `!theme` / theme-switch cleanup+restore, `syncObservers()`) and `patchDom()` (wrapped in `isPatching = true; try { ... } finally { isPatching = false; }`: `keepHostedStyleLast`, `mountPrivacyEye`, `mountWelcomeBanner`, `applyMenuPatches`, `flyoutManager.sync`).
   - `evaluate()` runs `applyAttributes()` then `patchDom()` immediately (synchronous on initial boot & `register()`).
   - `onRouteEvent()` runs `applyAttributes()` immediately and calls `schedulePatch()` (120ms debounce + `requestIdleCallback` with `{ timeout: 200 }` when available).
   - Implement narrowed `MutationObserver`:
     - `narrowObserver` observes `#sidebar-v2` (`queryFirst('sidebar')`) and `.hl_header` (`queryFirst('topHeader')`) with `{ childList: true, subtree: true }`. Track `observedSidebar` and `observedHeader`; rebind whenever either changes or `!el.isConnected`.
     - `fallbackObserver` observes `document.getElementById('app') || document.body` ONLY when `!observedSidebar || !observedHeader`; on mutation it calls `syncObservers()`, and if either target newly appeared, calls `schedulePatch()`. Disconnects itself as soon as both targets are observed.
     - Both observer callbacks bail immediately if `destroyed || isPatching`.
   - Implement `destroy()` clearing timers (`clearTimeout` / `cancelIdleCallback`), disconnecting both observers, restoring `history.pushState`/`replaceState` if still matching our wrapper functions, removing all `window`/`document` event listeners, tearing down `flyoutManager`, `cleanupInjected()`, `patchManager.restoreAll()`, clearing `data-ag-*` and `data-ghl-location-id`, and deleting `window.__ADIOS_THEME_CONTROLLER__` if equal to `controller`.
2. In `src/engine/compileHostedJs.ts`:
   - Pass `sourceId: slug` to `compileBundleJs(resolvedThemes, { compact, sourceId: slug })`.

- [ ] **Step 4: Run tests and typecheck to verify Task 3 passes**

Run: `npm run typecheck; npm test`
Expected: PASS (all Vitest suites green).

- [ ] **Step 5: Commit Task 3**

```powershell
git add src/engine/compileJs.ts src/engine/compileHostedJs.ts src/engine/__tests__/compiler.test.ts
git commit -m "feat(runtime): narrow observer, add destroy() teardown, and source-scoped register()"
```

---

### Task 4: Execute Compiled Runtime Inside `IframePortal` Preview

**Files:**
- Modify: `src/components/preview/IframePortal.tsx`
- Modify: `src/components/preview/PreviewWorkspace.tsx` (only if `onPrivacyChange` callback is needed to keep toolbar Privacy button synced when user clicks `#adios-privacy-eye` inside the iframe)

**Interfaces:**
- Consumes from `src/engine`:
  - `compileThemeJs(config)`
  - `buildRuntimeThemePayload(themes)`
  - `extractLocationId(raw)`
- Consumes inside `iframe.contentWindow`:
  - `window.AppUtils` shim (`RouteHelper.getCurrentRoute`, `RouteHelper.navigate`, `Utilities.getCurrentLocation`, `Utilities.getCurrentUser`, `Storage.getData`, `Storage.setData`)
  - `window.__ADIOS_THEME_CONTROLLER__.register(payload, { replace: true })`
  - `window.__ADIOS_THEME_CONTROLLER__.destroy()`

- [ ] **Step 1: Wire the `AppUtils` shim and compiled runtime execution into `IframePortal.tsx`**

In `src/components/preview/IframePortal.tsx`:
1. Add optional prop `onPrivacyChange?: (active: boolean) => void` (and wire `setPrivacyActive` or toggle sync from `PreviewWorkspace.tsx` if needed — check `themeStore.ts` first to see what setter exists).
2. Create a helper `buildPreviewRuntimeConfig(config: ThemeConfig): ThemeConfig` local to `IframePortal.tsx` that returns a shallow copy with `targeting.restrictToDomain = false` and, when `targeting.mode === 'single'`, `targeting.locationId = extractLocationId(config.targeting.locationId) || 'LOC_PREVIEW'`.
3. In the one-time iframe init `useEffect`:
   - Attach `win.AppUtils` shim backed by refs (`routeRef`, `locationIdRef`, `privacyRef`, `onNavigateRef`) so:
     - `RouteHelper.getCurrentRoute()` returns `{ path: '/v2/location/' + locationIdRef.current + activePath, fullPath: ... }`.
     - `RouteHelper.navigate({ path })` maps `/conversations`, `/contacts`, `/opportunities`, `/calendars`, `/dashboard` back to `PreviewRoute` and calls `onNavigateRef.current?.(mapped)`.
     - `Utilities.getCurrentLocation()` resolves `{ id: locationIdRef.current }`.
     - `Utilities.getCurrentUser()` resolves `{ firstName: 'Alex', name: 'Alex Morgan' }`.
     - `Storage.getData('adios_privacy_blur')` resolves `privacyRef.current ? 'on' : 'off'`; `Storage.setData('adios_privacy_blur', val)` updates `privacyRef.current` and notifies `onPrivacyChangeRef.current?.(val === 'on')`.
   - In the unmount cleanup of the init `useEffect`, call `win.__ADIOS_THEME_CONTROLLER__?.destroy()`.
4. On fixture mount (`[docReady, previewRoute]`):
   - Update `routeRef.current = previewRoute`.
   - Mount `FIXTURE_HTML[previewRoute]` into `#adios-fixture-mount` and call `injectPlaceholderImages(mountEl, configRef.current.brand.logoUrl)`.
   - If `win.__ADIOS_THEME_CONTROLLER__` is not yet initialized, inject `<script id="adios-compiled-runtime">` with `compileThemeJs(buildPreviewRuntimeConfig(configRef.current))`.
   - Otherwise, dispatch `new win.Event('routeChangeEvent')` on `win` and call `win.__ADIOS_THEME_CONTROLLER__.evaluate()` so the production runtime immediately mounts/cleans up route-specific widgets (Welcome Banner, Menu Patches, Privacy Eye, Flyouts) on the newly mounted fixture.
5. On `config` change (`[docReady, config]`):
   - Update `locationIdRef.current`.
   - Call `win.__ADIOS_THEME_CONTROLLER__?.register(buildRuntimeThemePayload([buildPreviewRuntimeConfig(config)]), { replace: true })` so live builder edits (menu hide/rename/reorder, welcome banner layout/subtitle, hoverFlyouts toggle, navMode toggle, privacyEyeEnabled toggle) reflect immediately with zero iframe reload.
6. Keep CSS `<style id="adios-compiled-theme">` and `data-ag-inspector` / `data-ag-privacy` synced cleanly (letting the runtime own `data-ag-theme`, `data-ag-scope`, `data-ag-topbar`, `data-ghl-location-id`, while `IframePortal` keeps `data-ag-inspector` and syncs `privacyActive` prop into `data-ag-privacy` + `#adios-privacy-eye` label).

- [ ] **Step 2: Verify build, typecheck, and Vitest**

Run: `npm run typecheck; npm test; npm run build`
Expected: PASS (0 TS errors, all unit tests green, clean Vite production build).

- [ ] **Step 3: Commit Task 4**

```powershell
git add src/components/preview/IframePortal.tsx src/components/preview/PreviewWorkspace.tsx
git commit -m "feat(preview): execute compiled production runtime inside IframePortal via AppUtils shim"
```

---

### Task 5: Playwright Test Harness & E2E / Computed-Style Suites

**Files:**
- Modify: `package.json`
- Create: `playwright.config.ts`
- Create: `tests/e2e/computed-styles.spec.ts`
- Create: `tests/e2e/runtime-behaviors.spec.ts`

**Interfaces:**
- Adds npm script: `"test:e2e": "playwright test"`
- Runs Chromium against `http://127.0.0.1:4173` (started by Playwright `webServer`: `npm run dev -- --port 4173 --strictPort`).

- [ ] **Step 1: Install `@playwright/test` and Chromium browser binary**

Run:
```powershell
npm install -D @playwright/test
npx playwright install chromium
```
Expected: `@playwright/test` added to `devDependencies` in `package.json`, Chromium installed cleanly.

- [ ] **Step 2: Add `playwright.config.ts` and `"test:e2e"` script in `package.json`**

Configure `playwright.config.ts`:
- `testDir: './tests/e2e'`
- `timeout: 30_000`
- `retries: process.env.CI ? 1 : 0`
- `use: { baseURL: 'http://127.0.0.1:4173', trace: 'on-first-retry' }`
- `projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]`
- `webServer: { command: 'npm run dev -- --port 4173 --strictPort', url: 'http://127.0.0.1:4173', reuseExistingServer: !process.env.CI, timeout: 60_000 }`

Add `"test:e2e": "playwright test"` to `package.json` `scripts`.

- [ ] **Step 3: Write `tests/e2e/computed-styles.spec.ts`**

Test assertions against the live preview iframe (`iframe[title="AD-IOS Live GoHighLevel Preview"]`) across all 5 Classic fixtures (`Dashboard`, `Conversations`, `Contacts`, `Opportunities`, `Calendars`):
1. `html` inside iframe has `data-ag-theme` set by the runtime controller, `data-ag-scope="location"`, `data-ghl-location-id` set.
2. `#sidebar-v2` computed `backgroundColor` matches the resolved `--ag-sidebar-bg` RGB value (not GHL's baseline default `#1e293b` when a light sidebar or custom sidebar is applied, and matches default theme token).
3. `#sidebar-v2 .nav-title` computed `color` matches resolved `--ag-sidebar-text` (beating GHL's `.text-white` utility).
4. `#sidebar-v2 a.active` has styled background/color distinct from inactive links.
5. `.pmd-app__side-dock-main-surface` computed `backgroundColor` matches `--ag-canvas-bg`.
6. On Dashboard: `.hr-card` computed `backgroundColor` and `borderRadius` match `--ag-surface-bg` / `--ag-radius-card`; `#send-review-request-modal-container .hr-wrapper-container` does NOT inherit the canvas background (non-leakage check).
7. On Opportunities: `.crm-opportunities-stage-header` receives stage accent styling and `.hr-button--primary` / `.hr-button--primary-type` (where present) receives `--ag-primary` styling.
8. Switching across all 5 fixture route buttons in the preview toolbar renders each fixture with zero console errors or uncaught page errors.

- [ ] **Step 4: Write `tests/e2e/runtime-behaviors.spec.ts`**

Test assertions exercising the live compiled runtime inside the preview iframe:
1. **Welcome Banner:** `#adios-welcome-banner` is visible on `Dashboard`, removed when switching to `Contacts`, and re-mounts when switching back to `Dashboard`; clicking its `Contacts` quick-link triggers `AppUtils.RouteHelper.navigate` and switches the preview to `Contacts`.
2. **Patch Manager + Restore (P0):**
   - Record `#sb_conversations` original inline `style.order` (`'2'`) and `.nav-title` text before patching (via `controller.register([], { replace: true })` to inspect unpatched baseline).
   - Register a theme that renames `conversations` to `'Team Inbox'`, hides `calendars`, and sets `order: 0`; assert DOM reflects all three.
   - Register updated theme reverting `conversations` label to `'Conversations'` and unhiding `calendars`; assert `.nav-title` is `'Conversations'` and `#sb_calendars` is visible.
   - Unregister all themes (`register([], { replace: true })`); assert `#sb_conversations` inline `style.order` is restored to `'2'`, `data-ag-theme` is removed, and all `#adios-*` injected nodes are gone.
3. **Flyouts:**
   - Hovering `#sb_conversations` displays `#adios-hover-flyout` containing `'Unread Inbox'` within viewport bounds.
   - Moving mouse onto `#adios-hover-flyout` keeps it visible; pressing `Escape` hides it.
   - Disabling `hoverFlyouts` removes `#adios-hover-flyout` from DOM and hovering `#sb_conversations` no longer opens it.
   - Re-enabling `hoverFlyouts` restores hover flyout functionality (proving no stale closure).
4. **Privacy Eye:**
   - `#adios-privacy-eye` is mounted inside `.hl_header--controls`.
   - Clicking `#adios-privacy-eye` sets `html[data-ag-privacy="on"]` and `#location-switcher-sidbar-v2 .hl_switcher-loc-name` computed `filter` contains `blur(`.
5. **Controller Lifecycle:**
   - Source-scoped `register(a, { sourceId: 's1' })` + `register(b, { sourceId: 's2' })` coexist; re-registering `'s1'` replaces only `'s1'`; `register(c, { replace: true })` replaces all.
   - Calling `window.__ADIOS_THEME_CONTROLLER__.destroy()` removes all `#adios-*` nodes, restores patched sidebar styles/text, removes `data-ag-*` and `data-ghl-location-id`, and deletes `window.__ADIOS_THEME_CONTROLLER__`.

- [ ] **Step 5: Run `npm run test:e2e` and verify all Playwright tests pass**

Run: `npm run test:e2e`
Expected: PASS (all tests in `computed-styles.spec.ts` and `runtime-behaviors.spec.ts` green in Chromium).

- [ ] **Step 6: Commit Task 5**

```powershell
git add package.json package-lock.json playwright.config.ts tests/e2e/computed-styles.spec.ts tests/e2e/runtime-behaviors.spec.ts
git commit -m "test(e2e): add Playwright computed-style and runtime behavior suites"
```

---

### Task 6: Documentation Refresh & Final Verification Gate

**Files:**
- Modify: `README.md`
- Modify: `docs/STATUS.md`
- Modify: `docs/ARCHITECTURE.md`
- Modify: `docs/ROADMAP.md`

- [ ] **Step 1: Measure updated compact production payload metrics**

Run a one-line Node/tsx or Vitest snippet to capture exact compact production payload metrics (single-theme CSS bytes, rule count, `!important` count, `:has()` count, standalone JS bytes, hosted JS bytes, 5-theme bundle bytes) for `docs/ROADMAP.md` and the final report.

- [ ] **Step 2: Update documentation**

- `README.md`: Add `npm run test:e2e` and `npx playwright install chromium` under quick start / commands.
- `docs/STATUS.md`: Mark Task B Step 3 (Playwright computed-style tests) and Issue #5 (narrowed observer + lifecycle) complete; update preview-vs-production gap note (preview now executes the full compiled runtime JS on Classic fixtures; remaining gap is only uncaptured `/login` / `/agency` routes and `UNVERIFIED` deal-card/outbound-bubble selectors).
- `docs/ARCHITECTURE.md`: Document `PatchManager`, `FlyoutManager`, narrowed `MutationObserver` + split `applyAttributes()`/`patchDom()`, `destroy()` teardown, Option A source-scoped `register()`, and the `IframePortal` `AppUtils` runtime bridge.
- `docs/ROADMAP.md`: Mark P1 and P5 complete in the status table and detailed milestones, and update the payload metrics table with measured numbers.

- [ ] **Step 3: Run full verification gate**

Run:
```powershell
npm run typecheck; npm test; npm run build; npm run test:e2e
```
Expected: All 4 commands exit with code 0 and zero failures.

- [ ] **Step 4: Commit Task 6**

```powershell
git add README.md docs/STATUS.md docs/ARCHITECTURE.md docs/ROADMAP.md
git commit -m "docs: update architecture, roadmap, status, and README for runtime lifecycle and Playwright"
```
