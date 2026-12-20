import { describe, expect, it, vi } from 'vitest';
import { CATALOG_URL, SNAPSHOT_CATALOG, catalogSchema, loadCatalog } from '../src/catalog';

function fakeCache() {
  const store = new Map<string, Response>();
  return {
    match: vi.fn(async (request: Request) => store.get(request.url)?.clone()),
    put: vi.fn(async (request: Request, response: Response) => {
      store.set(request.url, response.clone());
    }),
  };
}

describe('loadCatalog', () => {
  it('fetches and caches the live catalog', async () => {
    const cache = fakeCache();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(SNAPSHOT_CATALOG), { status: 200 }));
    const result = await loadCatalog({ cache, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result.source).toBe('live');
    expect(result.catalog.tools).toHaveLength(15);
    expect(fetchImpl).toHaveBeenCalledWith(CATALOG_URL, expect.any(Object));
    expect(cache.put).toHaveBeenCalledTimes(1);

    const cachedFetch = vi.fn();
    const second = await loadCatalog({ cache, fetchImpl: cachedFetch as unknown as typeof fetch });
    expect(second.source).toBe('live');
    expect(second.catalog.tools).toHaveLength(15);
    expect(cachedFetch).not.toHaveBeenCalled();
  });

  it('falls back to the bundled snapshot on network errors or bad data', async () => {
    const failingFetch = vi.fn(async () => {
      throw new Error('network down');
    });
    const fallback = await loadCatalog({ fetchImpl: failingFetch as unknown as typeof fetch });
    expect(fallback.source).toBe('snapshot');
    expect(fallback.catalog).toEqual(SNAPSHOT_CATALOG);

    const badFetch = vi.fn(async () => new Response('not json', { status: 200 }));
    const fallbackBad = await loadCatalog({ fetchImpl: badFetch as unknown as typeof fetch });
    expect(fallbackBad.source).toBe('snapshot');

    const httpError = vi.fn(async () => new Response('{}', { status: 503 }));
    const fallbackHttp = await loadCatalog({ fetchImpl: httpError as unknown as typeof fetch });
    expect(fallbackHttp.source).toBe('snapshot');
  });
});

describe('catalogSchema', () => {
  it('rejects invalid catalog data', () => {
    expect(() => catalogSchema.parse({ ...SNAPSHOT_CATALOG, schemaVersion: 2 })).toThrow();
    expect(() =>
      catalogSchema.parse({ ...SNAPSHOT_CATALOG, site: { ...SNAPSHOT_CATALOG.site, localOnly: false } })
    ).toThrow();
    const [first, ...rest] = SNAPSHOT_CATALOG.tools;
    expect(() =>
      catalogSchema.parse({
        ...SNAPSHOT_CATALOG,
        tools: [{ ...first, slug: '' }, ...rest],
      })
    ).toThrow();
  });
});
