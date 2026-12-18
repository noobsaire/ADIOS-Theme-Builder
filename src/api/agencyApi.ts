import type { AgencyStyleConfig, ThemeConfig } from '../engine';

export interface AgencyRecord {
  id: string;
  slug: string;
  name: string;
  ghlCompanyId: string;
  agencyConfig: AgencyStyleConfig;
  lastDeployedAt: string | null;
  lastRuntimeHash: string | null;
  lastTargetSummary: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ThemeRecord {
  id: string;
  agencyId: string;
  name: string;
  config: ThemeConfig;
  createdAt: string | null;
  updatedAt: string | null;
  assignedLocationIds: string[];
  assignedLocationCount: number;
}

export interface LocationRecord {
  agencyId: string;
  locationId: string;
  name: string;
  email: string;
  source: 'ghl' | 'manual';
  isActive: boolean;
  syncedAt: string | null;
  assignedThemeId: string | null;
  assignedThemeName: string | null;
}

export interface AssignmentRecord {
  agencyId: string;
  locationId: string;
  themeId: string;
  themeName: string;
  assignedAt: string | null;
}

export interface DeploymentThemeAssetDto {
  themeKey: string;
  filename: string;
  cssHash: string;
  bytes: number;
}

export interface DeploymentSummaryDto {
  slug: string;
  scriptUrl: string;
  runtimeHash: string | null;
  runtimeFilename: string | null;
  targetSummary: string;
  deployedAt: string | null;
  themeCount: number;
  assignedLocationCount: number;
  themeAssets: DeploymentThemeAssetDto[];
  loaders: {
    ghlJs: string;
    splitSnippet: string;
    scriptTag: string;
  };
}

export interface BootstrapResponse {
  ok: true;
  agency: AgencyRecord;
  themes: ThemeRecord[];
  locations: LocationRecord[];
  assignments: AssignmentRecord[];
  deployment: DeploymentSummaryDto;
  ghlConfigured: boolean;
  storageMode: 'postgres' | 'memory';
  publicBaseUrl: string;
}

export interface ListThemesResponse {
  ok: true;
  themes: ThemeRecord[];
}

export interface ThemeMutationResponse {
  ok: true;
  theme: ThemeRecord;
}

export interface DeleteThemeResponse {
  ok: true;
  deleted: true;
  affectedLocationIds: string[];
  redeployed: boolean;
  deployment?: DeploymentSummaryDto;
  assignments?: AssignmentRecord[];
}

export interface ImportThemesBulkResponse {
  ok: true;
  imported: ThemeRecord[];
  skipped: number;
  themes: ThemeRecord[];
}

export interface ListLocationsResponse {
  ok: true;
  locations: LocationRecord[];
}

export interface SyncLocationsResponse {
  ok: true;
  syncedCount: number;
  locations: LocationRecord[];
}

export interface AddManualLocationResponse {
  ok: true;
  location: LocationRecord;
  locations: LocationRecord[];
}

export interface UpdateAgencyConfigResponse {
  ok: true;
  agency: AgencyRecord;
  deployed: boolean;
  deployment?: DeploymentSummaryDto;
}

export interface DeployAgencyResponse {
  ok: true;
  agency: AgencyRecord;
  themes: ThemeRecord[];
  locations: LocationRecord[];
  assignments: AssignmentRecord[];
  deployment: DeploymentSummaryDto;
}

export interface CreateThemeInput {
  name: string;
  config: ThemeConfig;
}

export interface UpdateThemePatch {
  name?: string;
  config?: ThemeConfig;
}

export interface ImportThemeBulkItem {
  name?: string;
  config: ThemeConfig;
}

export interface AddManualLocationInput {
  locationId: string;
  name?: string;
  email?: string;
}

export interface UpdateAgencyConfigInput {
  agencyConfig: AgencyStyleConfig;
  deploy?: boolean;
  compact?: boolean;
}

export interface DeployAgencyInput {
  themeId?: string;
  assignLocationIds?: string[];
  unassignLocationIds?: string[];
  compact?: boolean;
}

export class AgencyApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'AgencyApiError';
    this.status = status;
    if (code !== undefined) {
      this.code = code;
    }
    Object.setPrototypeOf(this, AgencyApiError.prototype);
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function parseResponseBody(res: Response): Promise<unknown> {
  if (typeof res.text === 'function') {
    const raw = await res.text();
    if (!raw.trim()) {
      return null;
    }
    try {
      return JSON.parse(raw);
    } catch {
      if (!res.ok) {
        throw new AgencyApiError(raw.trim() || `Request failed with status ${res.status}`, res.status);
      }
      throw new AgencyApiError(
        'Server returned non-JSON response (API unavailable).',
        res.status || 503,
        'INVALID_JSON'
      );
    }
  }

  if (typeof res.json === 'function') {
    try {
      return await res.json();
    } catch {
      throw new AgencyApiError(
        'Server returned invalid JSON response.',
        res.status || 503,
        'INVALID_JSON'
      );
    }
  }

  return null;
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network request failed.';
    throw new AgencyApiError(message, 0, 'NETWORK_ERROR');
  }

