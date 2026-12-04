import { createContext, use, useCallback, useState } from 'react';

export const FrameInViewContext = createContext(true);

const keepOpenReasons = new Set(['outside-press', 'focus-out']);

export function usePinnedOpen(initial = true) {
  const inView = use(FrameInViewContext);
  const [open, setOpen] = useState(initial);
  const onOpenChange = useCallback((next: boolean, details?: { reason?: string }) => {
    if (!next && details?.reason && keepOpenReasons.has(details.reason)) return;
    setOpen(next);
  }, []);
  return { open: open && inView, onOpenChange };
}
