import type { Catalog, CatalogTool } from './catalog';

export type FileKind = 'pdf' | 'image' | 'audio' | 'video';

export interface FindArgs {
  query?: string;
  category?: 'pdf' | 'image' | 'audio';
  input_format?: string;
  output_format?: string;
  limit?: number;
}

export interface ToolMatch {
  tool: CatalogTool;
  score: number;
}

export interface FindResult {
  matches: ToolMatch[];
  totalCandidates: number;
  note?: string;
}

export interface WorkflowPlan {
  kind: 'direct' | 'multi-step' | 'suggestion' | 'unsupported';
  inputFormat?: string;
  outputFormat?: string;
  inputKind?: FileKind;
  outputKind?: FileKind;
  paths: CatalogTool[][];
  matches: ToolMatch[];
  message: string;
}

const FORMAT_ALIASES: Record<string, string> = {
  jpeg: 'jpg',
  jpe: 'jpg',
  tif: 'tiff',
  heif: 'heic',
  oga: 'ogg',
  aiff: 'aif',
  mpga: 'mp3',
};

const FORMAT_KINDS: Record<string, FileKind> = {
  pdf: 'pdf',
  jpg: 'image',
  png: 'image',
  webp: 'image',
  heic: 'image',
  gif: 'image',
  bmp: 'image',
  tiff: 'image',
  svg: 'image',
  avif: 'image',
  ico: 'image',
  mp3: 'audio',
  wav: 'audio',
  ogg: 'audio',
  opus: 'audio',
  flac: 'audio',
  m4a: 'audio',
  aac: 'audio',
  aif: 'audio',
  wma: 'audio',
  amr: 'audio',
  mp4: 'video',
  m4v: 'video',
  mov: 'video',
  webm: 'video',
  mkv: 'video',
  avi: 'video',
  ogv: 'video',
  '3gp': 'video',
  flv: 'video',
  wmv: 'video',
};

const KIND_LABELS: Record<FileKind, string> = {
  pdf: 'PDF',
  image: 'image',
  audio: 'audio',
  video: 'video',
};

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'to',
  'from',
  'for',
  'of',
  'in',
  'on',
  'with',
  'without',
  'and',
  'or',
  'my',
  'me',
  'i',
  'can',
  'how',
  'do',
  'does',
  'is',
  'it',
  'file',
  'files',
  'online',
  'free',
  'please',
  'want',
  'need',
  'help',
  'use',
  'using',
  'tool',
  'tools',
  'best',
  'a',
]);

export function normalizeFormat(value: string): string {
  const clean = value.trim().replace(/^\./, '').toLowerCase();
  return FORMAT_ALIASES[clean] ?? clean;
}

export function kindForFormat(value: string): FileKind | undefined {
  const normalized = normalizeFormat(value);
  if (normalized === 'image' || normalized === 'audio' || normalized === 'video') {
    return normalized;
  }
  return FORMAT_KINDS[normalized];
}

export function kindLabel(kind: FileKind | undefined): string {
  return kind ? KIND_LABELS[kind] : 'unknown';
}

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(value: string): string[] {
  return [
    ...new Set(
      normalizeText(value)
        .split(' ')
        .filter((token) => token.length > 1 && !STOP_WORDS.has(token))
    ),
  ];
}

function formatSet(tool: CatalogTool): Set<string> {
  return new Set(tool.formats.map(normalizeFormat));
}

function toolHasFormat(tool: CatalogTool, format: string): boolean {
  return formatSet(tool).has(normalizeFormat(format));
}

function scoreTool(
  tool: CatalogTool,
  tokens: string[],
  phrase: string,
  inputFormat?: string,
  outputFormat?: string
): number {
  let score = 0;
  const name = normalizeText(tool.name);
  const slug = normalizeText(tool.slug);
  const primary = normalizeText(tool.primaryKeyword);
  const formats = formatSet(tool);
  const keywords = normalizeText(tool.keywords.join(' '));
  const description = normalizeText(tool.description);
  const seoDescription = normalizeText(tool.seoDescription);

  for (const token of tokens) {
    const normalizedToken = normalizeFormat(token);
    if (name.includes(token)) score += 6;
    if (slug.includes(token)) score += 4;
    if (primary.includes(token)) score += 5;
    if (formats.has(normalizedToken) || [...formats].some((format) => format.includes(token))) {
      score += 5;
    }
    if (keywords.includes(token)) score += 3;
    if (description.includes(token)) score += 2;
    if (seoDescription.includes(token)) score += 1;
  }

  if (tokens.length > 0 && phrase.length > 0) {
    if (name.includes(phrase)) score += 8;
    else if (primary.includes(phrase)) score += 5;
    else if (description.includes(phrase)) score += 3;
  }

  // Reward tools that cover every format named in the query (e.g. HEIC + JPG).
  const formatTokens = tokens.map(normalizeFormat).filter((token) => FORMAT_KINDS[token]);
  if (formatTokens.length >= 2) {
    const covered = formatTokens.filter((token) => formats.has(token)).length;
    if (covered === formatTokens.length) score += 10;
  }

  if (inputFormat) {
    if (formats.has(inputFormat)) score += 4;
    const inputKind = kindForFormat(inputFormat);
    if (inputKind && tool.accepts.includes(inputKind)) score += 2;
  }
  if (outputFormat) {
    if (formats.has(outputFormat)) score += 4;
    const outputKind = kindForFormat(outputFormat);
    if (outputKind && tool.produces.includes(outputKind)) score += 2;
  }

  return score;
}

