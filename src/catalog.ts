import { z } from 'zod';
import snapshotJson from './catalog.snapshot.json';

/**
 * Runtime copy of https://www.filezo.org/mcp-catalog.json.
 *
 * The Worker tries the live URL first (with Cache API caching) and falls back
 * to the bundled snapshot if the site is unreachable. Only live English tools
 * appear in this catalog; it never contains file contents or user data.
 */
const faqSchema = z.object({
  q: z.string().min(1),
  a: z.string().min(1),
});

const relatedSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  url: z.string().url(),
});

const nextSchema = relatedSchema.extend({
  description: z.string(),
});

export const catalogToolSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(['pdf', 'image', 'audio']),
  url: z.string().url(),
  description: z.string().min(1),
  seoDescription: z.string().min(1),
  primaryKeyword: z.string().min(1),
  keywords: z.array(z.string()),
  formats: z.array(z.string()).min(1),
  group: z.string().min(1),
  accepts: z.array(z.enum(['pdf', 'image', 'audio', 'video', 'text'])),
  produces: z.array(z.enum(['pdf', 'image', 'audio', 'video', 'text'])),
  related: z.array(relatedSchema),
  next: z.array(nextSchema),
  faqs: z.array(faqSchema),
  published: z.string().nullable(),
  updated: z.string().nullable(),
});

export const catalogSchema = z.object({
  schemaVersion: z.literal(1),
  site: z.object({
    name: z.string().min(1),
    url: z.string().url(),
    description: z.string().min(1),
    privacyUrl: z.string().url(),
    termsUrl: z.string().url(),
    supportEmail: z.string().email(),
    localOnly: z.literal(true),
    mcpNote: z.string().min(1),
  }),
  categories: z.array(
    z.object({
      id: z.enum(['pdf', 'image', 'audio']),
      name: z.string().min(1),
      url: z.string().url(),
      description: z.string().min(1),
    })
  ),
  tools: z.array(catalogToolSchema).min(1),
});

export type Catalog = z.infer<typeof catalogSchema>;
export type CatalogTool = z.infer<typeof catalogToolSchema>;
export type CatalogCategory = Catalog['categories'][number];

export const CATALOG_URL = 'https://www.filezo.org/mcp-catalog.json';
export const SNAPSHOT_CATALOG: Catalog = catalogSchema.parse(snapshotJson);

export interface LoadedCatalog {
  catalog: Catalog;
  source: 'live' | 'snapshot';
}

function parseCatalog(text: string): Catalog {
  return catalogSchema.parse(JSON.parse(text));
}

async function fetchCatalog(url: string, fetchImpl: typeof fetch = fetch): Promise<Catalog> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetchImpl(url, {
      headers: { accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`${url} returned HTTP ${response.status}`);
    }
    return parseCatalog(await response.text());
  } finally {
    clearTimeout(timer);
  }
}

type CacheLike = {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
};

type WorkerCtx = { waitUntil?: (promise: Promise<unknown>) => void };

/**
 * Fetch the live catalog, cache it for five minutes in the Workers Cache API,
 * and fall back to the bundled snapshot when the site is unavailable. Never
 * touches user files or user-supplied URLs.
 */
export async function loadCatalog(options: {
  url?: string;
  fetchImpl?: typeof fetch;
  cache?: CacheLike;
  ctx?: WorkerCtx;
} = {}): Promise<LoadedCatalog> {
  const url = options.url ?? CATALOG_URL;
  const fetchImpl = options.fetchImpl ?? fetch;
  const cache =
    options.cache ??
    (globalThis as unknown as { caches?: { default?: CacheLike } }).caches?.default;

  try {
    if (cache) {
      const key = new Request(url);
      const hit = await cache.match(key);
      if (hit) {
        return { catalog: parseCatalog(await hit.text()), source: 'live' };
      }
    }

    const catalog = await fetchCatalog(url, fetchImpl);

    if (cache) {
      const put = cache
        .put(
          new Request(url),
          new Response(JSON.stringify(catalog), {
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=300',
            },
          })
        )
        .catch(() => {});
      if (options.ctx?.waitUntil) options.ctx.waitUntil(put);
      else await put;
    }

    return { catalog, source: 'live' };
  } catch (error) {
    console.warn(
      '[filezo-mcp] live catalog unavailable; using bundled snapshot:',
      error instanceof Error ? error.message : String(error)
    );
    return { catalog: SNAPSHOT_CATALOG, source: 'snapshot' };
  }
}
