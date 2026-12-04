import type { ReactNode } from 'react';
import { useMemo } from 'react';

import type { WhiteboardConfig } from './whiteboard-config';
import { WhiteboardConfigContext } from './whiteboard-config';

export function WhiteboardConfigProvider({
  apiUrl,
  fontCssHref,
  saveSnapshot,
  uploadFile,
  children,
}: WhiteboardConfig & { children: ReactNode }) {
  const value = useMemo(
    () => ({ apiUrl, fontCssHref, saveSnapshot, uploadFile }),
    [apiUrl, fontCssHref, saveSnapshot, uploadFile],
  );
  return <WhiteboardConfigContext value={value}>{children}</WhiteboardConfigContext>;
}
