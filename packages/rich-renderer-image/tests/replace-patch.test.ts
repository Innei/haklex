import { describe, expect, it } from 'vitest';

import { altFromFileName, replacementPatch } from '../src/replace-patch';

describe('replacementPatch', () => {
  it('keeps alt text someone wrote', () => {
    const patch = replacementPatch(
      { altText: 'Harbour at noon' },
      { src: 'assets/b.png', width: 4, height: 3, altText: 'IMG 2041' },
    );
    expect(patch).toEqual({ src: 'assets/b.png', width: 4, height: 3, thumbhash: undefined });
  });

  it('fills empty alt text from what the new file offers', () => {
    expect(replacementPatch({ altText: '  ' }, { src: 'b', altText: 'harbour noon' }).altText).toBe(
      'harbour noon',
    );
    expect(replacementPatch({ altText: '' }, { src: 'b' })).not.toHaveProperty('altText');
  });

  it('reads a file name as words', () => {
    expect(altFromFileName('settings-page_v2.png')).toBe('settings page v2');
    expect(altFromFileName('photo')).toBe('photo');
  });
});
