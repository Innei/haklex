import {
  getImageEditor,
  presentImageDialog,
  resolvePreprocessTargets,
  useImagePreprocess,
} from '@haklex/rich-editor/plugins';
import { usePortalTheme } from '@haklex/rich-style-token';
import { useCallback, useRef } from 'react';

import type { ImageActionSource } from './ImageHostContext';
import { useImageHost } from './ImageHostContext';
import { useReplaceImage } from './useReplaceImage';

/** Opens the shared image dialog in replace mode; what it returns goes through the one replace flow. */
export function useReplaceImageDialog(): (source?: ImageActionSource) => Promise<void> {
  const preprocess = useImagePreprocess();
  const portalTheme = usePortalTheme();
  const { replaceWithFile, replaceWithUrl } = useReplaceImage();
  const { saveNote } = useImageHost();
  const openRef = useRef(false);

  return useCallback(
    async (source: ImageActionSource = 'menu') => {
      if (openRef.current) return;
      openRef.current = true;
      try {
        const imageEditor = getImageEditor(preprocess);
        const entries = await presentImageDialog({
          editor: imageEditor,
          mode: 'replace',
          portalClassName: portalTheme.className,
          saveNote,
          theme: portalTheme.theme,
        });
        const entry = entries?.[0];
        if (!entry) return;
        if (entry.kind === 'url') {
          await replaceWithUrl(entry.src, source, entry);
          return;
        }
        const [file] = imageEditor
          ? [entry.file]
          : await resolvePreprocessTargets(
              [entry.file],
              'replace',
              preprocess?.ref.current ?? null,
            );
        if (file) await replaceWithFile(file, source);
      } finally {
        openRef.current = false;
      }
    },
    [portalTheme, preprocess, replaceWithFile, replaceWithUrl, saveNote],
  );
}
