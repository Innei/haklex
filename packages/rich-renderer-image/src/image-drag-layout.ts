import type { ImageLayout } from '@haklex/rich-editor/nodes';

export { getDropTargetBlock as getImageDropTargetBlock } from '@haklex/rich-editor';

export const IMAGE_DRAG_DATA_KEY = 'application/x-haklex-image-drag';

export type ImageDropSide = 'left' | 'right';

type HorizontalRect = Pick<DOMRect, 'left' | 'width'>;

export function getImageDropSide(rootRect: HorizontalRect, clientX: number): ImageDropSide {
  return clientX < rootRect.left + rootRect.width / 2 ? 'left' : 'right';
}

export function getImageDropLayout(
  side: ImageDropSide,
): Extract<ImageLayout, 'float-left' | 'float-right'> {
  return side === 'left' ? 'float-left' : 'float-right';
}

export function isImageDragData(dataTransfer: DataTransfer | null | undefined): boolean {
  return Boolean(dataTransfer?.types.includes(IMAGE_DRAG_DATA_KEY));
}
