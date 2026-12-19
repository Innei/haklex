// @vitest-environment happy-dom
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';

import { EditorSurfaceHost } from '../src/components/EditorSurfaceHost';
import { EditorSurfaceProvider } from '../src/context/EditorSurface';
import {
  preloadVirtualization,
  VirtualizationPlugin,
} from '../src/virtualization/VirtualizationPlugin';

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

afterEach(() => {
  document.body.innerHTML = '';
});

it('a preloaded virtualized surface mounts in its first commit, without the loading fallback', async () => {
  await preloadVirtualization();
  const viewport = document.body.appendChild(document.createElement('div'));
  const fallbacks: Node[] = [];
  const watcher = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes)
        if (node instanceof HTMLElement && node.matches('[role="status"]')) fallbacks.push(node);
  });
  watcher.observe(viewport, { childList: true, subtree: true });
  const root = createRoot(viewport);
  await act(async () =>
    root.render(
      <LexicalComposer
        initialConfig={{
          namespace: 'preload-test',
          editorState: state,
          onError: (error) => {
            throw error;
          },
        }}
      >
        <EditorSurfaceProvider>
          <EditorSurfaceHost />
          <VirtualizationPlugin scrollContainer={viewport} />
        </EditorSurfaceProvider>
      </LexicalComposer>,
    ),
  );
  watcher.disconnect();
  expect(viewport.querySelector('[data-virtual-editor]')).not.toBeNull();
  expect(fallbacks).toEqual([]);
  act(() => root.unmount());
});
