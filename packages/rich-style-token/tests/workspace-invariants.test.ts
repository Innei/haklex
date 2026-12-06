import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const packagesDir = path.join(__dirname, '../..');

const packages = readdirSync(packagesDir, { withFileTypes: true })
  .filter(
    (entry) =>
      entry.isDirectory() && existsSync(path.join(packagesDir, entry.name, 'package.json')),
  )
  .map((entry) => entry.name);

function collect(dir: string, match: (name: string) => boolean, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, match, out);
    else if (match(entry.name)) out.push(full);
  }
  return out;
}

function importsOf(source: string): string[] {
  return [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(
    (match) => match[1]!,
  );
}

describe('workspace invariants', () => {
  it('keeps .css.ts files free of React and component imports', () => {
    const violations: string[] = [];
    for (const pkg of packages) {
      for (const file of collect(path.join(packagesDir, pkg, 'src'), (name) =>
        name.endsWith('.css.ts'),
      )) {
        for (const spec of importsOf(readFileSync(file, 'utf8'))) {
          if (
            spec === 'react' ||
            spec.startsWith('react/') ||
            spec === 'lucide-react' ||
            spec.endsWith('.tsx')
          ) {
            violations.push(`${path.relative(packagesDir, file)} -> ${spec}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('declares every workspace package a package imports from src', () => {
    const missing: string[] = [];
    for (const pkg of packages) {
      const manifest = JSON.parse(
        readFileSync(path.join(packagesDir, pkg, 'package.json'), 'utf8'),
      );
      const declared = new Set([
        manifest.name,
        ...Object.keys(manifest.dependencies ?? {}),
        ...Object.keys(manifest.peerDependencies ?? {}),
      ]);
      const files = collect(
        path.join(packagesDir, pkg, 'src'),
        (name) => /\.(?:ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name),
      );
      for (const file of files) {
        for (const spec of importsOf(readFileSync(file, 'utf8'))) {
          if (!spec.startsWith('@haklex/')) continue;
          const name = spec.split('/').slice(0, 2).join('/');
          if (!declared.has(name)) missing.push(`${pkg}: ${name}`);
        }
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  it('maps every rich-compose module to a styled workspace package', () => {
    const script = readFileSync(
      path.join(packagesDir, 'rich-compose/scripts/build-css.ts'),
      'utf8',
    );
    const block = script.slice(
      script.indexOf('MODULE_TO_PACKAGE'),
      script.indexOf('};', script.indexOf('MODULE_TO_PACKAGE')),
    );
    const mapping = Object.fromEntries(
      [...block.matchAll(/'([\w-]+)':\s*'([\w-]+)'/g)].map((match) => [match[1]!, match[2]!]),
    );
    const modules = readdirSync(path.join(packagesDir, 'rich-compose/src/modules'), {
      withFileTypes: true,
    })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(Object.keys(mapping).sort()).toEqual(modules);
    for (const pkg of Object.values(mapping)) {
      expect(
        collect(path.join(packagesDir, pkg, 'src'), (name) => name.endsWith('.css.ts')).length,
      ).toBeGreaterThan(0);
    }
  });

  it('keeps static nodes in rich-editor/src/config.ts free of lucide-react and rich-editor-ui imports', () => {
    const configSource = readFileSync(path.join(packagesDir, 'rich-editor/src/config.ts'), 'utf8');
    const nodeFiles = importsOf(configSource)
      .filter((spec) => spec.startsWith('./nodes/'))
      .map((spec) => path.join(packagesDir, 'rich-editor/src', `${spec.slice(2)}.ts`))
      .filter((file) => existsSync(file));

    const violations: string[] = [];
    for (const file of nodeFiles) {
      for (const spec of importsOf(readFileSync(file, 'utf8'))) {
        if (spec === 'lucide-react' || spec.startsWith('@haklex/rich-editor-ui')) {
          violations.push(`${path.relative(packagesDir, file)} -> ${spec}`);
        }
      }
    }
    expect(nodeFiles.length).toBeGreaterThan(0);
    expect(violations).toEqual([]);
  });
});
