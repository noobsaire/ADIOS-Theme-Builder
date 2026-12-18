import { createStore, useStore } from 'zustand';
import {
  AgencyApiError,
  agencyApi,
  type AddManualLocationResponse,
  type AgencyRecord,
  type AssignmentRecord,
  type BootstrapResponse,
  type DeleteThemeResponse,
  type DeployAgencyInput,
  type DeployAgencyResponse,
  type DeploymentSummaryDto,
  type ImportThemesBulkResponse,
  type LocationRecord,
  type SyncLocationsResponse,
  type ThemeRecord,
  type UpdateAgencyConfigResponse,
} from '../api/agencyApi';
import { AGENCY_BRAND } from '../config/agencyBrand';
import {
  applyTemplatePreservingIdentity,
  createDefaultAgencyConfig,
  createDefaultThemeConfig,
  getTemplateById,
  parseAgencyConfigJson,
  parseThemeConfigJson,
  slugifyThemeId,
  type AgencyStyleConfig,
  type SavedThemeRecord,
  type ThemeConfig,
} from '../engine';

export type PreviewRoute =
  | 'dashboard'
  | 'conversations'
  | 'contacts'
  | 'opportunities'
  | 'calendars'
  | 'login';

export type ViewportMode = 'desktop' | 'tablet' | 'mobile';

export type WorkspaceMode = 'subaccount' | 'agency';

export type StorageMode = 'postgres' | 'memory' | 'local';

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
  | 'elementStyles'
  | 'targeting'
  | 'customCss';

export interface SavedThemeEntry extends SavedThemeRecord {
  id: string;
  name: string;
  config: ThemeConfig;
  updatedAt: string;
  updatedAtIso: string | null;
  createdAt: string | null;
  assignedLocationIds: string[];
  assignedLocationCount: number;
  agencyId?: string;
}

export type StoreActionResult<T = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string; code?: string; status?: number };

export interface ThemeStoreState {
  config: ThemeConfig;
  past: ThemeConfig[];
  future: ThemeConfig[];
  savedThemes: SavedThemeEntry[];
  activeSavedId: string | null;
  isDirty: boolean;

  workspaceMode: WorkspaceMode;
  agency: AgencyRecord | null;
  agencyConfig: AgencyStyleConfig;
  agencyDirty: boolean;
  agencyUnpublished: boolean;
  locations: LocationRecord[];
  assignments: AssignmentRecord[];
  deployment: DeploymentSummaryDto | null;
  ghlConfigured: boolean;
  storageMode: StorageMode;
  publicBaseUrl: string;
  apiOnline: boolean;
  loadingBootstrap: boolean;
  legacyLocalThemes: SavedThemeEntry[];
  isPersistedOnServer: boolean;

  previewRoute: PreviewRoute;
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

  setWorkspaceMode: (mode: WorkspaceMode) => void;
  hydrateFromServer: () => Promise<StoreActionResult<{ bootstrap: BootstrapResponse }>>;
  saveThemeToServer: (
    nameOverride?: string
  ) => Promise<StoreActionResult<{ theme: SavedThemeEntry }>>;
  saveThemeAsToServer: (
    name: string
  ) => Promise<StoreActionResult<{ theme: SavedThemeEntry }>>;
  duplicateThemeOnServer: (
    id: string,
    newName?: string
  ) => Promise<StoreActionResult<{ theme: SavedThemeEntry }>>;
  deleteThemeOnServer: (id: string) => Promise<StoreActionResult<DeleteThemeResponse>>;
  importLegacyLocalThemes: () => Promise<StoreActionResult<ImportThemesBulkResponse>>;
  syncGhlLocations: () => Promise<StoreActionResult<SyncLocationsResponse>>;
  addManualLocation: (
    locationId: string,
    name?: string,
    email?: string
  ) => Promise<StoreActionResult<AddManualLocationResponse>>;
  updateAgencyConfig: (updater: (prev: AgencyStyleConfig) => AgencyStyleConfig) => void;
  saveAgencyConfig: (deploy?: boolean) => Promise<StoreActionResult<UpdateAgencyConfigResponse>>;
  deployThemeToLocations: (
    params?: DeployAgencyInput
  ) => Promise<StoreActionResult<DeployAgencyResponse>>;
  resetLocationToDefault: (locationId: string) => Promise<StoreActionResult<DeployAgencyResponse>>;

