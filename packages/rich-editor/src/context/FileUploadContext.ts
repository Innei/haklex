import { createContext, use } from 'react';

import type { FileUploadFn } from '../plugins/FileUploadPlugin';

export const FileUploadContext = createContext<FileUploadFn | null>(null);

export function useFileUpload(): FileUploadFn | null {
  return use(FileUploadContext);
}
