import { createStore, useStore } from 'zustand';
import { AGENCY_BRAND } from '../config/agencyBrand';
import {
  applyTemplatePreservingIdentity,
  createDefaultThemeConfig,
  getTemplateById,
  parseThemeConfigJson,
  slugifyThemeId,
  type SavedThemeRecord,
  type ThemeConfig,
} from '../engine';

export type PreviewRoute =
  | 'dashboard'
  | 'conversations'
  | 'calendars'
  | 'contacts'
  | 'opportunities'
  | 'agency'
  | 'login';

export type GhlLayoutMode = 'classic' | 'modern';
export type ViewportMode = 'desktop' | 'tablet' | 'mobile';

export type SectionId =
  | 'template'
  | 'brand'
  | 'colors'
  | 'layout'
  | 'menuStyle'
  | 'menuEditor'
  | 'welcome'
  | 'login'
  | 'opportunities'
  | 'buttonsPrivacy'
  | 'targeting'
  | 'customCss';

export interface ThemeStoreState {
  config: ThemeConfig;
  past: ThemeConfig[];
  future: ThemeConfig[];
  savedThemes: SavedThemeRecord[];
  activeSavedId: string | null;
  isDirty: boolean;

  previewRoute: PreviewRoute;
  ghlLayout: GhlLayoutMode;
  viewport: ViewportMode;
  inspectorMode: boolean;
  privacyActive: boolean;
  openSectionId: SectionId | null;
  toastMessage: string | null;

  updateConfig: (updater: (prev: ThemeConfig) => ThemeConfig, skipHistory?: boolean) => void;
  setThemeName: (name: string) => void;
  applyTemplate: (templateId: string) => void;
  resetToTemplateColors: () => void;
  undo: () => void;
  redo: () => void;

  saveTheme: (nameOverride?: string) => string;
  saveThemeAs: (name: string) => string;
  loadTheme: (id: string) => void;
  duplicateTheme: (id: string) => string | null;
  deleteTheme: (id: string) => void;
  importThemeJson: (raw: string) => { ok: boolean; error?: string };

  setOpenSection: (section: SectionId | null) => void;
  setPreviewRoute: (route: PreviewRoute) => void;
  setGhlLayout: (layout: GhlLayoutMode) => void;
  setViewport: (viewport: ViewportMode) => void;
  toggleInspector: () => void;
  togglePrivacy: () => void;
  showToast: (msg: string | null) => void;
}

const MAX_HISTORY = 40;

