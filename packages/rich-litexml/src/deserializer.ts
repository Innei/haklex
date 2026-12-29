import type { SerializedEditorState, SerializedLexicalNode } from 'lexical';

import { parseHTML } from './parse-html';
import type { LitexmlRegistry } from './registry';
import { colorDeclarations, withOuterColor } from './text-color';
import { getFormatBit, isFormatTag } from './text-format';
import type { ReaderContext } from './types';
import { isInlineTag } from './xml-utils';

/**
 * HTML5 void elements — tags the HTML parser already treats as self-closing
 * regardless of `/>` syntax. Custom or non-void tags written as `<tag … />`
 * are otherwise interpreted as opening tags by the HTML parser, which then
 * swallows all following siblings as children until a matching close tag (or
 * end of document) is found. We expand those into explicit `<tag …></tag>`
 * before handing the string to linkedom / DOMParser.
 */
const HTML_VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const SELF_CLOSING_RE = /<([\w-]+)((?:\s+[\w-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*\/>/g;

const CDATA_OPEN = '<![CDATA[';
const CDATA_CLOSE = ']]>';

function expandSelfClosing(chunk: string): string {
  return chunk.replaceAll(SELF_CLOSING_RE, (match, tag: string, attrs: string) => {
    if (HTML_VOID_ELEMENTS.has(tag.toLowerCase())) return match;
    return `<${tag}${attrs}></${tag}>`;
  });
}

interface PreparedXml {
  cdataPayloads: string[];
  html: string;
  marker: string;
}

// HTML5 parsers (linkedom and browser DOMParser('text/html')) end a CDATA-as-comment at the first `>`, so CDATA sections are swapped for placeholders before parsing.
function prepareXmlForHtmlParse(xml: string): PreparedXml {
  let marker = '__LITEXML_CDATA_';
  while (xml.includes(marker)) {
    marker += '_';
  }
  const cdataPayloads: string[] = [];
  const out: string[] = [];
  let cursor = 0;
  while (cursor < xml.length) {
    const start = xml.indexOf(CDATA_OPEN, cursor);
    if (start < 0) {
      out.push(expandSelfClosing(xml.slice(cursor)));
      break;
    }
    out.push(expandSelfClosing(xml.slice(cursor, start)));
    const end = xml.indexOf(CDATA_CLOSE, start + CDATA_OPEN.length);
    if (end < 0) {
      // Unterminated CDATA — keep verbatim and stop processing.
      out.push(xml.slice(start));
      break;
    }
    const payload = xml.slice(start + CDATA_OPEN.length, end);
    const idx = cdataPayloads.length;
    cdataPayloads.push(payload);
    out.push(`<!--${marker}${idx}-->`);
    cursor = end + CDATA_CLOSE.length;
  }
  return { html: out.join(''), cdataPayloads, marker };
}

function restoreCdataPlaceholders(root: Node, cdataPayloads: string[], marker: string): void {
  for (const child of root.childNodes) {
    if (child.nodeType === 8 /* COMMENT_NODE */) {
      const val = child.nodeValue ?? '';
      if (val.startsWith(marker)) {
        const idx = Number(val.slice(marker.length));
        if (Number.isInteger(idx) && idx >= 0 && idx < cdataPayloads.length) {
          child.nodeValue = `[CDATA[${cdataPayloads[idx]}]]`;
        }
      }
    } else if (child.nodeType === 1 /* ELEMENT_NODE */) {
      restoreCdataPlaceholders(child, cdataPayloads, marker);
    }
  }
}

function parseXml(xml: string): Document {
  const { html, cdataPayloads, marker } = prepareXmlForHtmlParse(xml);
  const doc = parseHTML(`<!DOCTYPE html><html><body>${html}</body></html>`);
  if (cdataPayloads.length > 0 && doc.body) {
    restoreCdataPlaceholders(doc.body, cdataPayloads, marker);
  }
  return doc;
}

export function deserializeFromXml(xml: string, registry: LitexmlRegistry): SerializedEditorState {
  const doc = parseXml(xml);
  // Find the <doc> element inside body
  const docEl = doc.querySelector('doc') ?? doc.body;

  const ctx = createReaderContext(registry);
  const children = ctx.parseChildren(docEl as unknown as Element);

  return {
    root: {
      type: 'root',
      children,
      direction: 'ltr',
      format: '',
      indent: 0,
      version: 1,
    },
  } as SerializedEditorState;
}

export function deserializeNodesFromXml(
  xml: string,
  registry: LitexmlRegistry,
): SerializedLexicalNode[] {
  const doc = parseXml(`<fragment>${xml}</fragment>`);
  const fragment = doc.querySelector('fragment') ?? doc.body;
  const ctx = createReaderContext(registry);
  return ctx.parseChildren(fragment as unknown as Element);
}

/** Structural containers whose whitespace-only text nodes are layout artifacts, not content */
const BLOCK_TAGS = new Set([
  'doc',
  'fragment',
  'root',
  'ul',
  'ol',
  'table',
  'tr',
  'blockquote',
  'alert',
  'banner',
  'details',
  'nested-doc',
  'gallery',
  'codeblock',
  'code-snippet',
  'footnote-section',
  'grid',
  'cell',
  'steps',
  'step',
  'excalidraw',
]);

function isBlockContainer(element: Element): boolean {
  return BLOCK_TAGS.has(element.tagName.toLowerCase());
}

function detectChildIndent(element: Element): string | null {
  let prevText = '';
  for (const child of element.childNodes) {
    if (child.nodeType === 3 /* TEXT_NODE */) {
      prevText += child.textContent ?? '';
    } else if (child.nodeType === 1 /* ELEMENT_NODE */) {
      const el = child as Element;
      if (!isInlineTag(el.tagName)) {
        const lastNl = prevText.lastIndexOf('\n');
        if (lastNl >= 0) {
          const afterNl = prevText.slice(lastNl + 1);
          if (/^[ \t]*$/.test(afterNl)) {
            return afterNl;
          }
        }
      }
      prevText = '';
    }
  }
  return null;
}

function stripLeadingLayoutIndent(text: string, childIndent: string | null): string {
  const match = /^[ \t]*\n/.exec(text);
  if (!match) return text;
  const afterNewline = text.slice(match[0].length);
  if (childIndent !== null) {
    if (afterNewline.startsWith(childIndent)) {
      return afterNewline.slice(childIndent.length);
    }
    let i = 0;
    while (
      i < afterNewline.length &&
      i < childIndent.length &&
      (afterNewline[i] === ' ' || afterNewline[i] === '\t')
    ) {
      i++;
    }
    return afterNewline.slice(i);
  }
  return afterNewline.replace(/^[ \t]*/, '');
}

function createReaderContext(registry: LitexmlRegistry): ReaderContext {
  const ctx: ReaderContext = {
    parseChildren(element: Element, inheritedFormat: number = 0): SerializedLexicalNode[] {
      // A pretty-printed document puts each block child on its own indented
      // line, so the indentation reaches the reader as whitespace-only text.
      // Treat any element holding a non-inline child as a block container so
      // that layout whitespace is dropped; a purely inline run keeps whatever
      // spacing it was written with.
      const holdsBlockChild = [...element.children].some((child) => !isInlineTag(child.tagName));
      const isStructuralBlock = isBlockContainer(element);
      const blockLevel = isStructuralBlock || holdsBlockChild;
      const childIndent = holdsBlockChild ? detectChildIndent(element) : null;
      const nodes: SerializedLexicalNode[] = [];
      let pendingText = '';
      let prevWasBoundary = true;
      const flushText = (nextIsBoundary: boolean) => {
        if (pendingText === '') return;
        if (
          blockLevel &&
          pendingText.trim() === '' &&
          (isStructuralBlock || prevWasBoundary || nextIsBoundary)
        ) {
          pendingText = '';
          return;
        }
        // The serializer writes a mixed-container text run on its own line:
        // layout indentation before it and a newline after it. Strip only that
        // layout indent so intentional user leading spaces survive roundtrip.
        let text = pendingText;
        if (blockLevel) {
          const hadLeadingLayout = prevWasBoundary && /^[ \t]*\n/.test(text);
          if (hadLeadingLayout) {
            text = stripLeadingLayoutIndent(text, childIndent);
          }
          if (nextIsBoundary && (holdsBlockChild || hadLeadingLayout)) {
            text = text.replace(/\n[ \t]*$/, '');
          }
        }
        nodes.push(makeTextNode(text, inheritedFormat));
        pendingText = '';
      };
      for (const child of element.childNodes) {
        if (child.nodeType === 3 /* TEXT_NODE */) {
          // Coalesce adjacent text nodes — linkedom emits one text node per
          // character reference (`&lt;` → separate node from the chars around
          // it), and Lexical expects a single text node per contiguous run.
          pendingText += child.textContent ?? '';
        } else if (child.nodeType === 1 /* ELEMENT_NODE */) {
          const el = child as Element;
          const isBlock = !isInlineTag(el.tagName);
          flushText(isBlock);
          const parsed = parseElement(el, registry, ctx, inheritedFormat);
          if (parsed) {
            if (Array.isArray(parsed)) nodes.push(...parsed);
            else nodes.push(parsed);
          }
          prevWasBoundary = isBlock;
        }
      }
      flushText(true);
      return nodes;
    },

    parseNestedState(xml: string): SerializedEditorState {
      return deserializeFromXml(xml, registry);
    },
  };
  return ctx;
}

function parseElement(
  element: Element,
  registry: LitexmlRegistry,
  ctx: ReaderContext,
  inheritedFormat: number,
): SerializedLexicalNode | SerializedLexicalNode[] | null {
  const tag = element.tagName.toLowerCase();

  // Format tags: accumulate format bits and parse children as inline
  if (isFormatTag(tag)) {
    const format = inheritedFormat | getFormatBit(tag);
    return parseInlineChildren(element, registry, ctx, format);
  }

  // <span color bg>: the colour reaches every text node inside it, an inner span's colour winning
  if (tag === 'span' && (element.hasAttribute('color') || element.hasAttribute('bg'))) {
    const nodes = parseInlineChildren(element, registry, ctx, inheritedFormat);
    const outer = colorDeclarations(element.getAttribute('color'), element.getAttribute('bg'));
    if (outer.size > 0) applyColor(nodes, outer);
    return nodes;
  }

  // <br /> → linebreak
  if (tag === 'br') {
    return { type: 'linebreak', version: 1 } as SerializedLexicalNode;
  }

  // <node> fallback elements
  if (tag === 'node') {
    return parseFallbackNode(element);
  }

  const effectiveFormat = isBlockContainer(element) ? 0 : inheritedFormat;
  const scopedCtx: ReaderContext =
    effectiveFormat !== 0
      ? {
          ...ctx,
          parseChildren(el: Element, fmt?: number) {
            return ctx.parseChildren(el, fmt ?? effectiveFormat);
          },
        }
      : ctx;

  // Try registered reader
  const reader = registry.getReader(tag);
  if (reader) {
    const result = reader(element, scopedCtx);
    if (result !== false) return result;
  }

  // Unknown tag: try parsing children as passthrough
  return scopedCtx.parseChildren(element);
}

function parseInlineChildren(
  element: Element,
  registry: LitexmlRegistry,
  ctx: ReaderContext,
  format: number,
): SerializedLexicalNode[] {
  const nodes: SerializedLexicalNode[] = [];
  let pendingText = '';
  const flushText = () => {
    if (pendingText === '') return;
    nodes.push(makeTextNode(pendingText, format));
    pendingText = '';
  };
  for (const child of element.childNodes) {
    if (child.nodeType === 3 /* TEXT_NODE */) {
      pendingText += child.textContent ?? '';
    } else if (child.nodeType === 1 /* ELEMENT_NODE */) {
      flushText();
      const el = child as Element;
      const parsed = parseElement(el, registry, ctx, format);
      if (parsed) {
        if (Array.isArray(parsed)) nodes.push(...parsed);
        else nodes.push(parsed);
      }
    }
  }
  flushText();
  return nodes;
}

function applyColor(nodes: SerializedLexicalNode[], outer: Map<string, string>): void {
  for (const node of nodes as any[]) {
    if (node.type === 'text') node.style = withOuterColor(node.style, outer);
    if (Array.isArray(node.children)) applyColor(node.children, outer);
  }
}

function parseFallbackNode(element: Element): SerializedLexicalNode {
  const type = element.getAttribute('type') ?? 'unknown';
  const id = element.getAttribute('id');
  const dataStr = element.getAttribute('data');
  let data: Record<string, unknown> = {};
  if (dataStr) {
    try {
      const parsed = JSON.parse(dataStr);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      // Malformed data degrades to an empty payload
    }
  }

  const { $: dataMeta, version: dataVersion, ...rest } = data;
  const mergedMeta: Record<string, unknown> = {
    ...(id ? { blockId: id } : {}),
    ...(dataMeta && typeof dataMeta === 'object' && !Array.isArray(dataMeta)
      ? (dataMeta as Record<string, unknown>)
      : {}),
  };
  const version = typeof dataVersion === 'number' ? dataVersion : 1;

  return {
    type,
    ...(Object.keys(mergedMeta).length > 0 ? { $: mergedMeta } : {}),
    ...rest,
    version,
  } as any;
}

function makeTextNode(text: string, format: number): SerializedLexicalNode {
  return {
    type: 'text',
    text,
    format,
    detail: 0,
    mode: 'normal',
    style: '',
    version: 1,
  } as any;
}
