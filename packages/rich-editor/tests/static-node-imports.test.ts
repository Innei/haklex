import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

const staticNodeFiles = [
  ...readFileSync(path.resolve(srcDir, 'config.ts'), 'utf8').matchAll(/from '\.\/(nodes\/\w+)'/g),
].map((match) => `${match[1]}.ts`);

describe('static nodes', () => {
  it('lists the nodes registered by config.ts', () => {
    expect(staticNodeFiles.length).toBeGreaterThan(10);
  });

  it.each(staticNodeFiles)('%s imports neither lucide-react nor rich-editor-ui', (file) => {
    const source = readFileSync(path.resolve(srcDir, file), 'utf8');
    expect(source).not.toMatch(/from 'lucide-react'/);
    expect(source).not.toMatch(/from '@haklex\/rich-editor-ui'/);
  });
});
