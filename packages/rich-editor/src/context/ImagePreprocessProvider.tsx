import type { ReactNode } from 'react';
import { useMemo, useRef } from 'react';

import type { ImagePreprocessContextValue, ImagePreprocessFn } from './ImagePreprocessContext';
import { ImagePreprocessContext } from './ImagePreprocessContext';

export function ImagePreprocessProvider({ children }: { children: ReactNode }) {
  const ref = useRef<ImagePreprocessFn | null>(null);
  const value = useMemo<ImagePreprocessContextValue>(
    () => ({
      ref,
      register: (fn) => {
        ref.current = fn;
        return () => {
          if (ref.current === fn) ref.current = null;
        };
      },
    }),
    [],
  );

  return <ImagePreprocessContext value={value}>{children}</ImagePreprocessContext>;
}
