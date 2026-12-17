import { beforeEach, describe, expect, it } from 'vitest';
import { createThemeStore } from '../themeStore';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

describe('themeStore', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: ReturnType<typeof createMemoryStorage> }).localStorage =
      createMemoryStorage();
  });

  it('supports updateConfig, undo, and redo cleanly', () => {
    const store = createThemeStore();
    const initialPrimary = store.getState().config.palette.primary;

    store.getState().updateConfig((draft) => ({
      ...draft,
      palette: { ...draft.palette, primary: '#10B981' },
    }));

    expect(store.getState().config.palette.primary).toBe('#10B981');
    expect(store.getState().isDirty).toBe(true);
    expect(store.getState().past.length).toBe(1);

    store.getState().undo();
    expect(store.getState().config.palette.primary).toBe(initialPrimary);
    expect(store.getState().future.length).toBe(1);

    store.getState().redo();
    expect(store.getState().config.palette.primary).toBe('#10B981');
  });

  it('persists saveTheme, duplicateTheme, loadTheme, and deleteTheme in localStorage', () => {
    const store = createThemeStore();
    store.getState().setThemeName('Agency Flagship');
    const savedId = store.getState().saveTheme();
    expect(store.getState().savedThemes.length).toBe(1);
    expect(store.getState().isDirty).toBe(false);

    const dupId = store.getState().duplicateTheme(savedId);
    expect(dupId).toBeTruthy();
    expect(store.getState().savedThemes.length).toBe(2);

    // Reload fresh store from localStorage
    const rehydrated = createThemeStore();
    expect(rehydrated.getState().savedThemes.length).toBe(2);

    rehydrated.getState().loadTheme(savedId);
    expect(rehydrated.getState().config.name).toBe('Agency Flagship');

    rehydrated.getState().deleteTheme(savedId);
    expect(rehydrated.getState().savedThemes.length).toBe(1);
  });

  it('recovers gracefully from corrupted localStorage data', () => {
    globalThis.localStorage.setItem('adios_theme_library_v1', '{broken-json');
    const store = createThemeStore();
    expect(store.getState().savedThemes).toEqual([]);
    expect(store.getState().config.schemaVersion).toBe(1);
  });

  it('auto-navigates previewRoute when opening context-aware accordion sections', () => {
    const store = createThemeStore();
    store.getState().setOpenSection('opportunities');
    expect(store.getState().previewRoute).toBe('opportunities');

    // Login has no captured fixture yet, so opening it preserves the current fixture route
    store.getState().setOpenSection('login');
    expect(store.getState().previewRoute).toBe('opportunities');

    store.getState().setOpenSection('welcome');
    expect(store.getState().previewRoute).toBe('dashboard');
  });
});
