# AD-IOS Theme Builder — Repository Audit & Remediation Plan

> **Audience:** Coding agent working in this repository  
> **Repository:** noobsaire/ADIOS-Theme-Builder  
> **Audited ref:** master  
> **Audited commit:** 928e3dacf95070a868c521b60e521a1e8b25645d  
> **Audit date:** 2026-12-17  
> **Purpose:** Record the current, evidence-based problems that should be fixed before broader refactoring.

This document replaces the earlier remediation plan. It has been reconciled against the current repository, including the fixture-preview update. The previous React mock-screen preview finding is no longer current and must not be implemented again.

**Important scope rule:** This is an audit and a prioritized implementation plan. Do not refactor unrelated application code, rewrite the architecture, migrate React to Vue, or change deployment configuration as part of one large task. Fix one issue at a time, add regression tests, and report evidence.

## 1. Current repository state

The latest commit replaces the synthetic React mock screens with a fixture-based preview that renders captured Classic GHL HTML and applies production CSS. This is a real improvement.

The current preview has five route fixtures:
- Dashboard
- Conversations
- Contacts
- Opportunities
- Calendars

The preview now uses the production CSS compiler, but it is **not yet a complete production-runtime preview**:
- It does not execute the compiled runtime JavaScript.
- The GHL baseline stylesheet is a hand-authored approximation of default GHL/Tailwind/HighRise styles, not the captured GHL stylesheet itself.
- It has no fixture routes for Login or Agency.
- Opportunity deal cards and outbound Conversations message bubbles remain unverified.
- There are no browser-level computed-style assertions yet.

Do not describe the fixture preview as a live authenticated GHL session or claim that every visual detail is identical to GHL.

The current project is a React 19 + TypeScript builder. GHL is an external Vue SPA. Continue integrating through browser DOM/CSS behavior. Do not depend on undocumented Vue internals.

## 2. Priority summary

| Priority | Issue | Current state | Main files |
|---|---|---|---|
| P0 | Native GHL navigation mutations are not restored | Open; potential cross-theme/account state corruption | src/engine/compileJs.ts |
| P1 | Flyout listeners can retain a removed flyout node | Open; concrete lifecycle defect | src/engine/compileJs.ts |
| P1 | Fixture preview does not execute runtime JS and has no computed-style tests | Partially improved; verification incomplete | src/components/preview/, src/engine/ |
| P1 | Selector registry is not yet the only source of GHL selectors | Open; direct selectors remain in compiler/runtime | src/engine/ghlSelectors.ts, compileCss.ts, compileJs.ts |
| P1 | MutationObserver and SPA controller lack complete lifecycle management | Open | src/engine/compileJs.ts |
| P1 | Custom CSS scoping and multi-theme isolation need a real parser/validation strategy | Open | src/engine/compileCss.ts |
| P1 | Hosted loader duplicates CSS and has weak cache/retry behavior | Open | src/engine/compileHostedJs.ts, server/index.mjs |
| P1 | Publishing API trusts Traefik for authentication and file writes are not bundle-atomic | Open; defense-in-depth and consistency concern | server/index.mjs, docker-compose.yml |
| P1 | Imported theme values can reach CSS output without sufficient validation | Open | src/engine/schema.ts, compileCss.ts |
| P2 | CSS compaction and generated comments are not robust against unusual input | Open | src/engine/compileCss.ts |
| P2 | Selector diagnostics do not report exact DOM element counts and can fail on invalid selectors | Open | src/engine/compileJs.ts |
| P2 | Fixture privacy/provenance and loading cost need automated checks | Partially checked; hardening needed | fixtures/classic/, src/components/preview/ |
| P2 | README and AGENTS.md describe the old preview architecture | Open; docs disagree with implementation | README.md, AGENTS.md |

Priority describes implementation order, not permission to skip tests or combine unrelated changes.

---

## 3. P0 — Restore native GHL DOM state when a theme stops applying

**Primary file:** src/engine/compileJs.ts

