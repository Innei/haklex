/**
 * Tolerate unknown node types in serialized Lexical state.
 *
 * Lexical's parseEditorState throws when it encounters a node type that
 * isn't registered. That's the right behavior in the editor (the doc would
 * silently break), but it's the wrong behavior on a long-lived server that
 * may lag behind the editor's node-set: a new node type added in the editor
 * package shouldn't bring the server's text-extraction path down until a
 * matching server-side bump ships.
 *
 * `sanitizeSerializedState` walks a serialized state JSON and:
 *   - drops decorator/leaf nodes whose type is unknown
 *   - unwraps element nodes whose type is unknown (children promoted)
 *
 * The result is always parseable by an editor configured with the same
 * `nodes` list, at the cost of losing the unknown nodes' rendering. For the
 * common server use case (lexical → markdown for search/feed), that's the
 * right tradeoff.
 */

import { type Klass, type LexicalNode, TextNode } from 'lexical';

interface AnyNode {
  [key: string]: unknown;
  children?: unknown[];
  type?: string;
}

export interface SanitizeOptions {
  /**
   * Lexical node classes to consider known. Defaults to all node classes
   * registered in this package via `allHeadlessNodes`. Pass an explicit set
   * if you've assembled a smaller registry.
   */
  nodes?: Klass<LexicalNode>[];
  /** Called once per encountered unknown type for observability. */
  onUnknown?: (type: string) => void;
}

// Lexical registers these node types implicitly inside `createEditor` — they
// won't appear in any user-supplied `nodes` array but they appear in every
// real document, so they must always be considered known. Dropping them
// turns the sanitizer into a wood-chipper for normal content.
const INTRINSIC_TYPES = ['root', 'paragraph', 'text', 'linebreak', 'tab'];

const DEFAULT_INLINE_TYPES = [
  'text',
  'linebreak',
  'tab',
  'code-highlight',
  'link',
  'autolink',
  'spoiler',
  'ruby',
  'mention',
  'footnote',
  'katex-inline',
  'tag',
  'comment',
];

function collectKnownTypes(nodes: Klass<LexicalNode>[]): {
  inlineTypes: Set<string>;
  known: Set<string>;
} {
  const known = new Set<string>(INTRINSIC_TYPES);
  const inlineTypes = new Set<string>(DEFAULT_INLINE_TYPES);
  for (const klass of nodes) {
    const fn = (klass as unknown as { getType?: () => string }).getType;
    if (typeof fn !== 'function') continue;
    const type = fn.call(klass);
    known.add(type);
    if (Object.prototype.isPrototypeOf.call(TextNode, klass)) {
      inlineTypes.add(type);
      continue;
    }
    const proto = (klass as unknown as { prototype?: { isInline?: () => boolean } }).prototype;
    if (typeof proto?.isInline === 'function') {
      try {
        if (proto.isInline()) inlineTypes.add(type);
        else inlineTypes.delete(type);
      } catch {
        // Keep default classification if isInline inspects instance state
      }
    }
  }
  return { known, inlineTypes };
}

function isSerializedState(value: unknown): value is { root: AnyNode } {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Boolean((value as Record<string, unknown>).root) &&
    typeof (value as Record<string, unknown>).root === 'object' &&
    Array.isArray(((value as Record<string, unknown>).root as AnyNode).children)
  );
}

function wrapOrphanedInlineNodes(children: AnyNode[], inlineTypes: Set<string>): AnyNode[] {
  const result: AnyNode[] = [];
  let inlineBuf: AnyNode[] = [];
  const flushInline = () => {
    if (inlineBuf.length === 0) return;
    result.push({
      type: 'paragraph',
      children: inlineBuf,
      direction: null,
      format: '',
      indent: 0,
      textFormat: 0,
      textStyle: '',
      version: 1,
    });
    inlineBuf = [];
  };
  for (const child of children) {
    const type = typeof child.type === 'string' ? child.type : '';
    if (inlineTypes.has(type)) {
      inlineBuf.push(child);
    } else {
      flushInline();
      result.push(child);
    }
  }
  flushInline();
  return result;
}

