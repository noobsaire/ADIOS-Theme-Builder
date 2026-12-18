import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error ESM JS module without .d.ts
import { fetchGhlLocations } from '../ghlClient.mjs';

describe('server/ghlClient.mjs fetchGhlLocations', () => {
  it('validates token and companyId are present', async () => {
    await expect(fetchGhlLocations({ token: '', companyId: 'COMP_1' })).rejects.toMatchObject({
      status: 400,
      code: 'GHL_NOT_CONFIGURED',
    });
    await expect(fetchGhlLocations({ token: 'pit-secret', companyId: '  ' })).rejects.toMatchObject({
      status: 400,
      code: 'GHL_NOT_CONFIGURED',
    });
  });

  it('sends required GHL headers and paginates across multiple pages', async () => {
    const page1 = Array.from({ length: 100 }, (_, idx) => ({
      id: `LOC_${idx + 1}`,
      name: `Clinic ${idx + 1}`,
      email: `clinic${idx + 1}@example.com`,
    }));
    const page2 = Array.from({ length: 12 }, (_, idx) => ({
      id: `LOC_${101 + idx}`,
      companyName: `Fallback Co ${101 + idx}`,
      email: '',
    }));

    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      const parsed = new URL(url);
      expect(parsed.origin + parsed.pathname).toBe(
        'https://services.leadconnectorhq.com/locations/search'
      );
      expect(parsed.searchParams.get('companyId')).toBe('COMP_1');
      expect(parsed.searchParams.get('limit')).toBe('100');

      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer pit-secret');
      expect(headers.Version).toBe('2021-07-28');
      expect(headers.Accept).toBe('application/json');

      const skip = Number(parsed.searchParams.get('skip'));
      const locations = skip === 0 ? page1 : skip === 100 ? page2 : [];

      return new Response(JSON.stringify({ locations }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const result = await fetchGhlLocations({
      token: 'pit-secret',
      companyId: 'COMP_1',
      fetchImpl: fetchMock,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://services.leadconnectorhq.com/locations/search?companyId=COMP_1&limit=100&skip=0'
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://services.leadconnectorhq.com/locations/search?companyId=COMP_1&limit=100&skip=100'
    );
    expect(result).toHaveLength(112);
    expect(result[0]).toEqual({
      locationId: 'LOC_1',
      name: 'Clinic 1',
      email: 'clinic1@example.com',
    });
    expect(result[100]).toEqual({
      locationId: 'LOC_101',
      name: 'Fallback Co 101',
      email: '',
    });
  });

  it('returns actionable 401/403 error mentioning locations.readonly and never leaks token', async () => {
    const fetch401 = vi.fn(async () => {
      return new Response(JSON.stringify({ message: 'Invalid token pit-secret' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    let err401: (Error & { status?: number; code?: string }) | undefined;
    try {
      await fetchGhlLocations({
        token: 'pit-secret',
        companyId: 'COMP_1',
        fetchImpl: fetch401,
      });
    } catch (err) {
      err401 = err as Error & { status?: number; code?: string };
    }

    expect(err401).toBeDefined();
    expect(err401?.status).toBe(401);
    expect(err401?.code).toBe('GHL_AUTH_ERROR');
    expect(err401?.message).toContain('locations.readonly');
    expect(err401?.message).toContain('GHL_PRIVATE_TOKEN');
    expect(err401?.message).toContain('GHL_COMPANY_ID');
    expect(err401?.message).not.toContain('pit-secret');

    const fetchErr = vi.fn(async () => {
      throw new Error('socket hang up with Bearer pit-secret');
    });
    await expect(
      fetchGhlLocations({
        token: 'pit-secret',
        companyId: 'COMP_1',
        fetchImpl: fetchErr,
      })
    ).rejects.toSatisfy((err: Error) => !err.message.includes('pit-secret'));
  });
});
