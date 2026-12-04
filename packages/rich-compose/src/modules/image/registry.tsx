import { type ReactNode, useState } from 'react';

import { createRegistry, ImageRegistryContext } from './registry-context';

export function ImageRegistryProvider({ children }: { children: ReactNode }) {
  const [registry] = useState(createRegistry);
  return <ImageRegistryContext value={registry}>{children}</ImageRegistryContext>;
}