### Evidence in current code

applyMenuPatches() directly mutates native GHL nodes:
- Navigation list display and flexDirection.
- Anchor display and order.
- Child order values.
- Navigation label textContent.

cleanupInjected() only removes AD-IOS-created banner, privacy-eye, and flyout nodes. It does not restore the original native navigation styles or text.

The controller calls cleanupInjected() when a theme changes or no longer matches, but those calls do not undo the native menu changes.

### Required fix

1. Introduce a small, explicit DOM patch manager for native GHL elements.
2. Before changing a property, snapshot the original inline style value and priority, plus the original text/markup when applicable.
3. Track ownership by element, property, and active theme/controller.
4. Restore the prior theme's mutations before switching to another theme.
5. Restore native GHL state when no theme matches the current route, location, agency/login context, or domain restriction.
6. Handle GHL replacing navigation nodes: discard disconnected snapshots safely and snapshot newly rendered nodes before patching them.
7. Do not overwrite a value that GHL has subsequently changed without defining an explicit ownership rule.
8. Make patching idempotent; repeated evaluation must not replace the original snapshot with an already-themed value.
9. Preserve child elements, icons, badges, and accessibility markup when changing a label. Do not blindly replace a label element's entire textContent if it contains nested markup.

### Required tests

- Apply theme A, then theme B; confirm theme B is active and no A-owned values remain.
- Disable the theme or move to a non-matching location; confirm original inline styles, labels, and order are restored.
- Test elements that already had inline display/order values before AD-IOS touched them.
- Test route changes and GHL replacing the sidebar node.
- Call evaluate repeatedly; confirm original snapshots remain stable.
- Confirm label changes do not delete nested icon/badge elements.

### Acceptance criteria

A theme can be applied, changed, disabled, and re-enabled without leaving AD-IOS mutations behind on native GHL elements.

---

## 4. P1 — Fix flyout listener ownership and stale element references

**Primary file:** src/engine/compileJs.ts

### Evidence in current code

attachFlyouts() creates the element with id adios-hover-flyout, then marks each nav list with data-ag-flyout-bound and attaches a mouseover listener. The listener closes over the particular pop element it was created with.

cleanupInjected() removes the flyout element but does not remove the nav-list listener or clear data-ag-flyout-bound.

After a theme/context switch, attachFlyouts() can create a new flyout element but skip listener registration because the nav list still has the marker. The remaining listener can continue writing to the removed old element, so the flyout no longer appears.

### Required fix

1. Keep explicit references to every listener and the node it is attached to.
2. Remove listeners and clear ownership markers when flyouts are disabled, the context changes, the nav list is replaced, or the controller is torn down.
3. Avoid closing over a disposable flyout node; resolve the current flyout element from controller state or use a stable managed object.
4. Ensure repeated attachFlyouts() calls do not duplicate handlers.
5. Ensure changing from location to agency/login and back to location rebinds correctly.
6. Keep flyout creation and event binding idempotent.

### Required tests

Exercise location → agency → location, enabled → disabled → enabled, theme A → theme B, and nav node replacement. Verify that exactly one handler is active and the current flyout opens.

---

## 5. P1 — Complete fixture-preview validation without reverting to synthetic screens

**Primary files:**
- src/components/preview/IframePortal.tsx
- src/components/preview/PreviewWorkspace.tsx
- src/components/preview/fixtures.ts
- src/components/preview/ghlBaseline.css
- fixtures/classic/
- src/engine/compileCss.ts
- src/engine/compileJs.ts
- package.json
- vite.config.ts

### What is already improved

- The preview renders captured Classic HTML fixtures rather than custom React mock screens.
- The preview uses compileThemeCss() and the production selector definitions.
- Synthetic preview-only CSS selector mode has been removed.

Keep these improvements. Do not restore GhlSimulator.tsx or the deleted synthetic screen components.

### Remaining gaps

