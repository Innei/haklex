import { useEffect, useRef } from 'react';

import { useImageActions } from './useImageActions';
import { useReplaceImageDialog } from './useReplaceImageDialog';

export function ReplacePanel() {
  const openReplaceDialog = useReplaceImageDialog();
  const { handleReplaceOpenChange } = useImageActions();
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    handleReplaceOpenChange(false);
    void openReplaceDialog();
  }, [handleReplaceOpenChange, openReplaceDialog]);

  return null;
}