function sanitizeRootState<T extends { root?: AnyNode }>(
  state: T,
  known: Set<string>,
  inlineTypes: Set<string>,
  reported: Set<string>,
  onUnknown: ((type: string) => void) | undefined,
): T {
  const root = state.root;
  if (!root || !Array.isArray(root.children)) return state;

  const newChildren: AnyNode[] = [];
  for (const child of root.children as AnyNode[]) {
    newChildren.push(...sanitizeNode(child, known, inlineTypes, reported, onUnknown));
  }
  const wrapped = wrapOrphanedInlineNodes(newChildren, inlineTypes);
  // Lexical's `setEditorState` throws if a non-empty state sanitizes down to an
  // empty root, so preserve parse+mount safety with a single empty paragraph.
  const finalChildren =
    wrapped.length === 0 && root.children.length > 0
      ? [
          {
            type: 'paragraph',
            children: [],
            direction: null,
            format: '',
            indent: 0,
            textFormat: 0,
            textStyle: '',
            version: 1,
          },
        ]
      : wrapped;
  return {
    ...state,
    root: { ...root, children: finalChildren },
  };
}

function sanitizeNode(
  node: AnyNode,
  known: Set<string>,
  inlineTypes: Set<string>,
  reported: Set<string>,
  onUnknown: ((type: string) => void) | undefined,
): AnyNode[] {
  if (!node || typeof node !== 'object') return [];

  const sanitizedChildren: AnyNode[] = [];
  if (Array.isArray(node.children)) {
    for (const child of node.children as AnyNode[]) {
      sanitizedChildren.push(...sanitizeNode(child, known, inlineTypes, reported, onUnknown));
    }
  }

  const type = typeof node.type === 'string' ? node.type : undefined;

  if (!type || !known.has(type)) {
    if (type && onUnknown && !reported.has(type)) {
      reported.add(type);
      onUnknown(type);
    }
    // element-shaped → unwrap; leaf/decorator → drop
    return sanitizedChildren;
  }

  let out: AnyNode = Array.isArray(node.children) ? { ...node, children: sanitizedChildren } : node;

  if (
    (type === 'banner' || type === 'alert-quote' || type === 'nested-doc') &&
    isSerializedState(out.content)
  ) {
    out = {
      ...out,
      content: sanitizeRootState(out.content, known, inlineTypes, reported, onUnknown),
    };
  } else if (type === 'grid-container' && Array.isArray(out.cells)) {
    out = {
      ...out,
      cells: out.cells.map((cell) =>
        isSerializedState(cell)
          ? sanitizeRootState(cell, known, inlineTypes, reported, onUnknown)
          : cell,
      ),
    };
  } else if (type === 'steps' && Array.isArray(out.steps)) {
    out = {
      ...out,
      steps: out.steps.map((step) => {
        if (step && typeof step === 'object' && isSerializedState((step as AnyNode).content)) {
          return {
            ...(step as AnyNode),
            content: sanitizeRootState(
              (step as AnyNode).content as { root: AnyNode },
              known,
              inlineTypes,
              reported,
              onUnknown,
            ),
          };
        }
        return step;
      }),
    };
  }

  return [out];
}

/**
 * Returns a sanitized copy of `state` where any node whose `type` isn't in
 * the configured node-set has been unwrapped (element) or dropped (leaf).
 * Mutates nothing; safe to call on user-supplied JSON.
 */
export function sanitizeSerializedState<T extends { root?: AnyNode }>(
  state: T,
  options: SanitizeOptions & { nodes: Klass<LexicalNode>[] },
): T {
  const { known, inlineTypes } = collectKnownTypes(options.nodes);
  const reported = new Set<string>();
  return sanitizeRootState(state, known, inlineTypes, reported, options.onUnknown);
}

/**
 * String-in / string-out convenience for callers that work with raw JSON
 * (e.g. `editor.parseEditorState(json)` paths).
 *
 * If the input isn't valid JSON, it's returned unchanged — the caller's
 * existing parser will surface the JSON error.
 */
export function sanitizeSerializedJSON(
  json: string,
  options: SanitizeOptions & { nodes: Klass<LexicalNode>[] },
): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return json;
  }
  if (!parsed || typeof parsed !== 'object') return json;
  const sanitized = sanitizeSerializedState(parsed as { root?: AnyNode }, options);
  return JSON.stringify(sanitized);
}
