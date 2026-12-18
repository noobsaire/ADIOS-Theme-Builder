# P3 Shared Structural CSS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce compact multi-theme CSS by emitting common structural rules once while preserving each theme's computed styles and feature overrides.

**Architecture:** Split CSS generation into theme token blocks, shared structural rules grouped across bundle roots with `:is()`, and scoped per-theme feature overrides. Keep the single-theme compiler output path compatible and keep all selector sources in `ghlSelectors.ts`.

**Tech Stack:** React + TypeScript project; framework-independent CSS compiler; Vitest; Playwright Chromium.

**Spec:** `docs/superpowers/specs/2026-12-18-shared-structural-css-design.md`

## Global Constraints
- Keep engine code independent of React.
- Keep GHL selectors centralized in `src/engine/ghlSelectors.ts` and use only verified selectors.
- Scope generated CSS to the theme root; retain custom properties for theme values.
- Preserve production CSS behavior in the fixture preview.

## Review Focus
- Theme IDs needing CSS escaping: remain safe after slug normalization.
- Themes with different structural feature settings: per-theme overrides must not leak to sibling themes.
- Empty bundles: continue emitting valid, minimal CSS without malformed selectors.
- Duplicate theme IDs: preserve current last-applicable cascade semantics.
- User custom CSS, including intentionally global CSS: preserve exact scoping behavior.

### Task 1: Share multi-theme structural CSS

**Files:**
- Modify: `src/engine/compileCss.ts`
- Test: `src/engine/__tests__/compiler.test.ts`
- Test: `tests/e2e/computed-styles.spec.ts` (if compiler bundle contract cannot be established with the existing suite alone)
- Modify: `docs/ROADMAP.md`, `docs/STATUS.md`, `docs/ARCHITECTURE.md`

**Interfaces:**
- Consumes: `compileBundleCss(themes: ThemeConfig[], options?: { compact?: boolean }): string`.
- Produces: same public signature; shared structural rules plus per-theme token and override output.

- [x] Add compiler assertions that a multi-theme bundle emits common structural selector groups once, contains one distinct token block per theme, preserves distinct fonts, and keeps conditional overrides scoped to their theme.
- [x] Run the targeted compiler test and confirm the new shared-structure assertion fails against the existing duplicated output.
- [x] Refactor generation into shared structural rules, per-theme token blocks, and per-theme feature overrides. Keep `compileThemeCss()` behavior and custom CSS scoping intact.
- [x] Run targeted compiler tests and verify the structural contract passes.
- [x] Run the existing computed-style and runtime behavior Playwright suites; add coverage for multiple themes only if needed to prove a behavior gap.
- [x] Refresh the roadmap payload measurements with the same five-template sample and note CSS/JS/total deltas.
- [x] Update status and architecture to describe the shared output and P3 completion.
- [x] Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e`; record each result.

## Completion
Report the measured pre/post payload delta, all four gates, login-capture status, and P4 as the next roadmap priority.
