import { useAtomValue } from 'jotai';
import { Maximize2 } from 'lucide-react';

import { activateAtom, toolbarVisibleAtom, wrapperRefAtom } from './atoms';
import { ImageActionsMenu } from './ImageActionsMenu';
import { ImageAltControl } from './ImageAltControl';
import { useImageHost } from './ImageHostContext';
import { ImagePositionControl } from './ImagePositionControl';
import { ImageReplaceMenu } from './ImageReplaceMenu';
import * as styles from './styles.css';
import { ToolbarButton } from './ToolbarButton';
import { useImageSelected } from './useImageSelection';

function ToolbarSeparator() {
  return <span aria-hidden className={styles.toolbarSeparator} />;
}

export function ImageEditToolbar() {
  const { labels } = useImageHost();
  const toolbarVisible = useAtomValue(toolbarVisibleAtom);
  const selected = useImageSelected();
  const { handler: activate } = useAtomValue(activateAtom);
  const wrapperRef = useAtomValue(wrapperRefAtom);

  const visible = toolbarVisible || selected;

  return (
    <div
      aria-label={labels.toolbar}
      className={`${styles.editToolbar} ${styles.semanticClassNames.editToolbar} ${visible ? `${styles.editToolbarVisible} ${styles.semanticClassNames.editToolbarVisible}` : ''}`}
      role="toolbar"
    >
      <ImageReplaceMenu />
      <ToolbarSeparator />
      <ImagePositionControl />
      <ToolbarSeparator />
      <ImageAltControl />
      {activate && (
        <ToolbarButton
          label={labels.viewFull}
          onClick={() => {
            const img = wrapperRef.current?.querySelector('img');
            if (img) activate(img);
          }}
        >
          <Maximize2 />
        </ToolbarButton>
      )}
      <ImageActionsMenu />
    </div>
  );
}
