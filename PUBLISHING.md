# Publishing checklist (on hold — do not submit yet)

The server is built, deployed, and tested at `https://mcp.filezo.org/mcp`. **Nothing has been submitted to any MCP registry or directory yet.**

> **Owner decision (2026-12-20): HOLD.** The current MCP is a thin guide/recommendation server that mostly returns links. Keep it frozen for now and enrich it later (preferred future direction: a real local stdio MCP that converts local PDF/image files on the user's machine, or MCP Apps; not server-side file upload). **Do not publish or submit to any directory until all of Filezo's SOON/parked tools (27 at the time of this note) are live and the owner explicitly says to start.** When that time comes, use free listings first to seek backlinks/links unless the owner approves a paid option. See `https://github.com/paneme/filezo-site/blob/main/docs/research/2026-12-20-mcp-service.md` for the full record.

## Ready now

- [x] Public MIT repo: `https://github.com/paneme/filezo-mcp`
- [x] Remote Streamable HTTP endpoint: `https://mcp.filezo.org/mcp`
- [x] Server card: `https://mcp.filezo.org/.well-known/mcp/server-card.json`
- [x] Health check: `https://mcp.filezo.org/health`
- [x] Icons: `assets/icon-512.png`, `assets/icon-400.png`
- [x] `server.json` for a remote-only official MCP Registry entry (`org.filezo/filezo-mcp`, version `1.0.0`)
- [x] No-auth, no-secret, no-storage deployment

## Not done yet (paused by owner until all SOON tools are live and MCP is enriched)

- [ ] Publish to the official MCP Registry (preview): requires proving control of `filezo.org` via DNS TXT or HTTP well-known namespace verification, then `mcp-publisher publish`. Remote-only entries need no npm package.
- [ ] Glama listing/claim (free; often syncs from the official Registry hourly; remote connector/Add Server).
- [ ] mcpservers.org (free review queue; paid fast-track only with approval).
- [ ] MCP Market (free queue; paid options only with approval).
- [ ] LobeHub MCP Marketplace (free publish).
- [ ] MCP.Directory (auto-imports official Registry; free form fallback).
- [ ] Docker MCP Catalog (free PR to `docker/mcp-registry`; remote server metadata).
- [ ] Cline MCP Marketplace (free GitHub issue with repo + 400×400 icon).
- [ ] awesome-mcp-servers / awesome-remote-mcp-servers PRs (typically want a Glama listing first).
- [ ] Claude Connectors Directory / OpenAI directory (reviewed; later, only if the owner wants in-client distribution).
- Skip for now: Smithery (new submissions closed 2026-10-31), PulseMCP (submissions paused; imports official Registry later).

## Before any submission

1. Confirm the live smoke test passes: `npm run smoke:live`.
2. Confirm `https://www.filezo.org/mcp-catalog.json` still lists only the 15 live tools.
3. For the official Registry: set up `filezo.org` namespace authentication (HTTP well-known endpoint or apex DNS TXT), run `mcp-publisher login` and `mcp-publisher publish` from the repo root, then verify the Registry API response.
4. After each listing, record the URL and check that the platform scanned 3 tools, 2 resources, and 3 prompts.
5. Never add secrets, analytics tokens, or private site data to this public repo.
