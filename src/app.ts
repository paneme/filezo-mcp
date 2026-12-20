import { createMcpHandler } from 'agents/mcp/server';
import type { Catalog } from './catalog';
import { loadCatalog } from './catalog';
import { createFilezoServer } from './server';
import { buildServerCard } from './server-card';
import {
  SERVER_DESCRIPTION,
  SERVER_NAME,
  SERVER_REPOSITORY,
  SERVER_TITLE,
  SERVER_VERSION,
  SERVER_WEBSITE,
} from './constants';

export interface AppOptions {
  catalogProvider?: () => Promise<Catalog>;
}

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body, null, 2), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      ...(init.headers ?? {}),
    },
  });

export function createFilezoApp(options: AppOptions = {}) {
  const catalogProvider =
    options.catalogProvider ?? (async () => (await loadCatalog()).catalog);

  const mcpHandler = createMcpHandler(
    async () => createFilezoServer(await catalogProvider()),
    {
      route: '/mcp',
      allowedHostnames: ['mcp.filezo.org', 'localhost', '127.0.0.1'],
      allowedOriginHostnames: '*',
      corsOptions: { origin: '*', maxAge: 86400 },
      legacy: 'stateless',
    }
  );

  return async function fetch(
    request: Request,
    env: unknown,
    ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;

    if (pathname === '/mcp') {
      return mcpHandler(request, env, ctx);
    }

    if (pathname === '/health') {
      return json({
        ok: true,
        service: SERVER_NAME,
        version: SERVER_VERSION,
        endpoint: `${url.origin}/mcp`,
      });
    }

    if (pathname === '/.well-known/mcp/server-card.json') {
      const catalog = await catalogProvider();
      return json(buildServerCard(catalog), {
        headers: { 'Cache-Control': 'public, max-age=300' },
      });
    }

    if (pathname === '/') {
      return json({
        service: SERVER_NAME,
        title: SERVER_TITLE,
        description: SERVER_DESCRIPTION,
        version: SERVER_VERSION,
        endpoint: `${url.origin}/mcp`,
        serverCard: `${url.origin}/.well-known/mcp/server-card.json`,
        website: SERVER_WEBSITE,
        repository: SERVER_REPOSITORY,
        note: 'Guide-only MCP server: it recommends Filezo browser-local tools and never receives file contents.',
      });
    }

    return json({ error: 'Not found', service: SERVER_NAME }, { status: 404 });
  };
}
