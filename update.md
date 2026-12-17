# AD-IOS Theme Builder — Engineering Fix Plan

> **Audience:** Coding agent working in this repository  
> **Repository:** `noobsaire/ADIOS-Theme-Builder`  
> **Branch:** `master`  
> **Purpose:** Fix the highest-risk reliability issues in the theme compiler, GHL runtime, preview, and hosted delivery.  
>
> This document is an implementation plan, not permission to make broad architectural changes. Inspect the current code before editing, preserve existing working features, and make focused, testable changes.

## Mission

Make generated themes predictable and safe when applied to the real GoHighLevel (GHL) application.

The key requirements are:

1. DOM modifications must be reversible and idempotent.
2. Preview output must use the same production CSS and selector definitions as exported themes.
3. Theme CSS must not leak between sub-accounts or themes.
4. Runtime observers and route handling must not cause repeated work or degrade GHL.
5. Hosted assets must load consistently and avoid duplicate CSS/runtime injection.
6. Automated tests must validate behavior, not only generated strings.

**Do not rewrite the application or migrate React to Vue.** React is the builder UI. GHL's Vue application is external; integrate through supported browser/DOM behavior rather than undocumented Vue internals.

---

## Priority 0 — Make runtime DOM patches reversible

**Primary file:** `src/engine/compileJs.ts`

### Problem

The navigation patching logic changes native GHL elements directly:

- `style.display`
- `style.order`
- navigation label `textContent`
- navigation list flex styles

The current implementation does not maintain a complete snapshot of original values or reliably restore them when a theme is changed, removed, or no longer applies.

This can leave stale labels, visibility, ordering, or inline styles behind. Repeated application can also make it difficult to distinguish GHL-owned state from theme-owned state.

### Required implementation

1. Create a runtime patch manager for native DOM modifications.
2. Before the first modification to an element/property, record its original value.
3. Track patches by element, property, and runtime owner.
4. When switching themes, restore properties owned by the previous theme before applying the next theme.
5. When a theme stops matching the current account/context, restore its patches.
6. On runtime teardown, restore all remaining patches and remove injected elements/listeners.
7. Do not overwrite a new value written by GHL after the original snapshot without an explicit ownership policy. Prefer applying only theme-owned properties and detect external changes where practical.
8. Keep operations idempotent: applying the same theme twice must not create additional changes or injected nodes.

For text labels, retain the original text and restore it. Do not repeatedly use the already-customized label as the new original value.

### Acceptance criteria

- Applying theme A, then theme B, results in theme B only.
- Disabling a theme restores original navigation labels, visibility, order, and inline styles.
- Navigating between matching and non-matching account contexts restores or reapplies patches correctly.
- Repeated calls to the apply function do not create duplicate elements or corrupt the original snapshot.
- Tests cover restoration after route changes and theme switches.

---

## Priority 0 — Make preview and production CSS consistent

**Primary files:**
- `src/components/preview/IframePortal.tsx`
- `src/components/preview/GhlSimulator.tsx`
- `src/components/preview/simulatorBase.css`
- `src/engine/compileCss.ts`
- `src/engine/ghlSelectors.ts`

### Problem

The simulator uses its own React-rendered markup and `data-ghl-part` attributes. These are useful for editing, but they are not proof that generated CSS matches the actual GHL DOM. A selector can work in the simulator and fail in GHL.

### Required implementation

1. Keep the simulator as a fast design surface, but label it clearly as simulated.
2. Ensure preview and export both call the same production CSS compiler and selector registry.
3. Separate simulator-only selectors/styles from production GHL selectors. Never allow simulator attributes to leak into production CSS.
4. Create sanitized, versioned DOM fixtures captured from authorized GHL test accounts for supported modules and interface variants.
5. Add a fixture-based preview/validation mode that applies production CSS to those fixtures.
6. Add an optional live validation workflow using an authenticated GHL browser session or extension. Do not assume a cross-origin iframe can expose GHL's DOM.
7. Show a clear status when a component is only simulated, fixture-validated, or verified against a live GHL session.

### Acceptance criteria

- The same production compiler output is used for export and production-mode preview.
- Simulator-only selectors never appear in exported production CSS.
- Fixture tests confirm expected computed styles for supported components.
- The UI does not claim live GHL compatibility when only the simulator has been checked.
- Missing or stale fixtures are reported rather than silently treated as verified.

---

## Priority 1 — Centralize and validate GHL selectors

**Primary files:**
- `src/engine/ghlSelectors.ts`
- `src/engine/compileCss.ts`
- `src/engine/compileJs.ts`

### Problem

GHL-specific selectors are still embedded directly in CSS generation and runtime logic. This makes selector maintenance inconsistent and makes it harder to support different GHL navigation/layout variants.

### Required implementation

1. Make `ghlSelectors.ts` the authoritative registry for GHL DOM targets.
2. Each target should support:
   - stable target key;
   - selector candidates ordered by preference;
   - supported GHL layout/version profile;
   - expected match behavior (one or many);
   - module/route scope where relevant;
   - validation status and notes.
