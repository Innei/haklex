import type { ReactNode } from 'react';

import type { ImageUploadFn } from '../plugins/image-upload-fn';
import { ImageUploadContext } from './ImageUploadContext';

export function ImageUploadProvider({
  upload,
  children,
}: {
  upload: ImageUploadFn;
  children: ReactNode;
}) {
  return <ImageUploadContext value={upload}>{children}</ImageUploadContext>;
}
