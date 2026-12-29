// @vitest-environment happy-dom
import { $createImageNode, $isImageNode, ImageNode } from '@haklex/rich-editor/nodes';
import type { ImageUploadFn } from '@haklex/rich-editor/plugins';
import {
  ImageUploadPlugin,
  ImageUploadProvider,
  ImageUploadRefused,
} from '@haklex/rich-editor/plugins';
import { DialogStackProvider, toast } from '@haklex/rich-editor-ui';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { useAtomValue } from 'jotai';
import {
  $createNodeSelection,
  $getNodeByKey,
  $getRoot,
  $setSelection,
  COPY_COMMAND,
  KEY_BACKSPACE_COMMAND,
  KEY_ENTER_COMMAND,
  type LexicalEditor,
  type NodeKey,
  PASTE_COMMAND,
} from 'lexical';
import { act, type ReactNode, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { openPanelAtom, reloadKeyAtom, wrapperRefAtom } from '../src/atoms';
import { IMAGE_DRAG_DATA_KEY } from '../src/image-drag-layout';
import { copyImage } from '../src/image-file';
import { DEFAULT_IMAGE_LABELS } from '../src/image-labels';
import { ImageCaption } from '../src/ImageCaption';
import { ImageEditProvider } from '../src/ImageEditContext';
import { type ImageHost, ImageHostProvider } from '../src/ImageHostContext';
import { ImageReplaceState } from '../src/ImageReplaceState';
import { useImageInputs } from '../src/useImageInputs';
import { useReplaceImage } from '../src/useReplaceImage';
import { useWatchedImage } from '../src/useWatchedImage';

vi.mock('@haklex/rich-editor/renderers', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  computeImageMeta: async () => ({ height: 20, thumbhash: 'fresh', width: 30 }),
}));
vi.mock('@haklex/rich-editor-ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  toast: vi.fn(() => 'toast'),
}));
vi.mock('../src/image-file', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  copyImage: vi.fn(async () => undefined),
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  vi.mocked(toast).mockClear();
  vi.mocked(copyImage).mockClear();
});

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

let panel: string | null = null;
let reloadKey = 0;
let replace: ReturnType<typeof useReplaceImage> | null = null;

function Probe() {
  useImageInputs();
  useWatchedImage();
  replace = useReplaceImage();
  panel = useAtomValue(openPanelAtom);
  reloadKey = useAtomValue(reloadKeyAtom);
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

function Seed({
  decorative,
  onReady,
}: {
  decorative: boolean;
  onReady: (e: LexicalEditor, k: NodeKey) => void;
}) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    let key = '';
    editor.update(
      () => {
        const node = $createImageNode({
          altText: '',
          decorative,
          src: 'assets/old.png',
          width: 8,
          height: 6,
        });
        $getRoot().append(node);
        key = node.getKey();
      },
      { discrete: true },
    );
    onReady(editor, key);
  }, [decorative, editor, onReady]);
  return null;
}

