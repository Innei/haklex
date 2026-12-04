import type { RefObject } from 'react';
import { createContext, use } from 'react';

export type ImagePreprocessSource = 'drop' | 'paste' | 'dialog' | 'replace' | 'gallery';
export type ImagePreprocessFn = (
  files: File[],
  meta: { source: ImagePreprocessSource },
) => Promise<File[] | null>;

export interface ImagePreprocessContextValue {
  ref: RefObject<ImagePreprocessFn | null>;
  register: (fn: ImagePreprocessFn | null) => () => void;
}

export const ImagePreprocessContext = createContext<ImagePreprocessContextValue | null>(null);

export function useImagePreprocess(): ImagePreprocessContextValue | null {
  return use(ImagePreprocessContext);
}
