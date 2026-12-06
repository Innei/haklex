/**
 * Headless Markdown transformers — export-only (Lexical → Markdown).
 * Import stubs are no-ops; used only for $convertToMarkdownString.
 */

import {
  $convertToMarkdownString,
  CHECK_LIST,
  type ElementTransformer,
  type TextFormatTransformer,
  type TextMatchTransformer,
  TRANSFORMERS,
} from '@lexical/markdown';
import { $isTableCellNode, $isTableNode, $isTableRowNode } from '@lexical/table';

// ── Helpers ──

// Intentionally never-matching regex for export-only transformers
const NEVER = /a^/;
const NOOP = () => {};

function qA(v: string): string {
  return v.replaceAll('"', '\\"');
}

function escHtml(v: string): string {
  return v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function escCell(v: string): string {
  return v.replaceAll('|', '\\|').replaceAll('\n', '<br/>');
}

function fence(content: string): string {
  const m = content.match(/`+/g);
  const max = m?.reduce((a, r) => Math.max(a, r.length), 0) ?? 0;
  return '`'.repeat(Math.max(3, max + 1));
}

const INLINE_SERIALIZED_TYPES = new Set([
  'text',
  'linebreak',
  'tab',
  'link',
  'autolink',
  'spoiler',
  'ruby',
  'mention',
  'tag',
  'comment',
  'footnote',
  'katex-inline',
  'code-highlight',
]);

function isInlineSerializedNode(node: Record<string, unknown>): boolean {
  const type = node.type;
  return typeof type === 'string' && INLINE_SERIALIZED_TYPES.has(type);
}

function walkText(node: Record<string, unknown>): string {
  const type = node.type;
  if (type === 'linebreak') return '\n';
  if (type === 'tab') return '\t';
  const children = node.children as Record<string, unknown>[] | undefined;
  if (!children) {
    if (typeof node.text === 'string') return node.text;
    if ((type === 'banner' || type === 'alert-quote' || type === 'nested-doc') && node.content) {
      return stateText(node.content);
    }
    if (type === 'grid-container' && Array.isArray(node.cells)) {
      return node.cells.map((cell) => stateText(cell)).join('\n');
    }
    if (type === 'steps' && Array.isArray(node.steps)) {
      return (node.steps as Array<{ title?: string; content?: unknown }>)
        .map((step) => [step.title, stateText(step.content)].filter(Boolean).join('\n'))
        .join('\n');
    }
    return '';
  }
  let out = '';
  for (let i = 0; i < children.length; i++) {
    if (
      i > 0 &&
      (!isInlineSerializedNode(children[i - 1]) || !isInlineSerializedNode(children[i]))
    ) {
      out += '\n';
    }
    out += walkText(children[i]);
  }
  return out;
}

function stateText(state: unknown): string {
  if (!state || typeof state !== 'object') return '';
  const root = (state as Record<string, unknown>).root as Record<string, unknown> | undefined;
  return root ? walkText(root) : '';
}

// ── TextMatch (inline) ──

export const SPOILER_TRANSFORMER: TextMatchTransformer = {
  dependencies: [],
  export: (node) => (node.getType() === 'spoiler' ? `||${node.getTextContent()}||` : null),
  importRegExp: /\|\|(.+?)\|\|/,
  regExp: /\|\|(.+?)\|\|$/,
  replace: NOOP as any,
  trigger: '|',
  type: 'text-match',
};

export const MENTION_TRANSFORMER: TextMatchTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'mention') return null;
    const j = node.exportJSON() as any;
    const base = `{${j.platform}@${j.handle}}`;
    return j.displayName ? `[${j.displayName}]${base}` : base;
  },
  importRegExp: /(?:\[([^\]]+)\])?\{(\w+)@(\w[\w.-]*)\}/,
  regExp: /(?:\[([^\]]+)\])?\{(\w+)@(\w[\w.-]*)\}$/,
  replace: NOOP as any,
  trigger: '}',
  type: 'text-match',
};

export const FOOTNOTE_TRANSFORMER: TextMatchTransformer = {
  dependencies: [],
  export: (node) =>
    node.getType() === 'footnote' ? `[^${(node as any).__identifier ?? ''}]` : null,
  importRegExp: /\[\^(\w+)\]/,
  regExp: /\[\^(\w+)\]$/,
  replace: NOOP as any,
  trigger: ']',
  type: 'text-match',
};

export const KATEX_INLINE_TRANSFORMER: TextMatchTransformer = {
  dependencies: [],
  export: (node) =>
    node.getType() === 'katex-inline' ? `$${(node as any).__equation ?? ''}$` : null,
  importRegExp: /\$([^\n$]+)\$/,
  regExp: /\$([^\n$]+)\$$/,
  replace: NOOP as any,
  trigger: '$',
  type: 'text-match',
};

