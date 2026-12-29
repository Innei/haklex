import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';

import type { LitexmlRegistry } from './registry';
import { type ColorAttrs, colorAttrsOf, colorKey } from './text-color';
import { wrapContentWithFormatTags, wrapWithFormatTags } from './text-format';
import type { WriterContext, XmlContent } from './types';
import { renderXml, type XmlRenderOptions } from './xml-utils';

export interface XmlSerializerOptions extends XmlRenderOptions {
  selectedBlockIds?: Set<string>;
}

export function serializeToXml(
  state: SerializedEditorState,
  registry: LitexmlRegistry,
  options: XmlSerializerOptions = {},
): string {
  const root = state.root as any;
  const children: SerializedLexicalNode[] = root.children ?? [];
  const selectedBlockIds = options.selectedBlockIds;

  const ctx = createWriterContext(registry);
  const content = children.flatMap((child) => {
    const result = ctx.serializeNode(child);
    const items = Array.isArray(result) ? result : [result];

    if (!selectedBlockIds?.size) return items;

    const blockId = (child as any).$?.blockId;
    if (!blockId || !selectedBlockIds.has(blockId)) return items;

    return items.map((item): XmlContent => {
      if (typeof item === 'string' || 'cdata' in item) return item;
      return { ...item, attrs: { ...item.attrs, selected: 'true' } };
    });
  });

  if (options.compact) {
    return `<doc>${renderXml(content, 0, options)}</doc>`;
  }

  return `<doc>\n${renderXml(content, 1, options)}</doc>\n`;
}

export function serializeNodesToXml(
  nodes: SerializedLexicalNode[],
  registry: LitexmlRegistry,
  options: XmlSerializerOptions = {},
): string {
  const ctx = createWriterContext(registry);
  const content = nodes.flatMap((node) => ctx.serializeNode(node));
  return renderXml(content, 0, options);
}

type TextRun = { text: string; format: number; colors?: ColorAttrs };

function wrapWithColor(content: XmlContent[], colors: ColorAttrs | undefined): XmlContent[] {
  if (!colors || (!colors.color && !colors.bg) || content.length === 0) return content;
  const attrs: Record<string, string> = {};
  if (colors.color) attrs.color = colors.color;
  if (colors.bg) attrs.bg = colors.bg;
  return [{ tag: 'span', attrs, children: content }];
}

// Adjacent text of one colour serializes under one `<span>`, its formats inside it.
function serializeColoredRun(run: TextRun[]): XmlContent[] {
  const out: XmlContent[] = [];
  let start = 0;
  for (let i = 1; i <= run.length; i++) {
    if (i < run.length && colorKey(run[i].colors ?? {}) === colorKey(run[start].colors ?? {}))
      continue;
    out.push(...wrapWithColor(serializeTextRun(run.slice(start, i)), run[start].colors));
    start = i;
  }
  return out;
}

function isTextRun(node: SerializedLexicalNode): boolean {
  return (node as any).type === 'text';
}

// Adjacent text nodes that share format bits serialize under one wrapper
// (`<b>a<code>b</code>c</b>`), not one wrapper per node (`<b>a</b><b><code>b</code></b><b>c</b>`).
// Both parse to the same nodes; the merged form is what editors and models expect.
function serializeTextRun(run: TextRun[]): XmlContent[] {
  if (run.length === 1) return wrapWithFormatTags(run[0].text, run[0].format);

  const common = run.reduce((acc, node) => acc & node.format, ~0);
  if (common !== 0) {
    const inner = serializeTextRun(run.map((node) => ({ ...node, format: node.format & ~common })));
    return wrapContentWithFormatTags(inner, common);
  }

  const groups: TextRun[][] = [];
  let current: TextRun[] | undefined;
  let previous: TextRun | undefined;
  for (const node of run) {
    if (current && previous && (previous.format & node.format) !== 0) {
      current.push(node);
    } else {
      current = [node];
      groups.push(current);
    }
    previous = node;
  }
  if (groups.length === 1) return run.flatMap((node) => wrapWithFormatTags(node.text, node.format));
  return groups.flatMap((group) => serializeTextRun(group));
}

function serializeSiblings(nodes: SerializedLexicalNode[], ctx: WriterContext): XmlContent[] {
  const out: XmlContent[] = [];
  let run: TextRun[] = [];
  const flush = () => {
    if (run.length > 0) out.push(...serializeColoredRun(run));
    run = [];
  };
  for (const node of nodes) {
    if (isTextRun(node)) {
      const n = node as any;
      const text = n.text ?? '';
      if (text === '') continue;
      run.push({ text, format: n.format ?? 0, colors: colorAttrsOf(n.style) });
      continue;
    }
    flush();
    const result = ctx.serializeNode(node);
    if (Array.isArray(result)) out.push(...result);
    else out.push(result);
  }
  flush();
  return out;
}

function createWriterContext(registry: LitexmlRegistry): WriterContext {
  const ctx: WriterContext = {
    serializeChildren(children: SerializedLexicalNode[]): XmlContent[] {
      return serializeSiblings(children, ctx);
    },

    serializeNode(node: SerializedLexicalNode): XmlContent | XmlContent[] {
      const n = node as any;

      // Text nodes: apply format wrapping
      if (n.type === 'text') {
        return wrapWithColor(
          wrapWithFormatTags(n.text ?? '', n.format ?? 0),
          colorAttrsOf(n.style),
        );
      }

      // Linebreak
      if (n.type === 'linebreak') {
        return { tag: 'br', selfClosing: true };
      }

      // Try registered writer
      const writer = registry.getWriter(n.type);
      if (writer) {
        const result = writer(node, ctx);
        if (result !== false) return result;
      }

      // Fallback: opaque <node> element
      return serializeFallback(node);
    },

    serializeNestedState(state: SerializedEditorState): XmlContent[] {
      const root = state.root as any;
      const children: SerializedLexicalNode[] = root.children ?? [];
      return serializeSiblings(children, ctx);
    },
  };
  return ctx;
}

function serializeFallback(node: SerializedLexicalNode): XmlContent {
  const n = node as any;
  const { type, $: meta, version, ...rest } = n;
  const attrs: Record<string, string> = { type };
  if (meta?.blockId) attrs.id = meta.blockId;

  const extraMeta =
    meta && typeof meta === 'object' && !Array.isArray(meta)
      ? Object.fromEntries(Object.entries(meta).filter(([k]) => k !== 'blockId'))
      : undefined;

  const payload: Record<string, unknown> = { ...rest };
  if (extraMeta && Object.keys(extraMeta).length > 0) {
    payload.$ = extraMeta;
  }
  if (version !== undefined && version !== 1) {
    payload.version = version;
  }

  if (Object.keys(payload).length > 0) {
    attrs.data = JSON.stringify(payload);
  }

  return { tag: 'node', attrs, selfClosing: true };
}
