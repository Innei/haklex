import type { LexicalEditor } from 'lexical';

/**
 * Set on the block the handle sits beside, so what the block draws in the same gutter
 * (a heading's level badge) can step aside instead of showing under the grip.
 */
export const HANDLE_MARK = 'data-block-handle';

/** Marks the block for as long as the handle stays on it; the returned function unmarks it. */
export function markHandledBlock(editor: LexicalEditor, nodeKey: string): () => void {
  const element = editor.getElementByKey(nodeKey);
  if (!element) return () => {};
  element.setAttribute(HANDLE_MARK, '');
  return () => element.removeAttribute(HANDLE_MARK);
}
