import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDefaultAgencyConfig,
  createDefaultThemeConfig,
  type ThemeConfig,
} from '../../engine';
import { AgencyApiError, fetchBootstrap } from '../../api/agencyApi';
import {
  createThemeStore,
  selectHasUnpublishedEdits,
  selectIsPersistedOnServer,
  selectThemeHasUnpublishedEdits,
} from '../themeStore';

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
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    (globalThis as unknown as { localStorage: ReturnType<typeof createMemoryStorage> }).localStorage =
      createMemoryStorage();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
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

  it('keeps config.id immutable when setThemeName renames a draft or server-loaded theme', () => {
    const store = createThemeStore();
    const initialId = store.getState().config.id;
    store.getState().setThemeName('Maximus');
    expect(store.getState().config.name).toBe('Maximus');
    expect(store.getState().config.id).toBe(initialId);

    const serverCfg: ThemeConfig = {
      ...createDefaultThemeConfig(),
      id: 'thm-a1b2c3d4',
      name: 'Original Server Theme',
    };
    globalThis.localStorage.setItem(
      'adios_theme_library_v1',
      JSON.stringify([
        { id: 'thm-a1b2c3d4', updatedAt: '2026-12-18T01:00:00.000Z', config: serverCfg },
      ])
    );
    const loadedStore = createThemeStore();
    loadedStore.getState().loadTheme('thm-a1b2c3d4');
    loadedStore.getState().setThemeName('Maximus Prime');
    expect(loadedStore.getState().config.name).toBe('Maximus Prime');
    expect(loadedStore.getState().config.id).toBe('thm-a1b2c3d4');
  });

  it('switches workspaceMode and synchronizes previewRoute between agency and subaccount modes', () => {
    const store = createThemeStore();
    expect(store.getState().workspaceMode).toBe('subaccount');
    expect(store.getState().previewRoute).toBe('dashboard');

    store.getState().setPreviewRoute('contacts');
    store.getState().setWorkspaceMode('agency');
    expect(store.getState().workspaceMode).toBe('agency');
    expect(store.getState().previewRoute).toBe('login');

    store.getState().setWorkspaceMode('subaccount');
    expect(store.getState().workspaceMode).toBe('subaccount');
    expect(store.getState().previewRoute).toBe('dashboard');

    store.getState().setWorkspaceMode('agency');
    store.getState().setPreviewRoute('opportunities');
    store.getState().setWorkspaceMode('subaccount');
    expect(store.getState().previewRoute).toBe('opportunities');
  });

  it('hydrates from /api/bootstrap, detects unmigrated localStorage themes, and degrades gracefully offline', async () => {
    const legacyOnly = { ...createDefaultThemeConfig(), id: 'legacy-alpha', name: 'Legacy Alpha' };
    const alreadyImported = {
      ...createDefaultThemeConfig(),
      id: 'local-dup-id',
      name: 'Nebula Prod',
    };
    globalThis.localStorage.setItem(
      'adios_theme_library_v1',
      JSON.stringify([
        { id: legacyOnly.id, updatedAt: '2026-12-17T10:00:00.000Z', config: legacyOnly },
        { id: alreadyImported.id, updatedAt: '2026-12-17T11:00:00.000Z', config: alreadyImported },
      ])
    );

    const serverCfg = { ...createDefaultThemeConfig(), id: 'thm-1000aaaa', name: 'Nebula Prod' };
    const agencyCfg = createDefaultAgencyConfig();
    agencyCfg.applyToLogin = true;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe('/api/bootstrap');
      return new Response(
        JSON.stringify({
          ok: true,
          agency: {
            id: 'default',
            slug: 'ad-ios',
            name: 'AD-IOS Digital',
            ghlCompanyId: 'COMP_1',
            agencyConfig: agencyCfg,
            lastDeployedAt: '2026-12-18T02:00:00.000Z',
            lastRuntimeHash: 'abc123def456',
            lastTargetSummary: '1 sub-account',
            createdAt: '2026-12-18T00:00:00.000Z',
            updatedAt: '2026-12-18T02:00:00.000Z',
          },
          themes: [
            {
              id: 'thm-1000aaaa',
              agencyId: 'default',
              name: 'Nebula Prod',
              config: serverCfg,
              createdAt: '2026-12-18T00:10:00.000Z',
              updatedAt: '2026-12-18T01:00:00.000Z',
              assignedLocationIds: ['LOC_1'],
              assignedLocationCount: 1,
            },
          ],
          locations: [
            {
              agencyId: 'default',
              locationId: 'LOC_1',
              name: 'Alpha Dental',
              email: 'alpha@example.com',
              source: 'ghl',
              isActive: true,
              syncedAt: '2026-12-18T01:00:00.000Z',
              assignedThemeId: 'thm-1000aaaa',
              assignedThemeName: 'Nebula Prod',
            },
          ],
          assignments: [
            {
              agencyId: 'default',
              locationId: 'LOC_1',
              themeId: 'thm-1000aaaa',
              themeName: 'Nebula Prod',
              assignedAt: '2026-12-18T02:00:00.000Z',
            },
          ],
          deployment: {
            slug: 'ad-ios',
            scriptUrl: 'https://themes.ad-ios.com/scripts/ad-ios.js',
            runtimeHash: 'abc123def456',
            runtimeFilename: 'ad-ios.runtime.abc123def456.js',
            targetSummary: '1 sub-account',
            deployedAt: '2026-12-18T02:00:00.000Z',
            themeCount: 1,
            assignedLocationCount: 1,
            themeAssets: [
              {
                themeKey: 'thm-1000aaaa',
                filename: 'ad-ios.thm-1000aaaa.112233445566.css',
                cssHash: '112233445566',
                bytes: 1200,
              },
            ],
            loaders: {
              ghlJs: '/* loader */',
              splitSnippet: '/* split */',
              scriptTag: '<script src="https://themes.ad-ios.com/scripts/ad-ios.js"></script>',
            },
          },
          ghlConfigured: true,
          storageMode: 'postgres',
          publicBaseUrl: 'https://themes.ad-ios.com',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const store = createThemeStore();
    const res = await store.getState().hydrateFromServer();
    expect(res.ok).toBe(true);

    const state = store.getState();
    expect(state.apiOnline).toBe(true);
    expect(state.loadingBootstrap).toBe(false);
    expect(state.storageMode).toBe('postgres');
    expect(state.ghlConfigured).toBe(true);
    expect(state.publicBaseUrl).toBe('https://themes.ad-ios.com');
    expect(state.agency?.slug).toBe('ad-ios');
    expect(state.agencyConfig.applyToLogin).toBe(true);
    expect(state.savedThemes).toHaveLength(1);
    expect(state.savedThemes[0].id).toBe('thm-1000aaaa');
    expect(state.savedThemes[0].assignedLocationIds).toEqual(['LOC_1']);
    expect(state.savedThemes[0].assignedLocationCount).toBe(1);
    expect(state.savedThemes[0].updatedAtIso).toBe('2026-12-18T01:00:00.000Z');
    expect(state.locations).toHaveLength(1);
    expect(state.assignments).toHaveLength(1);
    expect(state.deployment?.runtimeHash).toBe('abc123def456');
    expect(state.legacyLocalThemes.map((t) => t.config.name)).toEqual(['Legacy Alpha']);
    expect(selectHasUnpublishedEdits(state)).toBe(false);

    // Offline / non-JSON Vite HTML fallback degrades gracefully
    globalThis.fetch = vi.fn(async () => {
      return new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });
    }) as typeof fetch;

    await expect(fetchBootstrap()).rejects.toBeInstanceOf(AgencyApiError);

    const offlineStore = createThemeStore();
    const offlineRes = await offlineStore.getState().hydrateFromServer();
    expect(offlineRes.ok).toBe(false);
    expect(offlineStore.getState().apiOnline).toBe(false);
    expect(offlineStore.getState().storageMode).toBe('local');
    expect(offlineStore.getState().loadingBootstrap).toBe(false);

    offlineStore.getState().setThemeName('Offline Draft');
    const fallbackSave = await offlineStore.getState().saveThemeToServer();
    expect(fallbackSave.ok).toBe(true);
    // 2 pre-seeded localStorage items + 1 newly saved offline draft
    expect(offlineStore.getState().savedThemes).toHaveLength(3);
  });

  it('saveThemeToServer creates, updates, handles 409 DUPLICATE_NAME without corrupting state, and supports saveAs + duplicate', async () => {
    const existingCfg = { ...createDefaultThemeConfig(), id: 'thm-existing1', name: 'Existing Alpha' };
    let createdCounter = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url === '/api/bootstrap' && method === 'GET') {
        return new Response(
          JSON.stringify({
            ok: true,
            agency: {
              id: 'default',
              slug: 'ad-ios',
              name: 'AD-IOS Digital',
              ghlCompanyId: '',
              agencyConfig: createDefaultAgencyConfig(),
              lastDeployedAt: null,
              lastRuntimeHash: null,
              lastTargetSummary: '',
              createdAt: '2026-12-18T00:00:00.000Z',
              updatedAt: '2026-12-18T00:00:00.000Z',
            },
            themes: [
              {
                id: 'thm-existing1',
                agencyId: 'default',
                name: 'Existing Alpha',
                config: existingCfg,
                createdAt: '2026-12-18T00:00:00.000Z',
                updatedAt: '2026-12-18T00:00:00.000Z',
                assignedLocationIds: [],
                assignedLocationCount: 0,
              },
            ],
            locations: [],
            assignments: [],
            deployment: {
              slug: 'ad-ios',
              scriptUrl: 'https://themes.ad-ios.com/scripts/ad-ios.js',
              runtimeHash: null,
              runtimeFilename: null,
              targetSummary: '',
              deployedAt: null,
              themeCount: 0,
              assignedLocationCount: 0,
              themeAssets: [],
              loaders: { ghlJs: '', splitSnippet: '', scriptTag: '' },
            },
            ghlConfigured: false,
            storageMode: 'postgres',
            publicBaseUrl: 'https://themes.ad-ios.com',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/themes' && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        if (String(body.name).toLowerCase() === 'existing alpha') {
          return new Response(
            JSON.stringify({
              ok: false,
              error: 'A theme named "Existing Alpha" already exists.',
              code: 'DUPLICATE_NAME',
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } }
          );
        }
        createdCounter += 1;
        const newId = `thm-created${createdCounter}`;
        return new Response(
          JSON.stringify({
            ok: true,
            theme: {
              id: newId,
              agencyId: 'default',
              name: body.name,
              config: { ...body.config, id: newId, name: body.name },
              createdAt: '2026-12-18T01:00:00.000Z',
              updatedAt: '2026-12-18T01:00:00.000Z',
              assignedLocationIds: [],
              assignedLocationCount: 0,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/themes/thm-created1' && method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        if (String(body.name).toLowerCase() === 'existing alpha') {
          return new Response(
            JSON.stringify({
              ok: false,
              error: 'A theme named "Existing Alpha" already exists.',
              code: 'DUPLICATE_NAME',
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            ok: true,
            theme: {
              id: 'thm-created1',
              agencyId: 'default',
              name: body.name,
              config: { ...body.config, id: 'thm-created1', name: body.name },
              createdAt: '2026-12-18T01:00:00.000Z',
              updatedAt: '2026-12-18T02:00:00.000Z',
              assignedLocationIds: [],
              assignedLocationCount: 0,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    }) as typeof fetch;

    const store = createThemeStore();
    await store.getState().hydrateFromServer();

    expect(selectIsPersistedOnServer(store.getState())).toBe(false);

    // 1. Create new theme from draft -> adopts server-generated immutable ID
    store.getState().setThemeName('Maximus Draft');
    const createRes = await store.getState().saveThemeToServer();
    expect(createRes.ok).toBe(true);
    expect(store.getState().config.id).toBe('thm-created1');
    expect(store.getState().activeSavedId).toBe('thm-created1');
    expect(store.getState().isDirty).toBe(false);
    expect(store.getState().isPersistedOnServer).toBe(true);
    expect(store.getState().savedThemes).toHaveLength(2);

    // Undo after create must preserve server immutable ID
    store.getState().undo();
    expect(store.getState().config.id).toBe('thm-created1');
    store.getState().redo();

    // 2. Rename & update existing theme -> PUT keeps immutable ID
    store.getState().setThemeName('Maximus Updated');
    expect(store.getState().config.id).toBe('thm-created1');
    const updateRes = await store.getState().saveThemeToServer();
    expect(updateRes.ok).toBe(true);
    expect(store.getState().config.id).toBe('thm-created1');
    expect(store.getState().config.name).toBe('Maximus Updated');
    expect(store.getState().isDirty).toBe(false);

    // 3. 409 DUPLICATE_NAME does NOT corrupt store state
    const snapshotConfig = structuredClone(store.getState().config);
    const snapshotThemes = structuredClone(store.getState().savedThemes);
    const conflictRes = await store.getState().saveThemeToServer('Existing Alpha');
    expect(conflictRes).toMatchObject({
      ok: false,
      status: 409,
      code: 'DUPLICATE_NAME',
    });
    expect(store.getState().config).toEqual(snapshotConfig);
    expect(store.getState().savedThemes).toEqual(snapshotThemes);

    // 4. saveThemeAsToServer creates new ID and switches active theme
    const saveAsRes = await store.getState().saveThemeAsToServer('Maximus Clone');
    expect(saveAsRes.ok).toBe(true);
    expect(store.getState().config.id).toBe('thm-created2');
    expect(store.getState().config.name).toBe('Maximus Clone');
    expect(store.getState().savedThemes).toHaveLength(3);

    // 5. duplicateThemeOnServer duplicates with "<name> Copy" and loads into editor
    const dupRes = await store.getState().duplicateThemeOnServer('thm-existing1');
    expect(dupRes.ok).toBe(true);
    expect(store.getState().config.id).toBe('thm-created3');
    expect(store.getState().config.name).toBe('Existing Alpha Copy');
    expect(store.getState().savedThemes).toHaveLength(4);
  });

  it('deployThemeToLocations, resetLocationToDefault, deleteThemeOnServer, and agency/location actions update state cleanly', async () => {
    const theme1 = { ...createDefaultThemeConfig(), id: 'thm-111', name: 'Agency Base' };
    const captured: {
      deployBody?: Record<string, unknown>;
      agencyConfigBody?: Record<string, unknown>;
    } = {};

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url === '/api/bootstrap' && method === 'GET') {
        return new Response(
          JSON.stringify({
            ok: true,
            agency: {
              id: 'default',
              slug: 'ad-ios',
              name: 'AD-IOS Digital',
              ghlCompanyId: 'COMP_1',
              agencyConfig: createDefaultAgencyConfig(),
              lastDeployedAt: null,
              lastRuntimeHash: null,
              lastTargetSummary: '',
              createdAt: '2026-12-18T00:00:00.000Z',
              updatedAt: '2026-12-18T00:00:00.000Z',
            },
            themes: [
              {
                id: 'thm-111',
                agencyId: 'default',
                name: 'Agency Base',
                config: theme1,
                createdAt: '2026-12-18T00:00:00.000Z',
                updatedAt: '2026-12-18T00:00:00.000Z',
                assignedLocationIds: [],
                assignedLocationCount: 0,
              },
            ],
            locations: [
              {
                agencyId: 'default',
                locationId: 'LOC_1',
                name: 'Alpha Dental',
                email: 'a@test.com',
                source: 'ghl',
                isActive: true,
                syncedAt: '2026-12-18T00:00:00.000Z',
                assignedThemeId: null,
                assignedThemeName: null,
              },
              {
                agencyId: 'default',
                locationId: 'LOC_2',
                name: 'Beta Spa',
                email: 'b@test.com',
                source: 'ghl',
                isActive: true,
                syncedAt: '2026-12-18T00:00:00.000Z',
                assignedThemeId: null,
                assignedThemeName: null,
              },
            ],
            assignments: [],
            deployment: {
              slug: 'ad-ios',
              scriptUrl: 'https://themes.ad-ios.com/scripts/ad-ios.js',
              runtimeHash: null,
              runtimeFilename: null,
              targetSummary: '',
              deployedAt: null,
              themeCount: 0,
              assignedLocationCount: 0,
              themeAssets: [],
              loaders: { ghlJs: '', splitSnippet: '', scriptTag: '' },
            },
            ghlConfigured: true,
            storageMode: 'postgres',
            publicBaseUrl: 'https://themes.ad-ios.com',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/locations/sync' && method === 'POST') {
        return new Response(
          JSON.stringify({
            ok: true,
            syncedCount: 2,
            locations: [
              {
                agencyId: 'default',
                locationId: 'LOC_1',
                name: 'Alpha Dental',
                email: 'a@test.com',
                source: 'ghl',
                isActive: true,
                syncedAt: '2026-12-18T01:00:00.000Z',
                assignedThemeId: null,
                assignedThemeName: null,
              },
              {
                agencyId: 'default',
                locationId: 'LOC_2',
                name: 'Beta Spa',
                email: 'b@test.com',
                source: 'ghl',
                isActive: true,
                syncedAt: '2026-12-18T01:00:00.000Z',
                assignedThemeId: null,
                assignedThemeName: null,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/locations' && method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const newLoc = {
          agencyId: 'default',
          locationId: body.locationId,
          name: body.name || body.locationId,
          email: '',
          source: 'manual',
          isActive: true,
          syncedAt: '2026-12-18T01:10:00.000Z',
          assignedThemeId: null,
          assignedThemeName: null,
        };
        return new Response(
          JSON.stringify({
            ok: true,
            location: newLoc,
            locations: [newLoc],
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/agency/config' && method === 'PUT') {
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        captured.agencyConfigBody = parsedBody;
        return new Response(
          JSON.stringify({
            ok: true,
            agency: {
              id: 'default',
              slug: 'ad-ios',
              name: 'AD-IOS Digital',
              ghlCompanyId: 'COMP_1',
              agencyConfig: parsedBody.agencyConfig,
              lastDeployedAt: '2026-12-18T01:20:00.000Z',
              lastRuntimeHash: 'hash999',
              lastTargetSummary: 'Agency Login',
              createdAt: '2026-12-18T00:00:00.000Z',
              updatedAt: '2026-12-18T01:20:00.000Z',
            },
            deployed: true,
            deployment: {
              slug: 'ad-ios',
              scriptUrl: 'https://themes.ad-ios.com/scripts/ad-ios.js',
              runtimeHash: 'hash999',
              runtimeFilename: 'ad-ios.runtime.hash999.js',
              targetSummary: 'Agency Login',
              deployedAt: '2026-12-18T01:20:00.000Z',
              themeCount: 1,
              assignedLocationCount: 0,
              themeAssets: [],
              loaders: { ghlJs: '', splitSnippet: '', scriptTag: '' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/agency/deploy' && method === 'POST') {
        const parsedDeploy = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        captured.deployBody = parsedDeploy;
        const isUnassign = Array.isArray(parsedDeploy.unassignLocationIds);
        const remainingIds = isUnassign ? ['LOC_2'] : ['LOC_1', 'LOC_2'];
        return new Response(
          JSON.stringify({
            ok: true,
            agency: {
              id: 'default',
              slug: 'ad-ios',
              name: 'AD-IOS Digital',
              ghlCompanyId: 'COMP_1',
              agencyConfig: createDefaultAgencyConfig(),
              lastDeployedAt: '2026-12-18T02:00:00.000Z',
              lastRuntimeHash: isUnassign ? 'hash-unassign' : 'hash-assign',
              lastTargetSummary: `${remainingIds.length} sub-accounts`,
              createdAt: '2026-12-18T00:00:00.000Z',
              updatedAt: '2026-12-18T02:00:00.000Z',
            },
            themes: [
              {
                id: 'thm-111',
                agencyId: 'default',
                name: 'Agency Base',
                config: theme1,
                createdAt: '2026-12-18T00:00:00.000Z',
                updatedAt: '2026-12-18T00:00:00.000Z',
                assignedLocationIds: remainingIds,
                assignedLocationCount: remainingIds.length,
              },
            ],
            locations: [
              {
                agencyId: 'default',
                locationId: 'LOC_1',
                name: 'Alpha Dental',
                email: 'a@test.com',
                source: 'ghl',
                isActive: true,
                syncedAt: '2026-12-18T01:00:00.000Z',
                assignedThemeId: isUnassign ? null : 'thm-111',
                assignedThemeName: isUnassign ? null : 'Agency Base',
              },
              {
                agencyId: 'default',
                locationId: 'LOC_2',
                name: 'Beta Spa',
                email: 'b@test.com',
                source: 'ghl',
                isActive: true,
                syncedAt: '2026-12-18T01:00:00.000Z',
                assignedThemeId: 'thm-111',
                assignedThemeName: 'Agency Base',
              },
            ],
            assignments: remainingIds.map((locId) => ({
              agencyId: 'default',
              locationId: locId,
              themeId: 'thm-111',
              themeName: 'Agency Base',
              assignedAt: '2026-12-18T02:00:00.000Z',
            })),
            deployment: {
              slug: 'ad-ios',
              scriptUrl: 'https://themes.ad-ios.com/scripts/ad-ios.js',
              runtimeHash: isUnassign ? 'hash-unassign' : 'hash-assign',
              runtimeFilename: `ad-ios.runtime.${isUnassign ? 'hash-unassign' : 'hash-assign'}.js`,
              targetSummary: `${remainingIds.length} sub-accounts`,
              deployedAt: '2026-12-18T02:00:00.000Z',
              themeCount: 1,
              assignedLocationCount: remainingIds.length,
              themeAssets: [],
              loaders: { ghlJs: '', splitSnippet: '', scriptTag: '' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/themes/thm-111' && method === 'DELETE') {
        return new Response(
          JSON.stringify({
            ok: true,
            deleted: true,
            affectedLocationIds: ['LOC_2'],
            redeployed: true,
            assignments: [],
            deployment: {
              slug: 'ad-ios',
              scriptUrl: 'https://themes.ad-ios.com/scripts/ad-ios.js',
              runtimeHash: 'hash-empty',
              runtimeFilename: 'ad-ios.runtime.hash-empty.js',
              targetSummary: '0 sub-accounts',
              deployedAt: '2026-12-18T03:00:00.000Z',
              themeCount: 0,
              assignedLocationCount: 0,
              themeAssets: [],
              loaders: { ghlJs: '', splitSnippet: '', scriptTag: '' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    }) as typeof fetch;

    const store = createThemeStore();
    await store.getState().hydrateFromServer();

    // Sync GHL & add manual location
    const syncRes = await store.getState().syncGhlLocations();
    expect(syncRes.ok).toBe(true);
    expect(store.getState().locations).toHaveLength(2);

    const addManualRes = await store.getState().addManualLocation('LOC_MAN', 'Manual Clinic');
    expect(addManualRes.ok).toBe(true);
    expect(store.getState().locations[0].locationId).toBe('LOC_MAN');

    // Agency config update & save+deploy
    store.getState().updateAgencyConfig((prev) => ({ ...prev, applyToLogin: true }));
    expect(store.getState().agencyDirty).toBe(true);
    const saveAgencyRes = await store.getState().saveAgencyConfig(true);
    expect(saveAgencyRes.ok).toBe(true);
    expect(captured.agencyConfigBody?.deploy).toBe(true);
    expect(store.getState().agencyDirty).toBe(false);
    expect(store.getState().deployment?.runtimeHash).toBe('hash999');

    // Deploy theme to locations
    const deployRes = await store.getState().deployThemeToLocations({
      themeId: 'thm-111',
      assignLocationIds: ['LOC_1', 'LOC_2'],
    });
    expect(deployRes.ok).toBe(true);
    expect(captured.deployBody).toEqual({ themeId: 'thm-111', assignLocationIds: ['LOC_1', 'LOC_2'] });
    expect(store.getState().assignments).toHaveLength(2);
    expect(store.getState().savedThemes[0].assignedLocationCount).toBe(2);

    // Unpublished-edits selector checks
    expect(
      selectThemeHasUnpublishedEdits(
        {
          ...store.getState().savedThemes[0],
          updatedAtIso: '2026-12-18T02:30:00.000Z',
        },
        store.getState().agency?.lastDeployedAt ?? null
      )
    ).toBe(true);

    // Reset single location back to GHL default
    const resetRes = await store.getState().resetLocationToDefault('LOC_1');
    expect(resetRes.ok).toBe(true);
    expect(captured.deployBody).toEqual({ unassignLocationIds: ['LOC_1'] });
    expect(store.getState().assignments).toHaveLength(1);
    expect(store.getState().locations.find((l) => l.locationId === 'LOC_1')?.assignedThemeId).toBeNull();

    // Load theme, then delete active theme -> clears affected locations, updates deployment, keeps draft in memory
    store.getState().loadTheme('thm-111');
    expect(store.getState().isDirty).toBe(false);
    const delRes = await store.getState().deleteThemeOnServer('thm-111');
    expect(delRes.ok).toBe(true);
    expect(store.getState().savedThemes).toHaveLength(0);
    expect(store.getState().assignments).toEqual([]);
    expect(store.getState().locations.find((l) => l.locationId === 'LOC_2')?.assignedThemeId).toBeNull();
    expect(store.getState().deployment?.runtimeHash).toBe('hash-empty');
    expect(store.getState().isDirty).toBe(true);
    expect(store.getState().activeSavedId).toBeNull();
    expect(store.getState().isPersistedOnServer).toBe(false);
    expect(store.getState().config.name).toBe('Agency Base');
  });

  it('importLegacyLocalThemes posts to /api/themes/import-bulk, clears legacyLocalThemes, and removes localStorage key', async () => {
    const legacyTheme = { ...createDefaultThemeConfig(), id: 'legacy-1', name: 'Legacy Gold' };
    globalThis.localStorage.setItem(
      'adios_theme_library_v1',
      JSON.stringify([
        { id: legacyTheme.id, updatedAt: '2026-12-17T00:00:00.000Z', config: legacyTheme },
      ])
    );

    let importBody: unknown = null;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/bootstrap') {
        return new Response(
          JSON.stringify({
            ok: true,
            agency: {
              id: 'default',
              slug: 'ad-ios',
              name: 'AD-IOS Digital',
              ghlCompanyId: '',
              agencyConfig: createDefaultAgencyConfig(),
              lastDeployedAt: null,
              lastRuntimeHash: null,
              lastTargetSummary: '',
              createdAt: '2026-12-18T00:00:00.000Z',
              updatedAt: '2026-12-18T00:00:00.000Z',
            },
            themes: [],
            locations: [],
            assignments: [],
            deployment: {
              slug: 'ad-ios',
              scriptUrl: 'https://themes.ad-ios.com/scripts/ad-ios.js',
              runtimeHash: null,
              runtimeFilename: null,
              targetSummary: '',
              deployedAt: null,
              themeCount: 0,
              assignedLocationCount: 0,
              themeAssets: [],
              loaders: { ghlJs: '', splitSnippet: '', scriptTag: '' },
            },
            ghlConfigured: false,
            storageMode: 'postgres',
            publicBaseUrl: 'https://themes.ad-ios.com',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/themes/import-bulk' && init?.method === 'POST') {
        importBody = JSON.parse(String(init.body ?? '{}'));
        const importedTheme = {
          id: 'thm-imported1',
          agencyId: 'default',
          name: 'Legacy Gold',
          config: { ...legacyTheme, id: 'thm-imported1', name: 'Legacy Gold' },
          createdAt: '2026-12-18T04:00:00.000Z',
          updatedAt: '2026-12-18T04:00:00.000Z',
          assignedLocationIds: [],
          assignedLocationCount: 0,
        };
        return new Response(
          JSON.stringify({
            ok: true,
            imported: [importedTheme],
            skipped: 0,
            themes: [importedTheme],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected request: ${url}`);
    }) as typeof fetch;

    const store = createThemeStore();
    await store.getState().hydrateFromServer();
    expect(store.getState().legacyLocalThemes).toHaveLength(1);

    const importRes = await store.getState().importLegacyLocalThemes();
    expect(importRes.ok).toBe(true);
    expect(importBody).toEqual({
      themes: [{ name: 'Legacy Gold', config: expect.objectContaining({ name: 'Legacy Gold' }) }],
    });
    expect(store.getState().savedThemes).toHaveLength(1);
    expect(store.getState().savedThemes[0].id).toBe('thm-imported1');
    expect(store.getState().legacyLocalThemes).toEqual([]);
    expect(globalThis.localStorage.getItem('adios_theme_library_v1')).toBeNull();
  });

  it('handles syncGhlLocations errors, agency unpublished edits, non-redeployed delete, and network failures cleanly', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('connect ECONNREFUSED');
    }) as typeof fetch;

    await expect(fetchBootstrap()).rejects.toMatchObject({
      name: 'AgencyApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });

    const theme1 = { ...createDefaultThemeConfig(), id: 'thm-unassigned', name: 'Draft Server Theme' };
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url === '/api/bootstrap') {
        return new Response(
          JSON.stringify({
            ok: true,
            agency: {
              id: 'default',
              slug: 'ad-ios',
              name: 'AD-IOS Digital',
              ghlCompanyId: '',
              agencyConfig: createDefaultAgencyConfig(),
              lastDeployedAt: '2026-12-18T00:00:00.000Z',
              lastRuntimeHash: 'basehash',
              lastTargetSummary: '0 sub-accounts',
              createdAt: '2026-12-18T00:00:00.000Z',
              updatedAt: '2026-12-18T00:00:00.000Z',
            },
            themes: [
              {
                id: 'thm-unassigned',
                agencyId: 'default',
                name: 'Draft Server Theme',
                config: theme1,
                createdAt: '2026-12-18T00:00:00.000Z',
                updatedAt: '2026-12-18T00:00:00.000Z',
                assignedLocationIds: [],
                assignedLocationCount: 0,
              },
            ],
            locations: [],
            assignments: [],
            deployment: {
              slug: 'ad-ios',
              scriptUrl: 'https://themes.ad-ios.com/scripts/ad-ios.js',
              runtimeHash: 'basehash',
              runtimeFilename: 'ad-ios.runtime.basehash.js',
              targetSummary: '0 sub-accounts',
              deployedAt: '2026-12-18T00:00:00.000Z',
              themeCount: 0,
              assignedLocationCount: 0,
              themeAssets: [],
              loaders: { ghlJs: '', splitSnippet: '', scriptTag: '' },
            },
            ghlConfigured: true,
            storageMode: 'memory',
            publicBaseUrl: 'https://themes.ad-ios.com',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/locations/sync' && method === 'POST') {
        return new Response(
          JSON.stringify({ ok: false, error: 'Invalid GHL token.', code: 'GHL_AUTH_ERROR' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/agency/config' && method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        return new Response(
          JSON.stringify({
            ok: true,
            agency: {
              id: 'default',
              slug: 'ad-ios',
              name: 'AD-IOS Digital',
              ghlCompanyId: '',
              agencyConfig: body.agencyConfig,
              lastDeployedAt: '2026-12-18T00:00:00.000Z',
              lastRuntimeHash: 'basehash',
              lastTargetSummary: '0 sub-accounts',
              createdAt: '2026-12-18T00:00:00.000Z',
              updatedAt: '2026-12-18T01:00:00.000Z',
            },
            deployed: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url === '/api/themes/thm-unassigned' && method === 'DELETE') {
        return new Response(
          JSON.stringify({
            ok: true,
            deleted: true,
            affectedLocationIds: [],
            redeployed: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected request: ${method} ${url}`);
    }) as typeof fetch;

    const store = createThemeStore();
    await store.getState().hydrateFromServer();

    const syncErr = await store.getState().syncGhlLocations();
    expect(syncErr).toMatchObject({
      ok: false,
      status: 401,
      code: 'GHL_AUTH_ERROR',
      error: 'Invalid GHL token.',
    });

    store.getState().updateAgencyConfig((prev) => ({ ...prev, applyToAgency: true }));
    expect(selectHasUnpublishedEdits(store.getState())).toBe(true);
    const savedOnly = await store.getState().saveAgencyConfig(false);
    expect(savedOnly.ok).toBe(true);
    expect(store.getState().agencyDirty).toBe(false);
    expect(selectHasUnpublishedEdits(store.getState())).toBe(true);

    const delUnassigned = await store.getState().deleteThemeOnServer('thm-unassigned');
    expect(delUnassigned.ok).toBe(true);
    expect(store.getState().deployment?.runtimeHash).toBe('basehash');
  });
});