export const RUBY_TRANSFORMER: TextMatchTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'ruby') return null;
    const base = escHtml(node.getTextContent());
    const reading = escHtml((node as any).__reading ?? '');
    if (!reading) return base;
    return `<ruby>${base}<rt>${reading}</rt></ruby>`;
  },
  importRegExp: /<ruby>([^<]*)<rt>([^<]*)<\/rt>(?:<rp>[^<]*<\/rp>)*<\/ruby>/i,
  regExp: /<ruby>([^<]*)<rt>([^<]*)<\/rt>(?:<rp>[^<]*<\/rp>)*<\/ruby>$/i,
  replace: NOOP as any,
  trigger: '>',
  type: 'text-match',
};

// ── TextFormat ──

export const INSERT_TRANSFORMER: TextFormatTransformer = {
  format: ['underline'],
  tag: '++',
  type: 'text-format',
};

export const SUPERSCRIPT_TRANSFORMER: TextFormatTransformer = {
  format: ['superscript'],
  tag: '^',
  type: 'text-format',
};

export const SUBSCRIPT_TRANSFORMER: TextFormatTransformer = {
  format: ['subscript'],
  tag: '~',
  type: 'text-format',
};

export const TAG_TRANSFORMER: TextMatchTransformer = {
  dependencies: [],
  export: (node) => (node.getType() === 'tag' ? `<tag>${(node as any).__text ?? ''}</tag>` : null),
  importRegExp: /<tag>([^<]+)<\/tag>/,
  regExp: /<tag>([^<]+)<\/tag>$/,
  replace: NOOP as any,
  trigger: '>',
  type: 'text-match',
};

export const COMMENT_TRANSFORMER: TextMatchTransformer = {
  dependencies: [],
  export: (node) =>
    node.getType() === 'comment' ? `<!--${(node.exportJSON() as any).text ?? ''}-->` : null,
  importRegExp: /<!--([\s\S]*?)-->/,
  regExp: /<!--([\s\S]*?)-->$/,
  replace: NOOP as any,
  trigger: '>',
  type: 'text-match',
};

// ── Element (block) ──

export const FOOTNOTE_SECTION_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'footnote-section') return null;
    const defs = (node as any).__definitions ?? {};
    return Object.entries(defs)
      .map(([id, content]) => `[^${id}]: ${content}`)
      .join('\n');
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const CONTAINER_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    const t = node.getType();
    if (t === 'banner') {
      const type = (node as any).__bannerType ?? 'note';
      return `::: ${type}\n${node.getTextContent()}\n:::`;
    }
    if (t === 'details') {
      const summary = (node as any).__summary ?? '';
      return `::: details{summary="${qA(summary)}"}\n${node.getTextContent()}\n:::`;
    }
    return null;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

const ALERT_KEY: Record<string, string> = {
  note: 'NOTE',
  tip: 'TIP',
  important: 'IMPORTANT',
  warning: 'WARNING',
  caution: 'CAUTION',
};

export const GIT_ALERT_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'alert-quote') return null;
    const key = ALERT_KEY[(node as any).__alertType ?? 'note'] ?? 'NOTE';
    const lines = node.getTextContent().split('\n');
    return [`> [!${key}]`, ...lines.map((l) => `> ${l}`)].join('\n');
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const KATEX_BLOCK_TRANSFORMER: TextMatchTransformer = {
  dependencies: [],
  export: (node) =>
    node.getType() === 'katex-block' ? `$$${(node as any).__equation ?? ''}$$` : null,
  importRegExp: /\$\$([^$]+)\$\$/,
  regExp: /\$\$([^$]+)\$\$$/,
  replace: NOOP as any,
  trigger: '$',
  type: 'text-match',
};

