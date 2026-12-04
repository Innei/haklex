import type { ComponentType } from 'react';
import { createContext, use } from 'react';

export type EmbedRendererComponent = ComponentType<{
  url: string;
  type: string | null;
}>;

export type EmbedRendererMap = Partial<Record<string, EmbedRendererComponent>>;

const EmbedRendererContext = createContext<EmbedRendererMap>({});

export const EmbedRendererProvider = EmbedRendererContext;

export function useEmbedRenderers(): EmbedRendererMap {
  return use(EmbedRendererContext);
}
