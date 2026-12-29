import { ActionButton } from '@haklex/rich-editor-ui';
import { useAtomValue, useSetAtom } from 'jotai';
import { ImageOff, ImageUp, RotateCw } from 'lucide-react';

import { openPanelAtom, srcAtom } from './atoms';
import * as controls from './controls.css';
import { fileNameOf } from './image-file';
import { useImageHost } from './ImageHostContext';
import { stopMouseDown } from './stop-mouse-down';
import { useImageActions } from './useImageActions';

/** A path the document names is shown as written; a web address by its file name. */
const shownName = (src: string) =>
  /^(?:[a-z]+:|\/\/)/i.test(src) ? fileNameOf(src) : src.split(/[?#]/)[0]!;

/** The image did not load: say which file, and offer the two ways out. */
export function ImageBrokenState() {
  const src = useAtomValue(srcAtom);
  const setPanel = useSetAtom(openPanelAtom);
  const { labels, onAction } = useImageHost();
  const { handleReload } = useImageActions();

  return (
    <div className={controls.broken} data-image-broken="" onMouseDown={stopMouseDown}>
      <ImageOff className={controls.brokenIcon} />
      <span className={controls.brokenText}>{labels.missing(shownName(src))}</span>
      <span className={controls.overlayActions}>
        <ActionButton
          data-action="replace"
          size="md"
          variant="solid"
          onClick={() => setPanel('replace')}
        >
          <ImageUp />
          {labels.replace}
        </ActionButton>
        <ActionButton
          data-action="reload"
          size="md"
          variant="outline"
          onClick={() => {
            handleReload();
            onAction?.('reload', 'toolbar');
          }}
        >
          <RotateCw />
          {labels.reload}
        </ActionButton>
      </span>
    </div>
  );
}
