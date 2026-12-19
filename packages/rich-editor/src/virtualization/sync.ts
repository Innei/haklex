import {
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  $parseSerializedNode,
  type ElementNode,
  type LexicalNode,
  type TextNode,
} from 'lexical';

import type { SerializedBlock } from './document';

// Nodes whose updateFromJSON (plus the adapters below) rebinds them completely. Custom nodes need
// an explicit adapter; unknown types are replaced, which remounts them and, for a collaboration
// binding keyed by node, recreates them for every peer.
const reusable = new Set([
  'paragraph',
  'text',
  'linebreak',
  'tab',
  'link',
  'autolink',
  'heading',
  'quote',
  'list',
  'listitem',
  'table',
  'tablerow',
  'tablecell',
  'details',
  'dynamic',
  'code-block',
  'mermaid',
]);

// Remote text changed around a caret in this node: keep it beside the same characters.
function $shiftSelection(node: TextNode, before: string, after: string) {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return;
  const key = node.getKey();
  let prefix = 0;
  const shortest = Math.min(before.length, after.length);
  while (prefix < shortest && before[prefix] === after[prefix]) prefix++;
  let suffix = 0;
  while (
    suffix < shortest - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  )
    suffix++;
  const oldEnd = before.length - suffix;
  const newEnd = after.length - suffix;
  for (const point of [selection.anchor, selection.focus]) {
    if (point.key !== key || point.type !== 'text' || point.offset <= prefix) continue;
    point.set(key, point.offset >= oldEnd ? point.offset + newEnd - oldEnd : newEnd, 'text');
  }
}

/**
 * Brings `node` to `next` in place when its type allows, keeping its key (and its descendants'
 * where they match); otherwise replaces it. Returns the node now standing in its place.
 */
export function $syncNode(node: LexicalNode, next: SerializedBlock): LexicalNode {
  if (node.getType() !== next.type || !reusable.has(next.type)) {
    const replacement = $parseSerializedNode(next);
    node.replace(replacement);
    return replacement;
  }
  const before = $isTextNode(node) ? node.getTextContent() : '';
  node.updateFromJSON(next as never);
  if ($isTextNode(node) && before !== next.text) $shiftSelection(node, before, next.text);
  if (next.type === 'details') {
    const details = node as LexicalNode & {
      setOpen: (open: boolean) => void;
      setSummary: (summary: string) => void;
    };
    details.setOpen(Boolean(next.open));
    details.setSummary(next.summary);
  } else if (next.type === 'dynamic') {
    const dynamic = node as LexicalNode & {
      setUrl: (url: string) => void;
      setProps: (props: Record<string, unknown>) => void;
      setInitialHeight: (height: number) => void;
    };
    dynamic.setUrl(next.url);
    dynamic.setProps(next.props);
    dynamic.setInitialHeight(next.initialHeight);
  } else if (next.type === 'code-block') {
    // Updating in place keeps the decorator (and its code editor's caret) mounted.
    const code = node as LexicalNode & {
      setCode: (code: string) => void;
      setLanguage: (language: string) => void;
    };
    code.setCode(next.code);
    code.setLanguage(next.language);
  } else if (next.type === 'mermaid') {
    (node as LexicalNode & { setDiagram: (diagram: string) => void }).setDiagram(next.diagram);
  }
  if ($isElementNode(node)) $syncChildren(node, next.children ?? []);
  return node;
}

export function $syncChildren(parent: ElementNode, data: SerializedBlock[]) {
  const previous = parent.getChildren();
  data.forEach((next, index) => {
    const node = previous[index];
    if (node) $syncNode(node, next);
    else parent.append($parseSerializedNode(next));
  });
  for (const node of previous.slice(data.length)) node.remove();
}
