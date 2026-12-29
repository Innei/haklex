import { toast } from '@haklex/rich-editor-ui';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useStore } from 'jotai';
import { UNDO_COMMAND } from 'lexical';
import { useCallback } from 'react';

import { srcAtom } from './atoms';
import { copyImage } from './image-file';
import type { ImageActionSource } from './ImageHostContext';
import { useImageHost } from './ImageHostContext';
import { useImageActions } from './useImageActions';

/** Delete and copy as the menu and the keyboard both run them: same toast, same Undo. */
export function useImageCommands() {
  const [editor] = useLexicalComposerContext();
  const store = useStore();
  const { labels, onAction } = useImageHost();
  const { handleDelete } = useImageActions();

  const deleteImage = useCallback(
    (source: ImageActionSource) => {
      handleDelete();
      onAction?.('delete', source);
      toast({
        title: labels.deleted,
        action: {
          label: labels.undo,
          onClick: () => editor.dispatchCommand(UNDO_COMMAND, undefined),
        },
      });
    },
    [editor, handleDelete, labels, onAction],
  );

  const copy = useCallback(
    (source: ImageActionSource) => {
      onAction?.('copy', source);
      copyImage(store.get(srcAtom)).then(
        () => toast({ title: labels.copied, tone: 'success' }),
        () => toast({ title: labels.copyFailed, tone: 'error' }),
      );
    },
    [labels, onAction, store],
  );

  return { copy, deleteImage };
}
