// @vitest-environment happy-dom
import { $createImageNode, $isImageNode, ImageNode } from '@haklex/rich-editor/nodes';
import type { ImageUploadFn } from '@haklex/rich-editor/plugins';
import { ImageUploadProvider } from '@haklex/rich-editor/plugins';
import { DialogStackProvider } from '@haklex/rich-editor-ui';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { useAtomValue } from 'jotai';
import {
  $createNodeSelection,
  $getNodeByKey,
  $getRoot,
  $setSelection,
  KEY_ENTER_COMMAND,
  type LexicalEditor,
  type NodeKey,
  PASTE_COMMAND,
} from 'lexical';
import { act, type ReactNode, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { openPanelAtom, wrapperRefAtom } from '../src/atoms';
import { ImageEditProvider } from '../src/ImageEditContext';
import { type ImageHost, ImageHostProvider } from '../src/ImageHostContext';
import { ImageReplaceState } from '../src/ImageReplaceState';
import { useImageInputs } from '../src/useImageInputs';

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

let panel: string | null = null;

function Probe() {
  useImageInputs();
  panel = useAtomValue(openPanelAtom);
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
                <Probe />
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
  const count = () => editor.getEditorState().read(() => $getRoot().getChildrenSize());
  return { count, editor, key: () => key, read };
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const file = (name = 'harbour-noon.png') => new File(['x'], name, { type: 'image/png' });
const state = () =>
  document.querySelector('[data-replace-state]')?.getAttribute('data-replace-state');

function select(editor: LexicalEditor, key: NodeKey) {
  editor.update(
    () => {
      const selection = $createNodeSelection();
      selection.add(key);
      $setSelection(selection);
    },
    { discrete: true },
  );
}

function dragEvent(type: string, data: { files?: File[]; types: string[] }) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', {
    value: { dropEffect: 'none', files: data.files ?? [], types: data.types },
  });
  return event;
}

function pasteEvent(files: File[]) {
  const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files, types: ['Files'] } });
  return event;
}

const wrapper = () =>
  document.querySelector<HTMLElement>('[data-replace-root]') ??
  (host!.firstElementChild as HTMLElement);

describe('replacing without the toolbar', () => {
  it('replaces the image a file is dropped on, without inserting another', async () => {
    const upload = vi.fn<ImageUploadFn>().mockResolvedValue({ src: 'assets/new.png' });
    const { count, read } = await mount({ upload });
    const before = count();
    const target = wrapper();
    await act(async () => {
      target.dispatchEvent(dragEvent('dragenter', { types: ['Files'] }));
    });
    expect(state()).toBe('drop');
    const drop = dragEvent('drop', { files: [file()], types: ['Files'] });
    await act(async () => {
      target.dispatchEvent(drop);
    });
    await settle();
    expect(drop.defaultPrevented).toBe(true);
    expect(read().src).toBe('assets/new.png');
    expect(count()).toBe(before);
    expect(state()).toBeUndefined();
  });

  it('leaves drags without files to the editor', async () => {
    const upload = vi.fn<ImageUploadFn>();
    await mount({ upload });
    const drop = dragEvent('drop', { types: ['text/plain'] });
    await act(async () => {
      wrapper().dispatchEvent(drop);
    });
    expect(drop.defaultPrevented).toBe(false);
    expect(upload).not.toHaveBeenCalled();
  });

  it('replaces from a paste only while the image is selected', async () => {
    const upload = vi.fn<ImageUploadFn>().mockResolvedValue({ src: 'assets/new.png' });
    const { editor, key, read } = await mount({ upload });
    let handled = true;
    await act(async () => {
      handled = editor.dispatchCommand(PASTE_COMMAND, pasteEvent([file()]));
    });
    expect(handled).toBe(false);
    expect(upload).not.toHaveBeenCalled();

    await act(async () => select(editor, key()));
    await act(async () => {
      handled = editor.dispatchCommand(PASTE_COMMAND, pasteEvent([file()]));
    });
    await settle();
    expect(handled).toBe(true);
    expect(read().src).toBe('assets/new.png');
  });

  it('opens the Replace menu on Enter while the image is selected', async () => {
    const { editor, key } = await mount({ upload: vi.fn<ImageUploadFn>() });
    await act(async () => select(editor, key()));
    await act(async () => {
      editor.dispatchCommand(KEY_ENTER_COMMAND, new KeyboardEvent('keydown', { key: 'Enter' }));
    });
    expect(panel).toBe('replace');
  });
});
