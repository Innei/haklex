import type { ReactNode } from 'react';

import type { VideoUploadFn } from '../plugins/VideoUploadPlugin';
import { VideoUploadContext } from './VideoUploadContext';

export function VideoUploadProvider({
  upload,
  children,
}: {
  upload: VideoUploadFn | null;
  children: ReactNode;
}) {
  return <VideoUploadContext value={upload}>{children}</VideoUploadContext>;
}
