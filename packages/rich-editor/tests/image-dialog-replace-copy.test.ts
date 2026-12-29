import { describe, expect, it } from 'vitest';

import { imageDialogCopy } from '../src/plugins/image-dialog-model';

describe('image dialog copy', () => {
  it('speaks of one image when replacing and of several when inserting', () => {
    const replace = imageDialogCopy('replace', 1);
    const insert = imageDialogCopy('insert', 3);
    expect(replace).not.toEqual(imageDialogCopy('insert', 1));
    expect(replace.drop).not.toBe(insert.drop);
    expect(replace.choose).not.toBe(insert.choose);
    expect(replace.footer).not.toBe(insert.footer);
  });
});
