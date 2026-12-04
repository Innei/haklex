import type { ReactNode } from 'react';
import { useState } from 'react';

import { createTextSelectionStore, TextSelectionStoreContext } from './TextSelectionContext';

export function TextSelectionStoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createTextSelectionStore);

  return <TextSelectionStoreContext value={store}>{children}</TextSelectionStoreContext>;
}
