import { createContext, use } from 'react';

import type { LinkCardFetchContext } from './types';

const LinkCardFetchValueContext = createContext<LinkCardFetchContext | undefined>(undefined);

export const LinkCardFetchProvider = LinkCardFetchValueContext.Provider;

export function useLinkCardFetchContext(): LinkCardFetchContext | undefined {
  return use(LinkCardFetchValueContext);
}
