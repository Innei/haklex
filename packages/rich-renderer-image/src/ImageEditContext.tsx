import { $isImageNode } from '@haklex/rich-editor/nodes';
import type { ImageRendererProps } from '@haklex/rich-editor/renderers';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { createStore, Provider } from 'jotai';
import { $getNearestNodeFromDOMNode, HISTORY_MERGE_TAG, SKIP_SCROLL_INTO_VIEW_TAG } from 'lexical';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

import {
  accentAtom,
  activateAtom,
  altTextAtom,
  captionAtom,
  decorativeAtom,
  displayWidthAtom,
  fileInputRefAtom,
  fixedHeightAtom,
  fixedWidthAtom,
  heightAtom,
  layoutAtom,
  loadStateAtom,
  replaceOpenAtom,
  srcAtom,
  thumbhashAtom,
  widthAtom,
  wrapperRefAtom,
} from './atoms';

export function ImageEditProvider({
  props,
  onActivate,
  children,
}: {
  props: ImageRendererProps;
  onActivate?: (target: HTMLElement) => void;
  children: ReactNode;
}) {
  const [editor] = useLexicalComposerContext();

  const [store] = useState(() => {
    const s = createStore();
    s.set(srcAtom, props.src);
    s.set(altTextAtom, props.altText);
    s.set(widthAtom, props.width);
    s.set(heightAtom, props.height);
    s.set(captionAtom, props.caption);
    s.set(thumbhashAtom, props.thumbhash);
    s.set(accentAtom, props.accent);
    s.set(decorativeAtom, props.decorative === true);
    s.set(displayWidthAtom, props.displayWidth);
    s.set(fixedWidthAtom, props.fixedWidth);
    s.set(fixedHeightAtom, props.fixedHeight);
    s.set(layoutAtom, props.layout);
    s.set(activateAtom, { handler: onActivate });
    // Each store owns its DOM ref holders; the atoms' defaults would be shared
    // across every image.
    s.set(wrapperRefAtom, { current: null });
    s.set(fileInputRefAtom, { current: null });
    s.set(loadStateAtom, props.src ? 'loading' : 'error');
    s.set(replaceOpenAtom, !props.src && !!props.autoOpenOnMount);
    return s;
  });

  useEffect(() => {
    store.set(srcAtom, props.src);
    store.set(altTextAtom, props.altText);
    store.set(widthAtom, props.width);
    store.set(heightAtom, props.height);
    store.set(captionAtom, props.caption);
    store.set(thumbhashAtom, props.thumbhash);
    store.set(accentAtom, props.accent);
    store.set(decorativeAtom, props.decorative === true);
    store.set(displayWidthAtom, props.displayWidth);
    store.set(fixedWidthAtom, props.fixedWidth);
    store.set(fixedHeightAtom, props.fixedHeight);
    store.set(layoutAtom, props.layout);
  }, [
    store,
    props.src,
    props.altText,
    props.width,
    props.height,
    props.caption,
    props.thumbhash,
    props.accent,
    props.decorative,
    props.displayWidth,
    props.fixedWidth,
    props.fixedHeight,
    props.layout,
  ]);

  useEffect(() => {
    store.set(activateAtom, { handler: onActivate });
  }, [store, onActivate]);

  useEffect(() => {
    store.set(loadStateAtom, props.src ? 'loading' : 'error');
  }, [store, props.src]);

  useEffect(() => {
    if (!props.autoOpenOnMount) return;
    const wrapper = store.get(wrapperRefAtom).current;
    if (!wrapper) return;
    editor.update(
      () => {
        const node = $getNearestNodeFromDOMNode(wrapper);
        if ($isImageNode(node)) node.setShouldAutoOpenOnMount(false);
      },
      { tag: [HISTORY_MERGE_TAG, SKIP_SCROLL_INTO_VIEW_TAG] },
    );
  }, [editor, props.autoOpenOnMount, store]);

  return <Provider store={store}>{children}</Provider>;
}
