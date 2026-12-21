# Filezo MCP (`filezo-mcp`)

A small, public, read-only remote MCP server for **Filezo** — free browser-local PDF, image, audio, and video tools.

This server is a **guide and recommendation service**, not a file converter. It never receives, stores, or processes files. It helps AI assistants find the right Filezo tool, explain its real limits, and return the browser link where the user's device does the work.

- **Endpoint:** `https://mcp.filezo.org/mcp` (Streamable HTTP, no auth)
- **Server card:** `https://mcp.filezo.org/.well-known/mcp/server-card.json`
- **Health:** `https://mcp.filezo.org/health`
- **Website:** `https://www.filezo.org/`
- **License:** [MIT](./LICENSE)
- **MCP Registry status:** `server.json` is prepared but **not yet published**. No directories have been submitted yet. **On hold (2026-12-20):** the current version only recommends tools and returns links; it will be enriched later (preferred: a real local stdio converter for PDF/images, or MCP Apps). Directory submissions / backlink promotion are deferred until all of Filezo's SOON/parked tools are live and the owner explicitly starts it — see [PUBLISHING.md](./PUBLISHING.md).

## Privacy and scope

- **No file contents, ever.** Tool schemas accept only text, enums, and numbers. There is no file, base64, binary, or arbitrary URL-fetch argument.
- **No accounts, database, or stored user data.** The Worker is stateless. Tool arguments are used only to answer the request in memory.
- **Files stay in the browser.** Every returned link opens a Filezo page that processes the file locally on the user's device.
- **Only live tools.** The catalog contains Filezo's 15 live English tools; parked / not-yet-live tools are excluded.
- **Public data only.** Catalog links carry `utm_source=mcp&utm_medium=referral` so Filezo can measure referral traffic in Google Analytics.

## Tools

| Tool | What it does | Inputs |
|---|---|---|
| `find_file_tool` | Finds matching live Filezo tools for a task, category, or format pair. | `query?`, `category?`, `input_format?`, `output_format?`, `limit?` |
| `get_tool_details` | Returns formats, limits/FAQs, related tools, and the link for one live tool. | `slug` |
| `plan_file_workflow` | Plans a 1–2 step browser-local workflow from input format to output format, or suggests tools for a task. | `input_format?`, `output_format?`, `task?` |

All tools are annotated `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`.

Example calls:

```json
{ "name": "find_file_tool", "arguments": { "query": "compress pdf" } }
{ "name": "get_tool_details", "arguments": { "slug": "compress-pdf" } }
{ "name": "plan_file_workflow", "arguments": { "input_format": "pdf", "output_format": "jpg" } }
```

### Resources

- `filezo://catalog` — the live catalog JSON (15 tools, formats, FAQs, related tools, workflows)
- `filezo://privacy` — how Filezo handles files and what this server receives

### Prompts

- `convert_pdf_to_images`
- `compress_pdf_locally`
- `extract_audio_from_video`

## Connect

Use this URL in a client that supports remote Streamable HTTP MCP servers:

```text
https://mcp.filezo.org/mcp
```

Claude Code example:

```bash
claude mcp add --transport http filezo https://mcp.filezo.org/mcp
```

Generic client configuration (where the client accepts a remote URL):

```json
{
  "mcpServers": {
    "filezo": {
      "url": "https://mcp.filezo.org/mcp"
    }
  }
}
```

No API key, OAuth, or local runtime is required.

## How the catalog stays current

The Worker fetches `https://www.filezo.org/mcp-catalog.json` (generated from the Filezo site's single tool data source) and caches it for five minutes in the Workers Cache API. If the site is unreachable it falls back to the bundled `src/catalog.snapshot.json`.

When Filezo adds or changes live tools, refresh the source site first, then optionally update the fallback snapshot:

```bash
npm run sync-catalog
```

`CATALOG_URL` can override the default URL for the sync script.

## Development

Requires Node.js 20+.

```bash
npm install
npm run dev          # wrangler dev; MCP endpoint at http://localhost:8787/mcp
npm run typecheck
npm test             # Vitest: unit + full MCP protocol over HTTP
npm run smoke:live   # after deploy, tests https://mcp.filezo.org/mcp
```

Project layout:

```text
src/
  app.ts            Worker fetch router: /mcp, /health, server-card, root
  index.ts          Cloudflare Worker entry
  catalog.ts        live catalog fetch + Cache API + snapshot fallback
  logic.ts          deterministic search, tool lookup, workflow planning
  render.ts         Markdown responses with UTM links
  server.ts         McpServer tools, resources, prompts
  server-card.ts    /.well-known/mcp/server-card.json
  tool-schemas.ts   Zod input schemas + tool definitions
  constants.ts      server metadata
  catalog.snapshot.json
scripts/
  sync-catalog.mjs
  smoke-live.mjs
test/
  logic.test.ts
  catalog.test.ts
  schemas-render.test.ts
  mcp.test.ts       real MCP client over Streamable HTTP
```

## Deploy

Cloudflare Workers, no bindings and no secrets:

```bash
npm run deploy
```

`wrangler.jsonc` deploys Worker `filezo-mcp` with custom domain `mcp.filezo.org` (Streamable HTTP at `/mcp`). DNS/custom-domain attachment needs Cloudflare access to the `filezo.org` zone.

## Testing

- **Unit tests** cover format aliases, ranking, category/format filters, direct and two-step workflow planning, unsupported answers, catalog validation, snapshot fallback, and renderer output.
- **Schema safety tests** assert no tool accepts file/content/data/bytes/base64/URL/path inputs and that the server card mirrors the 3 tools, 2 resources, and 3 prompts.
- **Protocol integration tests** start the Worker fetch app on a local HTTP server, connect with the official MCP client over Streamable HTTP, and call every tool plus resources and prompts.
- **HTTP checks** cover `/health`, `/.well-known/mcp/server-card.json`, `/`, CORS preflight, errors, and unknown paths.
- **Live smoke** (`npm run smoke:live`) repeats the protocol checks against the deployed endpoint.

## Third-party licenses

See [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md). Direct runtime dependencies are `agents` (MIT), `@modelcontextprotocol/server` (Apache-2.0), and `zod` (MIT).
