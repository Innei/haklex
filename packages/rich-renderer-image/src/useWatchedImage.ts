import { $isImageNode } from '@haklex/rich-editor/nodes';
import { computeImageMeta } from '@haklex/rich-editor/renderers';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useAtomValue, useStore } from 'jotai';
import { $getNearestNodeFromDOMNode, HISTORY_MERGE_TAG } from 'lexical';
import { useEffect } from 'react';

import { loadStateAtom, reloadKeyAtom, srcAtom, wrapperRefAtom } from './atoms';
import { fileNameOf, withReload } from './image-file';
import { useImageHost } from './ImageHostContext';

/**
 * When the host says the file behind this image changed, shows the new file and re-reads its size
 * and thumbhash, so a rewritten image does not sit in the old frame.
 */
export function useWatchedImage() {
  const [editor] = useLexicalComposerContext();
  const store = useStore();
  const src = useAtomValue(srcAtom);
  const { watchFile } = useImageHost();

  useEffect(() => {
    if (!watchFile || !src) return;
    let current: AbortController | null = null;
    const off = watchFile(src, () => {
      const key = Date.now();
      store.set(reloadKeyAtom, key);
      store.set(loadStateAtom, 'loading');
      current?.abort();
      const controller = new AbortController();
      current = controller;
      void fetch(withReload(src, key), { signal: controller.signal })
        .then((response) => (response.ok ? response.blob() : Promise.reject(response.status)))
        .then((blob) => computeImageMeta(new File([blob], fileNameOf(src), { type: blob.type })))
        .then((meta) => {
          const wrapper = store.get(wrapperRefAtom).current;
          if (controller.signal.aborted || !wrapper) return;
          editor.update(
            () => {
              const node = $getNearestNodeFromDOMNode(wrapper);
              if (!$isImageNode(node) || node.getSrc() !== src) return;
              if (
                node.getWidth() === meta.width &&
                node.getHeight() === meta.height &&
                node.getThumbhash() === meta.thumbhash
              )
                return;
              node.setDimensions(meta.width, meta.height);
              node.setThumbhash(meta.thumbhash);
            },
            // Not a person's edit: it rides along with whatever came before instead of being its own undo step.
            { tag: [HISTORY_MERGE_TAG, 'skip-scroll-into-view'] },
          );
        })
        .catch(() => undefined);
    });
    return () => {
      off();
      current?.abort();
    };
  }, [editor, src, store, watchFile]);
}