3. Prefer stable `data-*` attributes and semantic selectors where verified. Use classes as fallbacks. Avoid brittle `:nth-child()` and deep structural selectors unless there is no viable alternative and the target is fixture-tested.
4. Remove duplicated GHL selector literals from compiler/runtime files and reference the registry instead.
5. Add a selector diagnostic function that reports invalid selectors, zero matches, unexpected multiple matches, and the candidate that matched.
6. Do not invent selectors. Verify new candidates against sanitized fixtures or a live authorized GHL DOM capture before marking them supported.

### Acceptance criteria

- GHL-specific selector definitions have one authoritative source.
- Every production selector target has at least one test fixture or documented live verification.
- Diagnostics distinguish invalid, missing, ambiguous, and matched selectors.
- Layout variants can have separate mappings without scattering conditional selectors throughout the compiler.

---

## Priority 1 — Reduce MutationObserver overhead and handle SPA navigation safely

**Primary file:** `src/engine/compileJs.ts`

### Problem

The runtime observes a broad application subtree and schedules theme work after DOM mutations. GHL is a dynamic single-page application, so unrelated mutations can trigger repeated scans and patch operations.

### Required implementation

1. Keep the observer callback lightweight; do not perform expensive DOM scans synchronously for every mutation.
2. Coalesce repeated mutations into one scheduled update.
3. Ignore mutations inside AD-IOS-owned injected nodes.
4. Avoid observing or reacting to mutations caused solely by the runtime's own patches.
5. Re-evaluate only the affected component/region where possible.
6. Keep route detection separate from DOM mutation handling.
7. Ensure history method wrappers and event listeners are installed once and can be cleaned up.
8. Do not patch undocumented Vue internals or depend on Vue component instance structures.
9. If the observed root is replaced, detect and reattach the observer without creating duplicate observers.

### Acceptance criteria

- A burst of DOM mutations results in a bounded number of update passes.
- Runtime-owned mutations do not create an infinite observer/update loop.
- SPA navigation triggers the required component refresh.
- Reinitialization does not stack history wrappers, listeners, or observers.
- Teardown disconnects observers and removes listeners/wrappers where safely possible.

---

## Priority 1 — Enforce theme CSS isolation

**Primary file:** `src/engine/compileCss.ts`

### Problem

Custom CSS can intentionally be unscoped when `scopeToTheme` is false. In a multi-theme bundle, global overrides can affect other themes or sub-accounts.

### Required implementation

1. Treat multi-theme output as an isolation boundary.
2. Scope each theme's generated rules to its own theme root/activation attribute.
3. In multi-theme exports, do not allow an individual theme's custom CSS to escape its theme scope.
4. If global CSS is required, expose it as an explicit bundle-level setting with a warning and clear documentation.
5. Scope keyframes and other global at-rules safely; avoid generating conflicting names across themes.
6. Add tests with two themes using different colors, typography, and custom overrides to prove no cross-theme leakage.
7. Validate and safely handle user-provided CSS. Do not assume arbitrary CSS can be made safe merely by wrapping it in a selector.

### Acceptance criteria

- Two themes can coexist without their component rules overriding each other.
- A theme's custom CSS cannot accidentally style another theme when exported as a multi-theme bundle.
- Bundle-level global overrides are explicit and tested.
- Generated CSS parses successfully for multiple themes.

---

## Priority 1 — Fix hosted asset caching and duplicate CSS delivery

**Primary files:**
- `src/engine/compileHostedJs.ts`
- hosted runtime generation and publishing code

### Problem

The hosted loader uses a time-based cache-busting query. The hosted script/runtime and cached CSS paths must also have a single, clear source of truth to prevent duplicate CSS delivery or stale assets.

### Required implementation

1. Generate a content hash or immutable version when an asset changes.
2. Use the same version for the loader, hosted JS, and associated CSS.
3. Use immutable caching for content-hashed assets and revalidate the small loader/configuration document as appropriate.
4. Ensure each theme injects one managed stylesheet with a stable ID.
5. Ensure CSS is not unintentionally duplicated inside both the hosted runtime and a separately loaded stylesheet.
6. Make repeated loader execution safe; a failed initial load must not permanently block a legitimate retry.
7. Report script/CSS load failures through a useful diagnostic path instead of silently swallowing every error.

### Acceptance criteria

- Unchanged assets keep the same URL/version.
- Changed assets receive a new version.
- Repeated loader execution does not duplicate script or style elements.
- A failed load can be retried safely.
- The runtime has one documented source of truth for production CSS.

---

## Priority 1 — Add server-side authorization to publishing endpoints

**Primary file:** `server/index.mjs`

### Problem

The server currently relies on the reverse-proxy/Traefik layer for access control. Internal network access or a future deployment without the same proxy could expose write/delete operations.

### Required implementation

