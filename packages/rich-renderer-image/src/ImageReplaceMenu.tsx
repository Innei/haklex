import {
  ActionButton,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@haklex/rich-editor-ui';
import { useAtom } from 'jotai';
import { ChevronDown, ImageUp, Upload } from 'lucide-react';

import { openPanelAtom } from './atoms';
import * as controls from './controls.css';
import { useImageHost } from './ImageHostContext';
import { stopMouseDown } from './stop-mouse-down';
import { useReplaceImageDialog } from './useReplaceImageDialog';

export function ImageReplaceMenu() {
  const { labels, fileSourcesDisabled } = useImageHost();
  const [panel, setPanel] = useAtom(openPanelAtom);
  const openReplaceDialog = useReplaceImageDialog();

  return (
    <DropdownMenu
      open={panel === 'replace'}
      onOpenChange={(open) => setPanel(open ? 'replace' : null)}
    >
      <DropdownMenuTrigger
        render={
          <ActionButton
            aria-label={labels.replace}
            className={controls.triggerButton}
            size="md"
            onMouseDown={stopMouseDown}
          />
        }
      >
        <ImageUp className={controls.triggerIcon} />
        <span>{labels.replace}</span>
        <ChevronDown className={controls.chevron} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem disabled={!!fileSourcesDisabled} onClick={() => void openReplaceDialog()}>
          <Upload />
          {labels.upload}
        </DropdownMenuItem>
        <div className={controls.menuHint}>{fileSourcesDisabled ?? labels.replaceHint}</div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
