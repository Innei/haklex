/** The file name a src points at, for downloads and messages; a data URL gets a generic one. */
export function fileNameOf(src: string, fallback = 'image'): string {
  const data = /^data:image\/([a-z0-9.+-]+)[;,]/i.exec(src);
  if (data) return `${fallback}.${data[1]!.replace('jpeg', 'jpg').replace('svg+xml', 'svg')}`;
  const path = src.split(/[?#]/)[0] ?? '';
  const last = path.split('/').pop() ?? '';
  try {
    return decodeURIComponent(last) || fallback;
  } catch {
    return last || fallback;
  }
}

/** The src with a cache-busting query for a reload; data and blob URLs cannot be refetched. */
export function withReload(src: string, key: number): string {
  if (!key || /^(?:data|blob):/i.test(src)) return src;
  const [base, hash] = src.split('#', 2) as [string, string | undefined];
  const joined = `${base}${base.includes('?') ? '&' : '?'}reload=${key}`;
  return hash === undefined ? joined : `${joined}#${hash}`;
}

/** Loads an image by address to learn its size; rejects when it does not load as an image. */
export function measureImage(src: string): Promise<{ height: number; width: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () =>
      resolve({
        width: image.naturalWidth || image.width,
        height: image.naturalHeight || image.height,
      });
    image.onerror = () => reject(new Error('not an image'));
    image.src = src;
  });
}

const UNSAFE_SRC = /^(?:javascript|vbscript|data(?!:image\/))\s*:/i;

/** Whether an address typed for an image may be used as one. */
export function isUsableImageSrc(src: string): boolean {
  const trimmed = src.trim();
  return trimmed !== '' && !UNSAFE_SRC.test(trimmed);
}

async function asPng(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('png'))), 'image/png'),
  );
}

/** Puts the image on the clipboard as PNG, the one type every browser accepts there. */
export async function copyImage(src: string): Promise<void> {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`${response.status}`);
  const png = await asPng(await response.blob());
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
}
