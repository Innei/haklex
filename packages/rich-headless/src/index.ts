/**
 * @haklex/rich-headless
 *
 * Headless-compatible Lexical node registry for server-side parsing.
 * Zero React dependency — only lexical + standard @lexical/* packages.
 *
 * Usage with @lexical/headless:
 *   import { createHeadlessEditor } from '@lexical/headless'
 *   import { allHeadlessNodes } from '@haklex/rich-headless'
 *   const editor = createHeadlessEditor({ nodes: allHeadlessNodes })
 */

import { CodeHighlightNode, CodeNode } from '@lexical/code-core';
import { HorizontalRuleNode } from '@lexical/extension';
import { AutoLinkNode, LinkNode } from '@lexical/link';
import { ListItemNode, ListNode } from '@lexical/list';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { TableCellNode, TableNode, TableRowNode } from '@lexical/table';
import {
  DecoratorNode,
  type EditorConfig,
  ElementNode,
  type Klass,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
  type SerializedElementNode,
  type SerializedLexicalNode,
  type SerializedTextNode,
  TextNode,
} from 'lexical';

// ── Builtin nodes ──

export const builtinNodes: Klass<LexicalNode>[] = [
  HeadingNode,
  QuoteNode,
  ListNode,
  ListItemNode,
  LinkNode,
  AutoLinkNode,
  HorizontalRuleNode,
  TableNode,
  TableCellNode,
  TableRowNode,
  CodeNode,
  CodeHighlightNode,
];

// ── Helpers ──

