# Repository Guidelines

## Project Structure & Architecture

`src/` contains the React + TypeScript builder. Keep the framework independent compiler in `src/engine/` (no React imports); `src/engine/ghlSelectors.ts` is the single registry for GHL selectors. State lives in `src/state/`, UI in `src/components/`, and captured Classic GHL fixtures in `fixtures/classic/`. Unit tests sit beside code in `__tests__/`; Playwright specs are in `tests/e2e/`. `server/index.mjs` hosts the built app and published scripts. Read `docs/ARCHITECTURE.md` before changing compiler, runtime, or hosting behavior.

The compiled output runs inside GHL's Vue SPA, whose DOM and release cadence we do not control. Keep preview behavior representative of production output and clearly note gaps when fixtures do not cover a change.

## Build, Test, and Development Commands

Run `npm install`, then `npm run dev` for local development. `npm run typecheck` checks TypeScript; `npm test` runs Vitest; `npm run test:watch` runs it interactively. `npm run test:e2e` runs Playwright (install Chromium with `npx playwright install chromium`). `npm run build` typechecks and builds to `dist/`; `npm run preview` serves that build. In PowerShell, use `npm.cmd` if execution policy blocks `npm`.

## Coding & GHL Conventions

Use existing TypeScript/React patterns, 2-space indentation, PascalCase component filenames, and camelCase engine modules. Keep engine code independent of React. Centralize GHL selectors in `ghlSelectors.ts`; add only selectors verified from captured DOM or diagnostics, and prefer stable IDs, data attributes, and ARIA hooks over generated classes. Scope generated CSS to the theme root and use custom properties for theme values. Runtime code must tolerate SPA route changes, stay idempotent, observe narrow DOM regions, and clean up injected nodes. Guard diagnostics behind `adios_debug` and avoid adding globals beyond the documented controller.

## Testing & Verification

Name Vitest files `*.test.ts`/`*.test.tsx` under `__tests__/`; use `tests/e2e/*.spec.ts` for browser behavior and computed styles. For engine or preview changes, run `npm run typecheck`, `npm test`, and `npm run build`; check production CSS/JS output and state any preview or real-GHL coverage gap. No coverage threshold is configured.

## Commits, Pull Requests & Documentation

Recent commits use prefixes such as `feat:`, `fix(runtime):`, `test(e2e):`, and `docs:`. Prefer `<type>(<area>): imperative summary`. PRs should explain behavior and rationale, link issues, list verification and results, and include screenshots for visible UI changes. Update relevant README and `docs/` material in the same change; link to the source of truth instead of duplicating facts.

## Security & Configuration

Keep credentials out of version control; use `.env.example` as the configuration reference. Preserve the public `/scripts/` route and authenticated UI/API split. Treat hosted scripts and publish endpoints as production facing.
