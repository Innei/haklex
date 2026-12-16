// @vitest-environment happy-dom
import { $isImageNode, ImageNode } from '@haklex/rich-editor/nodes';
import type { ImageRendererProps } from '@haklex/rich-editor/renderers';
import { RendererConfigProvider } from '@haklex/rich-editor/static';
import { DialogStackProvider, dismissAllDialogs } from '@haklex/rich-editor-ui';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { $getRoot, type LexicalEditor } from 'lexical';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ImageEditRenderer } from '../src/ImageEditRenderer';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

const CAPTION = 'Evening at the lake';

const editorState = JSON.stringify({
  root: {
    type: 'root',
    version: 1,
    direction: null,
    format: '',
    indent: 0,
    children: [
      {
        type: 'image',
        version: 1,
        src: 'https://cdn.example.com/lake.png',
        altText: 'Lake',
        caption: CAPTION,
        width: 800,
        height: 600,
      },
    ],
  },
});

let host: HTMLDivElement | null = null;
let root: Root | null = null;
let editorRef: LexicalEditor | null = null;

function CaptureEditor() {
  const [editor] = useLexicalComposerContext();
  editorRef = editor;
  return null;
}

afterEach(async () => {
  vi.useRealTimers();
  await act(async () => dismissAllDialogs());
  await act(async () => root?.unmount());
  host?.remove();
  host = null;
  root = null;
  document.body.innerHTML = '';
});

async function mount() {
  const Image = (props: ImageRendererProps) => <ImageEditRenderer {...props} />;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <DialogStackProvider>
        <RendererConfigProvider config={{ Image }} mode="editor" variant="article">
          <LexicalComposer
            initialConfig={{
              namespace: 'image-caption',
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
            <HistoryPlugin />
            <CaptureEditor />
          </LexicalComposer>
        </RendererConfigProvider>
      </DialogStackProvider>,
    ),
  );
  await settle();
}

async function settle() {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const figcaption = () => document.querySelector<HTMLElement>('.rr-image-caption')!;
const field = () => figcaption().querySelector<HTMLTextAreaElement>('textarea');

function imageState() {
  return editorRef!.getEditorState().read(() => {
    const node = $getRoot().getFirstChild();
    return $isImageNode(node) ? { caption: node.getCaption() } : null;
  });
}

async function openCaption() {
  await act(async () => figcaption().click());
  await settle();
}

async function typeInto(input: HTMLTextAreaElement, text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function press(target: HTMLElement, key: string) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
  await settle();
}

describe('Image caption', () => {
  it('edits in place under the image, with the focus in the caption', async () => {
    await mount();
    await openCaption();

    expect(field()).not.toBeNull();
    expect(document.activeElement).toBe(field());
    expect(field()!.value).toBe(CAPTION);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.querySelector('.rr-image-edit-trigger')!.hasAttribute('data-selected')).toBe(
      false,
    );
  });

  it('writes the caption on Enter', async () => {
    await mount();
    await openCaption();
    await typeInto(field()!, 'Dusk over the water');
    await press(field()!, 'Enter');

    expect(field()).toBeNull();
    expect(imageState()).toEqual({ caption: 'Dusk over the water' });
  });

  it('keeps the old caption on Escape', async () => {
    await mount();
    await openCaption();
    await typeInto(field()!, 'Dusk');
    await press(field()!, 'Escape');

    expect(field()).toBeNull();
    expect(imageState()).toEqual({ caption: CAPTION });
  });

  it('keeps the image when Backspace is pressed in the caption', async () => {
    await mount();
    await openCaption();
    await press(field()!, 'Backspace');
    await press(field()!, 'Delete');

    expect(imageState()).not.toBeNull();
  });
});

describe('Image toolbar hover', () => {
  it('stays open while the pointer crosses from the image to the toolbar', async () => {
    await mount();
    vi.useFakeTimers();
    const wrapper = document.querySelector<HTMLElement>('.rr-image-edit-trigger')!;
    const toolbar = () => document.querySelector<HTMLElement>('.rr-image-edit-toolbar')!;

    await act(async () => {
      wrapper.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    expect(toolbar().classList.contains('rr-image-edit-toolbar-visible')).toBe(true);

    await act(async () => {
      wrapper.dispatchEvent(
        new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }),
      );
    });
    await act(async () => {
      vi.advanceTimersByTime(80);
    });
    expect(toolbar().classList.contains('rr-image-edit-toolbar-visible')).toBe(true);

    await act(async () => {
      toolbar().dispatchEvent(
        new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }),
      );
    });
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(toolbar().classList.contains('rr-image-edit-toolbar-visible')).toBe(true);
  });

  it('hides once the pointer has left for good', async () => {
    await mount();
    vi.useFakeTimers();
    const wrapper = document.querySelector<HTMLElement>('.rr-image-edit-trigger')!;
    const toolbar = () => document.querySelector<HTMLElement>('.rr-image-edit-toolbar')!;

    await act(async () => {
      wrapper.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    await act(async () => {
      wrapper.dispatchEvent(
        new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }),
      );
    });
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(toolbar().classList.contains('rr-image-edit-toolbar-visible')).toBe(false);
  });
});
