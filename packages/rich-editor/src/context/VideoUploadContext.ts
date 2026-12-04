import { createContext, use } from 'react';

import type { VideoUploadFn } from '../plugins/VideoUploadPlugin';

export const VideoUploadContext = createContext<VideoUploadFn | null>(null);

export function useVideoUpload(): VideoUploadFn | null {
  return use(VideoUploadContext);
}
