// @vitest-environment happy-dom
// Its own file: the virtualized surface module must not have been loaded yet.
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

import { EditorSurfaceHost } from '../src/components/EditorSurfaceHost';
import { EditorSurfaceProvider } from '../src/context/EditorSurface';
import { VirtualizationPlugin } from '../src/virtualization/VirtualizationPlugin';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const state = JSON.stringify({
  root: {
    type: 'root',
    version: 1,
    format: '',
    indent: 0,
    direction: null,
    children: [
      {
        type: 'paragraph',
        version: 1,
        format: '',
        indent: 0,
        direction: null,
        children: [
          {
            type: 'text',
            version: 1,
            text: 'Hello',
            format: 0,
            detail: 0,
            mode: 'normal',
            style: '',
          },
        ],
      },
    ],
  },
});

it('a virtualized surface that loaded while rendering keeps its editor when it renders again', async () => {
  const viewport = document.body.appendChild(document.createElement('div'));
  const root = createRoot(viewport);
  const page = (placeholder: string) => (
    <LexicalComposer
      initialConfig={{
        namespace: 'surface-stable-test',
        editorState: state,
        onError: (error) => {
          throw error;
        },
      }}
    >
      <EditorSurfaceProvider>
        <EditorSurfaceHost placeholder={placeholder} />
        <VirtualizationPlugin scrollContainer={viewport} />
      </EditorSurfaceProvider>
    </LexicalComposer>
  );
  await act(async () => root.render(page('Write')));
  await vi.waitFor(() => expect(viewport.querySelector('[data-virtual-editor]')).not.toBeNull());
  const canvas = viewport.querySelector('[data-virtual-editor]');

  await act(async () => root.render(page('Write something')));
  expect(viewport.querySelector('[data-virtual-editor]')).toBe(canvas);
  act(() => root.unmount());
});
