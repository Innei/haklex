import { createContext, use } from 'react';

import type { ImageUploadFn } from '../plugins/image-upload-fn';

export const ImageUploadContext = createContext<ImageUploadFn | null>(null);

export function useImageUpload(): ImageUploadFn | null {
  return use(ImageUploadContext);
}