1. IframePortal does not execute compileThemeJs() or the hosted runtime controller. Therefore Welcome Banner insertion, privacy-eye injection, hover flyouts, menu rename/hide/reorder, and other runtime DOM behavior are absent from preview.
2. ghlBaseline.css approximates GHL's default rules. It is not proof of exact parity with the actual loaded GHL CSS and cascade.
3. Five fixture routes exist, but Login and Agency routes are not captured.
4. opportunityCard and conversationsOutbound selectors remain marked UNVERIFIED and are absent from the current fixture coverage.
5. The preview iframe title currently says “AD-IOS Live GoHighLevel Preview”, which overstates what the fixture environment represents.
6. The anchor click handler prevents default for every anchor, but only navigates when the ID maps to one of the five fixture routes. Unsupported links can appear clickable and then do nothing.
7. The current fixture tests assert fixture strings and the presence of CSS fragments. They do not render the page and inspect computed styles.

### Required fix

1. Keep one shared production CSS compiler/selector registry for export and fixture preview.
2. Add a controlled fixture runtime mode that executes the same compiled runtime code against the same-origin iframe document. Do not execute scripts embedded in fixture HTML. Inject only the generated AD-IOS runtime and make its lifecycle safe for a disposable preview document.
3. If executing the runtime in preview is too invasive for the first step, split runtime features into testable DOM functions and run those functions against the fixture document. Document any feature not represented.
4. Compare the baseline stylesheet to sanitized, captured GHL computed styles. Keep the baseline clearly identified as an approximation until parity checks support a stronger claim.
5. Add Playwright/Chromium or an equivalent real-browser test harness. Current package scripts do not contain test:e2e, and current Vitest configuration is Node-based.
6. Assert computed values and DOM behavior for sidebar, navigation text, active item, header, canvas, card, button, privacy state, banner, and any supported runtime behavior.
7. Add non-leakage assertions for modals, overlays, and elements outside the intended themed canvas.
8. Capture the missing route/surface fixtures only from an authorized GHL test account. Until then, keep the related selectors and controls explicitly marked unverified.
9. Change preview labels/accessibility text to say “Classic fixture preview” or equivalent, not “Live GoHighLevel Preview”.
10. For unsupported anchor destinations, either disable/visually identify them or show an explicit unsupported-preview message. Do not silently prevent navigation and do nothing.

### Acceptance criteria

- CSS and runtime behavior are either fixture-tested or explicitly marked not represented.
- Browser tests verify computed styles, not merely generated CSS text.
- UI labels distinguish fixture preview from a live GHL session.
- No unsupported route link silently appears functional.
- No test claims Login, Agency, deal-card, outbound-message, or New UI support without matching evidence.

---

## 6. P1 — Make the selector registry genuinely authoritative

**Primary files:**
- src/engine/ghlSelectors.ts
- src/engine/compileCss.ts
- src/engine/compileJs.ts

### Evidence in current code

ghlSelectors.ts now separates shell and embedded surface selectors, which is useful. However, GHL-specific selector strings remain hard-coded in compileCss.ts and compileJs.ts.

Examples still outside the registry include:
- #sidebar-v2 navigation and location-switcher selectors.
- .hl_switcher-loc-name and header action selectors.
- .grid-stack-item-content:has(> .hr-card).
- .hr-button--primary-type and .hr-button__content.
- .crm-opportunities-board and .opportunities-scroll stage selectors.
- .hl_wrapper and .hl_header topbar selectors.
- .hl_header--profile-name and .nav-title runtime lookups.

This conflicts with the project rule that ghlSelectors.ts is the only source of GHL selector definitions.

### Required fix

1. Inventory all GHL-specific ID/class/attribute selectors in the CSS compiler and runtime.
2. Add named selector groups or typed selector fragments to ghlSelectors.ts for the missing targets.
3. Keep generic DOM traversal selectors such as a, span, and img local only when they are clearly scoped beneath a registry-selected parent.
4. Remove duplicated GHL class/ID selector literals from compiler/runtime source where they can be represented by the registry.
5. Keep selector fragments and pseudo-state variants deterministic; do not create an uncontrolled string-concatenation framework.
6. Mark unverified selectors explicitly and do not broaden their use because a fixture happens to contain a similar class.
7. Add a test or static check that flags new GHL-specific selector literals outside the registry.

