import { confirmDiscardChanges, presentDialog } from '@haklex/rich-editor-ui';
import { createElement, useSyncExternalStore } from 'react';

import * as css from './image-dialog.css';
import type {
  ImageDialogEntry,
  ImageDialogMode,
  ImageEditorCapability,
} from './image-dialog-model';
import { IMAGE_DIALOG_WIDTH, imageDialogCopy } from './image-dialog-model';
import { ImageDialog } from './ImageDialog';

export type {
  GpsInfo,
  ImageDialogEntry,
  ImageDialogMode,
  ImageEditorCapability,
  ImageEditPrivacy,
} from './image-dialog-model';
export {
  getImageEditor,
  keepsOriginal,
  markKeepOriginal,
  registerImageEditor,
} from './image-dialog-model';
export { ImageDialog, type ImageDialogProps } from './ImageDialog';

export interface ImageDialogOptions {
  allowUrl?: boolean;
  editor?: ImageEditorCapability | null;
  files?: File[];
  mode?: ImageDialogMode;
  portalClassName?: string;
  saveNote?: string;
  theme?: 'light' | 'dark';
}

interface TitleStore {
  get: () => string;
  set: (next: string) => void;
  subscribe: (listener: () => void) => () => void;
}

function createTitleStore(initial: string): TitleStore {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: string) => {
      if (next === value) return;
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function DialogTitleText({ store }: { store: TitleStore }) {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function presentImageDialog({
  allowUrl = true,
  editor = null,
  files,
  mode = 'insert',
  portalClassName,
  saveNote,
  theme,
}: ImageDialogOptions = {}): Promise<ImageDialogEntry[] | null> {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (result: ImageDialogEntry[] | null) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    let dirty = false;
    const setDirty = (next: boolean) => {
      dirty = next;
    };
    const title = createTitleStore(imageDialogCopy(mode, files?.length ?? 1).title);

    presentDialog({
      className: css.popup,
      confirmDismiss: () => !dirty || confirmDiscardChanges(),
      onClose: () => settle(null),
      portalClassName,
      sheet: 'auto',
      theme,
      title: createElement(DialogTitleText, { store: title }),
      width: IMAGE_DIALOG_WIDTH,
      content: ({ dismiss, requestDismiss }) =>
        createElement(ImageDialog, {
          allowUrl,
          editor,
          initialFiles: files,
          mode,
          saveNote,
          onCancel: () => void requestDismiss(),
          onDirtyChange: setDirty,
          onTitleChange: title.set,
          onSubmit: (entries) => {
            settle(entries);
            dismiss();
          },
        }),
    });
  });
}
