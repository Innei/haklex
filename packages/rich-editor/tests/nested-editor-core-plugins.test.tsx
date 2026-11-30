// @vitest-environment happy-dom
import { LinkNode } from '@lexical/link';
import { ListItemNode, ListNode } from '@lexical/list';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $isScrollableTablesActive, TableCellNode, TableNode, TableRowNode } from '@lexical/table';
import type { Klass, LexicalEditor, LexicalNode } from 'lexical';
import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { NestedEditorCorePlugins } from '../src/components/decorators/NestedEditorCorePlugins';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

function EditorCapture({ onReady }: { onReady: (editor: LexicalEditor) => void }) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    onReady(editor);
  }, [editor, onReady]);
  return null;
}

const baseNodes: Klass<LexicalNode>[] = [ListNode, ListItemNode, LinkNode];

describe('NestedEditorCorePlugins', () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    container = null;
    root = null;
  });

  async function mount(nodes: Klass<LexicalNode>[]) {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    let captured: LexicalEditor | undefined;
    await act(async () => {
      root!.render(
        <LexicalComposer
          initialConfig={{
            namespace: 'NestedCorePluginsTest',
            nodes,
            theme: { tableScrollableWrapper: 'scroll' },
            onError: (error) => {
              throw error;
            },
          }}
        >
          <NestedEditorCorePlugins />
          <EditorCapture onReady={(editor) => (captured = editor)} />
        </LexicalComposer>,
      );
    });
    return captured!;
  }

  it('wraps tables in a horizontal scroll container like the root editor', async () => {
    const editor = await mount([...baseNodes, TableNode, TableRowNode, TableCellNode]);
    expect($isScrollableTablesActive(editor)).toBe(true);
  });

  it('mounts in an editor without table nodes', async () => {
    const editor = await mount(baseNodes);
    expect($isScrollableTablesActive(editor)).toBe(false);
  });
});
