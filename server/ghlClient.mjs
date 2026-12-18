const GHL_LOCATIONS_SEARCH_URL = 'https://services.leadconnectorhq.com/locations/search';
const GHL_API_VERSION = '2021-07-28';
const PAGE_LIMIT = 100;

function sanitizeSecret(text, token) {
  const raw = String(text || '');
  if (!token) return raw;
  return raw.split(token).join('[REDACTED]');
}

/**
 * Fetch all GHL sub-account locations for a company using a Private Integration Token.
 */
export async function fetchGhlLocations({
  token,
  companyId,
  fetchImpl = globalThis.fetch,
  maxPages = 50,
  timeoutMs = 15000,
} = {}) {
  const cleanToken = typeof token === 'string' ? token.trim() : '';
  const cleanCompanyId = typeof companyId === 'string' ? companyId.trim() : '';

  if (!cleanToken || !cleanCompanyId) {
    throw Object.assign(
      new Error(
        'GoHighLevel sync is not configured. Set GHL_PRIVATE_TOKEN and GHL_COMPANY_ID in the server environment.'
      ),
      { status: 400, code: 'GHL_NOT_CONFIGURED' }
    );
  }

  if (typeof fetchImpl !== 'function') {
    throw Object.assign(new Error('Fetch implementation is unavailable.'), {
      status: 500,
      code: 'GHL_FETCH_UNAVAILABLE',
    });
  }

  const results = [];
  const seen = new Set();

  for (let page = 0; page < maxPages; page += 1) {
    const skip = page * PAGE_LIMIT;
    const url = `${GHL_LOCATIONS_SEARCH_URL}?companyId=${encodeURIComponent(
      cleanCompanyId
    )}&limit=${PAGE_LIMIT}&skip=${skip}`;

    let res;
    try {
      res = await fetchImpl(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cleanToken}`,
          Version: GHL_API_VERSION,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw Object.assign(
          new Error(`GoHighLevel API request timed out after ${timeoutMs}ms.`),
          { status: 504, code: 'GHL_TIMEOUT' }
        );
      }
      const safeMsg = sanitizeSecret(err?.message || 'Network request failed', cleanToken);
      throw Object.assign(
        new Error(`Failed to reach GoHighLevel API: ${safeMsg}`),
        { status: 502, code: 'GHL_NETWORK_ERROR' }
      );
    }

    if (res.status === 401 || res.status === 403) {
      throw Object.assign(
        new Error(
          `GoHighLevel API rejected credentials (HTTP ${res.status}). Check GHL_PRIVATE_TOKEN, GHL_COMPANY_ID, and ensure the Private Integration includes the locations.readonly scope.`
        ),
        { status: res.status, code: 'GHL_AUTH_ERROR' }
      );
    }

    if (!res.ok) {
      let detail = '';
      try {
        const rawText = await res.text();
        detail = sanitizeSecret(rawText, cleanToken).slice(0, 200).trim();
      } catch {
        // Ignore body read failures on error responses
      }
      const suffix = detail ? `: ${detail}` : '';
      throw Object.assign(
        new Error(`GoHighLevel API returned HTTP ${res.status}${suffix}`),
        { status: res.status >= 400 ? res.status : 502, code: 'GHL_API_ERROR' }
      );
    }

    let payload;
    try {
      payload = await res.json();
    } catch {
      throw Object.assign(
        new Error('GoHighLevel API returned invalid JSON.'),
        { status: 502, code: 'GHL_INVALID_RESPONSE' }
      );
    }

    const batch = Array.isArray(payload?.locations)
      ? payload.locations
      : Array.isArray(payload)
        ? payload
        : [];

    for (const loc of batch) {
      if (!loc || typeof loc !== 'object') continue;
      const rawId =
        typeof loc.id === 'string'
          ? loc.id
          : typeof loc.locationId === 'string'
            ? loc.locationId
            : '';
      const locationId = rawId.trim();
      if (!locationId || seen.has(locationId)) continue;
      seen.add(locationId);

      const nameSource = loc.name || loc.companyName || locationId;
      const name = String(nameSource).trim() || locationId;
      const email = typeof loc.email === 'string' ? loc.email.trim() : '';
      results.push({ locationId, name, email });
    }

    if (batch.length < PAGE_LIMIT) {
      break;
    }
  }

  return results;
}
