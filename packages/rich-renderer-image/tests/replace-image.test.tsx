// @vitest-environment happy-dom
import { $createImageNode, $isImageNode, ImageNode } from '@haklex/rich-editor/nodes';
import type { ImageUploadFn } from '@haklex/rich-editor/plugins';
import { ImageUploadProvider } from '@haklex/rich-editor/plugins';
import { DialogStackProvider } from '@haklex/rich-editor-ui';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { useAtomValue } from 'jotai';
import { $getNodeByKey, $getRoot, type LexicalEditor, type NodeKey, UNDO_COMMAND } from 'lexical';
import { act, type ReactNode, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { wrapperRefAtom } from '../src/atoms';
import { ImageEditProvider } from '../src/ImageEditContext';
import { type ImageHost, ImageHostProvider } from '../src/ImageHostContext';
import { ImageReplaceState } from '../src/ImageReplaceState';
import { useReplaceImage } from '../src/useReplaceImage';

vi.mock('@haklex/rich-editor/renderers', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  computeImageMeta: async () => ({ height: 20, thumbhash: 'hash', width: 30 }),
}));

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

type Replace = ReturnType<typeof useReplaceImage>;

function Probe({ onReplace }: { onReplace: (replace: Replace) => void }) {
  const replace = useReplaceImage();
  useEffect(() => {
    onReplace(replace);
  });
  return null;
}

function NodeWrapper({ nodeKey, children }: { children: ReactNode; nodeKey: () => NodeKey }) {
  const [editor] = useLexicalComposerContext();
  const wrapperRef = useAtomValue(wrapperRefAtom);
  useEffect(() => {
    const el = wrapperRef.current as unknown as Record<string, unknown> | null;
    if (el) el[`__lexicalKey_${editor.getKey()}`] = nodeKey();
  });
  return <div ref={wrapperRef}>{children}</div>;
}

function Seed({ alt, onReady }: { alt: string; onReady: (e: LexicalEditor, k: NodeKey) => void }) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    let key = '';
    editor.update(
      () => {
        const node = $createImageNode({ altText: alt, src: 'assets/old.png', width: 8, height: 6 });
        node.setCaption('Kept caption');
        $getRoot().append(node);
        key = node.getKey();
      },
      { discrete: true },
    );
    onReady(editor, key);
  }, [alt, editor, onReady]);
  return null;
}

