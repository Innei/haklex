import { createContext, use } from 'react';

export interface WhiteboardConfig {
  apiUrl?: string;
  /** Stylesheet for the hand-drawn font (LXGW WenKai). Defaults to the jsDelivr build; pass an empty string to load nothing. */
  fontCssHref?: string;
  saveSnapshot?: (snapshot: object, existingRef?: string) => Promise<string>;
  /** Uploads an inserted image and resolves its URL; without it images are stored as base64. */
  uploadFile?: (file: File) => Promise<string>;
}

export const WhiteboardConfigContext = createContext<WhiteboardConfig>({});

export function useWhiteboardConfig(): WhiteboardConfig {
  return use(WhiteboardConfigContext);
}