### Selector validation

The registry currently has unverified groups for Login, Opportunity deal cards, and Conversations outbound message bubbles. Keep them unverified until matching, populated GHL captures exist.

The current project scope says New UI is out of scope. Do not implement speculative New UI fallbacks just to satisfy stale documentation. Update the documentation to match the chosen Classic-shell scope.

### Acceptance criteria

A selector change has one authoritative definition, a documented verification source, and a test or explicit unverified status.

---

## 7. P1 — Make runtime scheduling and controller lifecycle safe

**Primary file:** src/engine/compileJs.ts

### Evidence in current code

- MutationObserver still observes the entire #app subtree (or document.body fallback).
- Mutations outside AD-IOS injected nodes schedule a full evaluate().
- schedule() debounces work, but unrelated mutations can still repeatedly cause whole-controller scans.
- The observer attaches to the current #app once. If GHL replaces that root, the observer remains attached to the detached node.
- history.pushState and history.replaceState are replaced with wrappers, but there is no uninstall/destroy path that restores the originals.
- Window/document event listeners and StoreEvents registration do not have a complete teardown path.
- register(list) updates or appends incoming theme entries; it does not clearly define replacement/removal semantics for themes omitted from a later registration.

### Required fix

1. Separate route/location context updates from DOM patch work.
2. Narrow observation to the smallest verified shell regions, such as sidebar/header, and observe for root replacement separately when required.
3. Coalesce mutation bursts and avoid full evaluation for unrelated content changes.
4. Avoid loops caused by AD-IOS-owned patches; include tests for changes to attributes, text, style, and child nodes.
5. Reattach observers when GHL replaces the root or sidebar/header, without stacking observers.
6. Keep exact references to original history methods and restore them during controller teardown where safe.
7. Keep references to window/document listeners and unregister them on teardown.
8. Define whether register() merges or replaces a script's theme list. Ensure themes removed from a new bundle do not remain active from an earlier registration.
9. Keep all runtime operations defensive; errors must not break GHL navigation.
10. Do not patch Vue internals.

### Required tests

- SPA pushState, replaceState, popstate, routeChangeEvent.
- App root replacement.
- Sidebar replacement.
- High-volume unrelated mutations.
- AD-IOS-owned mutation bursts.
- Multiple registrations with removed theme keys.
- Reinitialization and teardown without stacked wrappers, listeners, or observers.

### Acceptance criteria

Runtime work is bounded, root replacement is handled, theme registration semantics are deterministic, and runtime resources can be safely cleaned up.

---

## 8. P1 — Correct custom CSS scoping and multi-theme isolation

**Primary file:** src/engine/compileCss.ts

### Evidence in current code

When customCss.scopeToTheme is true, compileCss.ts wraps the entire custom CSS text inside the theme root selector. This relies on CSS nesting and is not a complete parser-based scoping strategy for every valid CSS construct.

For example, nested selector rules may work in modern browsers, but global at-rules, imports, keyframes, selectors targeting html/body/:root, and nested media/supports rules need deliberate treatment. A simple wrapper does not by itself prove every construct remains scoped.

When scopeToTheme is false, the custom CSS is emitted globally. In a multi-theme bundle, one theme's global override can affect other themes and locations.

### Required fix

1. Define the supported custom CSS grammar and document it.
2. Parse custom CSS with a CSS parser before transformation; do not scope arbitrary CSS with string wrapping alone.
3. Scope ordinary selectors to the theme root while preserving valid selector lists and nested @media/@supports structures.
4. Define explicit handling for @keyframes and animation-name references so different themes cannot collide.
5. Reject or explicitly classify global constructs that cannot safely be scoped, such as @import, @font-face, or global root-level declarations.
6. In multi-theme bundles, prevent a per-theme custom CSS block from escaping its theme boundary.
7. If global CSS is genuinely required, make it a separate explicit bundle-level option with a warning; do not silently let an individual theme opt out of isolation.
8. Validate output by parsing the generated CSS and rendering multi-theme fixtures with conflicting styles.

