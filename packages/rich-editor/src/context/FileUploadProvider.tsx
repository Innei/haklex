import type { ReactNode } from 'react';

import type { FileUploadFn } from '../plugins/FileUploadPlugin';
import { FileUploadContext } from './FileUploadContext';

export function FileUploadProvider({
  upload,
  children,
}: {
  upload: FileUploadFn | null;
  children: ReactNode;
}) {
  return <FileUploadContext value={upload}>{children}</FileUploadContext>;
}
