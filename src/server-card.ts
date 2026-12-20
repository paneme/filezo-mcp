import { z } from 'zod';
import type { Catalog } from './catalog';
import {
  PROMPT_DEFINITIONS,
  RESOURCE_DEFINITIONS,
  TOOL_DEFINITIONS,
} from './tool-schemas';
import {
  SERVER_DESCRIPTION,
  SERVER_REGISTRY_NAME,
  SERVER_TITLE,
  SERVER_VERSION,
  SERVER_WEBSITE,
} from './constants';

/**
 * MCP server card for directory scanners and clients that look for
 * /.well-known/mcp/server-card.json. Mirrors the live tool/resource/prompt list.
 */
export function buildServerCard(catalog: Catalog) {
  return {
    serverInfo: {
      name: SERVER_REGISTRY_NAME,
      title: SERVER_TITLE,
      version: SERVER_VERSION,
      description: SERVER_DESCRIPTION,
      websiteUrl: SERVER_WEBSITE,
    },
    authentication: { required: false },
    instructions: `Guide-only Filezo MCP server for ${catalog.tools.length} live browser-local tools. It never receives files; use the returned links in the user's browser.`,
    tools: TOOL_DEFINITIONS.map((definition) => ({
      name: definition.name,
      title: definition.title,
      description: definition.description,
      inputSchema: z.toJSONSchema(definition.inputSchema),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    })),
    resources: RESOURCE_DEFINITIONS.map((resource) => ({
      uri: resource.uri,
      name: resource.name,
      title: resource.title,
      description: resource.description,
      mimeType: resource.mimeType,
    })),
    prompts: PROMPT_DEFINITIONS.map((prompt) => ({
      name: prompt.name,
      title: prompt.title,
      description: prompt.description,
    })),
  };
}
