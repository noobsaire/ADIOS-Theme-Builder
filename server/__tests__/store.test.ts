import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultThemeConfig } from '../../src/engine';
// @ts-expect-error ESM JS module without .d.ts
import { createMemoryStore, createPgStore } from '../store.mjs';

describe('server/store.mjs createMemoryStore contract', () => {
  let store: ReturnType<typeof createMemoryStore>;

  beforeEach(async () => {
    store = createMemoryStore();
    await store.init();
  });

  afterEach(async () => {
    await store.close();
  });

  it('init() bootstraps default agency cleanly and is idempotent', async () => {
    expect(store.mode).toBe('memory');

    const agency = await store.getAgency();
    expect(agency.id).toBe('default');
    expect(agency.slug).toBe('ad-ios');
    expect(agency.name).toBe('AD-IOS Digital');
    expect(agency.ghlCompanyId).toBe('');
    expect(agency.lastDeployedAt).toBeNull();
    expect(agency.lastRuntimeHash).toBeNull();
    expect(agency.lastTargetSummary).toBe('');
    expect(agency.agencyConfig.applyToAgency).toBe(false);
    expect(agency.agencyConfig.applyToLogin).toBe(false);
    expect(agency.agencyConfig.brand.domain).toBe('app.ad-ios.com');

    // Mutate agency config via updateAgencyConfig, then call init() again
    const updated = await store.updateAgencyConfig({
      ...agency.agencyConfig,
      applyToLogin: true,
      brand: { ...agency.agencyConfig.brand, domain: 'portal.custom.io' },
    });
    expect(updated.agencyConfig.applyToLogin).toBe(true);

    await store.init();
    const afterReinit = await store.getAgency();
    expect(afterReinit.agencyConfig.applyToLogin).toBe(true);
    expect(afterReinit.agencyConfig.brand.domain).toBe('portal.custom.io');

    const deployed = await store.recordDeployment({
      runtimeHash: 'abc123def456',
      targetSummary: '2 sub-accounts (1 theme)',
      deployedAt: '2026-12-18T10:00:00.000Z',
    });
    expect(deployed.lastRuntimeHash).toBe('abc123def456');
    expect(deployed.lastTargetSummary).toBe('2 sub-accounts (1 theme)');
    expect(deployed.lastDeployedAt).toBe('2026-12-18T10:00:00.000Z');
  });

  it('createTheme generates immutable hyphenated IDs and enforces case-insensitive unique names', async () => {
    const cfg = createDefaultThemeConfig();
    const created = await store.createTheme({ name: 'Maximus', config: cfg });

    expect(created.id).toMatch(/^thm-[a-z0-9-]+$/);
    expect(created.id).not.toContain('_');
    expect(created.agencyId).toBe('default');
    expect(created.name).toBe('Maximus');
    expect(created.config.id).toBe(created.id);
    expect(created.config.name).toBe('Maximus');
    expect(created.assignedLocationIds).toEqual([]);
    expect(created.assignedLocationCount).toBe(0);

    // Reject duplicate name regardless of case
    await expect(store.createTheme({ name: 'maximus', config: cfg })).rejects.toMatchObject({
      status: 409,
      code: 'DUPLICATE_NAME',
    });

    // Reject blank name
    await expect(store.createTheme({ name: '   ', config: cfg })).rejects.toMatchObject({
      status: 400,
    });

    // Explicit valid hyphenated ID is accepted; invalid ID with underscores falls back to thm-<hex>
    const explicit = await store.createTheme({
      id: 'custom-vip-1',
      name: 'VIP Theme',
      config: cfg,
    });
    expect(explicit.id).toBe('custom-vip-1');

    const fallback = await store.createTheme({
      id: 'bad_id_with_underscore',
      name: 'Fallback ID Theme',
      config: cfg,
    });
    expect(fallback.id).toMatch(/^thm-[a-z0-9-]+$/);
  });

  it('updateTheme renames without changing id, preserves assignments, and rejects colliding names with 409', async () => {
    const cfgA = createDefaultThemeConfig();
    const cfgB = createDefaultThemeConfig();
    const themeA = await store.createTheme({ name: 'Nebula Aurora', config: cfgA });
    const themeB = await store.createTheme({ name: 'Codebreaker', config: cfgB });

    await store.applyAssignments({
      themeId: themeA.id,
      assignLocationIds: ['LOC_1'],
    });

    // Renaming own case succeeds and keeps immutable ID + assignments
    const renamed = await store.updateTheme(themeA.id, {
      name: 'Maximus',
      config: { ...themeA.config, id: 'attempted-override-id', name: 'Ignored' },
    });
    expect(renamed.id).toBe(themeA.id);
    expect(renamed.name).toBe('Maximus');
    expect(renamed.config.id).toBe(themeA.id);
    expect(renamed.config.name).toBe('Maximus');
    expect(renamed.assignedLocationIds).toEqual(['LOC_1']);
    expect(renamed.assignedLocationCount).toBe(1);

    // Renaming to another theme's name (case-insensitive) fails with 409
    await expect(
      store.updateTheme(themeA.id, { name: 'CODEBREAKER', config: renamed.config })
    ).rejects.toMatchObject({
      status: 409,
      code: 'DUPLICATE_NAME',
    });

    // Updating non-existent ID fails with 404
    await expect(
      store.updateTheme('thm-doesnotexist', { name: 'Ghost', config: cfgA })
    ).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });

    // Verify themeB unaffected
    const fetchedB = await store.getTheme(themeB.id);
    expect(fetchedB?.name).toBe('Codebreaker');
  });

  it('applyAssignments enforces 1 theme per location atomically and supports unassign', async () => {
    const themeA = await store.createTheme({ name: 'Theme A', config: createDefaultThemeConfig() });
    const themeB = await store.createTheme({ name: 'Theme B', config: createDefaultThemeConfig() });

    const first = await store.applyAssignments({
      themeId: themeA.id,
      assignLocationIds: [' LOC_1 ', 'LOC_1', 'LOC_2'],
    });
    expect(first.affectedLocationIds).toEqual(['LOC_1', 'LOC_2']);
    expect(first.assignments).toHaveLength(2);

    // Override LOC_1 to Theme B while leaving LOC_2 on Theme A
    const override = await store.applyAssignments({
      themeId: themeB.id,
      assignLocationIds: ['LOC_1'],
    });
    expect(override.affectedLocationIds).toEqual(['LOC_1']);
    expect(override.assignments).toHaveLength(2);
    expect(override.assignments.find((a: { locationId: string }) => a.locationId === 'LOC_1')?.themeId).toBe(
      themeB.id
    );
    expect(override.assignments.find((a: { locationId: string }) => a.locationId === 'LOC_2')?.themeId).toBe(
      themeA.id
    );

    // Unassign LOC_1 without specifying themeId
    const unassign = await store.applyAssignments({
      unassignLocationIds: ['LOC_1'],
    });
    expect(unassign.affectedLocationIds).toEqual(['LOC_1']);
    expect(unassign.assignments).toHaveLength(1);
    expect(unassign.assignments[0].locationId).toBe('LOC_2');

    // Assigning with non-existent themeId throws 404
    await expect(
      store.applyAssignments({ themeId: 'thm-missing', assignLocationIds: ['LOC_9'] })
    ).rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('deleteTheme cascades assignments and returns affectedLocationIds', async () => {
    const theme = await store.createTheme({ name: 'Disposable', config: createDefaultThemeConfig() });
    await store.applyAssignments({
      themeId: theme.id,
      assignLocationIds: ['LOC_1', 'LOC_2'],
    });

    const res = await store.deleteTheme(theme.id);
    expect(res.deleted).toBe(true);
    expect(res.affectedLocationIds.sort()).toEqual(['LOC_1', 'LOC_2']);
    expect(await store.getTheme(theme.id)).toBeNull();
    expect(await store.listAssignments()).toEqual([]);

    const missing = await store.deleteTheme(theme.id);
    expect(missing).toEqual({ deleted: false, affectedLocationIds: [] });
  });

  it('upsertSyncedLocations soft-deactivates absent GHL locations while keeping assignments and manual locations', async () => {
    const theme = await store.createTheme({ name: 'Primary', config: createDefaultThemeConfig() });

    await store.upsertSyncedLocations([
      { locationId: 'LOC_GHL_1', name: 'Alpha Dental', email: 'alpha@example.com' },
      { locationId: 'LOC_GHL_2', name: 'Beta MedSpa', email: 'beta@example.com' },
    ]);
    await store.addManualLocation({ locationId: 'LOC_MANUAL_1', name: 'VIP Manual' });

    await store.applyAssignments({
      themeId: theme.id,
      assignLocationIds: ['LOC_GHL_2', 'LOC_MANUAL_1'],
    });

    // Re-sync omits LOC_GHL_2 -> must mark isActive=false, keep assignment, preserve LOC_MANUAL_1
    const refreshed = await store.upsertSyncedLocations([
      { locationId: 'LOC_GHL_1', name: 'Alpha Dental Updated', email: 'alpha@example.com' },
    ]);

    const ghl1 = refreshed.find((l: { locationId: string }) => l.locationId === 'LOC_GHL_1');
    const ghl2 = refreshed.find((l: { locationId: string }) => l.locationId === 'LOC_GHL_2');
    const manual1 = refreshed.find((l: { locationId: string }) => l.locationId === 'LOC_MANUAL_1');

    expect(ghl1).toMatchObject({
      name: 'Alpha Dental Updated',
      source: 'ghl',
      isActive: true,
      assignedThemeId: null,
    });
    expect(ghl2).toMatchObject({
      name: 'Beta MedSpa',
      source: 'ghl',
      isActive: false,
      assignedThemeId: theme.id,
      assignedThemeName: 'Primary',
    });
    expect(manual1).toMatchObject({
      name: 'VIP Manual',
      source: 'manual',
      isActive: true,
      assignedThemeId: theme.id,
      assignedThemeName: 'Primary',
    });

    // Active locations come before inactive ones
    const activeFlags = refreshed.map((l: { isActive: boolean }) => l.isActive);
    expect(activeFlags).toEqual([true, true, false]);
  });

  it('importThemesBulk imports multiple themes and auto-suffixes colliding names', async () => {
    const cfg = createDefaultThemeConfig();
    await store.createTheme({ name: 'Nebula', config: cfg });

    const res = await store.importThemesBulk([
      { name: 'Nebula', config: cfg },
      { name: 'nebula', config: cfg },
      { name: 'Fresh Theme', config: cfg },
      { name: '', config: null as unknown as typeof cfg },
    ]);

    expect(res.skipped).toBe(1);
    expect(res.imported).toHaveLength(3);
    expect(res.imported.map((t: { name: string }) => t.name)).toEqual([
      'Nebula (Imported)',
      'nebula (Imported 2)',
      'Fresh Theme',
    ]);
    for (const item of res.imported) {
      expect(item.id).toMatch(/^thm-[a-z0-9-]+$/);
    }
  });
});

