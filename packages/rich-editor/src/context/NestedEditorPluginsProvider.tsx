import { useMemo } from 'react';

import type { NestedEditorPluginsProviderProps } from './NestedEditorPluginsContext';
import { NestedEditorPluginsContext } from './NestedEditorPluginsContext';

export function NestedEditorPluginsProvider({
  children,
  plugins,
}: NestedEditorPluginsProviderProps) {
  const value = useMemo(() => ({ plugins }), [plugins]);
  return <NestedEditorPluginsContext value={value}>{children}</NestedEditorPluginsContext>;
}