function rank(
  tools: CatalogTool[],
  tokens: string[],
  phrase: string,
  inputFormat?: string,
  outputFormat?: string
): ToolMatch[] {
  const index = new Map(tools.map((tool, i) => [tool, i]));
  return tools
    .map((tool) => ({
      tool,
      score: scoreTool(tool, tokens, phrase, inputFormat, outputFormat),
    }))
    .sort((a, b) => b.score - a.score || (index.get(a.tool) ?? 0) - (index.get(b.tool) ?? 0));
}

export function findFileTools(catalog: Catalog, args: FindArgs): FindResult {
  const limit = Math.min(10, Math.max(1, Math.trunc(args.limit ?? 5)));
  const query = args.query?.trim() ?? '';
  const tokens = tokenize(query);
  const phrase = normalizeText(query);
  const inputFormat = args.input_format ? normalizeFormat(args.input_format) : undefined;
  const outputFormat = args.output_format ? normalizeFormat(args.output_format) : undefined;
  const inputKind = inputFormat ? kindForFormat(inputFormat) : undefined;
  const outputKind = outputFormat ? kindForFormat(outputFormat) : undefined;

  if (inputFormat && !inputKind) {
    return {
      matches: [],
      totalCandidates: 0,
      note: `Input format "${args.input_format}" is not supported by Filezo's live browser-local tools.`,
    };
  }
  if (outputFormat && !outputKind) {
    return {
      matches: [],
      totalCandidates: 0,
      note: `Output format "${args.output_format}" is not supported by Filezo's live browser-local tools.`,
    };
  }

  let candidates = catalog.tools.filter((tool) => !args.category || tool.category === args.category);
  if (inputKind) {
    candidates = candidates.filter(
      (tool) => tool.accepts.includes(inputKind) || (inputFormat !== undefined && toolHasFormat(tool, inputFormat))
    );
  }
  if (outputKind) {
    candidates = candidates.filter((tool) => tool.produces.includes(outputKind));
  }

  const ranked = rank(candidates, tokens, phrase, inputFormat, outputFormat);
  return {
    matches: ranked.slice(0, limit),
    totalCandidates: candidates.length,
  };
}

export function getToolBySlug(catalog: Catalog, slug: string): CatalogTool | undefined {
  const wanted = slug.trim().toLowerCase();
  return catalog.tools.find((tool) => tool.slug === wanted);
}

export function suggestTools(catalog: Catalog, text: string, limit = 3): ToolMatch[] {
  const tokens = tokenize(text.replace(/[-_]+/g, ' '));
  if (!tokens.length) return [];
  const ranked = rank(catalog.tools, tokens, normalizeText(text.replace(/[-_]+/g, ' ')));
  return ranked.filter((match) => match.score > 0).slice(0, limit);
}

