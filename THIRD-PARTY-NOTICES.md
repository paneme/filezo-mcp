# Third-Party Notices

This project uses the following packages. No third-party runtime assets are fetched from a CDN.

## Runtime dependencies

| Package | Version | License | Source |
|---|---|---|---|
| agents | 0.37.1 | MIT | https://github.com/cloudflare/agents |
| @modelcontextprotocol/server | 2.4.0 | Apache-2.0 | https://github.com/modelcontextprotocol/typescript-sdk |
| zod | 4.x | MIT | https://github.com/colinhacks/zod |

`@modelcontextprotocol/server` brings in `@modelcontextprotocol/core` (Apache-2.0) and `@opentelemetry/api` (Apache-2.0).

## Development-only dependencies

| Package | Version | License | Source |
|---|---|---|---|
| @modelcontextprotocol/client | 2.4.0 | Apache-2.0 | https://github.com/modelcontextprotocol/typescript-sdk |
| @cloudflare/workers-types | 5.20261217.1 | MIT OR Apache-2.0 | https://github.com/cloudflare/workers-types |
| @types/node | 26.6.x | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| typescript | 5.9.x | Apache-2.0 | https://github.com/microsoft/TypeScript |
| vitest | 5.x | MIT | https://github.com/vitest-dev/vitest |
| wrangler | 4.x | MIT OR Apache-2.0 | https://github.com/cloudflare/workers-sdk |

These are not shipped in the Worker bundle except for the runtime dependencies above.
