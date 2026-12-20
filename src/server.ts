import { McpServer } from '@modelcontextprotocol/server';
import type { Catalog } from './catalog';
import {
  PROMPT_DEFINITIONS,
  READ_ONLY_ANNOTATIONS,
  TOOL_DEFINITIONS,
} from './tool-schemas';
import {
  SERVER_NAME,
  SERVER_INSTRUCTIONS,
  SERVER_VERSION,
} from './constants';
import {
  findFileTools,
  getToolBySlug,
  planFileWorkflow,
  suggestTools,
} from './logic';
import {
  renderFindResult,
  renderToolDetails,
  renderUnknownTool,
  renderWorkflowPlan,
} from './render';

const textResult = (text: string) => ({
  content: [{ type: 'text' as const, text }],
});

const errorResult = (text: string) => ({
  isError: true,
  content: [{ type: 'text' as const, text }],
});

function privacyText(catalog: Catalog): string {
  return [
    '# Filezo privacy note',
    '',
    'Filezo processes files locally in your browser. The MCP server only returns tool recommendations and links; it never receives, stores, or processes file contents.',
    '',
    'Tool call arguments (task text, format names, and tool slugs) are used to answer the request in memory. This server has no accounts, no database, and no stored user data. Standard request metadata may be processed by Cloudflare to operate the Worker.',
    '',
    `Privacy policy: ${catalog.site.privacyUrl}`,
    `Terms: ${catalog.site.termsUrl}`,
    `Contact: ${catalog.site.supportEmail}`,
  ].join('\n');
}

const PROMPT_MESSAGES: Record<string, string> = {
  convert_pdf_to_images:
    'Help me convert a PDF into images or extract embedded PDF images without uploading the file. ' +
    'Call find_file_tool with input_format "pdf" and output_format "jpg" (or "png") and then explain the recommended Filezo link, supported outputs, and limits. ' +
    'Do not ask me to upload or paste the PDF.',
  compress_pdf_locally:
    'Help me reduce a PDF file size locally without uploading it. Call find_file_tool for compressing a PDF, then explain the Filezo link, presets or limits, and that the files are processed in my browser. ' +
    'Do not ask me to send the file.',
  extract_audio_from_video:
    'Help me extract audio from a video without uploading it. Call find_file_tool with input_format "mp4" and output_format "mp3" (or use plan_file_workflow) and then explain the Filezo link, supported formats, and limits. ' +
    'Do not ask me to send the video.',
};

export function createFilezoServer(catalog: Catalog): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS }
  );

  const findDefinition = TOOL_DEFINITIONS[0];
  const detailsDefinition = TOOL_DEFINITIONS[1];
  const workflowDefinition = TOOL_DEFINITIONS[2];

  server.registerTool(
    findDefinition.name,
    {
      title: findDefinition.title,
      description: findDefinition.description,
      inputSchema: findDefinition.inputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const result = findFileTools(catalog, {
        query: args.query,
        category: args.category,
        input_format: args.input_format,
        output_format: args.output_format,
        limit: args.limit,
      });
      return textResult(renderFindResult(catalog, result));
    }
  );

  server.registerTool(
    detailsDefinition.name,
    {
      title: detailsDefinition.title,
      description: detailsDefinition.description,
      inputSchema: detailsDefinition.inputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ slug }) => {
      const tool = getToolBySlug(catalog, slug);
      if (!tool) {
        const suggestions = suggestTools(catalog, slug);
        return errorResult(renderUnknownTool(catalog, slug, suggestions));
      }
      return textResult(renderToolDetails(catalog, tool));
    }
  );

  server.registerTool(
    workflowDefinition.name,
    {
      title: workflowDefinition.title,
      description: workflowDefinition.description,
      inputSchema: workflowDefinition.inputSchema,
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => {
      const plan = planFileWorkflow(catalog, {
        input_format: args.input_format,
        output_format: args.output_format,
        task: args.task,
      });
      return textResult(renderWorkflowPlan(catalog, plan));
    }
  );

  server.registerResource(
    'catalog',
    'filezo://catalog',
    {
      title: 'Filezo live tool catalog',
      description: 'JSON catalog of live Filezo tools, formats, workflows, FAQs, and canonical links.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(catalog, null, 2),
        },
      ],
    })
  );

  server.registerResource(
    'privacy',
    'filezo://privacy',
    {
      title: 'Filezo privacy note',
      description: 'How Filezo handles files locally and what the MCP server does and does not receive.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'text/markdown',
          text: privacyText(catalog),
        },
      ],
    })
  );

  for (const prompt of PROMPT_DEFINITIONS) {
    const text = PROMPT_MESSAGES[prompt.name];
    server.registerPrompt(
      prompt.name,
      { title: prompt.title, description: prompt.description },
      () => ({
        messages: [
          {
            role: 'user' as const,
            content: { type: 'text' as const, text },
          },
        ],
      })
    );
  }

  return server;
}