  setOpenSection: (section: SectionId | null) => void;
  focusSection: (section: SectionId) => void;
  setPreviewRoute: (route: PreviewRoute) => void;
  setViewport: (viewport: ViewportMode) => void;
  toggleInspector: () => void;
  togglePrivacy: () => void;
  showToast: (msg: string | null) => void;
}

const MAX_HISTORY = 40;

function cloneConfig(config: ThemeConfig): ThemeConfig {
  try {
    return structuredClone(config);
  } catch {
    return JSON.parse(JSON.stringify(config)) as ThemeConfig;
  }
}

function computeIsPersistedOnServer(
  apiOnline: boolean,
  savedThemes: SavedThemeEntry[],
  configId: string
): boolean {
  return apiOnline && savedThemes.some((t) => t.id === configId);
}

export function selectIsPersistedOnServer(
  state: Pick<ThemeStoreState, 'apiOnline' | 'savedThemes' | 'config'>
): boolean {
  return computeIsPersistedOnServer(state.apiOnline, state.savedThemes, state.config.id);
}

export function selectThemeHasUnpublishedEdits(
  theme: SavedThemeEntry,
  lastDeployedAt: string | null
): boolean {
  if (theme.assignedLocationCount <= 0) {
    return false;
  }
  if (!lastDeployedAt) {
    return true;
  }
  const deployedMs = Date.parse(lastDeployedAt);
  if (Number.isNaN(deployedMs)) {
    return true;
  }
  if (!theme.updatedAtIso) {
    return false;
  }
  const updatedMs = Date.parse(theme.updatedAtIso);
  return !Number.isNaN(updatedMs) && updatedMs > deployedMs;
}

export function selectHasUnpublishedEdits(
  state: Pick<
    ThemeStoreState,
    | 'agency'
    | 'deployment'
    | 'savedThemes'
    | 'config'
    | 'isDirty'
    | 'agencyDirty'
    | 'agencyUnpublished'
  >
): boolean {
  if (state.agencyDirty || state.agencyUnpublished) {
    return true;
  }
  if (
    state.isDirty &&
    state.savedThemes.some((t) => t.id === state.config.id && t.assignedLocationCount > 0)
  ) {
    return true;
  }
  const lastDeployedAt = state.agency?.lastDeployedAt ?? state.deployment?.deployedAt ?? null;
  return state.savedThemes.some((theme) =>
    selectThemeHasUnpublishedEdits(theme, lastDeployedAt)
  );
}

function toActionFailure(
  err: unknown
): { ok: false; error: string; code?: string; status?: number } {
  if (err instanceof AgencyApiError) {
    return {
      ok: false,
      error: err.message,
      ...(err.code !== undefined ? { code: err.code } : {}),
      status: err.status,
    };
  }
  const message = err instanceof Error ? err.message : String(err || 'Request failed.');
  return { ok: false, error: message };
}

function themeRecordToSavedEntry(record: ThemeRecord): SavedThemeEntry {
  const parsed = parseThemeConfigJson(
    JSON.stringify({
      ...(record.config ?? {}),
      id: record.id,
      name: record.name,
    })
  );
  const baseConfig = parsed.ok ? parsed.config : createDefaultThemeConfig();
  const normalizedConfig: ThemeConfig = {
    ...baseConfig,
    id: record.id,
    name: record.name,
  };
  const assignedLocationIds = Array.isArray(record.assignedLocationIds)
    ? [...record.assignedLocationIds]
    : [];
  const assignedLocationCount =
    typeof record.assignedLocationCount === 'number'
      ? record.assignedLocationCount
      : assignedLocationIds.length;
  const fallbackIso = record.updatedAt ?? record.createdAt ?? new Date().toISOString();

  return {
    id: record.id,
    agencyId: record.agencyId,
    name: record.name,
    config: normalizedConfig,
    updatedAt: fallbackIso,
    updatedAtIso: record.updatedAt ?? null,
    createdAt: record.createdAt ?? null,
    assignedLocationIds,
    assignedLocationCount,
  };
}

