import type { Catalog, CatalogTool } from './catalog';
import type { FindResult, ToolMatch, WorkflowPlan } from './logic';

const UTM_SOURCE = 'mcp';
const UTM_MEDIUM = 'referral';

export function linkWithUtm(url: string, content: string): string {
  const link = new URL(url);
  link.searchParams.set('utm_source', UTM_SOURCE);
  link.searchParams.set('utm_medium', UTM_MEDIUM);
  link.searchParams.set('utm_content', content);
  return link.toString();
}

function toolLine(tool: CatalogTool, content: string): string {
  return `- **${tool.name}** — ${tool.description}\n  ${linkWithUtm(tool.url, content)}`;
}

function privacyLine(catalog: Catalog): string {
  return `Files are processed locally in your browser at the Filezo page. The MCP server never receives file contents. Privacy: ${catalog.site.privacyUrl}`;
}

function renderMatches(catalog: Catalog, matches: ToolMatch[], content: string): string {
  return matches.map((match) => toolLine(match.tool, content)).join('\n');
}

export function renderFindResult(catalog: Catalog, result: FindResult): string {
  if (!result.matches.length) {
    const lines = [
      result.note ?? 'No live Filezo tool matched that request.',
      '',
      'Try a broader task or format (PDF, JPG, PNG, WebP, HEIC, MP3, WAV, OGG, FLAC, MP4, WebM, MOV), or omit the format filter.',
      privacyLine(catalog),
    ];
    return lines.join('\n');
  }

  const lines = [
    `Found ${result.matches.length} matching Filezo tool${result.matches.length === 1 ? '' : 's'} (browser-local; no upload):`,
    '',
    renderMatches(catalog, result.matches, 'find_file_tool'),
    '',
    privacyLine(catalog),
  ];
  return lines.join('\n');
}

export function renderToolDetails(catalog: Catalog, tool: CatalogTool): string {
  const lines: string[] = [
    `# ${tool.name}`,
    '',
    `${tool.description}`,
    '',
    `**Link:** ${linkWithUtm(tool.url, 'get_tool_details')}`,
    `**Category:** ${tool.category}`,
    `**Formats:** ${tool.formats.join(', ')}`,
    `**Input kinds:** ${tool.accepts.length ? tool.accepts.join(', ') : 'none listed'}`,
    `**Output kinds:** ${tool.produces.length ? tool.produces.join(', ') : 'none listed'}`,
  ];

  if (tool.faqs.length) {
    lines.push('', '## Limits and common questions');
    for (const faq of tool.faqs) {
      lines.push(`- **${faq.q}** ${faq.a}`);
    }
  }

  if (tool.related.length) {
    lines.push('', '## Related live tools');
    for (const related of tool.related) {
      lines.push(`- **${related.name}** — ${linkWithUtm(related.url, 'get_tool_details_related')}`);
    }
  }

  if (tool.next.length) {
    lines.push('', '## Optional next steps in the browser');
    for (const next of tool.next) {
      const note = next.description ? ` — ${next.description}` : '';
      lines.push(`- **${next.name}**${note} — ${linkWithUtm(next.url, 'get_tool_details_next')}`);
    }
    lines.push('Filezo can pass a result straight into a compatible next tool with Continue to... inside the browser.');
  }

  lines.push('', privacyLine(catalog));
  return lines.join('\n');
}

export function renderUnknownTool(catalog: Catalog, slug: string, suggestions: ToolMatch[]): string {
  const lines = [`No live Filezo tool has the slug "${slug}".`];
  if (suggestions.length) {
    lines.push('', 'Did you mean:', '', renderMatches(catalog, suggestions, 'get_tool_details_suggestion'));
  }
  lines.push('', `Live slugs: ${catalog.tools.map((tool) => tool.slug).join(', ')}`);
  return lines.join('\n');
}

export function renderWorkflowPlan(catalog: Catalog, plan: WorkflowPlan): string {
  const lines: string[] = [];

  if (plan.kind === 'direct' || plan.kind === 'multi-step') {
    lines.push(
      plan.kind === 'direct'
        ? 'Recommended Filezo workflow (runs locally in your browser; no upload):'
        : `Recommended ${plan.paths[0]?.length ?? 2}-step Filezo workflow (runs locally in your browser; no upload):`,
      ''
    );
    plan.paths.forEach((path, index) => {
      const label = index === 0 ? 'Recommended' : `Alternative ${index}`;
      lines.push(`${label}:`);
      path.forEach((tool, stepIndex) => {
        lines.push(
          `${stepIndex + 1}. **${tool.name}** — ${tool.description}`,
          `   ${linkWithUtm(tool.url, 'plan_file_workflow')}`
        );
      });
      lines.push('');
    });
    if (plan.kind === 'multi-step') {
      lines.push(
        'Use Filezo Continue to... in the browser to pass the output into the next tool without downloading and re-uploading it.',
        ''
      );
    } else {
      lines.push(
        'After the result is ready, the same page can offer Continue to... for a compatible live tool.',
        ''
      );
    }
    lines.push(privacyLine(catalog));
    return lines.join('\n');
  }

  if (plan.kind === 'suggestion') {
    lines.push(plan.message, '');
    if (plan.paths.length) {
      lines.push(
        plan.paths
          .map((path, index) => `${index + 1}. **${path[0].name}** — ${path[0].description}\n   ${linkWithUtm(path[0].url, 'plan_file_workflow')}`)
          .join('\n'),
        ''
      );
    }
    lines.push(privacyLine(catalog));
    return lines.join('\n');
  }

  lines.push(plan.message || 'No matching live Filezo workflow was found.');
  if (plan.matches.length) {
    lines.push('', 'Closest live tools:', '', renderMatches(catalog, plan.matches, 'plan_file_workflow_closest'));
  }
  lines.push('', privacyLine(catalog));
  return lines.join('\n');
}
