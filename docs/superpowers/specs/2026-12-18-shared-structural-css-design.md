# Shared Structural CSS Design

## Intent
Reduce repeated rules in compact multi-theme CSS bundles before P4 versions hosted assets, while keeping the CSS behavior each configured theme currently produces.

## Goals
- Emit shared structural selectors and declarations once for a compiled theme bundle, scoped to its theme roots.
- Keep per-theme token values and feature-dependent overrides isolated to their theme.
- Preserve single-theme CSS semantics and multi-theme behavior across the shipped template and configuration options.
- Record comparable pre/post payload measurements and run typecheck, unit, production build, and Playwright gates.

## Non-goals
- Change runtime selection, hosted delivery, cache keys, or CSS duplication between hosted JS and CSS; those belong to P4.
- Change GHL selector definitions or add unverified selectors.
- Capture the unauthenticated login view when it requires separate access setup.

## Constraints
- Compiler code stays framework-independent.
- All generated selectors remain scoped under `html[data-ag-theme]` except user-selected global custom CSS.
- Keep preview on production compiler output and retain the five Classic fixtures as the coverage boundary.

## Approaches
1. Share structural selectors and variable-driven declarations, leaving tokens and conditional feature overrides theme-scoped (selected). This directly removes repeated output while retaining configured differences.
2. Generate one full stylesheet per theme and post-process/deduplicate textually. Rejected because string-level deduplication is fragile and cannot merge declarations that differ only by token values.
3. Move all theme styles to a static external CSS file. Rejected for P3 because it changes delivery and versioning, which P4 owns.

## Builder choices
Use theme-root grouping with `:is()` where multiple bundle roots share a structural rule, and CSS custom properties for values that vary by theme. Keep option-dependent selector/declaration blocks in the per-theme override output. Use existing compiler and Playwright coverage, adding assertions where current tests do not prove the bundle contract.
