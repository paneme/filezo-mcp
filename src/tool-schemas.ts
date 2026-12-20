import { z } from 'zod';

/**
 * Tool input schemas and shared metadata.
 *
 * These schemas intentionally accept text, enums, and numbers only. No tool
 * accepts file bytes, base64, arbitrary URLs, or paths: the MCP server only
 * recommends Filezo browser-local tools and returns links.
 */
export const findFileToolInput = z
  .object({
    query: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe('Task or keyword, e.g. "compress pdf" or "heic to jpg".'),
    category: z
      .enum(['pdf', 'image', 'audio'])
      .optional()
      .describe('Optional Filezo category filter.'),
    input_format: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .optional()
      .describe('Input format or kind, e.g. pdf, jpg, mp4, docx.'),
    output_format: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .optional()
      .describe('Desired output format or kind, e.g. png, mp3, pdf.'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(10)
      .optional()
      .describe('Maximum number of tools to return (1-10, default 5).'),
  })
  .strict();

export const getToolDetailsInput = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .describe('Filezo tool slug, e.g. compress-pdf. Use find_file_tool to discover slugs.'),
  })
  .strict();

export const planFileWorkflowInput = z
  .object({
    input_format: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .optional()
      .describe('Input format or kind, e.g. pdf, jpg, mp4.'),
    output_format: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .optional()
      .describe('Desired output format or kind, e.g. jpg, mp3, pdf.'),
    task: z
      .string()
      .trim()
      .min(1)
      .max(300)
      .optional()
      .describe('Task description, e.g. "compress a PDF for email" or "extract audio from video".'),
  })
  .strict();

export const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export const TOOL_DEFINITIONS = [
  {
    name: 'find_file_tool',
    title: 'Find a Filezo tool',
    description:
      'Find the best Filezo browser-local tool for a task, category, or format pair. Returns matching live tools, links, formats, and limits. Never accepts file contents.',
    inputSchema: findFileToolInput,
  },
  {
    name: 'get_tool_details',
    title: 'Get Filezo tool details',
    description:
      'Get details for one live Filezo tool: supported formats, input/output kinds, related tools, FAQs and limits, and its link. Never accepts file contents.',
    inputSchema: getToolDetailsInput,
  },
  {
    name: 'plan_file_workflow',
    title: 'Plan a Filezo workflow',
    description:
      'Plan a browser-local Filezo workflow from an input format to an output format, or find tools for a task. Returns ordered tool links; it never processes files.',
    inputSchema: planFileWorkflowInput,
  },
] as const;

export const RESOURCE_DEFINITIONS = [
  {
    uri: 'filezo://catalog',
    name: 'catalog',
    title: 'Filezo live tool catalog',
    description: 'JSON catalog of live Filezo tools, formats, workflows, FAQs, and canonical links.',
    mimeType: 'application/json',
  },
  {
    uri: 'filezo://privacy',
    name: 'privacy',
    title: 'Filezo privacy note',
    description: 'How Filezo handles files locally and what the MCP server does and does not receive.',
    mimeType: 'text/markdown',
  },
] as const;

export const PROMPT_DEFINITIONS = [
  {
    name: 'convert_pdf_to_images',
    title: 'Convert or extract PDF pages locally',
    description: 'Find the right Filezo tool to turn PDF pages into images or extract embedded images without uploading.',
  },
  {
    name: 'compress_pdf_locally',
    title: 'Compress a PDF locally',
    description: 'Find a browser-local way to reduce a PDF file size and explain the available limits.',
  },
  {
    name: 'extract_audio_from_video',
    title: 'Extract audio from a video locally',
    description: 'Find the Filezo tool to extract audio from MP4, WebM, MOV, or M4V without uploading the video.',
  },
] as const;