function stubDOM(): HTMLElement {
  return document.createElement('span');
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

function extractText(state: unknown): string {
  if (!state || typeof state !== 'object') return '';
  const root = (state as Record<string, unknown>).root as Record<string, unknown> | undefined;
  if (!root) return '';
  return walkChildren(root);
}

function walkChildren(node: Record<string, unknown>): string {
  const type = node.type;
  if (type === 'linebreak') return '\n';
  if (type === 'tab') return '\t';
  const children = node.children as Record<string, unknown>[] | undefined;
  if (!children) {
    if (typeof node.text === 'string') return node.text;
    if ((type === 'banner' || type === 'alert-quote' || type === 'nested-doc') && node.content) {
      return extractText(node.content);
    }
    if (type === 'grid-container' && Array.isArray(node.cells)) {
      return node.cells.map((cell) => extractText(cell)).join('\n');
    }
    if (type === 'steps' && Array.isArray(node.steps)) {
      return (node.steps as Array<{ title?: string; content?: unknown }>)
        .map((step) => [step.title, extractText(step.content)].filter(Boolean).join('\n'))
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
    out += walkChildren(children[i]);
  }
  return out;
}

// ── SpoilerNode (ElementNode, inline) ──

export class SpoilerNode extends ElementNode {
  static getType(): string {
    return 'spoiler';
  }
  static clone(node: SpoilerNode): SpoilerNode {
    return new SpoilerNode((node as any).__key);
  }
  constructor(key?: NodeKey) {
    super(key);
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): SpoilerNode {
    void _json;
    return new SpoilerNode().updateFromJSON(_json as unknown as SerializedElementNode);
  }
  exportJSON(): SerializedElementNode {
    return { ...super.exportJSON(), type: 'spoiler', version: 1 };
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
  isInline(): boolean {
    return true;
  }
}

// ── RubyNode (ElementNode, inline) ──

export class RubyNode extends ElementNode {
  __reading = '';

  static getType(): string {
    return 'ruby';
  }
  static clone(node: RubyNode): RubyNode {
    const n = new RubyNode((node as any).__key);
    n.__reading = node.__reading;
    return n;
  }
  constructor(key?: NodeKey) {
    super(key);
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): RubyNode {
    const json = _json as unknown as SerializedElementNode & { reading?: string };
    const node = new RubyNode();
    node.__reading = json.reading ?? '';
    return node.updateFromJSON(json);
  }
  exportJSON(): SerializedElementNode & { reading: string } {
    return {
      ...super.exportJSON(),
      type: 'ruby',
      reading: this.__reading,
      version: 1,
    };
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
  isInline(): boolean {
    return true;
  }
}

// ── DetailsNode (ElementNode, block) ──

export class DetailsNode extends ElementNode {
  __summary = '';
  __open = false;

  static getType(): string {
    return 'details';
  }
  static clone(node: DetailsNode): DetailsNode {
    const n = new DetailsNode((node as any).__key);
    n.__summary = node.__summary;
    n.__open = node.__open;
    return n;
  }
  constructor(key?: NodeKey) {
    super(key);
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): DetailsNode {
    const json = _json as unknown as SerializedElementNode & { summary?: string; open?: boolean };
    const node = new DetailsNode();
    node.__summary = json.summary ?? '';
    node.__open = json.open ?? false;
    return node.updateFromJSON(json);
  }
  exportJSON(): SerializedElementNode & { summary: string; open: boolean } {
    return {
      ...super.exportJSON(),
      type: 'details',
      summary: this.__summary,
      open: this.__open,
    };
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
}

// ── RichQuoteNode (QuoteNode with attribution, block) ──

export class RichQuoteNode extends QuoteNode {
  __attribution: string | null = null;

  static getType(): string {
    return 'rich-quote';
  }
  static clone(node: RichQuoteNode): RichQuoteNode {
    const n = new RichQuoteNode((node as any).__key);
    n.__attribution = node.__attribution;
    return n;
  }
  constructor(key?: NodeKey) {
    super(key);
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): RichQuoteNode {
    const json = _json as unknown as SerializedElementNode & { attribution?: string | null };
    const node = new RichQuoteNode();
    node.__attribution = json.attribution ?? null;
    return node.updateFromJSON(json);
  }
  exportJSON(): SerializedElementNode & { attribution: string | null } {
    return {
      ...super.exportJSON(),
      type: 'rich-quote',
      attribution: this.__attribution,
    };
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
}

// ── Generic headless DecoratorNode ──

type Props = Record<string, unknown>;

function headlessDecorator(type: string, propKeys: string[], defaults: Props, inline = false) {
  class Node extends DecoratorNode<null> {
    constructor(key?: NodeKey) {
      super(key);
      for (const k of propKeys) {
        (this as any)[`__${k}`] = defaults[k];
      }
    }
    static getType(): string {
      return type;
    }
    static clone(node: Node): Node {
      const n = new Node((node as any).__key);
      for (const k of propKeys) {
        (n as any)[`__${k}`] = (node as any)[`__${k}`];
      }
      return n;
    }
    static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): Node {
      const json = _json as unknown as SerializedLexicalNode & Props;
      const node = new Node();
      for (const k of propKeys) {
        const def = defaults[k];
        (node as any)[`__${k}`] =
          def === undefined || def === null
            ? json[k] === undefined
              ? def
              : json[k]
            : (json[k] ?? def);
      }
      return node.updateFromJSON(json);
    }
    exportJSON(): SerializedLexicalNode & Props {
      const out: Props = { ...super.exportJSON(), type, version: 1 };
      for (const k of propKeys) {
        out[k] = (this as any)[`__${k}`];
      }
      return out as SerializedLexicalNode & Props;
    }
    createDOM(_config: EditorConfig): HTMLElement {
      return stubDOM();
    }
    updateDOM(): boolean {
      return false;
    }
    decorate(_editor: LexicalEditor, _config: EditorConfig): null {
      return null;
    }
    isInline(): boolean {
      return inline;
    }
  }
  return Node as unknown as Klass<LexicalNode>;
}

// ── Simple property-based nodes ──

export const ImageNode = headlessDecorator(
  'image',
  [
    'src',
    'altText',
    'width',
    'height',
    'caption',
    'thumbhash',
    'accent',
    'decorative',
    'displayWidth',
    'fixedWidth',
    'fixedHeight',
    'layout',
  ],
  {
    src: '',
    altText: '',
    width: undefined,
    height: undefined,
    caption: undefined,
    thumbhash: undefined,
    accent: undefined,
    decorative: undefined,
    displayWidth: undefined,
    fixedWidth: undefined,
    fixedHeight: undefined,
    layout: undefined,
  },
);

export const VideoNode = headlessDecorator('video', ['src', 'poster', 'width', 'height'], {
  src: '',
  poster: undefined,
  width: undefined,
  height: undefined,
});

export const FileNode = headlessDecorator(
  'file',
  ['src', 'name', 'size', 'mimeType', 'ext', 'display'],
  {
    src: '',
    name: '',
    size: undefined,
    mimeType: undefined,
    ext: undefined,
    display: 'block',
  },
);

export const LinkCardNode = headlessDecorator(
  'link-card',
  ['url', 'source', 'id', 'title', 'description', 'favicon', 'image'],
  {
    url: '',
    source: undefined,
    id: undefined,
    title: undefined,
    description: undefined,
    favicon: undefined,
    image: undefined,
  },
);

export const KaTeXInlineNode = headlessDecorator(
  'katex-inline',
  ['equation', 'color'],
  { equation: '', color: undefined },
  true,
);

export const KaTeXBlockNode = headlessDecorator('katex-block', ['equation'], {
  equation: '',
});

export const MermaidNode = headlessDecorator('mermaid', ['diagram'], {
  diagram: '',
});

export const MentionNode = headlessDecorator(
  'mention',
  ['platform', 'handle', 'displayName'],
  { platform: '', handle: '', displayName: undefined },
  true,
);

export const CodeBlockNode = headlessDecorator('code-block', ['code', 'language'], {
  code: '',
  language: '',
});

export const FootnoteNode = headlessDecorator('footnote', ['identifier'], { identifier: '' }, true);

export const FootnoteSectionNode = headlessDecorator('footnote-section', ['definitions'], {
  definitions: {},
});

export const EmbedNode = headlessDecorator('embed', ['url', 'source'], {
  url: '',
  source: null,
});

export const CodeSnippetNode = headlessDecorator('code-snippet', ['files'], {
  files: [],
});

export const GalleryNode = headlessDecorator(
  'gallery',
  ['images', 'layout', 'aspect', 'fit', 'maxItemHeight'],
  {
    images: [],
    layout: 'grid',
    aspect: 'auto',
    fit: 'cover',
    maxItemHeight: undefined,
  },
);

export const ExcalidrawNode = headlessDecorator('excalidraw', ['snapshot'], {
  snapshot: '',
});

export const ChartNode = headlessDecorator('chart', ['spec'], {
  spec: '',
});

export const DynamicNode = headlessDecorator('dynamic', ['url', 'props', 'initialHeight'], {
  url: '',
  props: {},
  initialHeight: 320,
});

export class TagNode extends TextNode {
  static getType(): string {
    return 'tag';
  }
  static clone(node: TagNode): TagNode {
    return new TagNode(node.__text, node.__key);
  }
  constructor(text = '', key?: NodeKey) {
    super(text, key);
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): TagNode {
    const json = _json as unknown as SerializedTextNode;
    const node = new TagNode(json.text ?? '');
    return node.updateFromJSON(json);
  }
  exportJSON(): SerializedTextNode {
    return {
      ...super.exportJSON(),
      type: 'tag',
      version: 1,
    };
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
}

export class CommentNode extends TextNode {
  static getType(): string {
    return 'comment';
  }
  static clone(node: CommentNode): CommentNode {
    return new CommentNode(node.__text, node.__key);
  }
  constructor(text = '', key?: NodeKey) {
    super(text, key);
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): CommentNode {
    const json = _json as unknown as SerializedTextNode;
    const node = new CommentNode(json.text ?? '');
    return node.updateFromJSON(json);
  }
  exportJSON(): SerializedTextNode {
    return {
      ...super.exportJSON(),
      type: 'comment',
      version: 1,
    };
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
}

export const AgentDiffNode = headlessDecorator(
  'agent-diff',
  ['batchId', 'diffEntryId', 'opType', 'originalNode', 'proposedNode'],
  {
    batchId: '',
    diffEntryId: '',
    opType: 'insert',
    originalNode: null,
    proposedNode: null,
  },
);

export const PollNode = headlessDecorator(
  'poll',
  ['pollId', 'question', 'options', 'mode', 'closeAt', 'showResults'],
  {
    pollId: '',
    question: '',
    options: [],
    mode: 'single',
    closeAt: undefined,
    showResults: undefined,
  },
);

export const ChatNode = headlessDecorator('chat', ['variant', 'participants', 'messages'], {
  variant: 'user-agent',
  participants: [],
  messages: [],
});

// ── Nested content nodes ──

export class BannerNode extends DecoratorNode<null> {
  __bannerType = 'note';
  __contentState: unknown = null;

  static getType(): string {
    return 'banner';
  }
  constructor(key?: NodeKey) {
    super(key);
  }
  static clone(node: BannerNode): BannerNode {
    const n = new BannerNode((node as any).__key);
    n.__bannerType = node.__bannerType;
    n.__contentState = node.__contentState;
    return n;
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): BannerNode {
    const json = _json as unknown as SerializedLexicalNode & {
      bannerType?: string;
      content?: unknown;
    };
    const node = new BannerNode();
    node.__bannerType = json.bannerType ?? 'note';
    node.__contentState = json.content ?? null;
    return node.updateFromJSON(json);
  }
  exportJSON(): SerializedLexicalNode {
    return {
      ...super.exportJSON(),
      type: 'banner',
      version: 1,
      bannerType: this.__bannerType,
      content: this.__contentState,
    } as SerializedLexicalNode;
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
  decorate(): null {
    return null;
  }
  isInline(): boolean {
    return false;
  }
  getTextContent(): string {
    return extractText(this.__contentState);
  }
}

export class AlertQuoteNode extends DecoratorNode<null> {
  __alertType = 'note';
  __contentState: unknown = null;

  static getType(): string {
    return 'alert-quote';
  }
  constructor(key?: NodeKey) {
    super(key);
  }
  static clone(node: AlertQuoteNode): AlertQuoteNode {
    const n = new AlertQuoteNode((node as any).__key);
    n.__alertType = node.__alertType;
    n.__contentState = node.__contentState;
    return n;
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): AlertQuoteNode {
    const json = _json as unknown as SerializedLexicalNode & {
      alertType?: string;
      content?: unknown;
    };
    const node = new AlertQuoteNode();
    node.__alertType = json.alertType ?? 'note';
    node.__contentState = json.content ?? null;
    return node.updateFromJSON(json);
  }
  exportJSON(): SerializedLexicalNode {
    return {
      ...super.exportJSON(),
      type: 'alert-quote',
      version: 1,
      alertType: this.__alertType,
      content: this.__contentState,
    } as SerializedLexicalNode;
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
  decorate(): null {
    return null;
  }
  isInline(): boolean {
    return false;
  }
  getTextContent(): string {
    return extractText(this.__contentState);
  }
}

export class NestedDocNode extends DecoratorNode<null> {
  __contentState: unknown = null;

  static getType(): string {
    return 'nested-doc';
  }
  constructor(key?: NodeKey) {
    super(key);
  }
  static clone(node: NestedDocNode): NestedDocNode {
    const n = new NestedDocNode((node as any).__key);
    n.__contentState = node.__contentState;
    return n;
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): NestedDocNode {
    const json = _json as unknown as SerializedLexicalNode & { content?: unknown };
    const node = new NestedDocNode();
    node.__contentState = json.content ?? null;
    return node.updateFromJSON(json);
  }
  exportJSON(): SerializedLexicalNode {
    return {
      ...super.exportJSON(),
      type: 'nested-doc',
      version: 1,
      content: this.__contentState,
    } as SerializedLexicalNode;
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
  decorate(): null {
    return null;
  }
  isInline(): boolean {
    return false;
  }
  getTextContent(): string {
    return extractText(this.__contentState);
  }
}

export class GridContainerNode extends DecoratorNode<null> {
  __cols = 2;
  __gap = '16px';
  __cells: unknown[] = [];

  static getType(): string {
    return 'grid-container';
  }
  constructor(key?: NodeKey) {
    super(key);
  }
  static clone(node: GridContainerNode): GridContainerNode {
    const n = new GridContainerNode((node as any).__key);
    n.__cols = node.__cols;
    n.__gap = node.__gap;
    n.__cells = node.__cells;
    return n;
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): GridContainerNode {
    const json = _json as unknown as SerializedLexicalNode & {
      cols?: number;
      gap?: string | number;
      cells?: unknown[];
    };
    const node = new GridContainerNode();
    node.__cols = json.cols ?? 2;
    const rawGap = json.gap;
    node.__gap = typeof rawGap === 'number' ? `${rawGap}px` : (rawGap ?? '16px');
    node.__cells = json.cells ?? [];
    return node.updateFromJSON(json);
  }
  exportJSON(): SerializedLexicalNode {
    return {
      ...super.exportJSON(),
      type: 'grid-container',
      version: 1,
      cols: this.__cols,
      gap: this.__gap,
      cells: this.__cells,
    } as SerializedLexicalNode;
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
  decorate(): null {
    return null;
  }
  isInline(): boolean {
    return false;
  }
  getTextContent(): string {
    return this.__cells.map((cell) => extractText(cell)).join('\n');
  }
}

export class StepsNode extends DecoratorNode<null> {
  __steps: Array<{ id: string; title: string; content: unknown }> = [];

  static getType(): string {
    return 'steps';
  }
  constructor(key?: NodeKey) {
    super(key);
  }
  static clone(node: StepsNode): StepsNode {
    const n = new StepsNode((node as any).__key);
    n.__steps = node.__steps;
    return n;
  }
  static importJSON(_json: SerializedLexicalNode & Record<string, unknown>): StepsNode {
    const node = new StepsNode();
    node.__steps = Array.isArray(_json.steps) ? (_json.steps as StepsNode['__steps']) : [];
    return node.updateFromJSON(_json);
  }
  exportJSON(): SerializedLexicalNode {
    return {
      ...super.exportJSON(),
      type: 'steps',
      version: 1,
      steps: this.__steps,
    } as SerializedLexicalNode;
  }
  createDOM(): HTMLElement {
    return stubDOM();
  }
  updateDOM(): boolean {
    return false;
  }
  decorate(): null {
    return null;
  }
  isInline(): boolean {
    return false;
  }
  getTextContent(): string {
    return this.__steps
      .map((step) => [step.title, extractText(step.content)].filter(Boolean).join('\n'))
      .join('\n');
  }
}

// ── Aggregate ──

export const customHeadlessNodes: Klass<LexicalNode>[] = [
  SpoilerNode,
  RubyNode,
  DetailsNode,
  RichQuoteNode,
  ImageNode,
  VideoNode,
  FileNode,
  LinkCardNode,
  KaTeXInlineNode,
  KaTeXBlockNode,
  MermaidNode,
  MentionNode,
  CodeBlockNode,
  FootnoteNode,
  FootnoteSectionNode,
  EmbedNode,
  CodeSnippetNode,
  GalleryNode,
  ExcalidrawNode,
  ChartNode,
  DynamicNode,
  TagNode,
  CommentNode,
  BannerNode,
  AlertQuoteNode,
  NestedDocNode,
  GridContainerNode,
  StepsNode,
  PollNode,
  ChatNode,
  AgentDiffNode,
];

export const allHeadlessNodes: Klass<LexicalNode>[] = [...builtinNodes, ...customHeadlessNodes];

// ── Transformers (Lexical → Markdown) ──

export { $toMarkdown, allHeadlessTransformers } from './transformers';

// ── Unknown-node fallback for forward-compat parsing ──

export { type SanitizeOptions, sanitizeSerializedJSON, sanitizeSerializedState } from './sanitize';