### Required tests

- Nested selectors under the theme root.
- Selector lists.
- @media and @supports blocks.
- @keyframes plus animation references.
- Attempts to target html, body, and :root.
- @import and @font-face handling.
- Two themes with conflicting custom rules in one bundle.
- Verify that theme A's custom styles cannot alter theme B or another location.

### Acceptance criteria

The compiler either safely scopes supported CSS or returns a useful validation error. It must not silently emit CSS that escapes the intended theme boundary.

---

## 9. P1 — Fix hosted asset duplication, caching, and retry behavior

**Primary files:**
- src/engine/compileHostedJs.ts
- server/index.mjs
- src/components/modals/ExportModal.tsx

### Evidence in current code

- compileHostedScript() embeds the full CSS text inside hostedJs and also returns the same CSS as hostedCss.
- The GHL JS loader injects cached CSS from localStorage, while the server also serves a separate CSS asset.
- The GHL JS loader cache-busts using a per-minute timestamp rather than a content hash.
- The stable loader sets a global guard before the external script has successfully loaded. A failed download can leave the guard set and prevent an in-page retry.
- The server uses weak ETags based on file size and modification time, and query-versioned responses are cached for only a short period rather than being immutable content-addressed assets.

### Required fix

1. Choose and document one source of truth for production CSS.
2. Do not ship the same full CSS in both the JS and CSS files unless the selected installation mode explicitly requires a self-contained artifact.
3. Use content hashes for immutable assets. Keep a stable loader/config endpoint that revalidates independently.
4. Ensure JS and CSS references are published as one compatible version pair.
5. Add script load/error callbacks and clear retry state on failure.
6. Make duplicate loader execution idempotent without permanently blocking retries.
7. Ensure repeated execution injects one managed stylesheet and one runtime controller.
8. Remove the per-minute timestamp cache-buster.
9. Keep optional fast-head/css-import installation modes consistent with the selected source-of-truth design.
10. Report exact JS/CSS byte sizes and cache policy after changes.

### Acceptance criteria

Unchanged content retains stable URLs, changed content gets new hash URLs, CSS is not unintentionally downloaded/injected twice, and a failed request can be retried without a full-page reload.

---

## 10. P1 — Add server-side API authentication and reliable publishing semantics

**Primary files:**
- server/index.mjs
- docker-compose.yml
- server tests

### Evidence in current code

The Docker/Traefik configuration protects the builder UI and /api routes with Basic Auth, while /scripts is intentionally public for GHL asset loading. The Node server itself does not independently authenticate GET/POST/DELETE /api/scripts.

The Node server listens on 0.0.0.0. The current deployment may rely on network topology and Traefik for protection, but another route or direct internal access can bypass that proxy boundary. Treat this as a defense-in-depth gap, not proof that the public /scripts route exposes the publishing API.

Publishing writes the JS file first, then CSS, then metadata. Each rename is individually atomic, but the complete JS/CSS/meta set is not committed as one transaction. A failure between writes can leave mismatched versions. If a later publish supplies no CSS, the old CSS sidecar is not explicitly removed. Temporary filenames based on Date.now() can collide under concurrent publishes to the same slug.

### Required fix

1. Add Node-side authentication/authorization for management API routes. Keep /scripts public and read-only for GHL.
2. Validate request JSON is an object before reading fields.
3. Validate allowed methods, slugs, metadata, and payload sizes.
4. Add CSRF/origin protections appropriate to the selected Basic Auth/session model. CORS is not authentication.
5. Stage all files under unique temporary names, then publish a version/manifest pointer only after all writes succeed.
6. Serialize or safely coordinate concurrent writes to the same slug.
7. Remove obsolete CSS sidecars when publishing a script with no CSS.
8. Ensure failed publish leaves the last known-good version intact.
9. Add tests for unauthenticated API access, malformed JSON including null/array bodies, size limits, concurrent same-slug writes, failed CSS/metadata writes, delete behavior, and stale CSS cleanup.
10. Keep public asset CORS limited to read-only JS/CSS responses.

