/** What a replacement brings: the new file's address and what is known about it. */
export interface ReplacementSource {
  /** A description the host or the file name offers; used only when the image has none. */
  altText?: string;
  height?: number;
  src: string;
  thumbhash?: string;
  width?: number;
}

export interface ReplacementPatch {
  altText?: string;
  height?: number;
  src: string;
  thumbhash?: string;
  width?: number;
}

/**
 * The fields a replacement writes. Caption, width setting and position are never touched; alt text
 * someone wrote stays, and an empty one is filled from what the new file offers.
 */
export function replacementPatch(
  current: { altText: string },
  next: ReplacementSource,
): ReplacementPatch {
  const patch: ReplacementPatch = {
    src: next.src,
    width: next.width,
    height: next.height,
    thumbhash: next.thumbhash,
  };
  if (!current.altText.trim() && next.altText?.trim()) patch.altText = next.altText.trim();
  return patch;
}

/** A file name as alt text: no extension, separators read as spaces. */
export function altFromFileName(name: string): string {
  return name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replaceAll(/[-_]+/g, ' ')
    .trim();
}