async function mount({
  decorative = false,
  imageHost = {},
  upload = vi.fn<ImageUploadFn>().mockResolvedValue({ src: 'assets/new.png' }),
  extra = null,
}: {
  decorative?: boolean;
  extra?: ReactNode;
  imageHost?: ImageHost;
  upload?: ImageUploadFn;
} = {}) {
  let editor!: LexicalEditor;
  let key = '';
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  const onReady = (e: LexicalEditor, k: NodeKey) => {
    editor = e;
    key = k;
  };
  // The editor's own image paste is mounted first, as RichEditor mounts it before any image.
  const tree = (children: ReactNode) => (
    <DialogStackProvider>
      <LexicalComposer
        initialConfig={{
          namespace: 'image-review',
          nodes: [ImageNode],
          onError: (error) => {
            throw error;
          },
        }}
      >
        <HistoryPlugin />
        <ImageUploadProvider upload={upload}>
          <ImageUploadPlugin />
          <Seed decorative={decorative} onReady={onReady} />
          {children}
        </ImageUploadProvider>
      </LexicalComposer>
    </DialogStackProvider>
  );
  await act(async () => root!.render(tree(null)));
  await act(async () =>
    root!.render(
      tree(
        <ImageHostProvider value={imageHost}>
          <ImageEditProvider props={{ altText: '', decorative, src: 'assets/old.png' }}>
            <NodeWrapper nodeKey={() => key}>
              <Probe />
              {extra}
            </NodeWrapper>
          </ImageEditProvider>
        </ImageHostProvider>,
      ),
    ),
  );
  const read = () =>
    editor.getEditorState().read(() => {
      const node = $getNodeByKey(key);
      if (!$isImageNode(node)) return null;
      return {
        alt: node.getAltText(),
        height: node.getHeight(),
        src: node.getSrc(),
        thumbhash: node.getThumbhash(),
        width: node.getWidth(),
      };
    });
  const count = () => editor.getEditorState().read(() => $getRoot().getChildrenSize());
  const select = () =>
    act(async () =>
      editor.update(
        () => {
          const selection = $createNodeSelection();
          selection.add(key);
          $setSelection(selection);
        },
        { discrete: true },
      ),
    );
  return { count, editor, key: () => key, read, select };
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 6; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const png = (name = 'harbour-noon.png') => new File(['x'], name, { type: 'image/png' });
const wrapper = () => host!.querySelector('div') as HTMLElement;
const toasts = () => vi.mocked(toast).mock.calls.map(([options]) => options);

function pasteEvent(files: File[]) {
  const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files, items: [], types: ['Files'] } });
  return event;
}

function dragEvent(type: string, data: { files?: File[]; types: string[] }) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', {
    value: { dropEffect: 'none', files: data.files ?? [], items: [], types: data.types },
  });
  return event;
}

describe('with the editor’s own image paste mounted', () => {
  it('a pasted image replaces the selected image instead of inserting a new one', async () => {
    const { count, read, select, editor } = await mount();
    const before = count();
    await select();
    await act(async () => {
      editor.dispatchCommand(PASTE_COMMAND, pasteEvent([png()]));
    });
    await settle();
    expect(read()?.src).toBe('assets/new.png');
    expect(count()).toBe(before);
  });
});

describe('keys on the selected image', () => {
  it('Enter on a toolbar button is left to the button', async () => {
    const { select, editor } = await mount();
    await select();
    const button = document.createElement('button');
    wrapper().append(button);
    const event = new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' });
    button.dispatchEvent(event);
    await act(async () => {
      editor.dispatchCommand(KEY_ENTER_COMMAND, event);
    });
    expect(panel).toBeNull();
  });

  it('Backspace deletes the image with an Undo toast', async () => {
    const { select, editor, read } = await mount();
    await select();
    await act(async () => {
      editor.dispatchCommand(
        KEY_BACKSPACE_COMMAND,
        new KeyboardEvent('keydown', { key: 'Backspace' }),
      );
    });
    expect(read()).toBeNull();
    expect(toasts()).toContainEqual(
      expect.objectContaining({
        title: DEFAULT_IMAGE_LABELS.deleted,
        action: expect.objectContaining({ label: DEFAULT_IMAGE_LABELS.undo }),
      }),
    );
  });

  it('Mod+C copies the image itself', async () => {
    const { select, editor } = await mount();
    await select();
    let handled = false;
    await act(async () => {
      handled = editor.dispatchCommand(
        COPY_COMMAND,
        new ClipboardEvent('copy', { cancelable: true }),
      );
    });
    expect(handled).toBe(true);
    expect(copyImage).toHaveBeenCalledWith('assets/old.png');
  });
});

