import type { LexicalEditor, LexicalNode } from 'lexical';
import {
  $createRangeSelection,
  $exportNodeJSON,
  $getNodeByKey,
  $parseSerializedNode,
  $setSelection,
} from 'lexical';

export function $insertAtDOMRange(node: LexicalNode, range: Range) {
  const selection = $createRangeSelection();
  selection.applyDOMRange(range);
  $setSelection(selection);
  selection.insertNodes([node]);
}

export function moveInlineNodeBetweenEditors(
  source: LexicalEditor,
  key: string,
  target: LexicalEditor,
  range: Range,
): boolean {
  const json = source.read(() => {
    const node = $getNodeByKey(key);
    return node ? $exportNodeJSON(node) : null;
  });
  if (!json) return false;
  target.update(() => $insertAtDOMRange($parseSerializedNode(json), range), { discrete: true });
  source.update(() => $getNodeByKey(key)?.remove(), { discrete: true, tag: 'history-merge' });
  return true;
}
