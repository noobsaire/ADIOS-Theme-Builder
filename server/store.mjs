import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;

const DEFAULT_AGENCY_ID = 'default';
const DEFAULT_AGENCY_SLUG = 'ad-ios';
const DEFAULT_AGENCY_NAME = 'AD-IOS Digital';
const DEFAULT_BRAND_DOMAIN = 'app.ad-ios.com';
const IMMUTABLE_ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;

const FALLBACK_MENU_ITEMS = [
  { id: 'launchpad', defaultLabel: 'Launchpad', label: 'Launchpad', route: 'dashboard', visible: true, badge: '', color: '#6366F1' },
  { id: 'dashboard', defaultLabel: 'Dashboard', label: 'Dashboard', route: 'dashboard', visible: true, badge: '', color: '#3B82F6' },
  { id: 'conversations', defaultLabel: 'Conversations', label: 'Conversations', route: 'conversations', visible: true, badge: '4', color: '#06B6D4' },
  { id: 'calendars', defaultLabel: 'Calendars', label: 'Calendars', route: 'calendars', visible: true, badge: '', color: '#10B981' },
  { id: 'contacts', defaultLabel: 'Contacts', label: 'Contacts', route: 'contacts', visible: true, badge: '', color: '#8B5CF6' },
  { id: 'opportunities', defaultLabel: 'Opportunities', label: 'Opportunities', route: 'opportunities', visible: true, badge: '', color: '#F59E0B' },
  { id: 'payments', defaultLabel: 'Payments', label: 'Payments', route: 'dashboard', visible: true, badge: '', color: '#14B8A6' },
  { id: 'ai-agents', defaultLabel: 'AI Agents', label: 'AI Agents', route: 'dashboard', visible: true, badge: 'AI', color: '#EC4899' },
  { id: 'marketing', defaultLabel: 'Marketing', label: 'Marketing', route: 'dashboard', visible: true, badge: '', color: '#F97316' },
  { id: 'automation', defaultLabel: 'Automation', label: 'Automation', route: 'dashboard', visible: true, badge: '', color: '#0EA5E9' },
  { id: 'sites', defaultLabel: 'Sites', label: 'Sites', route: 'dashboard', visible: true, badge: '', color: '#6366F1' },
  { id: 'media-storage', defaultLabel: 'Media Storage', label: 'Media Storage', route: 'dashboard', visible: true, badge: '', color: '#64748B' },
  { id: 'reputation', defaultLabel: 'Reputation', label: 'Reputation', route: 'dashboard', visible: true, badge: '', color: '#EAB308' },
  { id: 'reporting', defaultLabel: 'Reporting', label: 'Reporting', route: 'dashboard', visible: true, badge: '', color: '#22C55E' },
  { id: 'settings', defaultLabel: 'Settings', label: 'Settings', route: 'dashboard', visible: true, badge: '', color: '#475569' },
];