function readSavedLibrary(): SavedThemeEntry[] {
  try {
    if (typeof globalThis.localStorage === 'undefined') return [];
    const raw = globalThis.localStorage.getItem(AGENCY_BRAND.storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SavedThemeEntry[] = [];
    for (const item of parsed) {
      if (item && typeof item === 'object' && typeof item.id === 'string' && item.config) {
        const validated = parseThemeConfigJson(JSON.stringify(item.config));
        if (validated.ok) {
          const updatedAt =
            typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString();
          const config: ThemeConfig = {
            ...validated.config,
            id: item.id,
          };
          out.push({
            id: item.id,
            name: config.name,
            updatedAt,
            updatedAtIso: typeof item.updatedAt === 'string' ? item.updatedAt : null,
            createdAt: null,
            assignedLocationIds: [],
            assignedLocationCount: 0,
            config,
          });
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

function writeSavedLibrary(records: SavedThemeEntry[]) {
  try {
    if (typeof globalThis.localStorage === 'undefined') return;
    const compact: SavedThemeRecord[] = records.map((rec) => ({
      id: rec.id,
      updatedAt: rec.updatedAt,
      config: rec.config,
    }));
    globalThis.localStorage.setItem(AGENCY_BRAND.storageKey, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function removeSavedLibrary() {
  try {
    if (typeof globalThis.localStorage === 'undefined') return;
    globalThis.localStorage.removeItem(AGENCY_BRAND.storageKey);
  } catch {
    // Ignore storage removal errors gracefully
  }
}

function detectUnmigratedLocalThemes(serverThemes: SavedThemeEntry[]): SavedThemeEntry[] {
  const localEntries = readSavedLibrary();
  if (localEntries.length === 0) return [];
  const serverIds = new Set(serverThemes.map((t) => t.id));
  const serverNamesLower = new Set(serverThemes.map((t) => t.name.trim().toLowerCase()));
  return localEntries.filter(
    (entry) =>
      !serverIds.has(entry.id) && !serverNamesLower.has(entry.config.name.trim().toLowerCase())
  );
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

function makeUniqueCopyName(baseName: string, existingNamesLower: Set<string>): string {
  const candidate = `${baseName} Copy`;
  if (!existingNamesLower.has(candidate.toLowerCase())) {
    return candidate;
  }
  let counter = 2;
  while (existingNamesLower.has(`${candidate} ${counter}`.toLowerCase())) {
    counter += 1;
  }
  return `${candidate} ${counter}`;
}

function toLocalEntry(id: string, updatedAt: string, config: ThemeConfig): SavedThemeEntry {
  return {
    id,
    name: config.name,
    updatedAt,
    updatedAtIso: updatedAt,
    createdAt: null,
    assignedLocationIds: [],
    assignedLocationCount: 0,
    config,
  };
}

export function createThemeStore() {
  const initialLibrary = readSavedLibrary();

  return createStore<ThemeStoreState>((set, get) => {
    const activateServerEntry = (
      entry: SavedThemeEntry,
      remapOldDraftId?: string
    ) => {
      set((state) => {
        const remapHistory = (items: ThemeConfig[]) =>
          remapOldDraftId
            ? items.map((item) =>
                item.id === remapOldDraftId ? { ...item, id: entry.id } : item
              )
            : items;
        return {
          config: cloneConfig(entry.config),
          past: remapHistory(state.past),
          future: remapHistory(state.future),
          savedThemes: [entry, ...state.savedThemes.filter((t) => t.id !== entry.id)],
          activeSavedId: entry.id,
          isDirty: false,
          isPersistedOnServer: true,
        };
      });
    };

    return {
    config: createDefaultThemeConfig(),
    past: [],
    future: [],
    savedThemes: initialLibrary,
    activeSavedId: null,
    isDirty: false,

    workspaceMode: 'subaccount',
    agency: null,
    agencyConfig: createDefaultAgencyConfig(),
    agencyDirty: false,
    agencyUnpublished: false,
    locations: [],
    assignments: [],
    deployment: null,
    ghlConfigured: false,
    storageMode: 'local',
    publicBaseUrl: AGENCY_BRAND.hostedBaseUrl,
    apiOnline: false,
    loadingBootstrap: false,
    legacyLocalThemes: [],
    isPersistedOnServer: false,

    previewRoute: 'dashboard',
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
        isPersistedOnServer: computeIsPersistedOnServer(
          state.apiOnline,
          state.savedThemes,
          next.id
        ),
      }));
    },

    setThemeName: (name) => {
      get().updateConfig((prev) => {
        if (prev.name === name) return prev;
        return {
          ...prev,
          name,
        };
      });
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
      set((state) => ({
        config: previous,
        past: past.slice(0, -1),
        future: [config, ...future].slice(0, MAX_HISTORY),
        isDirty: true,
        isPersistedOnServer: computeIsPersistedOnServer(
          state.apiOnline,
          state.savedThemes,
          previous.id
        ),
      }));
    },

    redo: () => {
      const { past, config, future } = get();
      if (future.length === 0) return;
      const next = future[0];
      set((state) => ({
        config: next,
        past: [...past, config].slice(-MAX_HISTORY),
        future: future.slice(1),
        isDirty: true,
        isPersistedOnServer: computeIsPersistedOnServer(
          state.apiOnline,
          state.savedThemes,
          next.id
        ),
      }));
    },

    saveTheme: (nameOverride) => {
      const { config, savedThemes, activeSavedId, apiOnline } = get();
      const name = (nameOverride ?? config.name).trim() || 'Untitled Theme';
      const now = new Date().toISOString();

      if (activeSavedId && savedThemes.some((t) => t.id === activeSavedId)) {
        const updatedConfig: ThemeConfig = { ...config, name, id: activeSavedId };
        const nextList = savedThemes.map((rec) =>
          rec.id === activeSavedId ? { ...rec, name, updatedAt: now, config: updatedConfig } : rec
        );
        writeSavedLibrary(nextList);
        set({
          config: updatedConfig,
          savedThemes: nextList,
          isDirty: false,
          isPersistedOnServer: computeIsPersistedOnServer(apiOnline, nextList, activeSavedId),
        });
        get().showToast(`Saved "${name}"`);
        return activeSavedId;
      }

      const existingIds = new Set(savedThemes.map((t) => t.id));
      const newId = makeUniqueId(config.id || name, existingIds);
      const savedConfig: ThemeConfig = { ...config, id: newId, name };
      const nextList: SavedThemeEntry[] = [
        toLocalEntry(newId, now, savedConfig),
        ...savedThemes,
      ];
      writeSavedLibrary(nextList);
      set({
        config: savedConfig,
        savedThemes: nextList,
        activeSavedId: newId,
        isDirty: false,
        isPersistedOnServer: computeIsPersistedOnServer(apiOnline, nextList, newId),
      });
      get().showToast(`Saved "${name}" to library`);
      return newId;
    },

    saveThemeAs: (name) => {
      const { config, savedThemes, apiOnline } = get();
      const trimmed = name.trim() || `${config.name} Copy`;
      const existingIds = new Set(savedThemes.map((t) => t.id));
      const newId = makeUniqueId(trimmed, existingIds);
      const savedConfig: ThemeConfig = { ...config, id: newId, name: trimmed };
      const now = new Date().toISOString();
      const nextList: SavedThemeEntry[] = [
        toLocalEntry(newId, now, savedConfig),
        ...savedThemes,
      ];
      writeSavedLibrary(nextList);
      set({
        config: savedConfig,
        savedThemes: nextList,
        activeSavedId: newId,
        isDirty: false,
        isPersistedOnServer: computeIsPersistedOnServer(apiOnline, nextList, newId),
      });
      get().showToast(`Saved as "${trimmed}"`);
      return newId;
    },

    loadTheme: (id) => {
      const found = get().savedThemes.find((t) => t.id === id);
      if (!found) return;
      const loadedConfig: ThemeConfig = {
        ...cloneConfig(found.config),
        id: found.id,
        name: found.name || found.config.name,
      };
      set((state) => ({
        config: loadedConfig,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), state.config],
        future: [],
        activeSavedId: found.id,
        isDirty: false,
        isPersistedOnServer: computeIsPersistedOnServer(
          state.apiOnline,
          state.savedThemes,
          found.id
        ),
      }));
      get().showToast(`Loaded "${loadedConfig.name}"`);
    },

    duplicateTheme: (id) => {
      const { savedThemes } = get();
      const source = savedThemes.find((t) => t.id === id);
      if (!source) return null;
      const existingIds = new Set(savedThemes.map((t) => t.id));
      const copyName = `${source.config.name} Copy`;
      const newId = makeUniqueId(copyName, existingIds);
      const cloned: ThemeConfig = {
        ...cloneConfig(source.config),
        id: newId,
        name: copyName,
      };
      const nextList: SavedThemeEntry[] = [
        toLocalEntry(newId, new Date().toISOString(), cloned),
        ...savedThemes,
      ];
      writeSavedLibrary(nextList);
      set({ savedThemes: nextList });
      get().showToast(`Duplicated "${source.config.name}"`);
      return newId;
    },

    deleteTheme: (id) => {
      const { savedThemes, activeSavedId, apiOnline, config } = get();
      const nextList = savedThemes.filter((t) => t.id !== id);
      writeSavedLibrary(nextList);
      set({
        savedThemes: nextList,
        activeSavedId: activeSavedId === id ? null : activeSavedId,
        isPersistedOnServer: computeIsPersistedOnServer(apiOnline, nextList, config.id),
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
        isPersistedOnServer: computeIsPersistedOnServer(
          state.apiOnline,
          state.savedThemes,
          res.config.id
        ),
      }));
      get().showToast(`Imported "${res.config.name}"`);
      return { ok: true };
    },

    setWorkspaceMode: (mode) => {
      set((state) => {
        if (state.workspaceMode === mode) return state;
        const nextRoute: PreviewRoute =
          mode === 'agency'
            ? 'login'
            : state.previewRoute === 'login'
              ? 'dashboard'
              : state.previewRoute;
        return {
          workspaceMode: mode,
          previewRoute: nextRoute,
        };
      });
    },

    hydrateFromServer: async () => {
      set({ loadingBootstrap: true });
      try {
        const data = await agencyApi.fetchBootstrap();
        const serverThemes = data.themes.map(themeRecordToSavedEntry);
        const parsedAgencyConfig = parseAgencyConfigJson(
          JSON.stringify(data.agency?.agencyConfig ?? {})
        );
        const legacyLocalThemes = detectUnmigratedLocalThemes(serverThemes);

        set((state) => {
          const activeExists =
            state.activeSavedId !== null &&
            serverThemes.some((t) => t.id === state.activeSavedId);
          return {
            agency: data.agency,
            agencyConfig: parsedAgencyConfig,
            agencyDirty: false,
            agencyUnpublished: false,
            savedThemes: serverThemes,
            activeSavedId: activeExists ? state.activeSavedId : null,
            locations: data.locations,
            assignments: data.assignments,
            deployment: data.deployment,
            ghlConfigured: Boolean(data.ghlConfigured),
            storageMode: data.storageMode,
            publicBaseUrl: data.publicBaseUrl || AGENCY_BRAND.hostedBaseUrl,
            apiOnline: true,
            loadingBootstrap: false,
            legacyLocalThemes,
            isPersistedOnServer: serverThemes.some((t) => t.id === state.config.id),
          };
        });

        return { ok: true, bootstrap: data };
      } catch (err) {
        set((state) => ({
          apiOnline: false,
          storageMode: 'local',
          loadingBootstrap: false,
          legacyLocalThemes: [],
          isPersistedOnServer: false,
          savedThemes: state.savedThemes.length > 0 ? state.savedThemes : readSavedLibrary(),
        }));
        return toActionFailure(err);
      }
    },

    saveThemeToServer: async (nameOverride) => {
      const { config, savedThemes, apiOnline } = get();
      const targetName = (nameOverride ?? config.name).trim() || 'Untitled Theme';

      if (!apiOnline) {
        const savedId = get().saveTheme(targetName);
        const entry =
          get().savedThemes.find((t) => t.id === savedId) ??
          toLocalEntry(savedId, new Date().toISOString(), get().config);
        return { ok: true, theme: entry };
      }

      const existsOnServer = savedThemes.some((t) => t.id === config.id);
      const oldDraftId = config.id;
      const payloadConfig: ThemeConfig = {
        ...cloneConfig(config),
        name: targetName,
      };

      try {
        const serverTheme = existsOnServer
          ? await agencyApi.updateTheme(config.id, {
              name: targetName,
              config: payloadConfig,
            })
          : await agencyApi.createTheme({
              name: targetName,
              config: payloadConfig,
            });
        const entry = themeRecordToSavedEntry(serverTheme);
        activateServerEntry(entry, existsOnServer ? undefined : oldDraftId);

        get().showToast(`Saved "${entry.name}"`);
        return { ok: true, theme: entry };
      } catch (err) {
        return toActionFailure(err);
      }
    },

    saveThemeAsToServer: async (name) => {
      const { config, apiOnline } = get();
      const trimmed = name.trim() || `${config.name} Copy`;

      if (!apiOnline) {
        const savedId = get().saveThemeAs(trimmed);
        const entry =
          get().savedThemes.find((t) => t.id === savedId) ??
          toLocalEntry(savedId, new Date().toISOString(), get().config);
        return { ok: true, theme: entry };
      }

      const payloadConfig: ThemeConfig = {
        ...cloneConfig(config),
        name: trimmed,
      };

      try {
        const serverTheme = await agencyApi.createTheme({
          name: trimmed,
          config: payloadConfig,
        });
        const entry = themeRecordToSavedEntry(serverTheme);
        activateServerEntry(entry);

        get().showToast(`Saved as "${entry.name}"`);
        return { ok: true, theme: entry };
      } catch (err) {
        return toActionFailure(err);
      }
    },

    duplicateThemeOnServer: async (id, newName) => {
      const { savedThemes, apiOnline } = get();
      const source = savedThemes.find((t) => t.id === id);
      if (!source) {
        return { ok: false, error: 'Theme not found.', code: 'NOT_FOUND', status: 404 };
      }

      const existingNamesLower = new Set(
        savedThemes.map((t) => (t.name || t.config.name).trim().toLowerCase())
      );
      const copyName =
        newName !== undefined
          ? newName.trim()
          : makeUniqueCopyName(source.name || source.config.name, existingNamesLower);

      if (!copyName) {
        return { ok: false, error: 'Theme name is required.', code: 'INVALID_NAME', status: 400 };
      }

      if (!apiOnline) {
        const existingIds = new Set(savedThemes.map((t) => t.id));
        const newId = makeUniqueId(copyName, existingIds);
        const cloned: ThemeConfig = {
          ...cloneConfig(source.config),
          id: newId,
          name: copyName,
        };
        const entry = toLocalEntry(newId, new Date().toISOString(), cloned);
        const nextList = [entry, ...savedThemes];
        writeSavedLibrary(nextList);
        set({
          config: cloneConfig(cloned),
          savedThemes: nextList,
          activeSavedId: newId,
          isDirty: false,
          isPersistedOnServer: false,
        });
        get().showToast(`Duplicated "${source.name || source.config.name}"`);
        return { ok: true, theme: entry };
      }

      const payloadConfig: ThemeConfig = {
        ...cloneConfig(source.config),
        name: copyName,
      };

      try {
        const serverTheme = await agencyApi.createTheme({
          name: copyName,
          config: payloadConfig,
        });
        const entry = themeRecordToSavedEntry(serverTheme);
        activateServerEntry(entry);

        get().showToast(`Duplicated "${source.name || source.config.name}"`);
        return { ok: true, theme: entry };
      } catch (err) {
        return toActionFailure(err);
      }
    },

    deleteThemeOnServer: async (id) => {
      const { apiOnline } = get();

      if (!apiOnline) {
        const wasActive = get().config.id === id || get().activeSavedId === id;
        get().deleteTheme(id);
        if (wasActive) {
          set({
            activeSavedId: null,
            isDirty: true,
            isPersistedOnServer: false,
          });
        }
        return {
          ok: true,
          deleted: true,
          affectedLocationIds: [],
          redeployed: false,
        };
      }

      try {
        const res = await agencyApi.deleteTheme(id);
        const affectedSet = new Set(res.affectedLocationIds ?? []);

        set((state) => {
          const nextSavedThemes = state.savedThemes.filter((t) => t.id !== id);
          const nextLocations = state.locations.map((loc) =>
            affectedSet.has(loc.locationId) || loc.assignedThemeId === id
              ? { ...loc, assignedThemeId: null, assignedThemeName: null }
              : loc
          );
          const nextAssignments =
            res.assignments !== undefined
              ? res.assignments
              : state.assignments.filter(
                  (a) => a.themeId !== id && !affectedSet.has(a.locationId)
                );
          const nextDeployment =
            res.redeployed && res.deployment ? res.deployment : state.deployment;
          const nextAgency =
            res.redeployed && res.deployment && state.agency
              ? {
                  ...state.agency,
                  lastDeployedAt: res.deployment.deployedAt,
                  lastRuntimeHash: res.deployment.runtimeHash,
                  lastTargetSummary: res.deployment.targetSummary,
                }
              : state.agency;
          const wasActive = state.config.id === id || state.activeSavedId === id;

          return {
            savedThemes: nextSavedThemes,
            locations: nextLocations,
            assignments: nextAssignments,
            deployment: nextDeployment,
            agency: nextAgency,
            activeSavedId: wasActive ? null : state.activeSavedId,
            isDirty: wasActive ? true : state.isDirty,
            isPersistedOnServer: wasActive
              ? false
              : computeIsPersistedOnServer(state.apiOnline, nextSavedThemes, state.config.id),
          };
        });

        get().showToast('Removed theme from library');
        return res;
      } catch (err) {
        return toActionFailure(err);
      }
    },

    importLegacyLocalThemes: async () => {
      const { apiOnline, legacyLocalThemes } = get();
      if (!apiOnline) {
        return { ok: false, error: 'Server is offline.', code: 'OFFLINE' };
      }
      if (legacyLocalThemes.length === 0) {
        removeSavedLibrary();
        return { ok: true, imported: [], skipped: 0, themes: [] };
      }

      try {
        const res = await agencyApi.importThemesBulk(
          legacyLocalThemes.map((entry) => ({
            name: entry.name || entry.config.name,
            config: entry.config,
          }))
        );
        const nextSavedThemes = res.themes.map(themeRecordToSavedEntry);
        removeSavedLibrary();

        set((state) => ({
          savedThemes: nextSavedThemes,
          legacyLocalThemes: [],
          isPersistedOnServer: computeIsPersistedOnServer(
            state.apiOnline,
            nextSavedThemes,
            state.config.id
          ),
        }));

        get().showToast(
          `Imported ${res.imported.length} theme${res.imported.length === 1 ? '' : 's'} to server`
        );
        return res;
      } catch (err) {
        return toActionFailure(err);
      }
    },

    syncGhlLocations: async () => {
      try {
        const res = await agencyApi.syncLocations();
        set({ locations: res.locations });
        get().showToast(
          `Synced ${res.syncedCount} sub-account${res.syncedCount === 1 ? '' : 's'} from GHL`
        );
        return res;
      } catch (err) {
        return toActionFailure(err);
      }
    },

    addManualLocation: async (locationId, name, email) => {
      try {
        const res = await agencyApi.addManualLocation({
          locationId,
          ...(name !== undefined ? { name } : {}),
          ...(email !== undefined ? { email } : {}),
        });
        set({ locations: res.locations });
        get().showToast(`Added sub-account "${res.location.name}"`);
        return res;
      } catch (err) {
        return toActionFailure(err);
      }
    },

    updateAgencyConfig: (updater) => {
      const prev = get().agencyConfig;
      const next = updater(prev);
      if (next === prev) return;
      set({ agencyConfig: next, agencyDirty: true });
    },

    saveAgencyConfig: async (deploy = false) => {
      try {
        const res = await agencyApi.updateAgencyConfig({
          agencyConfig: get().agencyConfig,
          deploy,
        });
        const parsedAgencyConfig = parseAgencyConfigJson(
          JSON.stringify(res.agency?.agencyConfig ?? {})
        );
        set((state) => ({
          agency: res.agency,
          agencyConfig: parsedAgencyConfig,
          agencyDirty: false,
          agencyUnpublished: res.deployed ? false : true,
          deployment: res.deployed && res.deployment ? res.deployment : state.deployment,
        }));
        get().showToast(
          res.deployed ? 'Saved and deployed Agency & Login styles' : 'Saved Agency & Login styles'
        );
        return res;
      } catch (err) {
        return toActionFailure(err);
      }
    },

    deployThemeToLocations: async (params = {}) => {
      try {
        const res = await agencyApi.deployAgency(params);
        const nextSavedThemes = res.themes.map(themeRecordToSavedEntry);
        set((state) => ({
          agency: res.agency,
          savedThemes: nextSavedThemes,
          locations: res.locations,
          assignments: res.assignments,
          deployment: res.deployment,
          agencyUnpublished: false,
          isPersistedOnServer: computeIsPersistedOnServer(
            state.apiOnline,
            nextSavedThemes,
            state.config.id
          ),
        }));
        get().showToast(`Deployed ${res.deployment.targetSummary || 'agency script'}`);
        return res;
      } catch (err) {
        return toActionFailure(err);
      }
    },

    resetLocationToDefault: async (locationId) => {
      return get().deployThemeToLocations({ unassignLocationIds: [locationId] });
    },

    setOpenSection: (section) => {
      set((state) => {
        const nextOpen = state.openSectionId === section ? null : section;
        let nextRoute = state.previewRoute;
        if (nextOpen === 'opportunities') nextRoute = 'opportunities';
        else if (nextOpen === 'welcome') nextRoute = 'dashboard';
        return { openSectionId: nextOpen, previewRoute: nextRoute };
      });
    },

    focusSection: (section) => {
      set((state) => ({
        openSectionId: section,
        previewRoute:
          section === 'opportunities'
            ? 'opportunities'
            : section === 'welcome'
              ? 'dashboard'
              : state.previewRoute,
      }));
    },

    setPreviewRoute: (route) => set({ previewRoute: route }),
    setViewport: (viewport) => set({ viewport }),
    toggleInspector: () => set((s) => ({ inspectorMode: !s.inspectorMode })),
    togglePrivacy: () => set((s) => ({ privacyActive: !s.privacyActive })),
    showToast: (msg) => set({ toastMessage: msg }),
    };
  });
}

const singletonStore = createThemeStore();

export function useThemeStore(): ThemeStoreState;
export function useThemeStore<T>(selector: (state: ThemeStoreState) => T): T;
export function useThemeStore<T>(selector?: (state: ThemeStoreState) => T) {
  return useStore(singletonStore, selector as (state: ThemeStoreState) => T);
}
