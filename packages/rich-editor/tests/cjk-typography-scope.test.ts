import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const styles = (name: string) => readFileSync(path.join(__dirname, '../src/styles', name), 'utf8');

// Chinese typography is opt-in: a host turns it on by passing `lang`, which
// lands on the content root. An inherited :lang(zh) would also reach every host
// whose page is in Chinese (Yohaku, Cloud comments) without asking.
describe('Chinese content typography scope', () => {
  it('keys on the content root declaring a Chinese lang, not on an inherited one', () => {
    for (const file of ['shared.css.ts', 'article.css.ts', 'comment.css.ts', 'chat.css.ts']) {
      expect(styles(file)).not.toContain(':lang(zh)');
    }
    expect(styles('shared.css.ts')).toContain('[lang|="zh"]');
  });

  it('gives the sans variants the Chinese punctuation face and leaves the serif note alone', () => {
    for (const file of ['article.css.ts', 'comment.css.ts', 'chat.css.ts']) {
      expect(styles(file)).toContain('sansChinesePunctuation');
    }
    expect(styles('note.css.ts')).not.toContain('sansChinesePunctuation');
    expect(styles('note.css.ts')).not.toContain('cjkPunctFamily');
  });
});
