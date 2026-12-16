# AD-IOS Theme Builder — Design Specification

**Date:** 2026-12-16  
**Status:** Approved  
**Target Workspace:** `d:\VSCODE Projects\GHL-Customs`  
**Brand / Product Name:** AD-IOS Theme Builder

---

## 1. Intent & Why

**AD-IOS Theme Builder** is an original, modern GoHighLevel (GHL) white-label theme studio built first for internal use across AD-IOS's agency account and client sub-accounts, with an architectural runway to be productized and sold to other agencies later on an Ubuntu VPS.

It delivers the smooth, visual-card workflow and instant interactive live preview of modern GHL builders—with 100% original branding, templates, icons, and code—while keeping every agency power-tool unlocked and compiling directly into clean, paste-ready **Custom CSS** and **Custom JS** for GHL White Label settings. All theme schema, color/gradient math, selector mappings, and compilers live in a framework-agnostic TypeScript module (`src/engine/`) so a future VPS-hosted `<script>` loader and licensing backend can wrap it without a rewrite.

## 2. Goals, Non-Goals & Anti-Goals

- **Goals:**
  1. Smooth light-mode SaaS builder shell with a 12-section accordion rail (visual thumbnail pickers + live collapsed summaries) and 60fps interactive live preview.
  2. Zero-flicker multi-screen GHL simulator (**Dashboard, Conversations, Calendars, Contacts, Opportunities, Agency, Login**) supporting **Classic** and **New Design Experience** layouts plus **Desktop / Tablet / Mobile** viewports.
  3. Perceptual **Color & Gradient Studio** with automatic WCAG-safe contrast derivation (light/dark sidebar auto-adaptation, hover/tint ramps, multi-stop & Aurora Mesh gradients).
  4. **Multi-theme coexistence** inside GHL's single global Custom CSS/JS boxes (per-theme ID namespacing + Multi-Theme Bundle Export where matching `Location ID` themes override an Agency/All-Sub-Accounts base theme).
  5. Centralized **GHL Selector Registry** with resilient multi-selector fallback chains (Classic + New UI) and `?adios_debug=1` live console diagnostics.
  6. Local **Saved Themes Library** (`localStorage` + JSON import/export + Undo/Redo) and clean Copy/Download Export modal with GHL install instructions.
- **Non-Goals (v1):** No backend/database/auth/paywall/remote `<script>` server yet (v2 VPS); no 15-language/RTL translation dictionary yet; no GHL OAuth/API calls.
- **Anti-Goals:** Preview reload flicker or scroll resets during live edits; unreadable contrast on dark sidebars or gradients; unscoped CSS leaking across client sub-accounts; scattered GHL DOM selectors inside UI components; any copied brand/template assets from reference sites.

## 3. Constraints & Technical Standards

- **Static SPA build (`dist/`):** Vite + React + TypeScript + Tailwind CSS v4, directly hostable on Nginx on Ubuntu VPS.
- **Windows local tooling:** Node `v24.15.0`, Git `2.54.0`; PowerShell ExecutionPolicy blocks `npm.ps1`, so all scripts/commands use `npm.cmd` / `npx.cmd`.
- **Modern Web Standards:**
  - Native `<dialog>` modals (`showModal()`, `overscroll-behavior: contain`, pointer-bounds light-dismiss fallback).
  - Smooth CSS accordion & layout transitions gated by `@media (prefers-reduced-motion: no-preference)`.
  - `in oklab` default for `color-mix()` and neutral gradient blends (avoiding Chromium's `in oklch` low-chroma magenta shift), `@supports (background: linear-gradient(in oklab, white, black))` progressive variable fallback, and ≥4.5:1 text / ≥3:1 icon contrast checked across every gradient stop.

## 4. Approaches Considered

- **Approach 1 (Selected):** Vite + React + TypeScript + Tailwind CSS + Portal-Mounted Same-Origin Iframe Preview + Framework-Agnostic `src/engine/`.
- **Approach 2 (Rejected):** Next.js App Router (SSR hydration friction for 100% client-interactive v1).
- **Approach 3 (Rejected):** Vanilla TS + Web Components (harder state/UI maintenance across 12 panels + multi-screen simulator).

## 5. Architecture & Key Decisions

- **Core Engine (`src/engine/`):** `schema.ts`, `templates.ts` (18 original AD-IOS templates), `colorEngine.ts` (OKLAB/WCAG), `ghlSelectors.ts` (Classic + New UI fallback chains + Preview semantic selectors + Hover Flyout sub-routes), `compileCss.ts`, `compileJs.ts`, `index.ts`.
- **Multi-Theme Coexistence:** Shared `window.__ADIOS_THEME_CONTROLLER__` registry, per-theme `html[data-ag-theme="<themeKey>"]` scoping, exact `Location ID` precedence over `All Sub-Accounts` base theme, and Multi-Theme Bundle Export.
- **Portal-Mounted Live Preview:** `IframePortal.tsx` + `GhlSimulator.tsx` + 7 interactive screens + Section Inspector hover overlay.
- **12 Unlocked Builder Sections:** Template Gallery, Brand Identity, Colors & Gradient Studio, Layout & Effects, Navigation Menu Style, Menu Editor, Welcome Banner, Login Page Studio, Opportunities Board, Buttons & Privacy Tools, Targeting & Scope (with optional hostname restriction for custom app domains), Custom CSS Override (auto-scoped toggle defaulted ON).
