// @vitest-environment happy-dom
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getState,
  $isElementNode,
  $isTextNode,
  type LexicalEditor,
  type SerializedEditorState,
} from 'lexical';
import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { blockIdState } from '../src/plugins/block-id-state';
import { BlockIdPlugin } from '../src/plugins/BlockIdPlugin';
import { OnChangePlugin } from '../src/plugins/OnChangePlugin';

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

let container: HTMLDivElement | null = null;
let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  container = null;
  root = null;
});

async function mount(plugins: React.ReactNode): Promise<LexicalEditor> {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  let captured: LexicalEditor | undefined;
  await act(async () => {
    root!.render(
      <LexicalComposer
        initialConfig={{
          namespace: 'ChangePluginsTest',
          onError: (error) => {
            throw error;
          },
        }}
      >
        {plugins}
        <EditorCapture onReady={(editor) => (captured = editor)} />
      </LexicalComposer>,
    );
  });
  return captured!;
}

function fill(editor: LexicalEditor, texts: string[]): void {
  editor.update(
    () => {
      $getRoot()
        .clear()
        .append(...texts.map((text) => $createParagraphNode().append($createTextNode(text))));
    },
    { discrete: true },
  );
}

function typeInto(editor: LexicalEditor, index: number, text: string): void {
  editor.update(
    () => {
      const block = $getRoot().getChildAtIndex(index);
      const leaf = $isElementNode(block) ? block.getFirstChild() : null;
      if ($isTextNode(leaf)) leaf.spliceText(0, 0, text);
    },
    { discrete: true },
  );
}

describe('OnChangePlugin', () => {
  it('ignores selection-only updates', async () => {
    const onChange = vi.fn<(state: SerializedEditorState) => void>();
    const editor = await mount(<OnChangePlugin onChange={onChange} />);
    fill(editor, ['one', 'two']);
    onChange.mockClear();
    editor.update(
      () => {
        const leaf = $getRoot().getLastChild();
        if ($isElementNode(leaf)) leaf.selectEnd();
      },
      { discrete: true },
    );
    expect(onChange).not.toHaveBeenCalled();
    typeInto(editor, 0, 'x');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('reports a replaced editor state', async () => {
    const onChange = vi.fn<(state: SerializedEditorState) => void>();
    const editor = await mount(<OnChangePlugin onChange={onChange} />);
    fill(editor, ['one']);
    const json = JSON.stringify(editor.getEditorState().toJSON());
    fill(editor, ['two']);
    onChange.mockClear();
    editor.setEditorState(editor.parseEditorState(json));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(onChange.mock.calls[0]![0])).toContain('"text":"one"');
  });

  it('serializes once per debounce window with the latest state', async () => {
    vi.useFakeTimers();
    try {
      const onChange = vi.fn<(state: SerializedEditorState) => void>();
      const editor = await mount(<OnChangePlugin debounceMs={100} onChange={onChange} />);
      fill(editor, ['one']);
      const toJSON = vi.spyOn(Object.getPrototypeOf(editor.getEditorState()), 'toJSON');
      typeInto(editor, 0, 'a');
      typeInto(editor, 0, 'b');
      typeInto(editor, 0, 'c');
      expect(toJSON).not.toHaveBeenCalled();
      vi.advanceTimersByTime(100);
      expect(toJSON).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(onChange.mock.calls[0]![0])).toContain('"text":"cbaone"');
      toJSON.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('BlockIdPlugin', () => {
  it('skips the block walk when no root child changed itself', async () => {
    const editor = await mount(<BlockIdPlugin />);
    fill(editor, ['one', 'two', 'three']);
    await act(async () => {});
    const lookups = vi.spyOn(editor, 'getElementByKey');
    typeInto(editor, 1, 'x');
    expect(lookups).not.toHaveBeenCalled();
    lookups.mockRestore();
  });

  it('gives inserted blocks a unique id', async () => {
    const editor = await mount(<BlockIdPlugin />);
    fill(editor, ['one', 'two']);
    editor.update(
      () => {
        $getRoot()
          .getFirstChild()!
          .insertAfter($createParagraphNode().append($createTextNode('new')));
      },
      { discrete: true },
    );
    await act(async () => {});
    const ids = editor.getEditorState().read(() =>
      $getRoot()
        .getChildren()
        .map((child) => $getState(child, blockIdState)),
    );
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(3);
  });
});