function planInputOutput(
  catalog: Catalog,
  inputKind: FileKind,
  outputKind: FileKind,
  inputFormat: string | undefined,
  outputFormat: string | undefined,
  tokens: string[],
  phrase: string
): WorkflowPlan {
  const direct = catalog.tools.filter(
    (tool) => tool.accepts.includes(inputKind) && tool.produces.includes(outputKind)
  );
  const directRanked = rank(direct, tokens, phrase, inputFormat, outputFormat);
  if (directRanked.length > 0) {
    return {
      kind: 'direct',
      inputFormat,
      outputFormat,
      inputKind,
      outputKind,
      paths: directRanked.slice(0, 3).map((match) => [match.tool]),
      matches: directRanked.slice(0, 3),
      message: '',
    };
  }

  // Two-step fallback: find an intermediate file kind the live graph supports.
  const chains: Array<{ path: CatalogTool[]; score: number }> = [];
  const seen = new Set<string>();
  for (const first of catalog.tools.filter((tool) => tool.accepts.includes(inputKind))) {
    for (const middleKind of first.produces) {
      if (middleKind === outputKind) continue;
      for (const second of catalog.tools.filter(
        (tool) =>
          tool.slug !== first.slug &&
          tool.accepts.includes(middleKind) &&
          tool.produces.includes(outputKind)
      )) {
        const key = `${first.slug}>${second.slug}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const score =
          scoreTool(first, tokens, phrase, inputFormat) +
          scoreTool(second, tokens, phrase, undefined, outputFormat) +
          5;
        chains.push({ path: [first, second], score });
      }
    }
  }
  chains.sort((a, b) => b.score - a.score);
  if (chains.length > 0) {
    const paths = chains.slice(0, 3).map((chain) => chain.path);
    return {
      kind: 'multi-step',
      inputFormat,
      outputFormat,
      inputKind,
      outputKind,
      paths,
      matches: paths.map((path) => ({
        tool: path[0],
        score: chains.find((chain) => chain.path[0] === path[0] && chain.path[1] === path[1])?.score ?? 0,
      })),
      message: '',
    };
  }

  const fallback = findFileTools(catalog, {
    query: phrase || `${inputFormat ?? ''} ${outputFormat ?? ''}`.trim(),
    limit: 5,
  });
  return {
    kind: 'unsupported',
    inputFormat,
    outputFormat,
    inputKind,
    outputKind,
    paths: [],
    matches: fallback.matches,
    message: `No live Filezo workflow goes from ${KIND_LABELS[inputKind]} to ${KIND_LABELS[outputKind]} without uploading files.`,
  };
}

export function planFileWorkflow(
  catalog: Catalog,
  args: { input_format?: string; output_format?: string; task?: string }
): WorkflowPlan {
  const inputRaw = args.input_format?.trim();
  const outputRaw = args.output_format?.trim();
  const task = args.task?.trim() ?? '';
  const inputFormat = inputRaw ? normalizeFormat(inputRaw) : undefined;
  const outputFormat = outputRaw ? normalizeFormat(outputRaw) : undefined;
  const inputKind = inputFormat ? kindForFormat(inputFormat) : undefined;
  const outputKind = outputFormat ? kindForFormat(outputFormat) : undefined;
  const tokens = [
    ...new Set([
      ...tokenize(task),
      ...(inputFormat ? [inputFormat] : []),
      ...(outputFormat ? [outputFormat] : []),
    ]),
  ];
  const phrase = normalizeText(`${task} ${inputFormat ?? ''} ${outputFormat ?? ''}`.trim());

  const fallback = (): ToolMatch[] => {
    if (outputKind && outputFormat) {
      return findFileTools(catalog, { output_format: outputFormat, query: task || undefined, limit: 3 }).matches;
    }
    if (inputKind && inputFormat) {
      return findFileTools(catalog, { input_format: inputFormat, query: task || undefined, limit: 3 }).matches;
    }
    return [];
  };

  if (inputRaw && !inputKind) {
    return {
      kind: 'unsupported',
      inputFormat,
      outputFormat,
      inputKind,
      outputKind,
      message: `Input format "${inputRaw}" is not supported by Filezo's live browser-local tools. Supported input kinds are PDF, image, audio, and video.`,
      paths: [],
      matches: fallback(),
    };
  }
  if (outputRaw && !outputKind) {
    return {
      kind: 'unsupported',
      inputFormat,
      outputFormat,
      inputKind,
      outputKind,
      message: `Output format "${outputRaw}" is not supported by Filezo's live browser-local tools. Supported output kinds are PDF, image, audio, and video.`,
      paths: [],
      matches: fallback(),
    };
  }
  if (!inputKind && !outputKind && !task) {
    return {
      kind: 'unsupported',
      message: 'Provide input_format, output_format, or task so I can plan a workflow.',
      paths: [],
      matches: [],
    };
  }

  if (inputKind && outputKind) {
    return planInputOutput(catalog, inputKind, outputKind, inputFormat, outputFormat, tokens, phrase);
  }

  if (inputKind) {
    const candidates = catalog.tools.filter((tool) => tool.accepts.includes(inputKind));
    const ranked = rank(candidates, tokens, phrase, inputFormat, undefined);
    if (!ranked.length) {
      return {
        kind: 'unsupported',
        inputFormat,
        inputKind,
        message: `No live Filezo tool accepts ${KIND_LABELS[inputKind]} input yet.`,
        paths: [],
        matches: [],
      };
    }
    return {
      kind: 'suggestion',
      inputFormat,
      inputKind,
      message: `Live tools that accept ${KIND_LABELS[inputKind]} input:`,
      paths: ranked.slice(0, 3).map((match) => [match.tool]),
      matches: ranked.slice(0, 5),
    };
  }

  if (outputKind) {
    const candidates = catalog.tools.filter((tool) => tool.produces.includes(outputKind));
    const ranked = rank(candidates, tokens, phrase, undefined, outputFormat);
    if (!ranked.length) {
      return {
        kind: 'unsupported',
        outputFormat,
        outputKind,
        message: `No live Filezo tool produces ${KIND_LABELS[outputKind]} output yet.`,
        paths: [],
        matches: [],
      };
    }
    return {
      kind: 'suggestion',
      outputFormat,
      outputKind,
      message: `Live tools that produce ${KIND_LABELS[outputKind]} output:`,
      paths: ranked.slice(0, 3).map((match) => [match.tool]),
      matches: ranked.slice(0, 5),
    };
  }

  const found = findFileTools(catalog, { query: task, limit: 5 });
  if (!found.matches.length) {
    return {
      kind: 'unsupported',
      message: `No live Filezo tool matched "${task}".`,
      paths: [],
      matches: [],
    };
  }
  return {
    kind: 'suggestion',
    message: `Live Filezo tools that match "${task}":`,
    paths: found.matches.slice(0, 3).map((match) => [match.tool]),
    matches: found.matches,
  };
}
