// @vitest-environment happy-dom
import { ImageNode } from '@haklex/rich-editor/nodes';
import type { ImageRendererProps } from '@haklex/rich-editor/renderers';
import { RendererConfigProvider } from '@haklex/rich-editor/static';
import { DialogStackProvider, dismissAllDialogs } from '@haklex/rich-editor-ui';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { fileNameOf, withReload } from '../src/image-file';
import type { ImageLabels } from '../src/image-labels';
import { ImageEditRenderer } from '../src/ImageEditRenderer';
import { ImageHostProvider } from '../src/ImageHostContext';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

let host: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(async () => {
  await act(async () => dismissAllDialogs());
  await act(async () => root?.unmount());
  host?.remove();
  host = null;
  root = null;
  document.body.innerHTML = '';
});

function Image(props: ImageRendererProps) {
  return <ImageEditRenderer {...props} />;
}

const LABELS: Partial<ImageLabels> = { missing: (name) => `missing(${name})` };

async function mount(src: string) {
  const editorState = JSON.stringify({
    root: {
      type: 'root',
      version: 1,
      direction: null,
      format: '',
      indent: 0,
      children: [{ type: 'image', version: 1, src, altText: '', width: 80, height: 60 }],
    },
  });
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <DialogStackProvider>
        <ImageHostProvider value={{ labels: LABELS }}>
          <RendererConfigProvider config={{ Image }} mode="editor" variant="article">
            <LexicalComposer
              initialConfig={{
                namespace: 'image-broken',
                nodes: [ImageNode],
                editorState,
                editable: true,
                onError: (error) => {
                  throw error;
                },
              }}
            >
              <RichTextPlugin
                ErrorBoundary={LexicalErrorBoundary}
                contentEditable={<ContentEditable />}
              />
            </LexicalComposer>
          </RendererConfigProvider>
        </ImageHostProvider>
      </DialogStackProvider>,
    ),
  );
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const img = () => document.querySelector<HTMLImageElement>('img.rr-image-img')!;
const broken = () => document.querySelector<HTMLElement>('[data-image-broken]');

describe('an image that does not load', () => {
  it('names the file a document path points at and offers Replace and Reload', async () => {
    await mount('assets/gone.png');
    expect(broken()).toBeNull();
    await act(async () => {
      img().dispatchEvent(new Event('error'));
    });
    expect(broken()?.textContent).toContain('missing(assets/gone.png)');
    const actions = [...broken()!.querySelectorAll('[data-action]')].map((el) =>
      el.getAttribute('data-action'),
    );
    expect(actions).toEqual(['replace', 'reload']);
  });

  it('asks for the image again on Reload, past the cache', async () => {
    await mount('assets/gone.png');
    await act(async () => {
      img().dispatchEvent(new Event('error'));
    });
    await act(async () => {
      broken()!.querySelector<HTMLButtonElement>('[data-action="reload"]')!.click();
    });
    expect(broken()).toBeNull();
    expect(img().getAttribute('src')).toMatch(/^assets\/gone\.png\?reload=\d+$/);
  });

  it('names a web address by its file name', async () => {
    await mount('https://cdn.example.com/a/lake%20dusk.png?w=2');
    await act(async () => {
      img().dispatchEvent(new Event('error'));
    });
    expect(broken()?.textContent).toContain('missing(lake dusk.png)');
  });
});

describe('image file helpers', () => {
  it('reads file names from paths, addresses and data URLs', () => {
    expect(fileNameOf('assets/0a1b.png')).toBe('0a1b.png');
    expect(fileNameOf('data:image/jpeg;base64,AAA')).toBe('image.jpg');
    expect(fileNameOf('')).toBe('image');
  });

  it('adds a reload key without touching data URLs', () => {
    expect(withReload('assets/a.png', 0)).toBe('assets/a.png');
    expect(withReload('assets/a.png?x=1#t', 5)).toBe('assets/a.png?x=1&reload=5#t');
    expect(withReload('data:image/png;base64,AA', 5)).toBe('data:image/png;base64,AA');
  });
});
