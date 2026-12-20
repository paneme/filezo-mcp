import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { SNAPSHOT_CATALOG } from '../src/catalog';
import { createFilezoApp } from '../src/app';

let server: http.Server;
let baseUrl: string;
let client: Client;

function firstText(result: { content?: Array<{ type?: string; text?: string }> }): string {
  return (result.content ?? []).filter((item) => item.type === 'text').map((item) => item.text ?? '').join('\n');
}

beforeAll(async () => {
  const app = createFilezoApp({ catalogProvider: async () => SNAPSHOT_CATALOG });
  server = http.createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = Buffer.concat(chunks);
    const host = req.headers.host ?? '127.0.0.1';
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) value.forEach((entry) => headers.append(key, entry));
      else if (typeof value === 'string') headers.set(key, value);
    }
    const request = new Request(new URL(req.url ?? '/', `http://${host}`), {
      method: req.method ?? 'GET',
      headers,
      body:
        body.length > 0 && req.method !== 'GET' && req.method !== 'HEAD'
          ? new Uint8Array(body)
          : undefined,
    });
    try {
      const response = await app(request, {}, { waitUntil() {} } as unknown as ExecutionContext);
      res.statusCode = response.status;
      response.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      res.statusCode = 500;
      res.end(error instanceof Error ? error.stack : String(error));
    }
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('test server did not bind');
  baseUrl = `http://127.0.0.1:${address.port}`;

  client = new Client({ name: 'filezo-mcp-test', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`));
  await client.connect(transport);
});

afterAll(async () => {
  await client?.close().catch(() => {});
  await new Promise<void>((resolve) => server?.close(() => resolve()));
});

describe('MCP protocol over Streamable HTTP', () => {
  it('lists the 3 guide tools with read-only annotations', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'find_file_tool',
      'get_tool_details',
      'plan_file_workflow',
    ]);
    for (const tool of tools) {
      expect(tool.description).toBeTruthy();
      expect(tool.annotations?.readOnlyHint).toBe(true);
      expect(tool.annotations?.destructiveHint).toBe(false);
      expect(tool.annotations?.openWorldHint).toBe(false);
      const properties = (tool.inputSchema.properties ?? {}) as Record<string, unknown>;
      for (const forbidden of ['file', 'files', 'content', 'data', 'bytes', 'base64', 'url', 'path']) {
        expect(Object.keys(properties).map((key) => key.toLowerCase())).not.toContain(forbidden);
      }
    }
  });

  it('calls find_file_tool, get_tool_details, and plan_file_workflow', async () => {
    const found = await client.callTool({
      name: 'find_file_tool',
      arguments: { query: 'compress pdf' },
    });
    expect(found.isError).not.toBe(true);
    const foundText = firstText(found);
    expect(foundText).toContain('Compress PDF');
    expect(foundText).toContain('https://www.filezo.org/compress-pdf/?utm_source=mcp');
    expect(foundText).toMatch(/never receives file contents/i);

    const details = await client.callTool({
      name: 'get_tool_details',
      arguments: { slug: 'compress-pdf' },
    });
    expect(details.isError).not.toBe(true);
    const detailsText = firstText(details);
    expect(detailsText).toContain('# Compress PDF');
    expect(detailsText).toContain('Limits and common questions');
    expect(detailsText).toContain('utm_source=mcp');

    const workflow = await client.callTool({
      name: 'plan_file_workflow',
      arguments: { input_format: 'pdf', output_format: 'jpg' },
    });
    expect(workflow.isError).not.toBe(true);
    const workflowText = firstText(workflow);
    expect(workflowText).toContain('PDF to Images');
    expect(workflowText).toContain('https://www.filezo.org/pdf-to-jpg/?utm_source=mcp');

    const unsupported = await client.callTool({
      name: 'plan_file_workflow',
      arguments: { input_format: 'docx', output_format: 'pdf' },
    });
    expect(firstText(unsupported)).toMatch(/docx/i);
    expect(firstText(unsupported)).toContain('Closest live tools');
  });

  it('returns helpful errors for unknown slugs and rejects file arguments', async () => {
    const unknown = await client.callTool({
      name: 'get_tool_details',
      arguments: { slug: 'not-a-real-tool' },
    });
    expect(unknown.isError).toBe(true);
    expect(firstText(unknown)).toContain('No live Filezo tool has the slug');
    expect(firstText(unknown)).toContain('Live slugs:');

    let invalid: unknown;
    try {
      invalid = await client.callTool({
        name: 'find_file_tool',
        arguments: { query: 'compress pdf', file: 'base64-data' },
      });
    } catch (error) {
      invalid = error;
    }
    if (invalid && typeof invalid === 'object' && 'content' in invalid) {
      expect((invalid as { isError?: boolean }).isError).toBe(true);
    } else {
      expect(invalid).toBeTruthy();
    }
  });

  it('serves catalog and privacy resources and helper prompts', async () => {
    const { resources } = await client.listResources();
    expect(resources.map((resource) => resource.uri).sort()).toEqual([
      'filezo://catalog',
      'filezo://privacy',
    ]);

    const catalogResource = await client.readResource({ uri: 'filezo://catalog' });
    const catalogText = (catalogResource.contents[0] as { text?: string }).text ?? '';
    const parsed = JSON.parse(catalogText);
    expect(parsed.tools).toHaveLength(15);
    expect(parsed.tools.every((tool: { url: string }) => tool.url.startsWith('https://www.filezo.org/'))).toBe(
      true
    );

    const privacyResource = await client.readResource({ uri: 'filezo://privacy' });
    const privacyText = (privacyResource.contents[0] as { text?: string }).text ?? '';
    expect(privacyText).toMatch(/never receives, stores, or processes file contents/i);

    const { prompts } = await client.listPrompts();
    expect(prompts.map((prompt) => prompt.name).sort()).toEqual([
      'compress_pdf_locally',
      'convert_pdf_to_images',
      'extract_audio_from_video',
    ]);
    const prompt = await client.getPrompt({ name: 'convert_pdf_to_images' });
    expect(prompt.messages[0].content.type).toBe('text');
    expect((prompt.messages[0].content as { text?: string }).text).toContain('find_file_tool');
  });
});

describe('HTTP endpoints', () => {
  it('serves health, server card, root info, and CORS preflight', async () => {
    const health = await fetch(`${baseUrl}/health`);
    expect(health.status).toBe(200);
    const healthBody = await health.json();
    expect(healthBody).toMatchObject({ ok: true, service: 'filezo-mcp', version: '1.0.0' });

    const cardResponse = await fetch(`${baseUrl}/.well-known/mcp/server-card.json`);
    expect(cardResponse.status).toBe(200);
    const card = (await cardResponse.json()) as {
      serverInfo: { title: string };
      authentication: { required: boolean };
      tools: Array<{ name: string }>;
    };
    expect(card.serverInfo.title).toBe('Filezo Local File Tools');
    expect(card.authentication.required).toBe(false);
    expect(card.tools).toHaveLength(3);
    expect(card.tools.map((tool) => tool.name)).toContain('find_file_tool');

    const root = await fetch(`${baseUrl}/`);
    expect(root.status).toBe(200);
    const rootBody = (await root.json()) as { endpoint: string };
    expect(rootBody.endpoint).toBe(`${baseUrl}/mcp`);

    const preflight = await fetch(`${baseUrl}/mcp`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://example.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    });
    expect([200, 204]).toContain(preflight.status);
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*');

    const missing = await fetch(`${baseUrl}/not-found`);
    expect(missing.status).toBe(404);
  });
});