### Acceptance criteria

Management endpoints are protected at the application layer and a partially failed publish cannot expose a mismatched JS/CSS pair or destroy the previously published version.

---

## 11. P1 — Validate theme configuration before CSS generation

**Primary files:**
- src/engine/schema.ts
- src/engine/compileCss.ts
- src/engine/colorEngine.ts
- src/engine/__tests__/

### Evidence in current code

parseThemeConfigJson() performs useful type/default handling, and computeThemeTokens() normalizes many palette color fields. However, some strings are still accepted without domain-specific validation.

A concrete risk is menuItems[].color: imported theme JSON can supply an arbitrary string, and compileCss.ts interpolates it directly into generated CSS in tile/spectrum rules. That field must be a valid supported color value before compilation.

The parser also accepts arbitrary-length names, labels, subtitles, URLs, and custom CSS. Some are later escaped or normalized, but there is no single validation boundary with explicit maximum sizes and allowed URL schemes.

### Required fix

1. Validate every field that is inserted into a CSS declaration, selector, generated HTML string, or URL.
2. Validate menu item colors as accepted color formats before they reach CSS generation.
3. Validate enum-like fields using explicit allowlists rather than accepting arbitrary strings and casting them to BannerLayout, BannerDesign, or LoginLayout.
4. Set sensible length limits for theme names, labels, URLs, subtitles, and custom CSS.
5. Restrict image/logo URLs to explicitly supported schemes. Do not allow arbitrary javascript: URLs.
6. Keep HTML escaping, CSS value validation, selector validation, and URL validation separate.
7. Validate before compilation and return actionable errors. Do not silently produce malformed CSS from invalid imported theme JSON.
8. Preserve backward compatibility for valid existing theme exports.

### Required tests

Import malformed menu color values, unsupported enum values, excessively long strings, unsafe URL schemes, and unusual labels. Verify invalid inputs are rejected or safely normalized before CSS/JS generation.

---

## 12. P2 — Harden CSS comment generation and compact output

**Primary file:** src/engine/compileCss.ts

### Risks to address

1. Theme name and metadata are written into CSS comments. A value containing a CSS comment terminator can break out of the generated comment. Sanitize comment content or omit user-controlled values from comments.
2. compactCss() uses regexes to remove comments and collapse whitespace. Regex-based compaction is not aware of quoted CSS strings, data URLs, or syntax contexts. It can alter meaningful whitespace or comment-like text inside values and custom CSS.
3. buildGradientSpacePreamble() emits a global :root rule outside the theme root. Confirm whether --ag-grad-space must be global. If it is unused, remove it; if required, document why the global custom property is safe and test multi-theme behavior.
4. Several :has() selectors are emitted without an @supports fallback even though the project engineering rules require modern selector support to be guarded or otherwise justified.
5. Progressive opportunity stage styling uses nth-child(5n+...) assumptions. Real pipelines can have different stage counts and additional DOM children. Validate this against varied populated boards or replace with verified stage-aware targeting.

### Required fix

Use a syntax-aware minifier/parser or avoid transforming custom CSS with regexes. Add regression cases containing quoted text, data URLs, embedded comment-like sequences, unusual theme names, :has() support boundaries, and pipelines with variable stage counts.

Do not change visual selectors without fixture/live evidence.

---

## 13. P2 — Improve selector diagnostics

**Primary file:** src/engine/compileJs.ts

### Evidence in current code

diagnose() currently reports matchedCount by counting selector candidates for which document.querySelector() finds at least one element. That is a count of matching selector candidates, not the number of matched DOM elements.

