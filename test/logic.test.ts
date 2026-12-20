import { describe, expect, it } from 'vitest';
import { SNAPSHOT_CATALOG, catalogSchema, type Catalog } from '../src/catalog';
import {
  findFileTools,
  getToolBySlug,
  kindForFormat,
  normalizeFormat,
  planFileWorkflow,
  suggestTools,
} from '../src/logic';

const catalog = SNAPSHOT_CATALOG;

describe('catalog snapshot', () => {
  it('is valid and contains only live tools', () => {
    expect(catalogSchema.parse(catalog).schemaVersion).toBe(1);
    expect(catalog.tools).toHaveLength(15);
    expect(new Set(catalog.tools.map((tool) => tool.slug)).size).toBe(15);
    expect(catalog.site.localOnly).toBe(true);
    expect(catalog.site.mcpNote).toMatch(/never receives/i);
    for (const tool of catalog.tools) {
      expect(tool.url).toBe(`https://www.filezo.org/${tool.slug}/`);
      expect(tool.faqs.length).toBeGreaterThanOrEqual(4);
      expect(tool.related.length).toBeGreaterThan(0);
    }
  });
});

describe('format helpers', () => {
  it('normalizes aliases and maps kinds', () => {
    expect(normalizeFormat('.JPEG')).toBe('jpg');
    expect(normalizeFormat(' tif ')).toBe('tiff');
    expect(normalizeFormat('HEIF')).toBe('heic');
    expect(kindForFormat('jpeg')).toBe('image');
    expect(kindForFormat('pdf')).toBe('pdf');
    expect(kindForFormat('mp4')).toBe('video');
    expect(kindForFormat('m4a')).toBe('audio');
    expect(kindForFormat('docx')).toBeUndefined();
  });
});

describe('findFileTools', () => {
  it('ranks the expected tool for common queries', () => {
    expect(findFileTools(catalog, { query: 'compress pdf' }).matches[0].tool.slug).toBe('compress-pdf');
    expect(findFileTools(catalog, { query: 'merge pdf' }).matches[0].tool.slug).toBe('merge-pdf');
    expect(findFileTools(catalog, { query: 'extract audio from video' }).matches[0].tool.slug).toBe(
      'video-to-mp3'
    );
    expect(findFileTools(catalog, { query: 'heic to jpg' }).matches[0].tool.slug).toBe('image-converter');
  });

  it('respects category and format filters', () => {
    const audio = findFileTools(catalog, { category: 'audio', limit: 10 });
    expect(audio.matches).toHaveLength(3);
    expect(audio.matches.every((match) => match.tool.category === 'audio')).toBe(true);

    const pdfToImage = findFileTools(catalog, { input_format: 'pdf', output_format: 'jpeg' });
    expect(pdfToImage.matches[0].tool.slug).toBe('pdf-to-jpg');
    expect(pdfToImage.matches.some((match) => match.tool.slug === 'compress-pdf')).toBe(false);

    const videoToAudio = findFileTools(catalog, { input_format: 'mp4', output_format: 'mp3' });
    expect(videoToAudio.matches.map((match) => match.tool.slug)).toContain('video-to-mp3');

    const heicToJpg = findFileTools(catalog, { input_format: 'heic', output_format: 'jpg' });
    expect(heicToJpg.matches[0].tool.slug).toBe('image-converter');
  });

  it('returns a clear note for unsupported formats', () => {
    const docx = findFileTools(catalog, { input_format: 'docx', output_format: 'pdf' });
    expect(docx.matches).toEqual([]);
    expect(docx.note).toMatch(/docx/i);

    const epub = findFileTools(catalog, { output_format: 'epub' });
    expect(epub.matches).toEqual([]);
    expect(epub.note).toMatch(/epub/i);
  });

  it('clamps limits and handles empty filters', () => {
    expect(findFileTools(catalog, { query: 'pdf', limit: 2 }).matches).toHaveLength(2);
    expect(findFileTools(catalog, { query: 'pdf', limit: 100 }).matches.length).toBeLessThanOrEqual(10);
    const none = findFileTools(catalog, { input_format: 'pdf', output_format: 'audio' });
    expect(none.matches).toEqual([]);
    expect(none.totalCandidates).toBe(0);
  });
});

