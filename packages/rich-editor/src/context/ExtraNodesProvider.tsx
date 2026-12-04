import type { Klass, LexicalNode } from 'lexical';
import type { ReactNode } from 'react';
import { useMemo } from 'react';

import { ExtraNodesContext } from './ExtraNodesContext';

export function ExtraNodesProvider({
  children,
  extraNodes,
}: {
  children: ReactNode;
  extraNodes?: Array<Klass<LexicalNode>>;
}) {
  const value = useMemo(() => extraNodes, [extraNodes]);
  return <ExtraNodesContext value={value}>{children}</ExtraNodesContext>;
}