The diagnostic loop also does not isolate invalid selector syntax. One invalid selector can abort the report.

### Required fix

1. Report separate fields for candidate count, matched candidate, matched element count, and expected match behavior.
2. Catch selector syntax errors per candidate and report invalid selectors without stopping the diagnostic.
3. Distinguish unverified, invalid, no match, matched, and unexpectedly ambiguous states.
4. Include route/context and fixture/live-verification context in the result.
5. Make the diagnostics return structured data for future UI display; console output alone is not a selector health panel.

### Acceptance criteria

One invalid selector does not abort the report, and matched counts mean actual DOM elements rather than the number of matching selector strings.

---

## 14. P2 — Protect fixture privacy, provenance, and preview performance

**Primary files:**
- fixtures/classic/
- src/components/preview/fixtures.ts
- src/components/preview/__tests__/fixtures.test.ts
- src/components/preview/PreviewWorkspace.tsx

### Current observations

The five fixtures contain no script tags, inline event-handler attributes, or external HTTP resource references in the current static scan. The common email, long-number, and token-pattern checks also found no matches. Location path occurrences use placeholder-style values. This is a useful baseline, not a complete privacy audit.

The raw fixture HTML totals roughly 465 KB and is imported eagerly into fixtures.ts. Review actual production bundle impact before deciding whether lazy route loading is worthwhile.

### Required fix

1. Add automated fixture checks for emails, phone numbers, user/contact names where identifiable, location IDs, URLs, access tokens, API keys, cookies, and other account-specific values.
2. Keep fixtures free of executable scripts, inline event handlers, and unnecessary external resource loads.
3. Store fixture metadata: capture date, GHL UI/shell, route, account authorization/provenance, sanitization status, and known missing states.
4. Do not expose raw sensitive capture data in test output or logs.
5. Confirm the placeholder-image loader only alters intended blank or agency-logo images.
6. Measure the preview bundle/chunk impact of eager fixture imports. Lazy-load route fixtures only if it materially improves startup and does not make preview behavior inconsistent.

### Acceptance criteria

Fixtures remain sanitized as new captures are added, and developers can tell which GHL shell/version and route each fixture represents.

---

## 15. P2 — Synchronize project documentation with the shipped architecture

**Primary files:**
- README.md
- AGENTS.md
- docs/STATUS.md
- docs/ARCHITECTURE.md
- docs/ROADMAP.md

### Evidence in current docs

README.md still describes the preview as IframePortal + GhlSimulator + seven screens. The simulator and synthetic screen files were deleted in the latest commit.

