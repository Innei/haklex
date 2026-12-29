import type { ImageLayout } from '@haklex/rich-editor/nodes';
import { decodeThumbHash } from '@haklex/rich-editor/renderers';
import { atom } from 'jotai';
import type { CSSProperties, RefObject } from 'react';

export type ImageLoadState = 'loading' | 'loaded' | 'error';

function getCaptionText(altText: string, caption?: string): string | undefined {
  if (caption) return caption;
  if (!altText) return undefined;
  if (altText.startsWith('!') || altText.startsWith('¡')) {
    return altText.slice(1);
  }
  return undefined;
}

// --- Props atoms (synced from Lexical node props) ---
export const srcAtom = atom('');
export const altTextAtom = atom('');
export const widthAtom = atom<number | undefined>();
export const heightAtom = atom<number | undefined>();
export const captionAtom = atom<string | undefined>();
export const thumbhashAtom = atom<string | undefined>();
export const accentAtom = atom<string | undefined>();
export const decorativeAtom = atom(false);
export const displayWidthAtom = atom<number | undefined>();
export const fixedWidthAtom = atom<number | undefined>();
export const fixedHeightAtom = atom<number | undefined>();
export const layoutAtom = atom<ImageLayout | undefined>();
export const activateAtom = atom<{ handler?: (target: HTMLElement) => void }>({});

// --- UI state ---
export const loadStateAtom = atom<ImageLoadState>('loading');
export const hoveringAtom = atom(false);
/** The toolbar popover or menu that is open, if any; one at a time. */
export type ImagePanel = 'alt' | 'files' | 'link' | 'more' | 'position' | 'replace';
export const openPanelAtom = atom<ImagePanel | null>(null);
export const replaceOpenAtom = atom(false);

/** A replacement on its way: the old image stays until the new file is saved. */
export type ReplaceState =
  | { name: string; progress?: number; status: 'saving' }
  | { name: string; reason: string; retryable: boolean; status: 'failed' };
export const replaceStateAtom = atom<ReplaceState | null>(null);
/** A file is being dragged over this image. */
export const dropTargetAtom = atom(false);
export const resizingAtom = atom(false);
/** Bumped by Reload; the image is requested again past the cache. */
export const reloadKeyAtom = atom(0);
export const toolbarVisibleAtom = atom(
  (get) =>
    get(hoveringAtom) || get(openPanelAtom) !== null || get(replaceOpenAtom) || get(resizingAtom),
);

// --- Refs ---
export const wrapperRefAtom = atom<RefObject<HTMLDivElement | null>>({
  current: null,
});
export const fileInputRefAtom = atom<RefObject<HTMLInputElement | null>>({
  current: null,
});

// --- Derived ---
const placeholderUrlAtom = atom((get) => {
  const thumbhash = get(thumbhashAtom);
  return thumbhash ? decodeThumbHash(thumbhash) : undefined;
});

export const captionTextAtom = atom((get) => getCaptionText(get(altTextAtom), get(captionAtom)));

export const frameStyleAtom = atom<CSSProperties>((get) => {
  const placeholderUrl = get(placeholderUrlAtom);
  const accent = get(accentAtom);
  const loadState = get(loadStateAtom);
  const width = get(widthAtom);
  const height = get(heightAtom);
  const displayWidth = get(displayWidthAtom);
  const fixedWidth = get(fixedWidthAtom);
  const fixedHeight = get(fixedHeightAtom);
  const fillsFigure = displayWidth !== undefined || fixedWidth !== undefined;
  return {
    backgroundColor:
      loadState !== 'loaded' && !placeholderUrl ? accent || '#f5f5f5' : 'transparent',
    backgroundImage:
      placeholderUrl && loadState !== 'loaded' ? `url(${placeholderUrl})` : undefined,
    backgroundSize: 'cover',
    width: fillsFigure ? '100%' : width ? Math.min(width, 1200) : undefined,
    maxWidth: '100%',
    maxHeight: fixedHeight !== undefined ? `${fixedHeight}px` : undefined,
    ...(width && height ? { aspectRatio: `${width} / ${height}` } : {}),
  };
});
