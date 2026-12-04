import { useMemo } from 'react';

import type { RendererConfigProviderProps } from './RendererConfigContext';
import { RendererConfigContext } from './RendererConfigContext';

export function RendererConfigProvider({
  config,
  mode,
  variant,
  children,
}: RendererConfigProviderProps) {
  const value = useMemo(() => ({ config, mode, variant }), [config, mode, variant]);
  return <RendererConfigContext value={value}>{children}</RendererConfigContext>;
}
