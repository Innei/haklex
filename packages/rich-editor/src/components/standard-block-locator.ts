import { $getRoot, $getState, type EditorState, type LexicalEditor, type NodeKey } from 'lexical';

import type { BlockLocator } from '../context/BlockLocator';
import { blockIdState } from '../plugins/block-id-state';

/** Block addressing over a document editor that renders every block itself. */
export function createStandardBlockLocator(editor: LexicalEditor): BlockLocator {
  let indexed: EditorState | null = null;
  let keys = new Map<string, NodeKey>();
  const listeners = new Set<() => void>();
  let stop = () => {};
  const element = (blockId: string) => {
    const state = editor.getEditorState();
    if (state !== indexed) {
      indexed = state;
      // Same id rule as the virtualized document rows: a block without an id is addressed by key.
      keys = state.read(
        () =>
          new Map(
            $getRoot()
              .getChildren()
              .map((node) => [$getState(node, blockIdState) || node.getKey(), node.getKey()]),
          ),
      );
    }
    const key = keys.get(blockId);
    return key === undefined ? null : editor.getElementByKey(key);
  };
  return {
    virtual: false,
    element,
    editorOf: (blockId) => (element(blockId) ? editor : null),
    offset(blockId) {
      const target = element(blockId);
      const root = editor.getRootElement();
      if (!target || !root) return null;
      return target.getBoundingClientRect().top - root.getBoundingClientRect().top;
    },
    reveal(blockId, options) {
      const target = element(blockId);
      target?.scrollIntoView({ block: options?.block ?? 'start', behavior: options?.behavior });
      return Promise.resolve(target);
    },
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        const changed = () => listeners.forEach((notify) => notify());
        const observer = new ResizeObserver(changed);
        const removeRoot = editor.registerRootListener((root, previous) => {
          if (previous) observer.unobserve(previous);
          if (root) observer.observe(root);
        });
        const removeUpdate = editor.registerUpdateListener(({ dirtyElements, dirtyLeaves }) => {
          if (dirtyElements.size || dirtyLeaves.size) changed();
        });
        stop = () => {
          observer.disconnect();
          removeRoot();
          removeUpdate();
        };
      }
      return () => {
        if (listeners.delete(listener) && !listeners.size) stop();
      };
    },
  };
}