AGENTS.md still describes GhlSimulator.tsx, simulatorBase.css, and screens/* as the current preview implementation. Its preview gap and known issue #1 still describe the old synthetic preview. It also asks for Classic and New UI fallback chains even though the current documented scope excludes New UI.

The newer STATUS/ARCHITECTURE/ROADMAP documents are closer to the code, but keep their wording precise: fixture-based production CSS is not equivalent to full runtime or live GHL verification.

### Required fix

1. Update README preview architecture and route count to the five Classic fixture routes.
2. Update AGENTS.md file map, preview rules, and known issues to reflect IframePortal + fixtures + ghlBaseline.css.
3. State that runtime JS is not yet executed by the fixture preview.
4. State that ghlBaseline.css approximates GHL styles until computed-style parity proves otherwise.
5. Keep New UI explicitly out of scope until real New UI fixtures and selector evidence are available.
6. Keep docs/STATUS.md, ARCHITECTURE.md, ROADMAP.md, README.md, and AGENTS.md consistent. Avoid duplicating facts differently across documents.

### Acceptance criteria

A new coding agent can read README.md and AGENTS.md and understand the current preview architecture without being directed toward deleted components or obsolete work.

---

## 16. Test and CI requirements

Current package scripts provide typecheck, Vitest, and build commands. There is no configured Playwright/test:e2e script in package.json, and no GitHub Actions workflow was found in the current repository tree.

Add the missing verification in small increments:

1. Keep fast unit tests for schema, color math, compiler output, selectors, and route mappings.
2. Add DOM integration tests for native patch/restore, flyout binding lifecycle, controller reinitialization, and observer behavior.
3. Add Chromium/Playwright fixture tests for real computed styles and DOM behavior.
4. Add CI for dependency installation, typecheck, unit tests, browser tests, and production build.
5. Keep authenticated live-GHL checks opt-in. They must use an authorized test account and must be reported separately from fixture tests.
6. Record test commands and actual outputs in the agent's completion report. Never say tests passed if they were not run.

## 17. Recommended implementation sequence

Do not ask an agent to refactor everything in one pass. Use independent, reviewable changes in this order:

1. **DOM patch manager and restoration** — fix the P0 state corruption risk.
2. **Flyout lifecycle** — remove stale listeners and stale references.
3. **Runtime lifecycle and observer behavior** — root replacement, cleanup, registration semantics.
4. **Selector registry completion** — remove GHL selector drift and correct diagnostics.
5. **Preview verification** — runtime feature coverage, honest preview labels, computed-style browser suite.
6. **Custom CSS compiler and schema validation** — parser-based scoping and safe field validation.
7. **Hosted asset delivery** — content hashes, one CSS source, retry handling.
8. **Server publishing safety** — application-layer auth and consistent JS/CSS publishing.
9. **CSS compaction and selector edge cases** — parser-safe minification, :has() support, variable pipeline stages.
10. **Fixture privacy/performance and docs** — keep captured data safe and all instructions current.
11. **CI gates** — require typecheck, unit tests, browser tests, and build for future changes.

A task may be split further. Do not combine runtime behavior, CSS transformation, server security, and documentation into one unreviewable commit.

---

## 18. Rules for the coding agent

- Start by reading this file and the current implementation. Do not assume previous audit notes are still accurate.
- The current branch uses fixture-based preview. Do not restore the deleted synthetic React simulator.
- Do not change application code during an audit-only task.
- Do not modify GHL's Vue internals, component instances, or renderer.
- Do not invent GHL selectors. Capture/verify them first or leave them UNVERIFIED.
- Do not weaken CSS isolation to make a fixture screenshot look correct.
- Do not use arbitrary global !important rules to bypass selector problems.
- Preserve valid existing theme exports and provide a migration/default when a schema change is required.
- Add regression tests with each behavior change.
- Keep deployment/config changes separate and review their security impact.
- Run npm run typecheck, npm test, and npm run build. Add and run browser tests when implemented.
- Report which commands actually ran, their results, modified files, payload-size changes, and remaining live-GHL verification.
- Do not claim a feature is GHL-verified merely because a static fixture renders.

## 19. Definition of done

The remediation plan is complete when:

- Native GHL DOM patches restore correctly on theme switch, disable, context change, and teardown.
- Flyout handlers always target the current flyout and do not stack.
- Controller registration, observers, history wrappers, and event listeners have deterministic lifecycles.
- Fixture preview uses production CSS and clearly identifies runtime/route gaps.
- Computed-style browser tests verify the supported Classic surfaces.
- GHL selector definitions are centralized, measurable, and evidence-backed.
- Custom CSS is safely parsed/scoped or rejected with a useful error.
- Imported values cannot inject arbitrary CSS through fields intended to be colors or metadata.
- Hosted JS/CSS assets are versioned, not duplicated accidentally, and retry safely.
- Publishing endpoints enforce their own authorization and publish consistent asset versions.
- Fixtures have automated privacy checks and traceable provenance.
- README.md and AGENTS.md describe the actual repository.
- Unit tests, DOM tests, browser tests, typecheck, and production build pass.
- Any remaining behavior requiring a live GHL account is explicitly marked unverified.

**Audit limitation:** This document is based on static repository inspection at the audited commit. No local npm test/build commands or authenticated live-GHL session were executed during this audit. The coding agent must run those checks before claiming implementation success.