describe('tool lookup', () => {
  it('finds live slugs and suggests alternatives', () => {
    expect(getToolBySlug(catalog, 'COMPRESS-PDF')?.name).toBe('Compress PDF');
    expect(getToolBySlug(catalog, 'extract-text-from-pdf')).toBeUndefined();
    expect(suggestTools(catalog, 'compress-pdf-pages').map((match) => match.tool.slug)).toContain(
      'compress-pdf'
    );
  });
});

describe('planFileWorkflow', () => {
  it('plans direct format conversions', () => {
    const pdfToJpg = planFileWorkflow(catalog, { input_format: 'pdf', output_format: 'jpg' });
    expect(pdfToJpg.kind).toBe('direct');
    expect(pdfToJpg.paths[0][0].slug).toBe('pdf-to-jpg');

    const videoToAudio = planFileWorkflow(catalog, { input_format: 'mp4', output_format: 'wav' });
    expect(videoToAudio.kind).toBe('direct');
    expect(videoToAudio.paths[0][0].slug).toBe('video-to-mp3');

    const compress = planFileWorkflow(catalog, {
      input_format: 'pdf',
      output_format: 'pdf',
      task: 'compress for email',
    });
    expect(compress.kind).toBe('direct');
    expect(compress.paths[0][0].slug).toBe('compress-pdf');

    const heic = planFileWorkflow(catalog, { input_format: 'heic', output_format: 'jpg' });
    expect(heic.kind).toBe('direct');
    expect(heic.paths[0][0].slug).toBe('image-converter');
  });

  it('suggests tools for task-only or one-sided requests', () => {
    const task = planFileWorkflow(catalog, { task: 'extract audio from video' });
    expect(task.kind).toBe('suggestion');
    expect(task.paths[0][0].slug).toBe('video-to-mp3');

    const inputOnly = planFileWorkflow(catalog, { input_format: 'pdf', task: 'split pages' });
    expect(inputOnly.kind).toBe('suggestion');
    expect(inputOnly.matches.map((match) => match.tool.slug)).toContain('split-pdf');

    const outputOnly = planFileWorkflow(catalog, { output_format: 'jpg' });
    expect(outputOnly.kind).toBe('suggestion');
    expect(outputOnly.matches.some((match) => match.tool.slug === 'pdf-to-jpg')).toBe(true);
  });

  it('returns honest unsupported answers', () => {
    const docx = planFileWorkflow(catalog, { input_format: 'docx', output_format: 'pdf' });
    expect(docx.kind).toBe('unsupported');
    expect(docx.paths).toEqual([]);
    expect(docx.message).toMatch(/docx/i);

    const empty = planFileWorkflow(catalog, {});
    expect(empty.kind).toBe('unsupported');
    expect(empty.message).toMatch(/input_format|output_format|task/);

    const impossible = planFileWorkflow(catalog, { input_format: 'pdf', output_format: 'audio' });
    expect(impossible.kind).toBe('unsupported');
    expect(impossible.message).toMatch(/PDF to audio/i);
  });

  it('finds a two-step path when no direct tool exists', () => {
    const first = {
      ...catalog.tools.find((tool) => tool.slug === 'pdf-to-jpg')!,
      slug: 'synthetic-pdf-to-image',
      name: 'Synthetic PDF to Image',
      url: 'https://www.filezo.org/synthetic-pdf-to-image/',
    };
    const second = {
      ...catalog.tools.find((tool) => tool.slug === 'jpg-to-pdf')!,
      slug: 'synthetic-image-to-pdf',
      name: 'Synthetic Image to PDF',
      url: 'https://www.filezo.org/synthetic-image-to-pdf/',
    };
    const synthetic: Catalog = { ...catalog, tools: [first, second] };
    const plan = planFileWorkflow(synthetic, { input_format: 'pdf', output_format: 'pdf' });
    expect(plan.kind).toBe('multi-step');
    expect(plan.paths[0].map((tool) => tool.slug)).toEqual([
      'synthetic-pdf-to-image',
      'synthetic-image-to-pdf',
    ]);
  });
});
