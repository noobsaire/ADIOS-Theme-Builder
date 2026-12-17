# Runtime Patch Manager, Flyout Fix, Preview Runtime + Playwright Harness, and Controller Lifecycle — Design Spec

**Date:** 2026-12-17
**Status:** Draft for approval
**Scope:** Classic GHL shell (`#sidebar-v2` + `.hl_header`) and embedded HighRise/NaiveUI surfaces. New UI shells remain out of scope.

---

## 1. Intent & Why

The AD-IOS Theme Builder compiles a `ThemeConfig` into production Custom CSS and Custom JS (`window.__ADIOS_THEME_CONTROLLER__`) that run inside GoHighLevel's (GHL) Vue SPA. Today four structural gaps limit reliability and slow down every future refactor:

1. **Irreversible DOM mutations (P0):** `applyMenuPatches()` overwrites inline `style.display`, `style.flexDirection`, `style.order`, and `labelEl.textContent` on GHL's sidebar nodes without recording originals. Captured fixtures prove GHL itself sets inline `style="order: 2;"` on sidebar links, so navigating to an unthemed sub-account, switching themes, switching `navMode`, or resetting a label leaves GHL's DOM corrupted.
2. **Broken & leaking Hover Flyouts:** `attachFlyouts()` never removes `#adios-hover-flyout` or listeners when disabled, binds a permanent `mouseover` closure via `data-ag-flyout-bound="1"` that goes stale after `cleanupInjected()`, never hides the popup when leaving the sidebar, and matches only by `href` (which is empty in sanitized fixtures and mismatches GHL IDs like `sb_email-marketing` / `sb_sites`).
3. **Preview-vs-production gap & lack of real browser tests:** `IframePortal.tsx` injects production CSS onto Classic fixtures but does not execute the compiled runtime JS, leaving Welcome Banner, Privacy Eye, Hover Flyouts, and Menu Editor patches untested in preview. Vitest runs in Node-only without a real browser layout/CSS engine, so computed styles and live DOM interactions cannot be verified until deployed to a real sub-account.
4. **Broad observer & missing lifecycle controls:** `createController()` attaches a `MutationObserver` to all of `#app`, provides no `destroy()` teardown, and merges `register()` calls forever (so removed/renamed themes linger in `themes[]`).

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **G1 (Patch Manager — P0):** Record original inline styles and text content before first mutation on any GHL DOM node, and restore them deterministically on theme change, unthemed scope, `navMode` change, menu item reset, or `destroy()`.
- **G2 (Flyout Fix):** Make hover flyouts reliable across theme switches, sidebar/topbar modes, and fixtures: match by `MENU_ID_MAP` ID first then `href`, tear down cleanly when disabled, add a hover-bridge hide delay + Escape/click-outside dismissal, and clamp to viewport bounds.
- **G3 (Preview Runtime + Playwright Harness):** Execute the exact compiled production runtime inside `IframePortal` via a minimal `AppUtils` shim (zero preview-mode forks in `compileJs.ts`), and add a Playwright Chromium suite (`npm run test:e2e`) verifying both real `getComputedStyle()` on all 5 Classic fixtures and live runtime behaviors.
- **G4 (Controller Lifecycle):** Narrow `MutationObserver` to `#sidebar-v2` and `.hl_header` (with lightweight mount-watcher fallback), split cheap attribute updates from debounced/idle DOM patching, implement full `destroy()` teardown, and implement source-scoped / `{ replace: true }` `register()` semantics.
- **G5 (Docs):** Update `docs/STATUS.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, and `README.md` in the same change.

### Non-Goals
- New UI (non-`#sidebar-v2`) GHL shell support.
- CSS bundle deduplication (Issue #3) or content-hashed hosting cache refactor (Issue #4) — these follow after the Playwright harness is in place.
- Capturing new `/login` or deal-card fixtures (Issue #2).

### Anti-Goals
- Adding any "preview mode" branch or preview-only selectors to `src/engine/compileJs.ts` or `src/engine/ghlSelectors.ts`.
- Adding any new global on `window` beyond `window.__ADIOS_THEME_CONTROLLER__`.
- Breaking multi-script coexistence when an agency pastes two separate hosted `<script>` loaders into GHL Custom JS.

---

## 3. Hard Constraints (`AGENTS.md` Sections 5, 7, 10)

- All GHL selectors remain exclusively in `src/engine/ghlSelectors.ts`. No selector strings added outside it.
- `src/engine/` remains framework-agnostic (zero React imports).
- Everything injected into the host DOM must be marked `data-custom-injected="true"` and removed on cleanup/teardown.
- Runtime must never throw into GHL's page (`try/catch` boundaries; logging only under `?adios_debug=1` or explicit `diagnose()`).
- Verification gates: `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e` must all pass, and compact production payload metrics must be reported against the `a71cb7d` baseline.

---

## 4. Approaches Considered

### Approach 1 (Selected): Self-contained runtime in `compileJs.ts` + `AppUtils` iframe bridge + Playwright against the real preview iframe
- Keep `PatchManager`, `FlyoutManager`, narrowed observer, `destroy()`, and source-scoped `register()` inside `compileJs.ts`'s self-contained IIFE.
- Expose a minimal `AppUtils` shim on `iframe.contentWindow` in `IframePortal.tsx`, run the compiled runtime JS once on iframe init, push live config edits via `controller.register(payload, { replace: true })` (zero iframe reloads), and call `controller.destroy()` on unmount.
- Run Playwright (`@playwright/test`, Chromium) against the real Vite app (`preview` / `dev`) to assert computed styles and runtime behavior directly inside the preview iframe.
- **Why selected:** `compileThemeJs()` runs in the browser inside the React builder without a bundler; testing the real preview iframe closes the preview-vs-production gap directly and catches `IframePortal` integration regressions.

### Approach 2 (Rejected): Separate TS runtime modules pre-bundled at build time + standalone static Playwright fixture page
- Would require a build-time bundling pipeline for `compileJs.ts` and would not exercise `IframePortal.tsx`.

---

## 5. Detailed Design

### 5.1 Patch Manager with Restore (`src/engine/compileJs.ts`)

Create an internal `createPatchManager()` inside `createController()`:

- **Tracked state:** Two internal lists/maps (using `WeakMap` for O(1) lookup + an array of live element refs so `restoreAll()` can iterate without needing `WeakMap` iteration):
  - **Style patches:** For each `(el, prop)` patched (`display`, `flexDirection`, `order`), record `{ hadInline: boolean, value: string, priority: string }` before the first write (`el.style.getPropertyValue(prop)` / `el.style.getPropertyPriority(prop)`).
  - **Text patches:** For each `el` whose `textContent` is patched, record `{ originalText: string }` before the first write.
- **API:**
  - `setStyle(el, prop, value, priority?)`: captures original once, applies only if current value differs (idempotent, avoids triggering unnecessary mutations).
  - `restoreStyle(el, prop)`: restores original inline style (or `removeProperty(prop)` if originally absent) and removes that prop from the tracked record.
  - `setText(el, nextText)`: captures original `textContent` once, updates only if different.
  - `restoreText(el)`: restores original `textContent` and removes from tracked text record.
  - `restoreAll()`: restores every tracked style and text patch across all tracked elements (ignoring detached nodes safely without throwing) and clears internal tracking.
- **Integration with `applyMenuPatches(theme)`:**
  - Before applying a new set of menu patches (or on each pass), track which `(el, prop)` and `labelEl` are actively patched in this pass. Any previously patched element/property NOT in the current pass is restored via `restoreStyle` / `restoreText`.
  - Specifically:
    - When `theme.layout.navMode === 'topbar'`, `navEl` `display`/`flexDirection` and sibling `order` patches are NOT applied — and if previously applied in sidebar mode, they are restored!
    - When `item.visible` changes from `false` back to `true`, `match`'s `display` is restored to its original value.
    - When `item.label` reverts to `item.defaultLabel` (or empty), `labelEl`'s `textContent` is restored to its recorded original text.
  - When `!theme`, `activeKey !== theme.key`, or `destroy()`, `patchManager.restoreAll()` runs alongside `cleanupInjected()`.
  - Also prune disconnected nodes (`!el.isConnected`) during `restoreAll()` so Vue SPA re-renders never leak memory.

### 5.2 Flyout Fix (`src/engine/compileJs.ts`)

Replace `attachFlyouts(theme, ctx)` with a lifecycle-managed `createFlyoutManager()` inside `createController()`:

- **Menu key resolution:** Given a hovered `<a>` inside `sidebarNavList`:
  1. Check `link.id` against `MENU_ID_MAP` (reverse lookup `sb_*` -> canonical menu key, e.g., `sb_email-marketing` -> `marketing`, `sb_sites` -> `sites`, `sb_conversations` -> `conversations`). If that key exists in `FLYOUTS`, use it.
  2. Fallback: match `href` against `Object.keys(FLYOUTS)` (`href.indexOf('/' + k) !== -1`), preserving compatibility with custom links that lack `sb_*` IDs.
- **Lifecycle & listener management (no stale closures):**
  - Track bound `navList` elements in an internal array `boundNavs = [{ el, onOver, onLeave }]`.
  - When `!theme || !theme.layout.hoverFlyouts || ctx.scope !== 'location'`: call `flyoutManager.teardown()` — removes `#adios-hover-flyout`, clears any pending hide timer, removes all `mouseover`/`mouseleave` listeners from `boundNavs`, removes `data-ag-flyout-bound`, and removes document `keydown`/`click` listeners.
  - When enabled: ensure `#adios-hover-flyout` exists (appended to `document.body`, marked `data-custom-injected="true"`), prune any detached `boundNavs`, and bind listeners to any new `sidebarNavList` elements. The `mouseover` handler always reads the live `pop` element and current `activeTheme` / `detectContext()`.
- **Dismissal & hover-bridge:**
  - Hovering a non-flyout link schedules a hide (or hides immediately if moving to a link without flyouts).
  - Moving off `navList` schedules a `160ms` hide timer (`scheduleHide()`).
  - `mouseenter` on `pop` cancels the hide timer (`cancelHide()`).
  - `mouseleave` on `pop` schedules a `160ms` hide timer.
  - Pressing `Escape` or clicking outside `pop` hides it immediately.
- **Positioning & viewport clamping:**
  - In sidebar mode (`navMode !== 'topbar'`): position to the right of the link (`left = rect.right + 6`, `top = rect.top`).
  - In topbar mode (`navMode === 'topbar'`): position below the link (`left = rect.left`, `top = rect.bottom + 6`).
  - After setting `display: block`, measure `pop.getBoundingClientRect()` and clamp `left` and `top` within `[8, window.innerWidth - popRect.width - 8]` and `[8, window.innerHeight - popRect.height - 8]` so flyouts never clip off-screen.

### 5.3 Controller Lifecycle (`src/engine/compileJs.ts`)

1. **`register(list, options?)` (Option A — source-scoped replace + explicit `{ replace: true }`):**
   - Signature: `register(list: RuntimeTheme[], options?: { replace?: boolean; sourceId?: string })`.
   - Maintain a `sources` registry (`Array<{ sourceId: string; themes: RuntimeTheme[] }>`), deriving the flat `themes` list in registration order.
   - If `options && options.replace === true`: clear `sources`, set `sources = [{ sourceId: options.sourceId || '__default__', themes: list.slice() }]`.
   - Else if `options && options.sourceId`: replace the entry matching `options.sourceId` (or append if new).
   - Else (legacy call `register(list)` with no options): merge-by-key into the `'__default__'` source bucket (backwards-compatible with existing tests and multi-script setups).
   - `compileBundleJs(themes, options?)` accepts optional `sourceId?: string` in `CompileJsOptions` and emits `window.__ADIOS_THEME_CONTROLLER__.register(INCOMING_THEMES, { sourceId: ... })` when provided.
   - `compileHostedScript()` passes `sourceId: slug` (e.g. `"agency-main"`) to `compileBundleJs()`, so re-running the same hosted script replaces its own themes cleanly while two different hosted scripts (`agency-main` and `vip-client`) coexist!
   - `IframePortal` calls `register(payload, { replace: true })` on every config update.

2. **Narrowed `MutationObserver` + split `evaluate()`:**
   - Split `evaluate()` into:
     - `applyAttributes()`: cheap, synchronous — detects context, resolves active theme, sets/removes `data-ghl-location-id`, `data-ag-theme`, `data-ag-scope`, `data-ag-topbar`, updates `localStorage` cache key, and handles `!theme` / theme-switch cleanup+restore.
     - `patchDom()`: mounts/updates Privacy Eye, Welcome Banner, Menu Patches, Flyouts, and keeps hosted `<style>` last.
   - Route/location events (`pushState`, `replaceState`, `popstate`, `routeLoaded`, `routeChangeEvent`) call `applyAttributes()` immediately and schedule `patchDom()` (debounced 120ms, using `requestIdleCallback` with `timeout: 200` when available, falling back to `setTimeout`).
   - Narrowed `MutationObserver`:
     - Observe `#sidebar-v2` (from `GHL_SELECTORS.sidebar.shell[0]` / `queryFirst('sidebar')`) and `.hl_header` (`queryFirst('topHeader')`) directly (`{ childList: true, subtree: true }`).
     - Re-verify target connectedness (`!el.isConnected`) on every `applyAttributes()` / route event and rebind narrow observers whenever Vue SPA navigation (or fixture route switch) replaces `#sidebar-v2` or `.hl_header`.
     - If either target is not yet mounted (initial SPA boot or Vue re-mount), attach a lightweight fallback watcher on `#app` (or `document.body`) that ONLY checks whether `#sidebar-v2` / `.hl_header` appeared (or replaced a detached observed node), re-attaches the narrow observers, triggers `schedulePatch()`, and disconnects the fallback once both targets are observed.
     - Ignore mutations inside `data-custom-injected="true"` nodes AND pause/ignore self-triggered attribute/text mutations during `patchDom()` via an `isPatching` guard flag so our own DOM patches never re-trigger the observer.

3. **`destroy()` teardown:**
   - Expose `controller.destroy()` on `window.__ADIOS_THEME_CONTROLLER__`:
     - Marks `destroyed = true`.
     - Cancels pending debounce timer, `requestIdleCallback` handle, and `diagnose()` polling timer.
     - Disconnects both narrow and fallback `MutationObserver` instances.
     - Restores `history.pushState` and `history.replaceState` (if still pointing to our wrappers).
     - Removes all registered listeners (`popstate`, `routeLoaded`, `routeChangeEvent` on `window`/`document`, `DOMContentLoaded`).
     - Calls `flyoutManager.teardown()`, `cleanupInjected()`, and `patchManager.restoreAll()`.
     - Removes `data-ag-theme`, `data-ag-scope`, `data-ag-topbar`, `data-ag-privacy`, `data-ghl-location-id` from `document.documentElement`.
     - Deletes `window.__ADIOS_THEME_CONTROLLER__` if it equals this `controller`.

### 5.4 Preview Runtime Execution & Playwright Test Harness

1. **Executing the compiled runtime inside `IframePortal.tsx`:**
   - Export a helper `buildRuntimeThemePayload(themes: ThemeConfig[])` (or keep `compileThemeJs` producing the script) from `src/engine/compileJs.ts` (and re-export in `src/engine/index.ts`) so `IframePortal` can:
     1. Attach a lightweight `AppUtils` shim on `iframe.contentWindow`:
        - `RouteHelper.getCurrentRoute()` → returns `{ path: '/v2/location/' + locId + routeMeta.path, fullPath: ... }`
        - `RouteHelper.navigate({ path })` → maps target path back to a `PreviewRoute` and calls `onNavigateRef.current?.(route)`
        - `Utilities.getCurrentLocation()` → resolves `{ id: locId }`
        - `Utilities.getCurrentUser()` → resolves `{ firstName: 'Alex', name: 'Alex Morgan' }`
        - `Storage.getData` / `Storage.setData` → backed by in-memory map synced with `privacyActive` prop
     2. On iframe ready, inject and execute `compileThemeJs(config)` once inside `iframe.contentDocument` (via `<script id="adios-compiled-runtime">`).
     3. On subsequent `config` changes, call `ctrl.register(buildRuntimeThemePayload([config]), { replace: true })` directly on `iframe.contentWindow.__ADIOS_THEME_CONTROLLER__` (zero script re-injection, zero iframe reload, 60fps updates).
     4. On `previewRoute` change, update the `AppUtils` shim's current route, mount the new fixture HTML, inject placeholder images, and dispatch `routeChangeEvent` on `iframe.contentWindow` so the production runtime responds via its real SPA route hook!
     5. Sync `privacyActive` prop bidirectionally with `data-ag-privacy` and the Privacy Eye button.
     6. On unmount, call `iframe.contentWindow.__ADIOS_THEME_CONTROLLER__?.destroy()`.
   - Note on `IframePortal` targeting in preview: For the preview payload passed into `controller.register(...)` (without modifying `compileJs.ts`), normalize `restrictToDomain: false` and, when `targeting.mode === 'single'` with an empty `locationId`, default `locationId` to `'LOC_PREVIEW'` matching the `AppUtils` shim so preview never goes blank while the user is editing targeting fields.

2. **Playwright E2E & Computed-Style Suite (`tests/e2e/`):**
   - Add `@playwright/test` to `devDependencies`, `playwright.config.ts` at repo root (Chromium project, `webServer` starting `npm run dev -- --port 4173 --strictPort`, `baseURL: 'http://127.0.0.1:4173'`), and `"test:e2e": "playwright test"` script in `package.json`.
   - Test suites in `tests/e2e/`:
     - `computed-styles.spec.ts`: Loads the builder app, accesses the preview `frameLocator('iframe[title="AD-IOS Live GoHighLevel Preview"]')`, and asserts real `getComputedStyle()` values across all 5 Classic fixtures (`dashboard`, `conversations`, `contacts`, `opportunities`, `calendars`):
       - `#sidebar-v2` background matches compiled `--ag-sidebar-bg`
       - `#sidebar-v2 .nav-title` text color matches `--ag-sidebar-text` (beating `.text-white`)
       - `#sidebar-v2 a.active` styling applies
       - `.hr-card` surface background/border/radius applies
       - `.hr-button--primary` / `.hr-button--primary-type` styling applies
       - `.pmd-app__side-dock-main-surface` canvas background applies
       - Non-leakage: `#send-review-request-modal-container .hr-wrapper-container` (modal) does NOT get the canvas background!
     - `runtime-behaviors.spec.ts`: Exercises the compiled runtime live inside the preview iframe:
       - **Welcome Banner:** Renders `#adios-welcome-banner` on Dashboard, disappears on Contacts/Calendars, reappears on Dashboard, quick-link click triggers SPA navigation via `AppUtils.RouteHelper.navigate`.
       - **Patch Manager + Restore (P0):** Renaming/hiding/reordering a sidebar item updates `#sb_conversations`; resetting label / unhiding / switching to `topbar` / unregistering theme (`register([], { replace: true })`) restores the exact original inline `style.order`, `style.display`, and original `.nav-title` text.
       - **Flyouts:** Hovering `#sb_conversations` shows `#adios-hover-flyout` with sub-routes; moving pointer to flyout keeps it open; moving away hides it after delay; pressing `Escape` hides it; disabling `hoverFlyouts` removes `#adios-hover-flyout` and prevents it from reopening on hover; re-enabling after theme switch still works (no stale closure).
       - **Privacy Eye:** Mounts `#adios-privacy-eye` in `.hl_header--controls`, toggling sets `data-ag-privacy="on"` and applies `filter: blur(...)` to `.hl_switcher-loc-name`.
       - **Controller Lifecycle:** `register(newList, { replace: true })` replaces previous themes; `register(list, { sourceId: 'a' })` + `register(list2, { sourceId: 'b' })` coexist and re-registering `sourceId: 'a'` replaces only `'a'`; `destroy()` disconnects observers, removes injected nodes, restores patched styles/text, and clears `data-ag-*` attributes.

### 5.5 Documentation Updates
Update in the same change:
- `README.md`: Add `npm run test:e2e` command and Playwright setup note.
- `docs/STATUS.md`: Mark Task B Step 3 (Playwright computed-style tests) and Issue #5 (narrowed observer + lifecycle) complete; update preview-vs-production gap note to reflect live runtime execution in preview.
- `docs/ARCHITECTURE.md`: Document `PatchManager`, `FlyoutManager`, narrowed `MutationObserver` + `destroy()` + source-scoped `register()`, and the `IframePortal` `AppUtils` runtime bridge.
- `docs/ROADMAP.md`: Update status table (P1 complete, P5 complete) and current payload metrics table.

---

## 6. What's Left to the Builder
- Exact internal variable/helper names inside the `compileJs.ts` IIFE (so long as `window.__ADIOS_THEME_CONTROLLER__` exposes `register`, `evaluate`, `diagnose`, `destroy`).
- Exact Playwright selector helpers and `playwright.config.ts` timeout/retry defaults appropriate for Windows local + CI runs.
- Additional Vitest unit tests in `src/engine/__tests__/compiler.test.ts` covering `PatchManager`, `FlyoutManager`, `destroy()`, and source-scoped `register()`.
