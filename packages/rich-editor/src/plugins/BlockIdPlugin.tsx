import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $addUpdateTag,
  $getNodeByKey,
  $getRoot,
  $getState,
  $setState,
  type EditorState,
  type LexicalNode,
  type NodeKey,
} from 'lexical';
import { nanoid } from 'nanoid';
import { useEffect } from 'react';

import { blockIdState } from './block-id-state';

const NORMALIZATION_TAG = 'block-id-normalization';

function buildPreviousIdIndex(editorState: EditorState): Map<string, Set<string>> {
  return editorState.read(() => {
    const map = new Map<string, Set<string>>();
    for (const child of $getRoot().getChildren()) {
      const id = $getState(child, blockIdState);
      if (!id) continue;
      const set = map.get(id) ?? new Set<string>();
      set.add(child.getKey());
      map.set(id, set);
    }
    return map;
  });
}

function collectRootChildren(editorState: EditorState): string[] {
  return editorState.read(() =>
    $getRoot()
      .getChildren()
      .map((child) => $getState(child, blockIdState)),
  );
}

function hasDuplicateOrMissingId(children: string[]) {
  const seen = new Set<string>();
  for (const id of children) {
    if (!id || seen.has(id)) {
      return true;
    }
    seen.add(id);
  }
  return false;
}

function generateBlockId(used: Set<string>) {
  while (true) {
    const id = nanoid(8);
    if (!used.has(id)) {
      return id;
    }
  }
}

function pickKeeperKey(nodes: LexicalNode[], previousKeys?: Set<string>): string | null {
  if (!nodes.length) return null;
  if (previousKeys?.size) {
    for (const node of nodes) {
      if (previousKeys.has(node.getKey())) {
        return node.getKey();
      }
    }
  }
  return nodes[0]?.getKey() ?? null;
}

function normalizeRootBlockIds(
  editor: ReturnType<typeof useLexicalComposerContext>[0],
  previousIdIndex: Map<string, Set<string>>,
) {
  editor.update(
    () => {
      $addUpdateTag('history-merge');
      const children = $getRoot().getChildren();
      const groupedById = new Map<string, LexicalNode[]>();

      for (const child of children) {
        const id = $getState(child, blockIdState);
        if (!id) continue;
        const bucket = groupedById.get(id) ?? [];
        bucket.push(child);
        groupedById.set(id, bucket);
      }

      const keeperById = new Map<string, string>();
      for (const [id, nodes] of groupedById) {
        if (nodes.length <= 1) continue;
        const keeperKey = pickKeeperKey(nodes, previousIdIndex.get(id));
        if (keeperKey) {
          keeperById.set(id, keeperKey);
        }
      }

      const used = new Set<string>();
      for (const child of children) {
        let id = $getState(child, blockIdState);
        const keeperKey = id ? keeperById.get(id) : null;
        const shouldRegenerate =
          !id || used.has(id) || (keeperKey !== undefined && child.getKey() !== keeperKey);

        if (shouldRegenerate) {
          id = generateBlockId(used);
          $setState(child, blockIdState, id);
        }

        used.add(id);
      }
    },
    { tag: NORMALIZATION_TAG },
  );
}

function $touchesRootChildren(
  dirtyElements: Map<NodeKey, boolean>,
  dirtyLeaves: Set<NodeKey>,
): boolean {
  for (const [key, intentional] of dirtyElements) {
    if (intentional && $getNodeByKey(key)?.getParent()?.getKey() === 'root') return true;
  }
  for (const key of dirtyLeaves) {
    if ($getNodeByKey(key)?.getParent()?.getKey() === 'root') return true;
  }
  return false;
}

function syncBlockIdAttributes(editor: ReturnType<typeof useLexicalComposerContext>[0]) {
  editor.getEditorState().read(() => {
    for (const child of $getRoot().getChildren()) {
      const id = $getState(child, blockIdState);
      if (!id) continue;
      const dom = editor.getElementByKey(child.getKey());
      if (dom && dom.getAttribute('data-block-id') !== id) {
        dom.setAttribute('data-block-id', id);
      }
    }
  });
}

export function BlockIdPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    // Normalize once on mount so legacy documents get stable block IDs immediately.
    const initialChildren = collectRootChildren(editor.getEditorState());
    if (hasDuplicateOrMissingId(initialChildren)) {
      normalizeRootBlockIds(editor, new Map());
    }
    syncBlockIdAttributes(editor);

    return editor.registerUpdateListener(
      ({ dirtyElements, dirtyLeaves, editorState, prevEditorState }) => {
        const touched =
          editorState.read($getRoot) !== prevEditorState.read($getRoot) ||
          editorState.read(() => $touchesRootChildren(dirtyElements, dirtyLeaves));
        if (!touched) return;

        if (hasDuplicateOrMissingId(collectRootChildren(editorState))) {
          normalizeRootBlockIds(editor, buildPreviousIdIndex(prevEditorState));
          return;
        }
        syncBlockIdAttributes(editor);
      },
    );
  }, [editor]);

  return null;
}
