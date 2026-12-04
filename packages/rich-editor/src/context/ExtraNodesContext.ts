import type { Klass, LexicalNode } from 'lexical';
import { createContext, use } from 'react';

export const ExtraNodesContext = createContext<Array<Klass<LexicalNode>> | undefined>(undefined);

export function useExtraNodes(): Array<Klass<LexicalNode>> | undefined {
  return use(ExtraNodesContext);
}
