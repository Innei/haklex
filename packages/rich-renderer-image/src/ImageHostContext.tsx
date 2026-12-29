import type { ReactNode } from 'react';
import { createContext, use, useMemo } from 'react';

import { DEFAULT_IMAGE_LABELS, type ImageLabels } from './image-labels';

/** An image the host already has for this document, offered under Replace. */
export interface ImageFileEntry {
  height?: number;
  name: string;
  src: string;
  width?: number;
}

/** What the page around the editor adds to image editing. Everything is optional. */
export interface ImageHost {
  /** Why files cannot be saved right now; file sources show it and stay disabled. */
  fileSourcesDisabled?: string;
  labels?: Partial<ImageLabels>;
  /** Images already stored with the document. */
  listFiles?: () => Promise<ImageFileEntry[]>;
  /** Called once per user action, for the host's own counting. */
  onAction?: (action: ImageAction, source: ImageActionSource) => void;
  /** Starts a comment on the image block; the menu item shows only when given. */
  onComment?: (element: HTMLElement) => void;
  /** Where a replacement file will be saved, shown in the replace dialog before it is confirmed. */
  saveNote?: string;
  /**
   * Calls onChange when the file behind src changes where the host keeps it (an agent rewrote
   * assets/hero.png); returns the unsubscribe. With it the image refreshes itself.
   */
  watchFile?: (src: string, onChange: () => void) => () => void;
}

export type ImageAction =
  | 'alt'
  | 'comment'
  | 'copy'
  | 'delete'
  | 'download'
  | 'duplicate'
  | 'position'
  | 'reload'
  | 'replace'
  | 'width';

export type ImageActionSource = 'drop' | 'keyboard' | 'menu' | 'paste' | 'toolbar';

export interface ResolvedImageHost extends Omit<ImageHost, 'labels'> {
  labels: ImageLabels;
}

const ImageHostContext = createContext<ImageHost | null>(null);

export function ImageHostProvider({ children, value }: { children: ReactNode; value: ImageHost }) {
  return <ImageHostContext value={value}>{children}</ImageHostContext>;
}

export function useImageHost(): ResolvedImageHost {
  const host = use(ImageHostContext);
  return useMemo(() => ({ ...host, labels: { ...DEFAULT_IMAGE_LABELS, ...host?.labels } }), [host]);
}