async function mount({
  alt = '',
  upload,
  imageHost = {},
}: {
  alt?: string;
  imageHost?: ImageHost;
  upload: ImageUploadFn;
}) {
  let editor!: LexicalEditor;
  let key = '';
  let replace!: Replace;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  const onReady = (e: LexicalEditor, k: NodeKey) => {
    editor = e;
    key = k;
  };
  const tree = (children: ReactNode) => (
    <DialogStackProvider>
      <LexicalComposer
        initialConfig={{
          namespace: 'replace-image',
          nodes: [ImageNode],
          onError: (error) => {
            throw error;
          },
        }}
      >
        <HistoryPlugin />
        <Seed alt={alt} onReady={onReady} />
        {children}
      </LexicalComposer>
    </DialogStackProvider>
  );
  await act(async () => root!.render(tree(null)));
  await act(async () =>
    root!.render(
      tree(
        <ImageUploadProvider upload={upload}>
          <ImageHostProvider value={imageHost}>
            <ImageEditProvider props={{ altText: alt, src: 'assets/old.png' }}>
              <NodeWrapper nodeKey={() => key}>
                <Probe onReplace={(value) => (replace = value)} />
                <ImageReplaceState />
              </NodeWrapper>
            </ImageEditProvider>
          </ImageHostProvider>
        </ImageUploadProvider>,
      ),
    ),
  );
  const read = () =>
    editor.getEditorState().read(() => {
      const node = $getNodeByKey(key);
      if (!$isImageNode(node)) throw new Error('image gone');
      return {
        alt: node.getAltText(),
        caption: node.getCaption(),
        height: node.getHeight(),
        src: node.getSrc(),
        width: node.getWidth(),
      };
    });
  return { editor, read, replace: () => replace };
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const file = (name = 'harbour-noon.png') => new File(['x'], name, { type: 'image/png' });
const state = () =>
  document.querySelector('[data-replace-state]')?.getAttribute('data-replace-state');

describe('replacing an image', () => {
  it('keeps written alt text, caption and stores the new file', async () => {
    const upload = vi.fn<ImageUploadFn>().mockResolvedValue({ src: 'assets/new.png' });
    const { read, replace } = await mount({ alt: 'Old harbour', upload });
    await act(async () => replace().replaceWithFile(file(), 'menu'));
    expect(read()).toEqual({
      alt: 'Old harbour',
      caption: 'Kept caption',
      height: 20,
      src: 'assets/new.png',
      width: 30,
    });
    expect(state()).toBeUndefined();
  });

  it('fills empty alt text from the file name', async () => {
    const upload = vi.fn<ImageUploadFn>().mockResolvedValue({ src: 'assets/new.png' });
    const { read, replace } = await mount({ upload });
    await act(async () => replace().replaceWithFile(file(), 'menu'));
    expect(read().alt).toBe('harbour noon');
  });

  it('is one undo step', async () => {
    const upload = vi.fn<ImageUploadFn>().mockResolvedValue({ src: 'assets/new.png' });
    const { editor, read, replace } = await mount({ upload });
    await act(async () => replace().replaceWithFile(file(), 'menu'));
    await act(async () => {
      editor.dispatchCommand(UNDO_COMMAND, undefined);
    });
    expect(read()).toMatchObject({ alt: '', src: 'assets/old.png', width: 8, height: 6 });
  });

  it('leaves the image as it was when saving fails, and tries again on request', async () => {
    const upload = vi
      .fn<ImageUploadFn>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ src: 'assets/new.png' });
    const { read, replace } = await mount({ upload });
    await act(async () => replace().replaceWithFile(file(), 'menu'));
    expect(read().src).toBe('assets/old.png');
    expect(state()).toBe('failed');
    await act(async () =>
      document.querySelector<HTMLButtonElement>('[data-action="retry"]')!.click(),
    );
    await settle();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(read().src).toBe('assets/new.png');
    expect(state()).toBeUndefined();
  });

  it('shows saving with progress, and a cancel changes nothing', async () => {
    let progress!: (fraction: number) => void;
    const upload = vi.fn<ImageUploadFn>(
      (_file, options) =>
        new Promise((resolve, reject) => {
          progress = options!.onProgress!;
          options!.signal!.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const { read, replace } = await mount({ upload });
    await act(async () => {
      void replace().replaceWithFile(file(), 'menu');
    });
    await act(async () => progress(0.4));
    expect(state()).toBe('saving');
    expect(document.querySelector('[data-replace-state] [role="status"]')?.textContent).toContain(
      '40%',
    );
    await act(async () => replace().cancel());
    await settle();
    expect(state()).toBeUndefined();
    expect(read().src).toBe('assets/old.png');
  });

  it('refuses files when the host cannot save them', async () => {
    const upload = vi.fn<ImageUploadFn>();
    const { read, replace } = await mount({
      upload,
      imageHost: { fileSourcesDisabled: 'offline-reason' },
    });
    await act(async () => replace().replaceWithFile(file(), 'menu'));
    expect(upload).not.toHaveBeenCalled();
    expect(read().src).toBe('assets/old.png');
  });

  it('points the image at a link and keeps its alt text', async () => {
    const { read, replace } = await mount({ alt: 'Old harbour', upload: vi.fn<ImageUploadFn>() });
    let ok = false;
    await act(async () => {
      ok = await replace().replaceWithUrl('https://cdn.test/b.png', 'menu', {
        width: 5,
        height: 4,
      });
    });
    expect(ok).toBe(true);
    expect(read()).toMatchObject({ alt: 'Old harbour', src: 'https://cdn.test/b.png', width: 5 });
  });
});