describe('server/store.mjs createPgStore validation & SQL transaction handling', () => {
  it('throws cleanly without leaking databaseUrl if connection string is missing', () => {
    expect(() => createPgStore('')).toThrow(/DATABASE_URL/i);
  });

  it('runs DDL, commits transactions on applyAssignments, and maps 23505 to 409 DUPLICATE_NAME', async () => {
    const queries: Array<{ sql: string; params?: unknown[] }> = [];
    const mockClient = {
      query: vi.fn(async (sql: string, params?: unknown[]) => {
        queries.push({ sql, params });
        if (sql.includes('SELECT id FROM themes')) {
          return { rows: [{ id: 'thm-11112222' }], rowCount: 1 };
        }
        if (sql.includes('FROM location_theme_assignments a')) {
          return {
            rows: [
              {
                agency_id: 'default',
                location_id: 'LOC_1',
                theme_id: 'thm-11112222',
                theme_name: 'Alpha',
                assigned_at: new Date('2026-12-18T00:00:00.000Z'),
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      }),
      release: vi.fn(),
    };

    const mockPool = {
      query: vi.fn(async (sql: string, params?: unknown[]) => {
        queries.push({ sql, params });
        if (sql.includes('INSERT INTO themes')) {
          const err = Object.assign(new Error('duplicate key value violates unique constraint'), {
            code: '23505',
            constraint: 'themes_agency_name_unique_idx',
          });
          throw err;
        }
        return { rows: [], rowCount: 0 };
      }),
      connect: vi.fn(async () => mockClient),
      end: vi.fn(async () => {}),
    };

    const pgStore = createPgStore('postgres://secretuser:secretpass@localhost:5432/adios', {
      _pool: mockPool,
    });
    expect(pgStore.mode).toBe('postgres');

    await pgStore.init();
    expect(queries.some((q) => q.sql.includes('CREATE TABLE IF NOT EXISTS agencies'))).toBe(true);
    expect(queries.some((q) => q.sql.includes('themes_agency_name_unique_idx'))).toBe(true);
    expect(queries.some((q) => q.sql.includes('location_theme_assignments'))).toBe(true);

    await expect(
      pgStore.createTheme({ name: 'Alpha', config: createDefaultThemeConfig() })
    ).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_NAME' });

    const assigned = await pgStore.applyAssignments({
      themeId: 'thm-11112222',
      assignLocationIds: ['LOC_1'],
      unassignLocationIds: [],
    });
    expect(assigned.assignments).toHaveLength(1);
    expect(mockClient.query.mock.calls.some((c) => c[0] === 'BEGIN')).toBe(true);
    expect(mockClient.query.mock.calls.some((c) => c[0] === 'COMMIT')).toBe(true);
    expect(mockClient.release).toHaveBeenCalledTimes(1);

    await pgStore.close();
    expect(mockPool.end).toHaveBeenCalledTimes(1);

    // Also ensure DB password / connection string is redacted from driver errors
    mockPool.query.mockRejectedValueOnce(
      new Error('connect failed for postgres://secretuser:secretpass@localhost:5432/adios')
    );
    await expect(pgStore.listThemes()).rejects.toSatisfy(
      (err: Error) => !err.message.includes('secretpass')
    );
  });
});