1. Inspect all API routes, especially script creation, update, and deletion.
2. Enforce authentication and authorization in the Node server for every mutating endpoint.
3. Validate request bodies, path parameters, theme identifiers, and allowed file names.
4. Restrict CORS to known origins; do not treat CORS as authentication.
5. Avoid logging secrets, authorization headers, or full sensitive payloads.
6. Keep proxy authentication as defense in depth, not the only security boundary.
7. Add tests proving unauthenticated and unauthorized requests cannot create, overwrite, or delete hosted assets.

### Acceptance criteria

- Mutating endpoints reject unauthenticated requests.
- Authenticated users cannot modify assets outside their authorized scope.
- Invalid paths and malformed payloads are rejected.
- Security tests run in CI.

---

## Priority 2 — Improve compiler correctness and input handling

**Primary files:**
- `src/engine/compileCss.ts`
- `src/engine/compileJs.ts`
- theme schema/validation modules

### Required implementation

1. Escape user-controlled values inserted into CSS comments. In particular, prevent comment termination sequences such as `*/` in theme names.
2. Validate theme configuration before compilation.
3. Validate CSS values used in generated declarations; do not interpolate untrusted values into selectors or declarations without validation.
4. Keep CSS escaping, selector scoping, and CSS value validation as separate concerns.
5. Ensure invalid configuration returns actionable validation errors rather than partially generated output.
6. Add tests for unusual theme names, malformed values, empty selector results, and multi-theme output.

### Acceptance criteria

- User-controlled theme metadata cannot break generated CSS comments.
- Invalid theme values are rejected or safely normalized.
- Compiler failures produce useful errors.
- Existing valid theme configurations remain compatible.

---

## Priority 2 — Add real browser-level regression tests and CI

**Primary files:**
- `src/engine/__tests__/`
- preview/runtime tests
- `.github/workflows/`

### Problem

Compiler string assertions and JavaScript syntax checks do not prove that the runtime correctly modifies a DOM, restores it, or produces the intended computed styles.

### Required implementation

1. Keep fast unit tests for schema, tokens, selectors, and compiler output.
2. Add DOM integration tests for patching, restoration, repeated application, route changes, and teardown.
3. Add Playwright tests using sanitized GHL fixtures for:
   - sidebar and navigation;
   - header;
   - buttons and inputs;
   - cards;
   - Conversations outbound messages;
   - Opportunities board;
   - login page, where supported.
4. Assert computed styles and DOM state, not just CSS text.
5. Add CI steps for dependency installation, type checking, unit tests, browser tests, and production build.
6. Keep live GHL tests separate and opt-in; they require an authorized test account and should not block normal CI when credentials are unavailable.

### Acceptance criteria

- Pull requests run typecheck, tests, and production build.
- Browser tests catch selector and computed-style regressions in fixtures.
- Runtime lifecycle tests cover cleanup and repeated initialization.
- Live-account verification is clearly distinguished from fixture-based verification.

---

## Suggested implementation sequence

Work in small pull requests/commits in this order:

1. **DOM patch manager:** snapshot, ownership, restore, teardown, tests.
2. **Shared selector registry:** migrate hardcoded selectors and add diagnostics.
3. **Preview parity:** shared production compiler, sanitized fixtures, honest validation status.
4. **Observer lifecycle:** coalescing, loop prevention, route handling, cleanup.
5. **CSS isolation:** multi-theme scoping and regression tests.
6. **Hosted delivery:** content-hashed assets, deduplication, retry/error handling.
7. **Server security:** endpoint authentication, authorization, validation, tests.
8. **CI and browser regression suite:** enforce all checks on pull requests.

Do not combine all eight areas into one large refactor. Each change should be independently reviewable and tested.

---

## Agent working rules

- Read the current implementation and related tests before editing.
- Preserve existing public APIs and theme configuration compatibility unless a migration is necessary.
- If a schema change is required, add a backward-compatible migration/default where possible.
- Do not invent GHL selectors or claim compatibility without evidence.
- Do not use brittle DOM structure selectors as the first choice.
- Do not modify GHL's Vue internals, component instances, or renderer.
- Do not use broad `!important` rules as a substitute for correct selector targeting.
- Do not silently swallow runtime errors that affect theme application.
- Add or update tests with every behavioral fix.
- Run the repository's available typecheck, test, and build commands. Report any command that could not be run.
- Keep unrelated formatting changes and dependency upgrades out of these fixes.
- Before completion, summarize changed files, behavior changes, test commands/results, and remaining live-GHL verification needs.

## Definition of done

The work is complete when:

- DOM changes made by AD-IOS can be cleanly restored.
- Applying, switching, and disabling themes is idempotent.
- Preview and export use the same production compiler and selector mappings.
- Selector support is measurable and failures are visible.
- Dynamic GHL navigation does not cause observer loops or excessive rescanning.
- Multi-theme CSS is isolated.
- Hosted assets are versioned and injected once.
- Mutating server endpoints enforce authorization themselves.
- Unit, DOM integration, and fixture-based browser tests pass.
- Any behavior that still requires a live GHL account is explicitly documented as unverified.
