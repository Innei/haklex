import { createContext, use } from 'react';

import type { MentionPlatformMeta } from './mention-platforms';

export const ExtraPlatformContext = createContext<Record<string, MentionPlatformMeta>>({});

export function useExtraPlatforms() {
  return use(ExtraPlatformContext);
}