describe('drops on the image', () => {
  it('an image dragged within the page is not taken as a replacement', async () => {
    const upload = vi.fn<ImageUploadFn>();
    await mount({ upload });
    const types = ['Files', IMAGE_DRAG_DATA_KEY];
    const drop = dragEvent('drop', { files: [png()], types });
    await act(async () => {
      wrapper().dispatchEvent(dragEvent('dragenter', { types }));
      wrapper().dispatchEvent(drop);
    });
    await settle();
    expect(drop.defaultPrevented).toBe(false);
    expect(upload).not.toHaveBeenCalled();
  });
});

describe('a replacement that lands after its image is gone', () => {
  it('says so and offers no Undo', async () => {
    let finish!: (value: { src: string }) => void;
    const upload = vi.fn<ImageUploadFn>(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { editor, key } = await mount({ upload });
    let done!: Promise<void>;
    await act(async () => {
      done = replace!.replaceWithFile(png(), 'menu');
    });
    await act(async () => editor.update(() => $getNodeByKey(key())?.remove(), { discrete: true }));
    await act(async () => {
      finish({ src: 'assets/new.png' });
      await done;
    });
    expect(toasts()).toContainEqual(
      expect.objectContaining({ title: DEFAULT_IMAGE_LABELS.notReplaced, tone: 'error' }),
    );
    expect(toasts()).not.toContainEqual(
      expect.objectContaining({ title: DEFAULT_IMAGE_LABELS.replaced }),
    );
  });
});

describe('a refusal while replacing', () => {
  it('names the reason and offers no Try again', async () => {
    const upload = vi.fn<ImageUploadFn>().mockRejectedValue(new ImageUploadRefused('not kept'));
    await mount({ upload, extra: <ImageReplaceState /> });
    await act(async () => {
      await replace!.replaceWithFile(png(), 'menu');
    });
    expect(host!.querySelector('[data-replace-state]')?.getAttribute('data-replace-state')).toBe(
      'failed',
    );
    expect(host!.querySelector('[data-action="retry"]')).toBeNull();
    expect(host!.querySelector('[data-action="keep"]')).not.toBeNull();
  });

  it('keeps Try again for a failure that may pass next time', async () => {
    const upload = vi.fn<ImageUploadFn>().mockRejectedValue(new Error('offline'));
    await mount({ upload, extra: <ImageReplaceState /> });
    await act(async () => {
      await replace!.replaceWithFile(png(), 'menu');
    });
    expect(host!.querySelector('[data-action="retry"]')).not.toBeNull();
  });
});

describe('decorative images', () => {
  it('a replacement leaves a decorative image without alt text', async () => {
    const { read } = await mount({ decorative: true });
    await act(async () => {
      await replace!.replaceWithFile(png('harbour-noon.png'), 'menu');
    });
    expect(read()?.src).toBe('assets/new.png');
    expect(read()?.alt).toBe('');
  });
});

describe('a file rewritten where the host keeps it', () => {
  it('refreshes the image and re-reads its size and thumbhash', async () => {
    let changed!: () => void;
    const watchFile = vi.fn((_src: string, onChange: () => void) => {
      changed = onChange;
      return () => undefined;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Blob(['y'], { type: 'image/png' }))),
    );
    const { read } = await mount({ imageHost: { watchFile } });
    expect(watchFile).toHaveBeenCalledWith('assets/old.png', expect.any(Function));
    const before = reloadKey;
    await act(async () => changed());
    await settle();
    expect(reloadKey).not.toBe(before);
    expect(read()).toMatchObject({ height: 20, thumbhash: 'fresh', width: 30 });
  });
});

describe('caption', () => {
  it('an image without a caption offers “Add a caption” while selected', async () => {
    const { select } = await mount({ extra: <ImageCaption /> });
    expect(host!.querySelector('[data-add-caption]')).toBeNull();
    await select();
    const add = host!.querySelector<HTMLButtonElement>('[data-add-caption]');
    expect(add?.textContent).toBe(DEFAULT_IMAGE_LABELS.addCaption);
    await act(async () => add!.click());
    expect(host!.querySelector('textarea')?.getAttribute('aria-label')).toBe(
      DEFAULT_IMAGE_LABELS.caption,
    );
  });
});
