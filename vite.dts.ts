import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import type { Plugin } from 'vite';

const run = promisify(execFile);
const tsrsBin = path.join(
  path.dirname(createRequire(import.meta.url).resolve('tsrs/package.json')),
  'bin/tsrs',
);

// Bare stylesheet imports survive declaration emit but resolve to nothing in dist/,
// which TS 7 reports (TS2882) for consumers without skipLibCheck. Blanking the line
// keeps declaration-map line numbers valid.
const CSS_SIDE_EFFECT_IMPORT = /^import ["'][^"']+\.css["'];$/gm;

async function stripCssImports(dir: string): Promise<void> {
  const entries = await readdir(dir, { recursive: true });
  await Promise.all(
    entries
      .filter((entry) => entry.endsWith('.d.ts'))
      .map(async (entry) => {
        const file = path.join(dir, entry);
        const source = await readFile(file, 'utf8');
        const stripped = source.replaceAll(CSS_SIDE_EFFECT_IMPORT, '');
        if (stripped !== source) await writeFile(file, stripped);
      }),
  );
}

/**
 * Emits `.d.ts` + `.d.ts.map` for `src/` into `dist/` with tsrs, mirroring the source tree.
 * Test files are left out of the published declarations.
 */
export function tsrsDts(): Plugin {
  return {
    name: 'haklex:tsrs-dts',
    apply: 'build',
    async closeBundle() {
      const cwd = process.cwd();
      const srcDir = path.join(cwd, 'src');
      const outDir = path.join(cwd, 'dist');
      const tmp = await mkdtemp(path.join(tmpdir(), 'haklex-dts-'));
      const tsconfig = path.join(tmp, 'tsconfig.json');
      try {
        await writeFile(
          tsconfig,
          JSON.stringify({
            extends: path.join(cwd, 'tsconfig.json'),
            compilerOptions: {
              noEmit: false,
              declaration: true,
              declarationMap: true,
              emitDeclarationOnly: true,
              rootDir: srcDir,
              outDir,
            },
            exclude: [
              path.join(srcDir, '**/*.test.ts'),
              path.join(srcDir, '**/*.test.tsx'),
              path.join(srcDir, '**/__tests__/**'),
            ],
          }),
        );
        // Exit 2 = diagnostics reported but declarations written: warn and keep building.
        // Any other failure (no output, bad config, crash) fails the build.
        await run(process.execPath, [tsrsBin, '--fast', '-p', tsconfig], { cwd }).catch(
          (error: { code?: number; stdout?: string; stderr?: string }) => {
            const output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
            if (error.code === 2) {
              this.warn(`tsrs reported type errors; declarations were still emitted:\n${output}`);
              return;
            }
            throw new Error(`tsrs declaration emit failed:\n${output}`);
          },
        );
        await stripCssImports(outDir);
      } finally {
        await rm(tmp, { recursive: true, force: true });
      }
    },
  };
}
