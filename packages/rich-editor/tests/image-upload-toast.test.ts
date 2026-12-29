import { describe, expect, it, vi } from 'vitest';

import { getToasts } from '../../rich-editor-ui/src/components/toast/store';
import { ImageUploadRefused } from '../src/plugins/image-upload-fn';
import { reportImageUploads } from '../src/plugins/image-upload-toast';

const png = (name: string) => new File(['x'], name, { type: 'image/png' });
const last = () => getToasts().at(-1);

describe('image insert toast', () => {
  it('names the host’s reason and offers no Retry for a refusal', async () => {
    await reportImageUploads([png('big.png')], async ([file]) => [
      { error: new ImageUploadRefused('Images up to 8 MB can be saved'), file: file! },
    ]);
    expect(last()?.title).toContain('Images up to 8 MB can be saved');
    expect(last()?.action).toBeUndefined();
  });

  it('offers Retry for a failure that may pass next time', async () => {
    const run = vi.fn(async ([file]: File[]) => [{ error: new Error('offline'), file: file! }]);
    await reportImageUploads([png('a.png')], run);
    expect(last()?.title).toContain('offline');
    expect(last()?.action).toBeDefined();
  });
});
