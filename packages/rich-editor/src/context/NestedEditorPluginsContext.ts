import type { ReactNode } from 'react';
import { createContext, use } from 'react';

export interface NestedEditorPluginsContextValue {
  plugins?: ReactNode;
}

export interface NestedEditorPluginsProviderProps {
  children: ReactNode;
  plugins?: ReactNode;
}

export const NestedEditorPluginsContext = createContext<NestedEditorPluginsContextValue | null>(
  null,
);

export function useNestedEditorPlugins(): ReactNode {
  return use(NestedEditorPluginsContext)?.plugins ?? null;
}
