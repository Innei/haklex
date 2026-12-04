import type { RichNode } from '../model/richtext';
import { richTextPlainText } from '../model/richtext';

/** Unique, content-derived React keys: repeated values get an occurrence suffix. */
export function uniqueKeys(values: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return values.map((value) => {
    const n = seen.get(value) ?? 0;
    seen.set(value, n + 1);
    return n ? `${value}\u0000${n}` : value;
  });
}

/** React keys for sibling rich-text nodes, derived from their type and text. */
export function richNodeKeys(nodes: readonly RichNode[]): string[] {
  return uniqueKeys(nodes.map((node) => `${node.type}:${richTextPlainText(node)}`));
}
