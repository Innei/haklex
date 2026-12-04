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
}

export type ImageUploadFn = (
  file: File,
  options?: ImageUploadOptions,
) => Promise<ImageUploadResult>;

export function uploadImageFile(upload: ImageUploadFn, file: File): Promise<ImageUploadResult> {
  return keepsOriginal(file) ? upload(file, { keepOriginal: true }) : upload(file);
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
