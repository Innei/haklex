import type { ReactNode } from 'react';
import { useMemo } from 'react';

import type { FootnoteDefinitionsContextValue } from './FootnoteDefinitionsContext';
import { FootnoteDefinitionsContext } from './FootnoteDefinitionsContext';

export function FootnoteDefinitionsProvider({
  definitions,
  displayNumberMap,
  children,
}: FootnoteDefinitionsContextValue & { children: ReactNode }) {
  const value = useMemo(() => ({ definitions, displayNumberMap }), [definitions, displayNumberMap]);
  return <FootnoteDefinitionsContext value={value}>{children}</FootnoteDefinitionsContext>;
}
