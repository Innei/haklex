import { keepsOriginal } from './image-dialog-model';

export interface ImageUploadResult {
  altText?: string;
  height?: number;
  src: string;
  thumbhash?: string;
  width?: number;
}

export interface ImageUploadOptions {
  keepOriginal?: boolean;
  /** Share of the bytes sent so far, 0 to 1, when the host can tell. */
  onProgress?: (fraction: number) => void;
  /** Aborted when the person cancels; the host should stop sending. */
  signal?: AbortSignal;
}

export type ImageUploadFn = (
  file: File,
  options?: ImageUploadOptions,
) => Promise<ImageUploadResult>;

export function uploadImageFile(
  upload: ImageUploadFn,
  file: File,
  options?: Omit<ImageUploadOptions, 'keepOriginal'>,
): Promise<ImageUploadResult> {
  const merged = keepsOriginal(file) ? { ...options, keepOriginal: true } : options;
  return merged ? upload(file, merged) : upload(file);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

export async function defaultImageUpload(file: File): Promise<ImageUploadResult> {
  return {
    src: await readAsDataUrl(file),
    altText: file.name,
  };
}