function readSavedLibrary(): SavedThemeRecord[] {
  try {
    if (typeof globalThis.localStorage === 'undefined') return [];
    const raw = globalThis.localStorage.getItem(AGENCY_BRAND.storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SavedThemeRecord[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object' && typeof item.id === 'string' && item.config) {
        const validated = parseThemeConfigJson(JSON.stringify(item.config));
        if (validated.ok) {
          out.push({
            id: item.id,
            updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
            config: validated.config,
          });
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

function writeSavedLibrary(records: SavedThemeRecord[]) {
  try {
    if (typeof globalThis.localStorage === 'undefined') return;
    globalThis.localStorage.setItem(AGENCY_BRAND.storageKey, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function makeUniqueId(base: string, existingIds: Set<string>): string {
  const slug = slugifyThemeId(base, 'adios-theme');
  if (!existingIds.has(slug)) return slug;
  let counter = 2;
  while (existingIds.has(`${slug}-${counter}`)) {
    counter += 1;
  }
  return `${slug}-${counter}`;
}

export function createThemeStore() {
  const initialLibrary = readSavedLibrary();

  return createStore<ThemeStoreState>((set, get) => ({
    config: createDefaultThemeConfig(),
    past: [],
    future: [],
    savedThemes: initialLibrary,
    activeSavedId: null,
    isDirty: false,

    previewRoute: 'dashboard',
    ghlLayout: 'classic',
    viewport: 'desktop',
    inspectorMode: false,
    privacyActive: false,
    openSectionId: 'colors',
    toastMessage: null,

    updateConfig: (updater, skipHistory = false) => {
      const prev = get().config;
      const next = updater(prev);
      if (next === prev) return;
      set((state) => ({
        config: next,
        past: skipHistory ? state.past : [...state.past.slice(-(MAX_HISTORY - 1)), prev],
        future: skipHistory ? state.future : [],
        isDirty: true,
      }));
    },

    setThemeName: (name) => {
      get().updateConfig((prev) => ({
        ...prev,
        name,
        id: slugifyThemeId(name, prev.id),
      }));
    },

    applyTemplate: (templateId) => {
      const tpl = getTemplateById(templateId);
      if (!tpl) return;
      get().updateConfig((prev) => applyTemplatePreservingIdentity(prev, tpl));
      get().showToast(`Applied template: ${tpl.name}`);
    },

    resetToTemplateColors: () => {
      const tpl = getTemplateById(get().config.templateId);
      if (!tpl) return;
      get().updateConfig((prev) => ({
        ...prev,
        palette: { ...tpl.patch.palette },
        gradient: { ...tpl.patch.gradient },
      }));
      get().showToast(`Reset colors to ${tpl.name}`);
    },

    undo: () => {
      const { past, config, future } = get();
      if (past.length === 0) return;
      const previous = past[past.length - 1];
      set({
        config: previous,
        past: past.slice(0, -1),
        future: [config, ...future].slice(0, MAX_HISTORY),
        isDirty: true,
      });
    },

    redo: () => {
      const { past, config, future } = get();
      if (future.length === 0) return;
      const next = future[0];
      set({
        config: next,
        past: [...past, config].slice(-MAX_HISTORY),
        future: future.slice(1),
        isDirty: true,
      });
    },

    saveTheme: (nameOverride) => {
      const { config, savedThemes, activeSavedId } = get();
      const name = (nameOverride ?? config.name).trim() || 'Untitled Theme';
      const now = new Date().toISOString();

      if (activeSavedId && savedThemes.some((t) => t.id === activeSavedId)) {
        const updatedConfig: ThemeConfig = { ...config, name, id: activeSavedId };
        const nextList = savedThemes.map((rec) =>
          rec.id === activeSavedId ? { id: activeSavedId, updatedAt: now, config: updatedConfig } : rec
        );
        writeSavedLibrary(nextList);
        set({ config: updatedConfig, savedThemes: nextList, isDirty: false });
        get().showToast(`Saved "${name}"`);
        return activeSavedId;
      }

      const existingIds = new Set(savedThemes.map((t) => t.id));
      const newId = makeUniqueId(config.id || name, existingIds);
      const savedConfig: ThemeConfig = { ...config, id: newId, name };
      const nextList: SavedThemeRecord[] = [
        { id: newId, updatedAt: now, config: savedConfig },
        ...savedThemes,
      ];
      writeSavedLibrary(nextList);
      set({ config: savedConfig, savedThemes: nextList, activeSavedId: newId, isDirty: false });
      get().showToast(`Saved "${name}" to library`);
      return newId;
    },

    saveThemeAs: (name) => {
      const { config, savedThemes } = get();
      const trimmed = name.trim() || `${config.name} Copy`;
      const existingIds = new Set(savedThemes.map((t) => t.id));
      const newId = makeUniqueId(trimmed, existingIds);
      const savedConfig: ThemeConfig = { ...config, id: newId, name: trimmed };
      const nextList: SavedThemeRecord[] = [
        { id: newId, updatedAt: new Date().toISOString(), config: savedConfig },
        ...savedThemes,
      ];
      writeSavedLibrary(nextList);
      set({ config: savedConfig, savedThemes: nextList, activeSavedId: newId, isDirty: false });
      get().showToast(`Saved as "${trimmed}"`);
      return newId;
    },

    loadTheme: (id) => {
      const found = get().savedThemes.find((t) => t.id === id);
      if (!found) return;
      set((state) => ({
        config: JSON.parse(JSON.stringify(found.config)) as ThemeConfig,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), state.config],
        future: [],
        activeSavedId: found.id,
        isDirty: false,
      }));
      get().showToast(`Loaded "${found.config.name}"`);
    },

    duplicateTheme: (id) => {
      const { savedThemes } = get();
      const source = savedThemes.find((t) => t.id === id);
      if (!source) return null;
      const existingIds = new Set(savedThemes.map((t) => t.id));
      const copyName = `${source.config.name} Copy`;
      const newId = makeUniqueId(copyName, existingIds);
      const cloned: ThemeConfig = {
        ...(JSON.parse(JSON.stringify(source.config)) as ThemeConfig),
        id: newId,
        name: copyName,
      };
      const nextList: SavedThemeRecord[] = [
        { id: newId, updatedAt: new Date().toISOString(), config: cloned },
        ...savedThemes,
      ];
      writeSavedLibrary(nextList);
      set({ savedThemes: nextList });
      get().showToast(`Duplicated "${source.config.name}"`);
      return newId;
    },

    deleteTheme: (id) => {
      const { savedThemes, activeSavedId } = get();
      const nextList = savedThemes.filter((t) => t.id !== id);
      writeSavedLibrary(nextList);
      set({
        savedThemes: nextList,
        activeSavedId: activeSavedId === id ? null : activeSavedId,
      });
      get().showToast('Removed theme from library');
    },

    importThemeJson: (raw) => {
      const res = parseThemeConfigJson(raw);
      if (!res.ok) return { ok: false, error: res.error };
      set((state) => ({
        config: res.config,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), state.config],
        future: [],
        activeSavedId: null,
        isDirty: true,
      }));
      get().showToast(`Imported "${res.config.name}"`);
      return { ok: true };
    },

    setOpenSection: (section) => {
      set((state) => {
        const nextOpen = state.openSectionId === section ? null : section;
        let nextRoute = state.previewRoute;
        if (nextOpen === 'opportunities') nextRoute = 'opportunities';
        else if (nextOpen === 'login') nextRoute = 'login';
        else if (nextOpen === 'welcome') nextRoute = 'dashboard';
        return { openSectionId: nextOpen, previewRoute: nextRoute };
      });
    },

    setPreviewRoute: (route) => set({ previewRoute: route }),
    setGhlLayout: (layout) => set({ ghlLayout: layout }),
    setViewport: (viewport) => set({ viewport }),
    toggleInspector: () => set((s) => ({ inspectorMode: !s.inspectorMode })),
    togglePrivacy: () => set((s) => ({ privacyActive: !s.privacyActive })),
    showToast: (msg) => set({ toastMessage: msg }),
  }));
}

const singletonStore = createThemeStore();

export function useThemeStore(): ThemeStoreState;
export function useThemeStore<T>(selector: (state: ThemeStoreState) => T): T;
export function useThemeStore<T>(selector?: (state: ThemeStoreState) => T) {
  return useStore(singletonStore, selector as (state: ThemeStoreState) => T);
}