const PG_DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS agencies (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    ghl_company_id TEXT NOT NULL DEFAULT '',
    agency_config JSONB NOT NULL,
    last_deployed_at TIMESTAMPTZ,
    last_runtime_hash TEXT,
    last_target_summary TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS themes (
    id TEXT PRIMARY KEY,
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    config JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS themes_agency_name_unique_idx
    ON themes (agency_id, LOWER(name))`,
  `CREATE TABLE IF NOT EXISTS ghl_locations (
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    location_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'ghl',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (agency_id, location_id)
  )`,
  `CREATE TABLE IF NOT EXISTS location_theme_assignments (
    agency_id TEXT NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
    location_id TEXT NOT NULL,
    theme_id TEXT NOT NULL REFERENCES themes(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (agency_id, location_id)
  )`,
];

function httpError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cloneJson(value) {
  return structuredClone(value);
}

function toIso(value) {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function buildFallbackAgencyConfig(agencyName) {
  return {
    brand: {
      name: agencyName || DEFAULT_AGENCY_NAME,
      logoUrl: '',
      domain: DEFAULT_BRAND_DOMAIN,
    },
    palette: {
      primary: '#4F46E5',
      accent: '#06B6D4',
      sidebarBg: '#FFFFFF',
      canvasBg: '#F4F7FB',
      hoverText: '#312E81',
    },
    gradient: {
      type: 'aurora',
      angle: 135,
      useMidpoint: true,
      midpoint: '#7C3AED',
      intensity: 'balanced',
    },
    fontId: 'plus-jakarta-sans',
    layout: {
      navMode: 'sidebar',
      hoverFlyouts: true,
      ambientShimmer: true,
      cornerRadius: 'modern',
      surfaceStyle: 'elevated',
      motionPreset: 'smooth',
      cardHoverLift: true,
      routeTransitions: true,
      buttonMicroInteractions: true,
      navHoverSlide: true,
    },
    menuStyle: {
      iconStyle: 'tiles3d',
      iconSize: 'md',
      activeIndicator: 'pill',
    },
    menuItems: FALLBACK_MENU_ITEMS.map((item) => ({ ...item })),
    login: {
      enabled: true,
      layout: 'split-brand',
      headline: 'Welcome back to your growth command center',
      subheadline: 'Sign in to manage pipelines, conversations, and automations.',
      photoUrl: '',
      hideFooter: true,
    },
    buttonsPrivacy: {
      buttonStyle: 'gradient',
      syncButtonWithPrimary: true,
      buttonColor: '#4F46E5',
      privacyEyeEnabled: true,
    },
    customCss: {
      code: '',
      scopeToTheme: true,
    },
    applyToLogin: false,
    applyToAgency: false,
  };
}

async function resolveDefaultAgencyConfig(defaults, agencyName) {
  if (isPlainObject(defaults.defaultAgencyConfig)) {
    return cloneJson(defaults.defaultAgencyConfig);
  }
  try {
    const engine = await import('../dist-server/engine.mjs');
    if (typeof engine.createDefaultAgencyConfig === 'function') {
      const cfg = engine.createDefaultAgencyConfig();
      if (agencyName && cfg?.brand) {
        cfg.brand.name = agencyName;
      }
      return cfg;
    }
  } catch {
    // Engine bundle may not exist yet during unit tests; use identical built-in fallback.
  }
  return buildFallbackAgencyConfig(agencyName);
}

function resolveDefaults(defaults = {}) {
  const agencyId =
    typeof defaults.agencyId === 'string' && defaults.agencyId.trim()
      ? defaults.agencyId.trim()
      : DEFAULT_AGENCY_ID;
  const slug =
    typeof defaults.slug === 'string' && defaults.slug.trim()
      ? defaults.slug.trim().toLowerCase()
      : DEFAULT_AGENCY_SLUG;
  const name =
    typeof defaults.name === 'string' && defaults.name.trim()
      ? defaults.name.trim()
      : DEFAULT_AGENCY_NAME;
  const ghlCompanyId =
    typeof defaults.ghlCompanyId === 'string' ? defaults.ghlCompanyId.trim() : '';

  return { agencyId, slug, name, ghlCompanyId };
}

function resolveThemeId(explicitId) {
  if (typeof explicitId === 'string') {
    const cleaned = explicitId.trim().toLowerCase();
    if (IMMUTABLE_ID_RE.test(cleaned)) {
      return cleaned;
    }
  }
  return `thm-${crypto.randomBytes(4).toString('hex')}`;
}

function validateThemeName(rawName) {
  if (typeof rawName !== 'string' || !rawName.trim()) {
    throw httpError(400, 'INVALID_NAME', 'Theme name is required.');
  }
  return rawName.trim();
}

function validateConfig(rawConfig, label = 'Theme config') {
  if (!isPlainObject(rawConfig)) {
    throw httpError(400, 'INVALID_CONFIG', `${label} must be an object.`);
  }
  return cloneJson(rawConfig);
}

function normalizeIdList(rawIds) {
  if (!Array.isArray(rawIds)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawIds) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function normalizeLocationBatch(locations) {
  if (!Array.isArray(locations)) {
    throw httpError(400, 'INVALID_LOCATIONS', 'Locations must be an array.');
  }
  const byId = new Map();
  for (const item of locations) {
    if (!isPlainObject(item)) continue;
    const rawId = typeof item.locationId === 'string'
      ? item.locationId
      : typeof item.id === 'string'
        ? item.id
        : '';
    const locationId = rawId.trim();
    if (!locationId) continue;
    const rawName =
      typeof item.name === 'string' && item.name.trim()
        ? item.name.trim()
        : typeof item.companyName === 'string' && item.companyName.trim()
          ? item.companyName.trim()
          : locationId;
    const email = typeof item.email === 'string' ? item.email.trim() : '';
    byId.set(locationId, { locationId, name: rawName, email });
  }
  return Array.from(byId.values());
}

function resolveUniqueImportName(rawName, usedNamesLower) {
  const baseName = rawName.trim();
  if (!usedNamesLower.has(baseName.toLowerCase())) {
    usedNamesLower.add(baseName.toLowerCase());
    return baseName;
  }
  const firstCandidate = `${baseName} (Imported)`;
  if (!usedNamesLower.has(firstCandidate.toLowerCase())) {
    usedNamesLower.add(firstCandidate.toLowerCase());
    return firstCandidate;
  }
  let counter = 2;
  while (true) {
    const candidate = `${baseName} (Imported ${counter})`;
    if (!usedNamesLower.has(candidate.toLowerCase())) {
      usedNamesLower.add(candidate.toLowerCase());
      return candidate;
    }
    counter += 1;
  }
}

function formatAgencyRecord(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    ghlCompanyId: row.ghl_company_id ?? row.ghlCompanyId ?? '',
    agencyConfig: cloneJson(row.agency_config ?? row.agencyConfig),
    lastDeployedAt: toIso(row.last_deployed_at ?? row.lastDeployedAt ?? null),
    lastRuntimeHash: row.last_runtime_hash ?? row.lastRuntimeHash ?? null,
    lastTargetSummary: row.last_target_summary ?? row.lastTargetSummary ?? '',
    createdAt: toIso(row.created_at ?? row.createdAt),
    updatedAt: toIso(row.updated_at ?? row.updatedAt),
  };
}

function formatThemeRecord(row) {
  const id = row.id;
  const name = row.name;
  const config = cloneJson(row.config);
  config.id = id;
  config.name = name;
  const assignedLocationIds = Array.isArray(row.assigned_location_ids ?? row.assignedLocationIds)
    ? [...(row.assigned_location_ids ?? row.assignedLocationIds)]
    : [];

  return {
    id,
    agencyId: row.agency_id ?? row.agencyId,
    name,
    config,
    createdAt: toIso(row.created_at ?? row.createdAt),
    updatedAt: toIso(row.updated_at ?? row.updatedAt),
    assignedLocationIds,
    assignedLocationCount: assignedLocationIds.length,
  };
}

function formatLocationRecord(row) {
  return {
    agencyId: row.agency_id ?? row.agencyId,
    locationId: row.location_id ?? row.locationId,
    name: row.name,
    email: row.email ?? '',
    source: (row.source ?? 'ghl') === 'manual' ? 'manual' : 'ghl',
    isActive: Boolean(row.is_active ?? row.isActive),
    syncedAt: toIso(row.synced_at ?? row.syncedAt),
    assignedThemeId: row.assigned_theme_id ?? row.assignedThemeId ?? null,
    assignedThemeName: row.assigned_theme_name ?? row.assignedThemeName ?? null,
  };
}

function formatAssignmentRecord(row) {
  return {
    agencyId: row.agency_id ?? row.agencyId,
    locationId: row.location_id ?? row.locationId,
    themeId: row.theme_id ?? row.themeId,
    themeName: row.theme_name ?? row.themeName,
    assignedAt: toIso(row.assigned_at ?? row.assignedAt),
  };
}

/**
 * Create a PostgreSQL-backed store implementing the shared agency/theme/location repository API.
 */
export function createPgStore(databaseUrl, defaults = {}) {
  const cfg = resolveDefaults(defaults);
  const customPool = defaults._pool ?? null;
  const connStr = typeof databaseUrl === 'string' ? databaseUrl.trim() : '';

  if (!customPool && !connStr) {
    throw httpError(500, 'DB_NOT_CONFIGURED', 'DATABASE_URL is required for PostgreSQL store.');
  }

  const pool = customPool || new Pool({ connectionString: connStr });
  let dbPassword = '';
  if (connStr) {
    try {
      dbPassword = decodeURIComponent(new URL(connStr).password || '');
    } catch {
      // Ignore malformed URL during redaction setup
    }
  }

  function sanitizeAndRethrow(err, themeName = '') {
    if (err && err.code === '23505') {
      const constraint = String(err.constraint || '');
      const message = String(err.message || '');
      if (
        constraint === 'themes_agency_name_unique_idx' ||
        message.includes('themes_agency_name_unique_idx')
      ) {
        throw httpError(
          409,
          'DUPLICATE_NAME',
          themeName
            ? `A theme named "${themeName}" already exists.`
            : 'A theme with that name already exists.'
        );
      }
      if (constraint === 'themes_pkey' || message.includes('themes_pkey')) {
        throw httpError(409, 'DUPLICATE_ID', 'A theme with that ID already exists.');
      }
    }

    if (err && typeof err.message === 'string') {
      let safeMessage = err.message;
      if (connStr && safeMessage.includes(connStr)) {
        safeMessage = safeMessage.split(connStr).join('[REDACTED]');
      }
      if (dbPassword && safeMessage.includes(dbPassword)) {
        safeMessage = safeMessage.split(dbPassword).join('[REDACTED]');
      }
      if (safeMessage !== err.message) {
        throw Object.assign(new Error(safeMessage), {
          status: err.status || 500,
          code: err.code || 'DB_ERROR',
        });
      }
    }
    throw err;
  }

  async function withTransaction(work) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async function queryLocations(executor) {
    const res = await executor.query(
      `SELECT
         l.agency_id,
         l.location_id,
         l.name,
         l.email,
         l.source,
         l.is_active,
         l.synced_at,
         a.theme_id AS assigned_theme_id,
         t.name AS assigned_theme_name
       FROM ghl_locations l
       LEFT JOIN location_theme_assignments a
         ON a.agency_id = l.agency_id AND a.location_id = l.location_id
       LEFT JOIN themes t
         ON t.agency_id = a.agency_id AND t.id = a.theme_id
       WHERE l.agency_id = $1
       ORDER BY l.is_active DESC, LOWER(l.name) ASC, l.name ASC, l.location_id ASC`,
      [cfg.agencyId]
    );
    return res.rows.map(formatLocationRecord);
  }

  async function queryAssignments(executor) {
    const res = await executor.query(
      `SELECT
         a.agency_id,
         a.location_id,
         a.theme_id,
         t.name AS theme_name,
         a.assigned_at
       FROM location_theme_assignments a
       JOIN themes t
         ON t.agency_id = a.agency_id AND t.id = a.theme_id
       WHERE a.agency_id = $1
       ORDER BY a.assigned_at ASC, a.location_id ASC`,
      [cfg.agencyId]
    );
    return res.rows.map(formatAssignmentRecord);
  }

  async function insertThemeRow(executor, { id, name, config }) {
    const normalizedConfig = cloneJson(config);
    normalizedConfig.id = id;
    normalizedConfig.name = name;

    const res = await executor.query(
      `INSERT INTO themes (id, agency_id, name, config)
       VALUES ($1, $2, $3, $4::jsonb)
       RETURNING id, agency_id, name, config, created_at, updated_at`,
      [id, cfg.agencyId, name, JSON.stringify(normalizedConfig)]
    );
    return formatThemeRecord({ ...res.rows[0], assigned_location_ids: [] });
  }

  return {
    mode: 'postgres',

    async init() {
      try {
        for (const ddl of PG_DDL_STATEMENTS) {
          await pool.query(ddl);
        }
        const initialAgencyConfig = await resolveDefaultAgencyConfig(defaults, cfg.name);
        await pool.query(
          `INSERT INTO agencies (id, slug, name, ghl_company_id, agency_config)
           VALUES ($1, $2, $3, $4, $5::jsonb)
           ON CONFLICT (id) DO NOTHING`,
          [cfg.agencyId, cfg.slug, cfg.name, cfg.ghlCompanyId, JSON.stringify(initialAgencyConfig)]
        );
        if (cfg.ghlCompanyId) {
          await pool.query(
            `UPDATE agencies
             SET ghl_company_id = $2
             WHERE id = $1 AND ghl_company_id = ''`,
            [cfg.agencyId, cfg.ghlCompanyId]
          );
        }
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async close() {
      await pool.end();
    },

    async getAgency() {
      try {
        const res = await pool.query('SELECT * FROM agencies WHERE id = $1', [cfg.agencyId]);
        if (res.rows.length === 0) {
          throw httpError(404, 'NOT_FOUND', 'Agency record not initialized.');
        }
        return formatAgencyRecord(res.rows[0]);
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async updateAgencyConfig(agencyConfig) {
      const nextConfig = validateConfig(agencyConfig, 'Agency config');
      try {
        const res = await pool.query(
          `UPDATE agencies
           SET agency_config = $2::jsonb, updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [cfg.agencyId, JSON.stringify(nextConfig)]
        );
        if (res.rows.length === 0) {
          throw httpError(404, 'NOT_FOUND', 'Agency record not initialized.');
        }
        return formatAgencyRecord(res.rows[0]);
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async recordDeployment({ runtimeHash = null, targetSummary = '', deployedAt } = {}) {
      const deployedIso = deployedAt ? toIso(deployedAt) : new Date().toISOString();
      try {
        const res = await pool.query(
          `UPDATE agencies
           SET last_runtime_hash = $2,
               last_target_summary = $3,
               last_deployed_at = $4::timestamptz,
               updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [
            cfg.agencyId,
            runtimeHash ?? null,
            typeof targetSummary === 'string' ? targetSummary : '',
            deployedIso,
          ]
        );
        if (res.rows.length === 0) {
          throw httpError(404, 'NOT_FOUND', 'Agency record not initialized.');
        }
        return formatAgencyRecord(res.rows[0]);
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async listThemes() {
      try {
        const res = await pool.query(
          `SELECT
             t.id,
             t.agency_id,
             t.name,
             t.config,
             t.created_at,
             t.updated_at,
             COALESCE(
               ARRAY_AGG(a.location_id ORDER BY a.assigned_at ASC, a.location_id ASC)
                 FILTER (WHERE a.location_id IS NOT NULL),
               '{}'
             ) AS assigned_location_ids
           FROM themes t
           LEFT JOIN location_theme_assignments a
             ON a.agency_id = t.agency_id AND a.theme_id = t.id
           WHERE t.agency_id = $1
           GROUP BY t.id
           ORDER BY t.updated_at DESC, t.created_at DESC`,
          [cfg.agencyId]
        );
        return res.rows.map(formatThemeRecord);
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async getTheme(id) {
      if (typeof id !== 'string' || !id.trim()) return null;
      try {
        const res = await pool.query(
          `SELECT
             t.id,
             t.agency_id,
             t.name,
             t.config,
             t.created_at,
             t.updated_at,
             COALESCE(
               ARRAY_AGG(a.location_id ORDER BY a.assigned_at ASC, a.location_id ASC)
                 FILTER (WHERE a.location_id IS NOT NULL),
               '{}'
             ) AS assigned_location_ids
           FROM themes t
           LEFT JOIN location_theme_assignments a
             ON a.agency_id = t.agency_id AND a.theme_id = t.id
           WHERE t.agency_id = $1 AND t.id = $2
           GROUP BY t.id`,
          [cfg.agencyId, id.trim()]
        );
        return res.rows.length > 0 ? formatThemeRecord(res.rows[0]) : null;
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async createTheme({ name, config, id } = {}) {
      const cleanName = validateThemeName(name);
      const cleanConfig = validateConfig(config);
      const themeId = resolveThemeId(id);

      try {
        return await insertThemeRow(pool, { id: themeId, name: cleanName, config: cleanConfig });
      } catch (err) {
        sanitizeAndRethrow(err, cleanName);
      }
    },

    async updateTheme(id, { name, config } = {}) {
      const targetId = typeof id === 'string' ? id.trim() : '';
      if (!targetId) {
        throw httpError(404, 'NOT_FOUND', 'Theme not found.');
      }

      let attemptedName = typeof name === 'string' ? name.trim() : '';
      try {
        return await withTransaction(async (client) => {
          const existingRes = await client.query(
            `SELECT
               t.id,
               t.agency_id,
               t.name,
               t.config,
               t.created_at,
               t.updated_at,
               COALESCE(
                 ARRAY_AGG(a.location_id ORDER BY a.assigned_at ASC, a.location_id ASC)
                   FILTER (WHERE a.location_id IS NOT NULL),
                 '{}'
               ) AS assigned_location_ids
             FROM themes t
             LEFT JOIN location_theme_assignments a
               ON a.agency_id = t.agency_id AND a.theme_id = t.id
             WHERE t.agency_id = $1 AND t.id = $2
             GROUP BY t.id`,
            [cfg.agencyId, targetId]
          );
          if (existingRes.rows.length === 0) {
            throw httpError(404, 'NOT_FOUND', 'Theme not found.');
          }

          const current = existingRes.rows[0];
          const nextName = name !== undefined ? validateThemeName(name) : current.name;
          attemptedName = nextName;
          const nextConfig =
            config !== undefined ? validateConfig(config) : cloneJson(current.config);
          nextConfig.id = targetId;
          nextConfig.name = nextName;

          const updatedRes = await client.query(
            `UPDATE themes
             SET name = $3, config = $4::jsonb, updated_at = NOW()
             WHERE agency_id = $1 AND id = $2
             RETURNING id, agency_id, name, config, created_at, updated_at`,
            [cfg.agencyId, targetId, nextName, JSON.stringify(nextConfig)]
          );
          return formatThemeRecord({
            ...updatedRes.rows[0],
            assigned_location_ids: current.assigned_location_ids,
          });
        });
      } catch (err) {
        sanitizeAndRethrow(err, attemptedName);
      }
    },

    async deleteTheme(id) {
      const targetId = typeof id === 'string' ? id.trim() : '';
      if (!targetId) {
        return { deleted: false, affectedLocationIds: [] };
      }
      try {
        return await withTransaction(async (client) => {
          const affectedRes = await client.query(
            `SELECT location_id
             FROM location_theme_assignments
             WHERE agency_id = $1 AND theme_id = $2
             ORDER BY location_id ASC`,
            [cfg.agencyId, targetId]
          );
          const affectedLocationIds = affectedRes.rows.map((r) => r.location_id);
          const delRes = await client.query(
            'DELETE FROM themes WHERE agency_id = $1 AND id = $2 RETURNING id',
            [cfg.agencyId, targetId]
          );
          if (delRes.rowCount === 0) {
            return { deleted: false, affectedLocationIds: [] };
          }
          return { deleted: true, affectedLocationIds };
        });
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async importThemesBulk(items) {
      if (!Array.isArray(items)) {
        throw httpError(400, 'INVALID_IMPORT', 'Items must be an array.');
      }
      try {
        return await withTransaction(async (client) => {
          const existingRes = await client.query(
            'SELECT LOWER(name) AS lname FROM themes WHERE agency_id = $1',
            [cfg.agencyId]
          );
          const usedNamesLower = new Set(existingRes.rows.map((r) => r.lname));
          const imported = [];
          let skipped = 0;

          for (const item of items) {
            if (!isPlainObject(item) || !isPlainObject(item.config)) {
              skipped += 1;
              continue;
            }
            const rawName =
              typeof item.name === 'string' && item.name.trim()
                ? item.name.trim()
                : typeof item.config.name === 'string' && item.config.name.trim()
                  ? item.config.name.trim()
                  : '';
            if (!rawName) {
              skipped += 1;
              continue;
            }

            const uniqueName = resolveUniqueImportName(rawName, usedNamesLower);
            const themeId = resolveThemeId();
            const created = await insertThemeRow(client, {
              id: themeId,
              name: uniqueName,
              config: item.config,
            });
            imported.push(created);
          }

          return { imported, skipped };
        });
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async listLocations() {
      try {
        return await queryLocations(pool);
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async upsertSyncedLocations(locations) {
      const batch = normalizeLocationBatch(locations);
      const ids = batch.map((l) => l.locationId);
      const names = batch.map((l) => l.name);
      const emails = batch.map((l) => l.email);

      try {
        return await withTransaction(async (client) => {
          if (ids.length > 0) {
            await client.query(
              `INSERT INTO ghl_locations (agency_id, location_id, name, email, source, is_active, synced_at)
               SELECT $1, loc_id, loc_name, loc_email, 'ghl', TRUE, NOW()
               FROM UNNEST($2::text[], $3::text[], $4::text[]) AS t(loc_id, loc_name, loc_email)
               ON CONFLICT (agency_id, location_id) DO UPDATE SET
                 name = EXCLUDED.name,
                 email = EXCLUDED.email,
                 source = 'ghl',
                 is_active = TRUE,
                 synced_at = NOW()`,
              [cfg.agencyId, ids, names, emails]
            );
            await client.query(
              `UPDATE ghl_locations
               SET is_active = FALSE
               WHERE agency_id = $1
                 AND source = 'ghl'
                 AND NOT (location_id = ANY($2::text[]))`,
              [cfg.agencyId, ids]
            );
          } else {
            await client.query(
              `UPDATE ghl_locations
               SET is_active = FALSE
               WHERE agency_id = $1 AND source = 'ghl'`,
              [cfg.agencyId]
            );
          }
          return await queryLocations(client);
        });
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async addManualLocation({ locationId, name, email = '' } = {}) {
      const cleanId = typeof locationId === 'string' ? locationId.trim() : '';
      if (!cleanId) {
        throw httpError(400, 'INVALID_LOCATION_ID', 'Location ID is required.');
      }
      const cleanName =
        typeof name === 'string' && name.trim() ? name.trim() : cleanId;
      const cleanEmail = typeof email === 'string' ? email.trim() : '';

      try {
        await pool.query(
          `INSERT INTO ghl_locations (agency_id, location_id, name, email, source, is_active, synced_at)
           VALUES ($1, $2, $3, $4, 'manual', TRUE, NOW())
           ON CONFLICT (agency_id, location_id) DO UPDATE SET
             name = EXCLUDED.name,
             email = CASE WHEN EXCLUDED.email <> '' THEN EXCLUDED.email ELSE ghl_locations.email END,
             source = 'manual',
             is_active = TRUE,
             synced_at = NOW()`,
          [cfg.agencyId, cleanId, cleanName, cleanEmail]
        );
        const res = await pool.query(
          `SELECT
             l.agency_id,
             l.location_id,
             l.name,
             l.email,
             l.source,
             l.is_active,
             l.synced_at,
             a.theme_id AS assigned_theme_id,
             t.name AS assigned_theme_name
           FROM ghl_locations l
           LEFT JOIN location_theme_assignments a
             ON a.agency_id = l.agency_id AND a.location_id = l.location_id
           LEFT JOIN themes t
             ON t.agency_id = a.agency_id AND t.id = a.theme_id
           WHERE l.agency_id = $1 AND l.location_id = $2`,
          [cfg.agencyId, cleanId]
        );
        return formatLocationRecord(res.rows[0]);
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async listAssignments() {
      try {
        return await queryAssignments(pool);
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },

    async applyAssignments({ themeId, assignLocationIds = [], unassignLocationIds = [] } = {}) {
      const assignList = normalizeIdList(assignLocationIds);
      const assignSet = new Set(assignList);
      const unassignList = normalizeIdList(unassignLocationIds).filter((id) => !assignSet.has(id));
      const affectedLocationIds = [...assignList, ...unassignList];

      try {
        return await withTransaction(async (client) => {
          if (assignList.length > 0) {
            const targetThemeId = typeof themeId === 'string' ? themeId.trim() : '';
            if (!targetThemeId) {
              throw httpError(404, 'NOT_FOUND', 'Theme not found.');
            }
            const check = await client.query(
              'SELECT id FROM themes WHERE agency_id = $1 AND id = $2',
              [cfg.agencyId, targetThemeId]
            );
            if (check.rows.length === 0) {
              throw httpError(404, 'NOT_FOUND', 'Theme not found.');
            }

            await client.query(
              `INSERT INTO location_theme_assignments (agency_id, location_id, theme_id, assigned_at)
               SELECT $1, loc_id, $3, NOW()
               FROM UNNEST($2::text[]) AS loc_id
               ON CONFLICT (agency_id, location_id) DO UPDATE SET
                 theme_id = EXCLUDED.theme_id,
                 assigned_at = NOW()`,
              [cfg.agencyId, assignList, targetThemeId]
            );
          }

          if (unassignList.length > 0) {
            await client.query(
              `DELETE FROM location_theme_assignments
               WHERE agency_id = $1 AND location_id = ANY($2::text[])`,
              [cfg.agencyId, unassignList]
            );
          }

          const assignments = await queryAssignments(client);
          return { assignments, affectedLocationIds };
        });
      } catch (err) {
        sanitizeAndRethrow(err);
      }
    },
  };
}

/**
 * Create an in-memory store with the exact same async contract as createPgStore.
 */
export function createMemoryStore(defaults = {}) {
  const cfg = resolveDefaults(defaults);
  let agency = null;
  let seqCounter = 0;
  const themes = new Map();
  const locations = new Map();
  const assignments = new Map();

  function getAssignedIdsForTheme(themeId) {
    const matching = [];
    for (const row of assignments.values()) {
      if (row.themeId === themeId) {
        matching.push(row);
      }
    }
    matching.sort((a, b) => {
      const cmp = a.assignedAt.localeCompare(b.assignedAt);
      return cmp !== 0 ? cmp : a.locationId.localeCompare(b.locationId);
    });
    return matching.map((row) => row.locationId);
  }

  function findThemeByNameLower(lowerName, excludeId = null) {
    for (const item of themes.values()) {
      if (excludeId && item.id === excludeId) continue;
      if (item.name.toLowerCase() === lowerName) {
        return item;
      }
    }
    return null;
  }

  function snapshotLocations() {
    const list = [];
    for (const loc of locations.values()) {
      const assign = assignments.get(loc.locationId);
      const theme = assign ? themes.get(assign.themeId) : null;
      list.push(
        formatLocationRecord({
          ...loc,
          assignedThemeId: theme ? theme.id : null,
          assignedThemeName: theme ? theme.name : null,
        })
      );
    }
    list.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const lowerCmp = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      if (lowerCmp !== 0) return lowerCmp;
      const nameCmp = a.name.localeCompare(b.name);
      if (nameCmp !== 0) return nameCmp;
      return a.locationId.localeCompare(b.locationId);
    });
    return list;
  }

  function snapshotAssignments() {
    const list = [];
    for (const row of assignments.values()) {
      const theme = themes.get(row.themeId);
      if (!theme) continue;
      list.push(
        formatAssignmentRecord({
          ...row,
          themeName: theme.name,
        })
      );
    }
    list.sort((a, b) => {
      const cmp = a.assignedAt.localeCompare(b.assignedAt);
      return cmp !== 0 ? cmp : a.locationId.localeCompare(b.locationId);
    });
    return list;
  }

  function insertMemoryTheme({ id, name, config }) {
    const now = new Date().toISOString();
    seqCounter += 1;
    const record = {
      id,
      agencyId: cfg.agencyId,
      name,
      config: cloneJson(config),
      createdAt: now,
      updatedAt: now,
      seq: seqCounter,
    };
    record.config.id = id;
    record.config.name = name;
    themes.set(id, record);
    return formatThemeRecord({ ...record, assignedLocationIds: [] });
  }

  return {
    mode: 'memory',

    async init() {
      if (agency) {
        if (cfg.ghlCompanyId && !agency.ghlCompanyId) {
          agency.ghlCompanyId = cfg.ghlCompanyId;
        }
        return;
      }
      const now = new Date().toISOString();
      const initialAgencyConfig = await resolveDefaultAgencyConfig(defaults, cfg.name);
      agency = {
        id: cfg.agencyId,
        slug: cfg.slug,
        name: cfg.name,
        ghlCompanyId: cfg.ghlCompanyId,
        agencyConfig: initialAgencyConfig,
        lastDeployedAt: null,
        lastRuntimeHash: null,
        lastTargetSummary: '',
        createdAt: now,
        updatedAt: now,
      };
    },

    async close() {
      // No-op for memory store
    },

    async getAgency() {
      if (!agency) {
        throw httpError(404, 'NOT_FOUND', 'Agency record not initialized.');
      }
      return formatAgencyRecord(agency);
    },

    async updateAgencyConfig(agencyConfig) {
      if (!agency) {
        throw httpError(404, 'NOT_FOUND', 'Agency record not initialized.');
      }
      agency.agencyConfig = validateConfig(agencyConfig, 'Agency config');
      agency.updatedAt = new Date().toISOString();
      return formatAgencyRecord(agency);
    },

    async recordDeployment({ runtimeHash = null, targetSummary = '', deployedAt } = {}) {
      if (!agency) {
        throw httpError(404, 'NOT_FOUND', 'Agency record not initialized.');
      }
      const now = new Date().toISOString();
      agency.lastRuntimeHash = runtimeHash ?? null;
      agency.lastTargetSummary = typeof targetSummary === 'string' ? targetSummary : '';
      agency.lastDeployedAt = deployedAt ? toIso(deployedAt) : now;
      agency.updatedAt = now;
      return formatAgencyRecord(agency);
    },

    async listThemes() {
      const items = Array.from(themes.values());
      items.sort((a, b) => {
        const cmp = b.updatedAt.localeCompare(a.updatedAt);
        return cmp !== 0 ? cmp : b.seq - a.seq;
      });
      return items.map((item) =>
        formatThemeRecord({
          ...item,
          assignedLocationIds: getAssignedIdsForTheme(item.id),
        })
      );
    },

    async getTheme(id) {
      if (typeof id !== 'string' || !id.trim()) return null;
      const item = themes.get(id.trim());
      if (!item) return null;
      return formatThemeRecord({
        ...item,
        assignedLocationIds: getAssignedIdsForTheme(item.id),
      });
    },

    async createTheme({ name, config, id } = {}) {
      const cleanName = validateThemeName(name);
      const cleanConfig = validateConfig(config);
      if (findThemeByNameLower(cleanName.toLowerCase())) {
        throw httpError(409, 'DUPLICATE_NAME', `A theme named "${cleanName}" already exists.`);
      }

      let themeId = resolveThemeId(id);
      if (themes.has(themeId)) {
        if (typeof id === 'string' && IMMUTABLE_ID_RE.test(id.trim().toLowerCase())) {
          throw httpError(409, 'DUPLICATE_ID', 'A theme with that ID already exists.');
        }
        while (themes.has(themeId)) {
          themeId = resolveThemeId();
        }
      }

      return insertMemoryTheme({ id: themeId, name: cleanName, config: cleanConfig });
    },

    async updateTheme(id, { name, config } = {}) {
      const targetId = typeof id === 'string' ? id.trim() : '';
      const existing = targetId ? themes.get(targetId) : null;
      if (!existing) {
        throw httpError(404, 'NOT_FOUND', 'Theme not found.');
      }

      const nextName = name !== undefined ? validateThemeName(name) : existing.name;
      if (findThemeByNameLower(nextName.toLowerCase(), targetId)) {
        throw httpError(409, 'DUPLICATE_NAME', `A theme named "${nextName}" already exists.`);
      }

      const nextConfig =
        config !== undefined ? validateConfig(config) : cloneJson(existing.config);
      nextConfig.id = targetId;
      nextConfig.name = nextName;

      seqCounter += 1;
      existing.name = nextName;
      existing.config = nextConfig;
      existing.updatedAt = new Date().toISOString();
      existing.seq = seqCounter;

      return formatThemeRecord({
        ...existing,
        assignedLocationIds: getAssignedIdsForTheme(targetId),
      });
    },

    async deleteTheme(id) {
      const targetId = typeof id === 'string' ? id.trim() : '';
      if (!targetId || !themes.has(targetId)) {
        return { deleted: false, affectedLocationIds: [] };
      }

      const affectedLocationIds = [];
      for (const [locId, row] of assignments.entries()) {
        if (row.themeId === targetId) {
          affectedLocationIds.push(locId);
          assignments.delete(locId);
        }
      }
      affectedLocationIds.sort();
      themes.delete(targetId);
      return { deleted: true, affectedLocationIds };
    },

    async importThemesBulk(items) {
      if (!Array.isArray(items)) {
        throw httpError(400, 'INVALID_IMPORT', 'Items must be an array.');
      }
      const usedNamesLower = new Set(
        Array.from(themes.values()).map((t) => t.name.toLowerCase())
      );
      const imported = [];
      let skipped = 0;

      for (const item of items) {
        if (!isPlainObject(item) || !isPlainObject(item.config)) {
          skipped += 1;
          continue;
        }
        const rawName =
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim()
            : typeof item.config.name === 'string' && item.config.name.trim()
              ? item.config.name.trim()
              : '';
        if (!rawName) {
          skipped += 1;
          continue;
        }

        const uniqueName = resolveUniqueImportName(rawName, usedNamesLower);
        let themeId = resolveThemeId();
        while (themes.has(themeId)) {
          themeId = resolveThemeId();
        }
        imported.push(insertMemoryTheme({ id: themeId, name: uniqueName, config: item.config }));
      }

      return { imported, skipped };
    },

    async listLocations() {
      return snapshotLocations();
    },

    async upsertSyncedLocations(incoming) {
      const batch = normalizeLocationBatch(incoming);
      const now = new Date().toISOString();
      const incomingIds = new Set();

      for (const item of batch) {
        incomingIds.add(item.locationId);
        locations.set(item.locationId, {
          agencyId: cfg.agencyId,
          locationId: item.locationId,
          name: item.name,
          email: item.email,
          source: 'ghl',
          isActive: true,
          syncedAt: now,
        });
      }

      for (const loc of locations.values()) {
        if (loc.source === 'ghl' && !incomingIds.has(loc.locationId)) {
          loc.isActive = false;
        }
      }

      return snapshotLocations();
    },

    async addManualLocation({ locationId, name, email = '' } = {}) {
      const cleanId = typeof locationId === 'string' ? locationId.trim() : '';
      if (!cleanId) {
        throw httpError(400, 'INVALID_LOCATION_ID', 'Location ID is required.');
      }
      const existing = locations.get(cleanId);
      const cleanName =
        typeof name === 'string' && name.trim() ? name.trim() : cleanId;
      const cleanEmail =
        typeof email === 'string' && email.trim()
          ? email.trim()
          : existing?.email || '';
      const now = new Date().toISOString();

      locations.set(cleanId, {
        agencyId: cfg.agencyId,
        locationId: cleanId,
        name: cleanName,
        email: cleanEmail,
        source: 'manual',
        isActive: true,
        syncedAt: now,
      });

      const assign = assignments.get(cleanId);
      const theme = assign ? themes.get(assign.themeId) : null;
      return formatLocationRecord({
        ...locations.get(cleanId),
        assignedThemeId: theme ? theme.id : null,
        assignedThemeName: theme ? theme.name : null,
      });
    },

    async listAssignments() {
      return snapshotAssignments();
    },

    async applyAssignments({ themeId, assignLocationIds = [], unassignLocationIds = [] } = {}) {
      const assignList = normalizeIdList(assignLocationIds);
      const assignSet = new Set(assignList);
      const unassignList = normalizeIdList(unassignLocationIds).filter((id) => !assignSet.has(id));
      const affectedLocationIds = [...assignList, ...unassignList];

      if (assignList.length > 0) {
        const targetThemeId = typeof themeId === 'string' ? themeId.trim() : '';
        if (!targetThemeId || !themes.has(targetThemeId)) {
          throw httpError(404, 'NOT_FOUND', 'Theme not found.');
        }
        const now = new Date().toISOString();
        for (const locId of assignList) {
          assignments.set(locId, {
            agencyId: cfg.agencyId,
            locationId: locId,
            themeId: targetThemeId,
            assignedAt: now,
          });
        }
      }

      for (const locId of unassignList) {
        assignments.delete(locId);
      }

      return {
        assignments: snapshotAssignments(),
        affectedLocationIds,
      };
    },
  };
}
