import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { SNAPSHOT_CATALOG } from '../src/catalog';
import {
  TOOL_DEFINITIONS,
  findFileToolInput,
  getToolDetailsInput,
  planFileWorkflowInput,
} from '../src/tool-schemas';
import { buildServerCard } from '../src/server-card';
import {
  renderFindResult,
  renderToolDetails,
  renderUnknownTool,
  renderWorkflowPlan,
} from '../src/render';
import { findFileTools, planFileWorkflow, suggestTools, getToolBySlug } from '../src/logic';

const catalog = SNAPSHOT_CATALOG;
const FORBIDDEN_INPUT_KEYS = ['file', 'files', 'content', 'contents', 'data', 'bytes', 'base64', 'url', 'path'];

describe('tool schemas', () => {
  it('accept only text/number/enum arguments and reject file-like fields', () => {
    expect(findFileToolInput.safeParse({ query: 'compress pdf' }).success).toBe(true);
    expect(findFileToolInput.safeParse({ query: 'pdf', file: 'AAAA' }).success).toBe(false);
    expect(getToolDetailsInput.safeParse({ slug: 'compress-pdf' }).success).toBe(true);
    expect(getToolDetailsInput.safeParse({ slug: 'compress-pdf', file: 'x' }).success).toBe(false);
    expect(planFileWorkflowInput.safeParse({ input_format: 'pdf', output_format: 'jpg' }).success).toBe(true);
    expect(planFileWorkflowInput.safeParse({ task: 'compress', data: 'base64' }).success).toBe(false);
    expect(findFileToolInput.safeParse({ limit: 0 }).success).toBe(false);
    expect(findFileToolInput.safeParse({ limit: 11 }).success).toBe(false);
  });

  it('has no file/binary/URL input properties in JSON schema or server card', () => {
    expect(TOOL_DEFINITIONS).toHaveLength(3);
    for (const definition of TOOL_DEFINITIONS) {
      const json = z.toJSONSchema(definition.inputSchema) as {
        properties?: Record<string, unknown>;
      };
      expect(json.properties).toBeTruthy();
      for (const key of Object.keys(json.properties ?? {})) {
        expect(FORBIDDEN_INPUT_KEYS.includes(key.toLowerCase())).toBe(false);
      }
    }

    const card = buildServerCard(catalog);
    expect(card.authentication.required).toBe(false);
    expect(card.tools).toHaveLength(3);
    expect(card.resources).toHaveLength(2);
    expect(card.prompts).toHaveLength(3);
    for (const tool of card.tools) {
      const properties = (tool.inputSchema as { properties?: Record<string, unknown> }).properties ?? {};
      for (const key of Object.keys(properties)) {
        expect(FORBIDDEN_INPUT_KEYS.includes(key.toLowerCase())).toBe(false);
      }
      expect(tool.annotations.readOnlyHint).toBe(true);
      expect(tool.annotations.openWorldHint).toBe(false);
    }
  });
});

describe('renderers', () => {
  it('renders find results with UTM links and privacy note', () => {
    const result = findFileTools(catalog, { query: 'compress pdf' });
    const text = renderFindResult(catalog, result);
    expect(text).toContain('Compress PDF');
    expect(text).toContain('https://www.filezo.org/compress-pdf/?utm_source=mcp&utm_medium=referral');
    expect(text).toMatch(/never receives file contents/i);
  });

  it('renders tool details, unknown tool suggestions, and workflow links', () => {
    const tool = getToolBySlug(catalog, 'compress-pdf')!;
    const details = renderToolDetails(catalog, tool);
    expect(details).toContain('# Compress PDF');
    expect(details).toContain('Limits and common questions');
    expect(details).toContain('utm_source=mcp');
    expect(details).toContain('privacy');

    const unknown = renderUnknownTool(catalog, 'compres-pdf', suggestTools(catalog, 'compres-pdf'));
    expect(unknown).toContain('No live Filezo tool has the slug');
    expect(unknown).toContain('Live slugs:');

    const workflow = renderWorkflowPlan(
      catalog,
      planFileWorkflow(catalog, { input_format: 'pdf', output_format: 'jpg' })
    );
    expect(workflow).toContain('PDF to Images');
    expect(workflow).toContain('https://www.filezo.org/pdf-to-jpg/?utm_source=mcp');
    expect(workflow).toMatch(/runs locally in your browser/i);

    const unsupported = renderWorkflowPlan(
      catalog,
      planFileWorkflow(catalog, { input_format: 'docx', output_format: 'pdf' })
    );
    expect(unsupported).toContain('docx');
    expect(unsupported).toContain('Closest live tools');
  });
});
