// @vitest-environment happy-dom
import type { ImageLayout } from '@haklex/rich-editor/nodes';
import { $createImageNode, $isImageNode, ImageNode } from '@haklex/rich-editor/nodes';
import { DialogStackProvider } from '@haklex/rich-editor-ui';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useAtomValue } from 'jotai';
import { $getNodeByKey, $getRoot, type LexicalEditor, type NodeKey } from 'lexical';
import { act, type ReactNode, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { wrapperRefAtom } from '../src/atoms';
import { DEFAULT_IMAGE_LABELS, type ImageLabels } from '../src/image-labels';
import { ImageEditProvider } from '../src/ImageEditContext';
import { ImageEditToolbar } from '../src/ImageEditToolbar';
import { type ImageHost, ImageHostProvider } from '../src/ImageHostContext';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  document.body.innerHTML = '';
});

// Every label is its own key, so the assertions find controls without depending on wording.
const KEYS = Object.fromEntries(
  Object.entries(DEFAULT_IMAGE_LABELS).map(([key, value]) => [
    key,
    typeof value === 'function' ? (...args: string[]) => `${key}(${args.join(',')})` : key,
  ]),
) as unknown as ImageLabels;

function NodeWrapper({ nodeKey, children }: { children: ReactNode; nodeKey: () => NodeKey }) {
  const [editor] = useLexicalComposerContext();
  const wrapperRef = useAtomValue(wrapperRefAtom);
  useEffect(() => {
    const el = wrapperRef.current as unknown as Record<string, unknown> | null;
    if (el) el[`__lexicalKey_${editor.getKey()}`] = nodeKey();
  });
  return <div ref={wrapperRef}>{children}</div>;
}

interface Seeded {
  editor: LexicalEditor;
  key: NodeKey;
}

function Seed({ alt, onReady }: { alt: string; onReady: (seeded: Seeded) => void }) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    let key = '';
    editor.update(
      () => {
        const node = $createImageNode({
          altText: alt,
          src: 'assets/photo.png',
          width: 40,
          height: 30,
        });
        $getRoot().append(node);
        key = node.getKey();
      },
      { discrete: true },
    );
    onReady({ editor, key });
  }, [alt, editor, onReady]);
  return null;
}

async function mount({ alt = '', host: imageHost = {} }: { alt?: string; host?: ImageHost } = {}) {
  let seeded!: Seeded;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  const onReady = (value: Seeded) => {
    seeded = value;
  };
  const tree = (children: ReactNode) => (
    <DialogStackProvider>
      <LexicalComposer
        initialConfig={{
          namespace: 'image-toolbar',
          nodes: [ImageNode],
          onError: (error) => {
            throw error;
          },
        }}
      >
        <Seed alt={alt} onReady={onReady} />
        {children}
      </LexicalComposer>
    </DialogStackProvider>
  );
  await act(async () => root!.render(tree(null)));
  await act(async () =>
    root!.render(
      tree(
        <ImageHostProvider value={{ labels: KEYS, ...imageHost }}>
          <ImageEditProvider props={{ altText: alt, src: 'assets/photo.png' }}>
            <NodeWrapper nodeKey={() => seeded.key}>
              <ImageEditToolbar />
            </NodeWrapper>
          </ImageEditProvider>
        </ImageHostProvider>,
      ),
    ),
  );
  const read = <T,>(fn: (node: ImageNode) => T) =>
    seeded.editor.getEditorState().read(() => {
      const node = $getNodeByKey(seeded.key);
      if (!$isImageNode(node)) throw new Error('image node gone');
      return fn(node);
    });
  return { read };
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const toolbar = () => document.querySelector<HTMLElement>('[role="toolbar"]')!;
const byLabel = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('[aria-label]')].find((el) =>
    el.getAttribute('aria-label')!.startsWith(label),
  );

async function click(el: Element | undefined) {
  if (!el) throw new Error('nothing to click');
  await act(async () => {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));
  });
  await settle();
}

const menuItem = (key: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) =>
    el.textContent?.includes(key),
  );

describe('image toolbar', () => {
  it('holds Replace, Position, Alt and More, labelled by the host', async () => {
    await mount();
    const labels = [...toolbar().querySelectorAll('[aria-label]')].map(
      (el) => el.getAttribute('aria-label')!.split(/[:,]/)[0],
    );
    expect(labels).toEqual(['replace', 'position', 'alt', 'more']);
  });

  it('marks an image without alt text and not one with it', async () => {
    await mount();
    expect(toolbar().querySelector('[data-alt-missing]')).not.toBeNull();
    await act(async () => root?.unmount());
    await mount({ alt: 'A lake at dusk' });
    expect(toolbar().querySelector('[data-alt-missing]')).toBeNull();
  });

  it('sets the layout from a Position tile', async () => {
    const { read } = await mount();
    await click(byLabel('position'));
    const tile = [...document.querySelectorAll<HTMLElement>('button[aria-pressed]')].find(
      (el) => el.textContent === 'wrapLeft',
    );
    await click(tile);
    expect(read((node) => node.getLayout())).toBe<ImageLayout>('float-left');
  });

  it('writes alt text from the Alt popover', async () => {
    const { read } = await mount();
    await click(byLabel('alt'));
    const input = document.querySelector<HTMLInputElement>('input[placeholder="altPlaceholder"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, 'Harbour at noon');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(read((node) => node.getAltText())).toBe('Harbour at noon');
  });

  it('offers Comment only when the host can start one, and hands it the image', async () => {
    await mount();
    await click(byLabel('more'));
    expect(menuItem('comment')).toBeUndefined();
    expect(menuItem('download')?.textContent).toContain('photo.png');
    await act(async () => root?.unmount());

    const onComment = vi.fn();
    await mount({ host: { onComment } });
    await click(byLabel('more'));
    await click(menuItem('comment'));
    expect(onComment).toHaveBeenCalledTimes(1);
    expect(onComment.mock.calls[0]![0]).toBeInstanceOf(HTMLElement);
  });
});
