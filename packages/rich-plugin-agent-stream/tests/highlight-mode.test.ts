// @vitest-environment happy-dom
import { allHeadlessNodes } from '@haklex/rich-headless';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $parseSerializedNode,
  createEditor,
  type LexicalEditor,
} from 'lexical';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { playAgentWrite } from '../src';
import { createAgentStreamPlayer, type PlaybackState } from '../src/player';

class FakeHighlight {
  ranges: Range[];
  constructor(...ranges: Range[]) {
    this.ranges = ranges;
  }
}

const highlights = new Map<string, FakeHighlight>();

function installHighlights() {
  highlights.clear();
  Object.assign(globalThis, { Highlight: FakeHighlight });
  Object.defineProperty(globalThis, 'CSS', { configurable: true, value: { highlights } });
}

beforeEach(() => {
  vi.useFakeTimers();
  installHighlights();
});

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

function setup(options: { mode: 'highlight' | 'reveal' } = { mode: 'highlight' }) {
  const editor = createEditor({
    nodes: allHeadlessNodes,
    onError: (error) => {
      throw error;
    },
  });
  const root = document.createElement('div');
  root.contentEditable = 'true';
  document.body.append(root);
  editor.setRootElement(root);
  editor.update(
    () => {
      $getRoot().append($createParagraphNode().append($createTextNode('existing')));
    },
    { discrete: true },
  );
  const states: PlaybackState[] = [];
  const player = createAgentStreamPlayer(editor, () => ({
    agentName: 'AI',
    backlogSeconds: 6,
    charsPerSecond: 80,
    maxSeconds: 3,
    mode: options.mode,
    onPlaybackChange: (state) => states.push(state),
    scrollContainer: null,
  }));
  disposers.push(() => player.dispose());
  return { editor, root, states };
}

const rangesOf = (name: string) =>
  (highlights.get(name)?.ranges ?? []).map((range) => range.toString());

const changedTiers = () => [1, 2, 3].map((tier) => rangesOf(`agent-stream-changed-${tier}`));

const marks = () => [...document.querySelectorAll<HTMLElement>('[data-agent-stream-mark]')];

function appendParagraph(editor: LexicalEditor, text: string) {
  playAgentWrite(editor, () => {
    $getRoot().append($createParagraphNode().append($createTextNode(text)));
  });
}

const keys = (editor: LexicalEditor) =>
  editor.getEditorState().read(() =>
    $getRoot()
      .getChildren()
      .map((node) => node.getKey()),
  );

describe('createAgentStreamPlayer in highlight mode', () => {
  it('shows the written text at once', () => {
    const { editor } = setup();
    appendParagraph(editor, 'hello world');
    expect(rangesOf('agent-stream-hidden')).toEqual([]);
  });

  it('highlights only the span the agent changed', () => {
    const { editor } = setup();
    playAgentWrite(editor, () => {
      const block = $getRoot().getFirstChild();
      if ($isElementNode(block)) block.clear().append($createTextNode('exist now'));
    });
    expect(changedTiers()).toEqual([[' now'], [], []]);
  });

  it('steps the change highlight down and then clears it', () => {
    const { editor } = setup();
    appendParagraph(editor, 'hello');
    vi.advanceTimersByTime(1300);
    expect(changedTiers()).toEqual([[], ['hello'], []]);
    vi.advanceTimersByTime(300);
    expect(changedTiers()).toEqual([[], [], ['hello']]);
    vi.advanceTimersByTime(300);
    expect(changedTiers()).toEqual([[], [], []]);
  });

  it('puts one gutter mark beside each written block', () => {
    const { editor, root } = setup();
    playAgentWrite(editor, () => {
      $getRoot().append(
        $createParagraphNode().append($createTextNode('one')),
        $createParagraphNode().append($createTextNode('two')),
      );
    });
    expect(marks().map((mark) => mark.dataset.agentStreamMark)).toEqual(keys(editor).slice(1));
    expect(marks().every((mark) => mark.parentElement === root.parentElement)).toBe(true);
  });

  it('keeps the marks until the next agent write moves them', () => {
    const { editor } = setup();
    appendParagraph(editor, 'first');
    vi.advanceTimersByTime(5000);
    expect(marks()).toHaveLength(1);
    appendParagraph(editor, 'second');
    expect(marks().map((mark) => mark.dataset.agentStreamMark)).toEqual([keys(editor).at(-1)]);
  });

  it('drops the mark of a block that is deleted', () => {
    const { editor } = setup();
    appendParagraph(editor, 'gone soon');
    expect(marks()).toHaveLength(1);
    editor.update(
      () => {
        $getRoot().getLastChildOrThrow().remove();
      },
      { discrete: true },
    );
    expect(marks()).toHaveLength(0);
  });

  it('reports playing while the write settles, then stops', () => {
    const { editor, states } = setup();
    appendParagraph(editor, 'long answer '.repeat(40));
    expect(states).toEqual([{ playing: true, blockKey: keys(editor).at(-1) }]);
    vi.advanceTimersByTime(1000);
    expect(states.at(-1)).toEqual({ playing: false, blockKey: null });
    expect(states).toHaveLength(2);
  });

  it('never hides a new decorator block', () => {
    const { editor } = setup();
    playAgentWrite(editor, () => {
      $getRoot().append(
        $parseSerializedNode({ type: 'image', version: 1, src: 'a.jpg', altText: '' } as never),
      );
    });
    expect(editor.getElementByKey(keys(editor).at(-1)!)?.style.visibility).toBe('');
    expect(marks()).toHaveLength(1);
  });

  it('marks blocks in a browser without the Highlight API', () => {
    Reflect.deleteProperty(globalThis, 'Highlight');
    Object.defineProperty(globalThis, 'CSS', { configurable: true, value: {} });
    const { editor } = setup();
    appendParagraph(editor, 'hello');
    expect(marks()).toHaveLength(1);
  });

  it('clears the marks when the next agent write plays as a reveal', () => {
    const options = { mode: 'highlight' as 'highlight' | 'reveal' };
    const { editor } = setup(options);
    appendParagraph(editor, 'marked');
    expect(marks()).toHaveLength(1);
    options.mode = 'reveal';
    appendParagraph(editor, 'revealed');
    expect(marks()).toHaveLength(0);
  });

  it('removes its marks when disposed', () => {
    const { editor } = setup();
    appendParagraph(editor, 'hello');
    expect(marks()).toHaveLength(1);
    disposers.splice(0).forEach((dispose) => dispose());
    expect(marks()).toHaveLength(0);
    expect(changedTiers()).toEqual([[], [], []]);
  });
});
