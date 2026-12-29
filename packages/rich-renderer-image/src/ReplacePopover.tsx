import { useAtom } from 'jotai';
import { useEffect } from 'react';

import { replaceOpenAtom } from './atoms';
import { ImageReplaceMenu } from './ImageReplaceMenu';
import { useReplaceImageDialog } from './useReplaceImageDialog';

/** An image with no file yet: the same sources as Replace, and a file dropped on it. */
export function ReplacePopover() {
  const [replaceOpen, setReplaceOpen] = useAtom(replaceOpenAtom);
  const openReplaceDialog = useReplaceImageDialog();

  // Inserted from the slash menu or the toolbar: go straight to the upload dialog, as before.
  useEffect(() => {
    if (!replaceOpen) return;
    setReplaceOpen(false);
    void openReplaceDialog();
  }, [openReplaceDialog, replaceOpen, setReplaceOpen]);

  return <ImageReplaceMenu variant="empty" />;
}
