# AD-IOS Theme Builder Implementation Plan

**Goal:** Build AD-IOS Theme Builder, a pure-frontend GoHighLevel white-label theme studio with 12 unlocked customization sections, OKLAB perceptual Color & Gradient Studio, zero-flicker Portal-Mounted multi-screen GHL live preview, Local Theme Library, and Single + Multi-Theme Bundle Custom CSS/JS compiler.

**Tech Stack:** Vite 6, React 19, TypeScript 5, Tailwind CSS v4, Zustand, lucide-react, Vitest.  
**Spec:** `docs/superpowers/specs/2026-12-16-ad-ios-theme-builder-design.md`

## Tasks
- [ ] Task 1: Repo Init, Spec/Plan Docs & Vite/React/Tailwind v4 Scaffolding
- [ ] Task 2: Theme Schema (`src/engine/schema.ts`) & 18 Original Templates (`src/engine/templates.ts`)
- [ ] Task 3: Perceptual Color & Gradient Engine (`src/engine/colorEngine.ts`)
- [ ] Task 4: Centralized GHL Selector Registry & Single/Multi-Theme Compiler
- [ ] Task 5: Zustand Store (`src/state/themeStore.ts`) & Shared UI Primitives (`src/components/ui/`)
- [ ] Task 6: Left Settings Rail & All 12 Unlocked Section Editors
- [ ] Task 7: Portal-Mounted Iframe Preview (`IframePortal`), `PreviewWorkspace` & Interactive Multi-Screen `GhlSimulator`
- [ ] Task 8: Header Bar, Modals (`TemplateModal`, `ExportModal`, `ThemeLibraryModal`, `TourOverlay`) & App Assembly
- [ ] Task 9: End-to-End Live Browser Verification & Visual Polish
