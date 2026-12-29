import {
  ActionButton,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  toast,
} from '@haklex/rich-editor-ui';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import { UNDO_COMMAND } from 'lexical';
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

import { openPanelAtom, reloadKeyAtom, srcAtom, wrapperRefAtom } from './atoms';
import * as controls from './controls.css';
import { copyImage, fileNameOf } from './image-file';
import { useImageHost } from './ImageHostContext';
import { stopMouseDown } from './stop-mouse-down';
import { useImageActions } from './useImageActions';

export function ImageActionsMenu() {
  const [editor] = useLexicalComposerContext();
  const { labels, onComment, onAction } = useImageHost();
  const [panel, setPanel] = useAtom(openPanelAtom);
  const src = useAtomValue(srcAtom);
  const wrapperRef = useAtomValue(wrapperRefAtom);
  const setReloadKey = useSetAtom(reloadKeyAtom);
  const { handleDuplicate, handleOpen, handleDownload, handleDelete } = useImageActions();
  const name = fileNameOf(src);

  const deleteImage = () => {
    handleDelete();
    onAction?.('delete', 'menu');
    toast({
      title: labels.deleted,
      action: {
        label: labels.undo,
        onClick: () => editor.dispatchCommand(UNDO_COMMAND, undefined),
      },
    });
  };

  const copy = () => {
    onAction?.('copy', 'menu');
    copyImage(src).then(
      () => toast({ title: labels.copied, tone: 'success' }),
      () => toast({ title: labels.copyFailed, tone: 'error' }),
    );
  };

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
        <DropdownMenuItem onClick={copy}>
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
        <DropdownMenuItem
          onClick={() => {
            setReloadKey(Date.now());
            onAction?.('reload', 'menu');
          }}
        >
          <RotateCw />
          {labels.reload}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem shortcut="Backspace" variant="destructive" onClick={deleteImage}>
          <Trash2 />
          {labels.delete}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
