import type { ReactNode } from 'react';
import { createContext, use } from 'react';

import type { RichEditorVariant } from '../types';
import type { RendererConfig } from '../types/renderer-config';

export type RendererMode = 'editor' | 'renderer';

export interface RendererConfigContextValue {
  config?: RendererConfig;
  mode: RendererMode;
  variant: RichEditorVariant;
}

export const RendererConfigContext = createContext<RendererConfigContextValue>({
  config: undefined,
  mode: 'renderer',
  variant: 'article',
});

export interface RendererConfigProviderProps {
  children: ReactNode;
  config?: RendererConfig;
  mode: RendererMode;
  variant: RichEditorVariant;
}

export function useRendererConfig(): RendererConfig | undefined {
  return use(RendererConfigContext).config;
}

export function useRendererMode(): RendererMode {
  return use(RendererConfigContext).mode;
}

export function useVariant(): RichEditorVariant {
  return use(RendererConfigContext).variant;
}
