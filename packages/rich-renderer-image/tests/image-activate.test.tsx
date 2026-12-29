// @vitest-environment happy-dom
import { ImageNode } from '@haklex/rich-editor/nodes';
import type { ImageRendererProps } from '@haklex/rich-editor/renderers';
import { RendererConfigProvider } from '@haklex/rich-editor/static';
import { DialogStackProvider, dismissAllDialogs } from '@haklex/rich-editor-ui';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import type { LexicalEditor } from 'lexical';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { DEFAULT_IMAGE_LABELS } from '../src/image-labels';
import { ImageEditRenderer } from '../src/ImageEditRenderer';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

const SRC = 'https://cdn.example.com/lake.png';

const editorState = JSON.stringify({
  root: {
    type: 'root',
    version: 1,
    direction: null,
    format: '',
    indent: 0,
    children: [{ type: 'image', version: 1, src: SRC, altText: 'Lake', width: 800, height: 600 }],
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
  await act(async () => dismissAllDialogs());
  await act(async () => root?.unmount());
  host?.remove();
  host = null;
  root = null;
  document.body.innerHTML = '';
});

async function mount({
  editable,
  onActivate,
}: {
  editable: boolean;
  onActivate?: (target: HTMLElement) => void;
}) {
  const Image = (props: ImageRendererProps) => (
    <ImageEditRenderer {...props} onActivate={onActivate} />
  );
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <DialogStackProvider>
        <RendererConfigProvider config={{ Image }} mode="editor" variant="article">
          <LexicalComposer
            initialConfig={{
              namespace: 'image-activate',
              nodes: [ImageNode],
              editorState,
              editable,
              onError: (error) => {
                throw error;
              },
            }}
          >
            <RichTextPlugin
              ErrorBoundary={LexicalErrorBoundary}
              contentEditable={<ContentEditable />}
            />
            <CaptureEditor />
          </LexicalComposer>
        </RendererConfigProvider>
      </DialogStackProvider>,
    ),
  );
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function viewButton() {
  return document.querySelector<HTMLButtonElement>(
    `[role="toolbar"] [aria-label="${DEFAULT_IMAGE_LABELS.viewFull}"]`,
  );
}

describe('Image activate', () => {
  it('opens the image from the edit toolbar with its img element', async () => {
    const onActivate = vi.fn();
    await mount({ editable: true, onActivate });

    await act(async () => viewButton()!.click());

    expect(onActivate).toHaveBeenCalledTimes(1);
    const target = onActivate.mock.calls[0]![0] as HTMLImageElement;
    expect(target.tagName).toBe('IMG');
    expect(target.getAttribute('src')).toBe(SRC);
  });

  it('shows no view button when nothing handles activation', async () => {
    await mount({ editable: true });

    expect(document.querySelector('[role="toolbar"]')).not.toBeNull();
    expect(viewButton()).toBeNull();
  });

  it('opens the image on click when the document is read-only', async () => {
    const onActivate = vi.fn();
    await mount({ editable: false, onActivate });

    await act(async () => document.querySelector<HTMLElement>('[role="button"]')!.click());

    expect(onActivate).toHaveBeenCalledTimes(1);
    expect((onActivate.mock.calls[0]![0] as HTMLElement).getAttribute('src')).toBe(SRC);
  });

  it('follows the document when it turns read-only after mounting', async () => {
    const onActivate = vi.fn();
    await mount({ editable: true, onActivate });
    expect(document.querySelector('[role="toolbar"]')).not.toBeNull();

    await act(async () => editorRef!.setEditable(false));

    expect(document.querySelector('[role="toolbar"]')).toBeNull();
    await act(async () => document.querySelector<HTMLElement>('[role="button"]')!.click());
    expect(onActivate).toHaveBeenCalledTimes(1);
  });
});