  const data = await parseResponseBody(res);
  if (!isPlainRecord(data)) {
    throw new AgencyApiError(
      !res.ok
        ? `Request failed with status ${res.status}`
        : 'Server returned unexpected empty response.',
      res.status || 503,
      'INVALID_JSON'
    );
  }

  if (!res.ok || data.ok === false) {
    const errorMsg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed with status ${res.status}`;
    const code = typeof data.code === 'string' && data.code ? data.code : undefined;
    throw new AgencyApiError(errorMsg, res.status || 500, code);
  }

  return data as unknown as T;
}

export async function fetchBootstrap(): Promise<BootstrapResponse> {
  return requestJson<BootstrapResponse>('/api/bootstrap', { method: 'GET' });
}

export async function fetchThemes(): Promise<ThemeRecord[]> {
  const res = await requestJson<ListThemesResponse>('/api/themes', { method: 'GET' });
  return res.themes;
}

export async function createTheme(input: CreateThemeInput): Promise<ThemeRecord> {
  const res = await requestJson<ThemeMutationResponse>('/api/themes', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.theme;
}

export async function updateTheme(id: string, patch: UpdateThemePatch): Promise<ThemeRecord> {
  const res = await requestJson<ThemeMutationResponse>(`/api/themes/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
  return res.theme;
}

export async function deleteTheme(id: string): Promise<DeleteThemeResponse> {
  return requestJson<DeleteThemeResponse>(`/api/themes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function importThemesBulk(
  themes: ImportThemeBulkItem[]
): Promise<ImportThemesBulkResponse> {
  return requestJson<ImportThemesBulkResponse>('/api/themes/import-bulk', {
    method: 'POST',
    body: JSON.stringify({ themes }),
  });
}

export async function fetchLocations(): Promise<LocationRecord[]> {
  const res = await requestJson<ListLocationsResponse>('/api/locations', { method: 'GET' });
  return res.locations;
}

export async function syncLocations(): Promise<SyncLocationsResponse> {
  return requestJson<SyncLocationsResponse>('/api/locations/sync', { method: 'POST' });
}

export async function addManualLocation(
  input: AddManualLocationInput
): Promise<AddManualLocationResponse> {
  return requestJson<AddManualLocationResponse>('/api/locations', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateAgencyConfig(
  input: UpdateAgencyConfigInput
): Promise<UpdateAgencyConfigResponse> {
  return requestJson<UpdateAgencyConfigResponse>('/api/agency/config', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deployAgency(input: DeployAgencyInput = {}): Promise<DeployAgencyResponse> {
  return requestJson<DeployAgencyResponse>('/api/agency/deploy', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export const agencyApi = {
  fetchBootstrap,
  fetchThemes,
  createTheme,
  updateTheme,
  deleteTheme,
  importThemesBulk,
  fetchLocations,
  syncLocations,
  addManualLocation,
  updateAgencyConfig,
  deployAgency,
};
