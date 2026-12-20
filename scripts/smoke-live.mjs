#!/usr/bin/env node
/**
 * Live smoke test for the deployed Filezo MCP server.
 *
 *   npm run smoke:live
 *   npm run smoke:live -- https://mcp.filezo.org/mcp
 *
 * It connects with the official MCP client, lists tools/resources/prompts, and
 * calls each tool once against the public endpoint.
 */
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const target = process.argv[2] || process.env.MCP_URL || 'https://mcp.filezo.org/mcp';
const base = target.replace(/\/mcp\/?$/, '');

// Retry transient network/connect failures (useful on flaky links).
const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (input, init) => {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await realFetch(input, init);
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }
  throw lastError;
};

function textOf(result) {
  return (result?.content ?? [])
    .filter((item) => item.type === 'text')
    .map((item) => item.text ?? '')
    .join('\n');
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

const client = new Client({ name: 'filezo-mcp-smoke', version: '1.0.0' }, { timeout: 180000 });
const transport = new StreamableHTTPClientTransport(new URL(target));
await client.connect(transport);

try {
  const health = await fetch(`${base}/health`);
  check(health.ok, `health returned HTTP ${health.status}`);
  const cardResponse = await fetch(`${base}/.well-known/mcp/server-card.json`);
  check(cardResponse.ok, `server-card returned HTTP ${cardResponse.status}`);
  const card = await cardResponse.json();
  check(card.tools?.length === 3, `server-card tools count was ${card.tools?.length}`);

  const { tools } = await client.listTools();
  check(tools.length === 3, `expected 3 tools, got ${tools.length}`);

  const found = await client.callTool({ name: 'find_file_tool', arguments: { query: 'compress pdf' } });
  const foundText = textOf(found);
  check(!found.isError, `find_file_tool errored: ${foundText}`);
  check(foundText.includes('https://www.filezo.org/compress-pdf/'), 'find_file_tool link missing');
  check(foundText.includes('utm_source=mcp'), 'find_file_tool UTM missing');

  const details = await client.callTool({ name: 'get_tool_details', arguments: { slug: 'compress-pdf' } });
  const detailsText = textOf(details);
  check(!details.isError && detailsText.includes('# Compress PDF'), 'get_tool_details failed');

  const workflow = await client.callTool({
    name: 'plan_file_workflow',
    arguments: { input_format: 'pdf', output_format: 'jpg' },
  });
  const workflowText = textOf(workflow);
  check(!workflow.isError && workflowText.includes('pdf-to-jpg'), 'plan_file_workflow failed');

  const { resources } = await client.listResources();
  check(resources.length === 2, `expected 2 resources, got ${resources.length}`);
  const { prompts } = await client.listPrompts();
  check(prompts.length === 3, `expected 3 prompts, got ${prompts.length}`);

  console.log(
    JSON.stringify(
      {
        ok: true,
        target,
        tools: tools.map((tool) => tool.name),
        resources: resources.map((resource) => resource.uri),
        prompts: prompts.map((prompt) => prompt.name),
        sampleLinks: (foundText.match(/https:\/\/www\.filezo\.org\/\S+/g) ?? []).slice(0, 3),
      },
      null,
      2
    )
  );
} finally {
  await client.close().catch(() => {});
}
