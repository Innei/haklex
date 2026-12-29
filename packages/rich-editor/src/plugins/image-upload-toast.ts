import { toast, updateToast } from '@haklex/rich-editor-ui';

import { ImageUploadRefused } from './image-upload-fn';

const ERROR_TOAST_DURATION = 6000;

function plural(count: number, one: string, many: string): string {
  return count > 1 ? many.replace('#', String(count)) : one;
}

export interface FailedUpload {
  error: unknown;
  file: File;
}

const reasonOf = (error: unknown) =>
  error instanceof Error && error.message ? error.message : undefined;

export async function reportImageUploads(
  files: File[],
  run: (batch: File[]) => Promise<FailedUpload[]>,
): Promise<void> {
  const attempt = async (batch: File[]) => {
    const id = toast({
      title: plural(batch.length, 'Uploading image…', 'Uploading # images…'),
      tone: 'loading',
    });
    const failed = await run(batch);
    if (failed.length === 0) {
      updateToast(id, {
        title: plural(batch.length, 'Image inserted', 'Inserted # images'),
        tone: 'success',
      });
      return;
    }
    // The host's own words say why (too large, not kept, the computer is offline).
    const reasons = [...new Set(failed.map(({ error }) => reasonOf(error)).filter(Boolean))];
    const base = plural(failed.length, 'Image upload failed', '# images failed to upload');
    const retryable = failed.filter(({ error }) => !(error instanceof ImageUploadRefused));
    updateToast(id, {
      ...(retryable.length > 0
        ? {
            action: {
              label: 'Retry',
              onClick: () => void attempt(retryable.map(({ file }) => file)),
            },
          }
        : {}),
      duration: ERROR_TOAST_DURATION,
      title: reasons.length === 1 ? `${base}: ${reasons[0]}` : base,
      tone: 'error',
    });
  };
  await attempt(files);
}