export const KATEX_BLOCK_ELEMENT_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'katex-block') return null;
    const eq = (node as any).__equation ?? '';
    return `$$\n${eq}\n$$`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const RICH_QUOTE_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node, exportChildren) => {
    if (node.getType() !== 'rich-quote') return null;
    const body = exportChildren(node as any);
    const lines = body.split('\n').map((line) => `> ${line}`);
    const attribution = ((node as any).__attribution as string | null | undefined)?.trim();
    if (attribution) {
      const footer = attribution.startsWith('—') ? attribution : `— ${attribution}`;
      lines.push(`> ${footer}`);
    }
    return lines.join('\n');
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const FILE_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'file') return null;
    const j = node.exportJSON() as any;
    const label = j.name || j.src || 'attachment';
    return j.src ? `[${label}](${j.src})` : label;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const DYNAMIC_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'dynamic') return null;
    const j = node.exportJSON() as any;
    const attrs = [`url="${qA(String(j.url ?? ''))}"`];
    if (j.initialHeight != null) attrs.push(`initial-height=${j.initialHeight}`);
    const hasProps = j.props && typeof j.props === 'object' && Object.keys(j.props).length > 0;
    if (!hasProps) {
      return `<dynamic ${attrs.join(' ')} />`;
    }
    return `<dynamic ${attrs.join(' ')}>\n${JSON.stringify(j.props)}\n</dynamic>`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const IMAGE_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'image') return null;
    const j = node.exportJSON() as any;
    const title = j.caption ? ` "${qA(j.caption)}"` : '';
    return `![${j.altText || ''}](${j.src}${title})`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const VIDEO_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'video') return null;
    const j = node.exportJSON() as any;
    const attrs = [`src="${qA(j.src)}"`];
    if (j.poster) attrs.push(`poster="${qA(j.poster)}"`);
    if (j.width) attrs.push(`width=${j.width}`);
    if (j.height) attrs.push(`height=${j.height}`);
    return `<video ${attrs.join(' ')} controls></video>`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const CODE_BLOCK_NODE_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'code-block') return null;
    const j = node.exportJSON() as any;
    const f = fence(j.code || '');
    return `${f}${j.language || ''}\n${j.code || ''}\n${f}`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

// Handle legacy Lexical CodeNode (type 'code') directly by type check,
// bypassing $isCodeNode when multiple code implementations are bundled (class identity mismatch).
export const LEGACY_CODE_NODE_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'code') return null;
    const lang = (node as any).getLanguage?.() ?? '';
    const text = node.getTextContent();
    const f = fence(text);
    return `${f}${lang}\n${text}\n${f}`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const LINK_CARD_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'link-card') return null;
    const j = node.exportJSON() as any;
    return j.title ? `[${j.title}](${j.url})` : `<${j.url}>`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const MERMAID_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'mermaid') return null;
    const d = (node as any).__diagram ?? '';
    const f = fence(d);
    return `${f}mermaid\n${d}\n${f}`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const CHART_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'chart') return null;
    const spec = (node as any).__spec ?? '';
    const f = fence(spec);
    return `${f}chart\n${spec}\n${f}`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const NESTED_DOC_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'nested-doc') return null;
    return `<nested-doc>\n${stateText((node as any).__contentState)}\n</nested-doc>`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const GRID_CONTAINER_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'grid-container') return null;
    const j = node.exportJSON() as any;
    const cells = (j.cells ?? []).map((c: unknown) => `::: cell\n${stateText(c)}\n:::`).join('\n');
    return `::: grid{cols=${j.cols ?? 2} gap="${qA(String(j.gap ?? '16px'))}"}\n${cells}\n:::`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const STEPS_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'steps') return null;
    const j = node.exportJSON() as any;
    const steps = (j.steps ?? [])
      .map(
        (s: { title?: string; content?: unknown }) =>
          `::: step{title="${qA(String(s.title ?? ''))}"}\n${stateText(s.content)}\n:::`,
      )
      .join('\n');
    return `::: steps\n${steps}\n:::`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const HORIZONTAL_RULE_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => (node.getType() === 'horizontalrule' ? '---' : null),
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const TABLE_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (!$isTableNode(node)) return null;
    const rows = node.getChildren().filter($isTableRowNode);
    if (rows.length === 0) return '|  |\n| --- |';
    const data = rows.map((row) =>
      row
        .getChildren()
        .filter($isTableCellNode)
        .map((c) => escCell(c.getTextContent())),
    );
    const hdr = data[0];
    const sep = hdr.map(() => '---');
    return [
      `| ${hdr.join(' | ')} |`,
      `| ${sep.join(' | ')} |`,
      ...data.slice(1).map((r) => `| ${r.join(' | ')} |`),
    ].join('\n');
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

// ── Extension block transformers ──

export const CODE_SNIPPET_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'code-snippet') return null;
    const j = node.exportJSON() as any;
    const body = (j.files ?? [])
      .map((f: any) => {
        const fc = fence(f.code || '');
        return [
          `::: file{name="${qA(f.filename || 'untitled')}" lang="${qA(f.language || '')}"}`,
          `${fc}${f.language || ''}`,
          f.code || '',
          fc,
          ':::',
        ].join('\n');
      })
      .join('\n');
    return `::: code-snippet\n${body}\n:::`;
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const EMBED_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => (node.getType() === 'embed' ? `<${(node as any).__url || ''}>` : null),
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const GALLERY_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'gallery') return null;
    const imgs = (node.exportJSON() as any).images ?? [];
    return imgs.map((i: any) => `![${i.alt || ''}](${i.src || ''})`).join('\n');
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const EXCALIDRAW_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) =>
    node.getType() === 'excalidraw'
      ? `<excalidraw>\n${(node as any).__snapshot || ''}\n</excalidraw>`
      : null,
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

