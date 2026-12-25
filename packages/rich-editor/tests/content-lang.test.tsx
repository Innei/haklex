// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { RichEditorShell } from '../src/components/RichEditorShell';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

function mount(lang?: string) {
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<RichEditorShell lang={lang} nodes={[]} />));
  return host.querySelector<HTMLElement>('.rich-editor')!;
}

describe('editor content language', () => {
  it('writes the content language on the editor root, so :lang(zh) rules reach it', () => {
    expect(mount('zh-CN').getAttribute('lang')).toBe('zh-CN');
  });

  it('leaves the language to the page when none is given', () => {
    expect(mount().hasAttribute('lang')).toBe(false);
  });
});
