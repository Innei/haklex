import {
  ActionButton,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@haklex/rich-editor-ui';
import { useAtom, useAtomValue } from 'jotai';
import {
  Copy,
  CopyPlus,
  Download,
  Ellipsis,
  ExternalLink,
  MessageSquare,
  RotateCw,
  Trash2,
} from 'lucide-react';

import { openPanelAtom, srcAtom, wrapperRefAtom } from './atoms';
import * as controls from './controls.css';
import { fileNameOf } from './image-file';
import { useImageHost } from './ImageHostContext';
import { stopMouseDown } from './stop-mouse-down';
import { useImageActions } from './useImageActions';
import { useImageCommands } from './useImageCommands';

export function ImageActionsMenu() {
  const { labels, onComment, onAction, watchFile } = useImageHost();
  const [panel, setPanel] = useAtom(openPanelAtom);
  const src = useAtomValue(srcAtom);
  const wrapperRef = useAtomValue(wrapperRefAtom);
  const { handleDuplicate, handleOpen, handleDownload, handleReload } = useImageActions();
  const { copy, deleteImage } = useImageCommands();
  const name = fileNameOf(src);

  return (
    <DropdownMenu open={panel === 'more'} onOpenChange={(open) => setPanel(open ? 'more' : null)}>
      <DropdownMenuTrigger
        render={
          <ActionButton icon aria-label={labels.more} size="md" onMouseDown={stopMouseDown} />
        }
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onComment && (
          <DropdownMenuItem
            onClick={() => {
              const wrapper = wrapperRef.current;
              if (!wrapper) return;
              onAction?.('comment', 'menu');
              onComment(wrapper);
            }}
          >
            <MessageSquare />
            {labels.comment}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => copy('menu')}>
          <Copy />
          {labels.copy}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            handleDuplicate();
            onAction?.('duplicate', 'menu');
          }}
        >
          <CopyPlus />
          {labels.duplicate}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            handleDownload();
            onAction?.('download', 'menu');
          }}
        >
          <Download />
          {labels.download}
          <span className={controls.menuMeta}>{name}</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleOpen}>
          <ExternalLink />
          {labels.openOriginal}
        </DropdownMenuItem>
        {/* A host that watches the files refreshes the image itself when its file changes. */}
        {!watchFile && (
          <DropdownMenuItem
            onClick={() => {
              handleReload();
              onAction?.('reload', 'menu');
            }}
          >
            <RotateCw />
            {labels.reload}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          shortcut="Backspace"
          variant="destructive"
          onClick={() => deleteImage('menu')}
        >
          <Trash2 />
          {labels.delete}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