export const POLL_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'poll') return null;
    const j = node.exportJSON() as any;
    const meta: Record<string, unknown> = {
      pollId: j.pollId,
      mode: j.mode,
    };
    if (j.closeAt) meta.closeAt = j.closeAt;
    if (j.showResults) meta.showResults = j.showResults;
    const optionLines = (j.options ?? []).map(
      (option: { id: string; label: string }) =>
        `- ${escHtml(option.label || '')} <!-- id=${option.id} -->`,
    );
    return [
      `<!--haklex:poll ${JSON.stringify(meta)}-->`,
      `**${escHtml(j.question || '')}**`,
      '',
      ...optionLines,
      '<!--/haklex:poll-->',
    ].join('\n');
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

interface ChatJSON {
  messages: Array<{ id: string; participantId: string; content: string }>;
  participants: Array<{ id: string; kind: 'user' | 'agent'; name?: string }>;
  variant: 'user-agent' | 'user-user';
}

const UNKNOWN_CHAT_PARTICIPANT = { id: '__unknown__', kind: 'user' as const, name: 'Unknown' };

function chatParticipantName(p: { kind: string; name?: string }): string {
  if (p.name) return p.name;
  return p.kind === 'agent' ? 'Assistant' : 'User';
}

export const CHAT_BLOCK_TRANSFORMER: ElementTransformer = {
  dependencies: [],
  export: (node) => {
    if (node.getType() !== 'chat') return null;
    const j = node.exportJSON() as unknown as ChatJSON;
    const lookup = new Map(j.participants.map((p) => [p.id, p]));
    const lines: string[] = [];
    j.messages.forEach((m, idx) => {
      const p = lookup.get(m.participantId) ?? UNKNOWN_CHAT_PARTICIPANT;
      const name = chatParticipantName(p);
      const isUserBubble =
        j.variant === 'user-user' || (j.variant === 'user-agent' && p.kind === 'user');
      const block = isUserBubble
        ? m.content
            .split('\n')
            .map((line, i) => (i === 0 ? `> **${name}:** ${line}` : `> ${line}`))
            .join('\n')
        : m.content;
      if (idx > 0) lines.push('');
      lines.push(block);
    });
    return lines.join('\n');
  },
  regExp: NEVER,
  replace: NOOP,
  type: 'element',
};

// ── Aggregate ──

export const allHeadlessTransformers = [
  // Inline
  SPOILER_TRANSFORMER,
  MENTION_TRANSFORMER,
  FOOTNOTE_TRANSFORMER,
  INSERT_TRANSFORMER,
  SUPERSCRIPT_TRANSFORMER,
  SUBSCRIPT_TRANSFORMER,
  RUBY_TRANSFORMER,
  KATEX_INLINE_TRANSFORMER,
  TAG_TRANSFORMER,
  COMMENT_TRANSFORMER,
  // Block (specific first)
  FOOTNOTE_SECTION_TRANSFORMER,
  CONTAINER_TRANSFORMER,
  GIT_ALERT_TRANSFORMER,
  CHECK_LIST,
  RICH_QUOTE_BLOCK_TRANSFORMER,
  KATEX_BLOCK_ELEMENT_TRANSFORMER,
  KATEX_BLOCK_TRANSFORMER,
  IMAGE_BLOCK_TRANSFORMER,
  VIDEO_BLOCK_TRANSFORMER,
  FILE_BLOCK_TRANSFORMER,
  DYNAMIC_BLOCK_TRANSFORMER,
  CODE_BLOCK_NODE_TRANSFORMER,
  LEGACY_CODE_NODE_TRANSFORMER,
  LINK_CARD_BLOCK_TRANSFORMER,
  MERMAID_BLOCK_TRANSFORMER,
  CHART_BLOCK_TRANSFORMER,
  NESTED_DOC_BLOCK_TRANSFORMER,
  GRID_CONTAINER_BLOCK_TRANSFORMER,
  STEPS_BLOCK_TRANSFORMER,
  HORIZONTAL_RULE_BLOCK_TRANSFORMER,
  TABLE_BLOCK_TRANSFORMER,
  CODE_SNIPPET_BLOCK_TRANSFORMER,
  EMBED_BLOCK_TRANSFORMER,
  GALLERY_BLOCK_TRANSFORMER,
  EXCALIDRAW_BLOCK_TRANSFORMER,
  POLL_BLOCK_TRANSFORMER,
  CHAT_BLOCK_TRANSFORMER,
  // Standard (heading, quote, list, code, bold, italic, strikethrough, link…)
  ...TRANSFORMERS,
];

/** Call inside editor.read() to convert current state to Markdown. */
export function $toMarkdown(): string {
  return $convertToMarkdownString(allHeadlessTransformers);
}
