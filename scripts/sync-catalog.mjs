#!/usr/bin/env node
/**
 * Refresh src/catalog.snapshot.json from the live Filezo catalog endpoint.
 *
 *   npm run sync-catalog
 *   CATALOG_URL=https://... npm run sync-catalog
 *
 * The snapshot is bundled into the Worker as a fallback when the live catalog
 * cannot be fetched, and it is used by the test suite.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = process.env.CATALOG_URL || 'https://www.filezo.org/mcp-catalog.json';
const out = path.join(root, 'src', 'catalog.snapshot.json');

const response = await fetch(url, { headers: { accept: 'application/json' } });
if (!response.ok) {
  console.error(`sync-catalog: ${url} returned HTTP ${response.status}`);
  process.exit(1);
}
const text = await response.text();
let catalog;
try {
  catalog = JSON.parse(text);
} catch (error) {
  console.error(`sync-catalog: invalid JSON from ${url}: ${error.message}`);
  process.exit(1);
}
if (catalog.schemaVersion !== 1 || !Array.isArray(catalog.tools) || catalog.tools.length === 0) {
  console.error('sync-catalog: unexpected catalog shape');
  process.exit(1);
}
await fs.writeFile(out, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');
console.log(`sync-catalog: wrote ${catalog.tools.length} tools to ${path.relative(root, out)}`);
