import { $isImageNode } from '@haklex/rich-editor/nodes';
import {
  defaultImageUpload,
  ImageUploadRefused,
  uploadImageFile,
  useImageUpload,
} from '@haklex/rich-editor/plugins';
import { computeImageMeta } from '@haklex/rich-editor/renderers';
import { toast } from '@haklex/rich-editor-ui';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useStore } from 'jotai';
import { $getNearestNodeFromDOMNode, UNDO_COMMAND } from 'lexical';
import { useCallback, useMemo } from 'react';

import { replaceStateAtom, wrapperRefAtom } from './atoms';
import { measureImage } from './image-file';
import type { ImageActionSource } from './ImageHostContext';
import { useImageHost } from './ImageHostContext';
import { altFromFileName, replacementPatch, type ReplacementSource } from './replace-patch';

type Store = ReturnType<typeof useStore>;

interface Job {
  controller: AbortController;
  retry: () => Promise<void>;
}

// One replacement at a time per image; its store is the image's identity.
const jobs = new WeakMap<Store, Job>();

const reasonOf = (error: unknown) =>
  error instanceof Error && error.message ? error.message : String(error);

export function useReplaceImage() {
  const [editor] = useLexicalComposerContext();
  const store = useStore();
  const upload = useImageUpload();
  const { labels, fileSourcesDisabled, onAction } = useImageHost();

  const apply = useCallback(
    (next: ReplacementSource) => {
      const wrapper = store.get(wrapperRefAtom).current;
      if (!wrapper) return false;
      let applied = false;
      // One update, so the replacement is one undo step.
      editor.update(
        () => {
          const node = $getNearestNodeFromDOMNode(wrapper);
          if (!$isImageNode(node)) return;
          const patch = replacementPatch({ altText: node.getAltText() }, next);
          node.setSrc(patch.src);
          node.setDimensions(patch.width, patch.height);
          node.setThumbhash(patch.thumbhash);
          // A decorative image keeps no alt text on purpose.
          if (patch.altText !== undefined && !node.isDecorative()) node.setAltText(patch.altText);
          applied = true;
        },
        { discrete: true, tag: 'skip-scroll-into-view' },
      );
      return applied;
    },
    [editor, store],
  );

  const announce = useCallback(
    (source: ImageActionSource) => {
      onAction?.('replace', source);
      toast({
        title: labels.replaced,
        tone: 'success',
        action: {
          label: labels.undo,
          onClick: () => editor.dispatchCommand(UNDO_COMMAND, undefined),
        },
      });
    },
    [editor, labels, onAction],
  );

  const replaceWithFile = useCallback(
    (file: File, source: ImageActionSource): Promise<void> => {
      if (fileSourcesDisabled) {
        toast({ title: fileSourcesDisabled, tone: 'error' });
        return Promise.resolve();
      }
      const name = file.name || 'image';
      const run = async (): Promise<void> => {
        jobs.get(store)?.controller.abort();
        const controller = new AbortController();
        jobs.set(store, { controller, retry: run });
        store.set(replaceStateAtom, { status: 'saving', name });
        try {
          const [result, meta] = await Promise.all([
            uploadImageFile(upload ?? defaultImageUpload, file, {
              signal: controller.signal,
              onProgress: (progress) => {
                if (!controller.signal.aborted) {
                  store.set(replaceStateAtom, { status: 'saving', name, progress });
                }
              },
            }),
            computeImageMeta(file).catch(() => null),
          ]);
          if (controller.signal.aborted) return;
          const applied = apply({
            src: result.src,
            width: result.width ?? meta?.width,
            height: result.height ?? meta?.height,
            thumbhash: result.thumbhash ?? meta?.thumbhash,
            altText: result.altText ? altFromFileName(result.altText) : altFromFileName(name),
          });
          store.set(replaceStateAtom, null);
          // The image left the document while the file was saving; nothing changed, so no Undo.
          if (!applied) {
            toast({ title: labels.notReplaced, tone: 'error' });
            return;
          }
          announce(source);
        } catch (error) {
          if (controller.signal.aborted) return;
          // A refusal (too large, a type the host does not keep) will not pass on a second try.
          store.set(replaceStateAtom, {
            status: 'failed',
            name,
            reason: reasonOf(error),
            retryable: !(error instanceof ImageUploadRefused),
          });
        }
      };
      return run();
    },
    [announce, apply, fileSourcesDisabled, labels, store, upload],
  );

  /** Points the image at an address; false when it does not load as an image. */
  const replaceWithUrl = useCallback(
    async (
      src: string,
      source: ImageActionSource,
      size?: { height?: number; width?: number },
    ): Promise<boolean> => {
      let measured = size?.width && size.height ? { width: size.width, height: size.height } : null;
      if (!measured) {
        try {
          measured = await measureImage(src);
        } catch {
          return false;
        }
      }
      if (!apply({ src, ...measured })) return false;
      announce(source);
      return true;
    },
    [announce, apply],
  );

  const pasteFromClipboard = useCallback(async () => {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((entry) => entry.startsWith('image/'));
        if (!type) continue;
        const blob = await item.getType(type);
        const file = new File([blob], `pasted.${type.split('/')[1] ?? 'png'}`, { type });
        await replaceWithFile(file, 'menu');
        return;
      }
    } catch {
      // Refused permission reads the same as an empty clipboard to the person.
    }
    toast({ title: labels.clipboardEmpty, tone: 'error' });
  }, [labels, replaceWithFile]);

  return useMemo(
    () => ({
      cancel: () => {
        jobs.get(store)?.controller.abort();
        jobs.delete(store);
        store.set(replaceStateAtom, null);
      },
      dismiss: () => store.set(replaceStateAtom, null),
      pasteFromClipboard,
      replaceWithFile,
      replaceWithUrl,
      retry: () => void jobs.get(store)?.retry(),
    }),
    [pasteFromClipboard, replaceWithFile, replaceWithUrl, store],
  );
}
