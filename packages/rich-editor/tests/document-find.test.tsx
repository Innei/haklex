// @vitest-environment happy-dom
import { setTimeout as sleep } from 'node:timers/promises';

import { $createLinkNode, LinkNode } from '@lexical/link';
import { $createListItemNode, $createListNode, ListItemNode, ListNode } from '@lexical/list';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $createTableCellNode,
  $createTableNode,
  $createTableRowNode,
  TableCellNode,
  TableNode,
  TableRowNode,
} from '@lexical/table';
import {
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isElementNode,
  $isTextNode,
  $setState,
  createEditor,
  type LexicalEditor,
  type LexicalNode,
  type TextNode,
} from 'lexical';
import { act, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EditorSurfaceHost } from '../src/components/EditorSurfaceHost';
import { getBlockLocator } from '../src/context/BlockLocator';
import { EditorSurfaceProvider } from '../src/context/EditorSurface';
import {
  createDocumentFind,
  type DocumentFind,
  type DocumentFindOptions,
  type DocumentFindSnapshot,
  useDocumentFind,
} from '../src/find';
import { blockIdState } from '../src/plugins/block-id-state';
import { VirtualizationPlugin } from '../src/virtualization/VirtualizationPlugin';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const BLOCKS = 60;
const BLOCK_HEIGHT = 100;
const VIEWPORT_HEIGHT = 600;
/** Rendered text runs down its block 10px a character: a match's box is its block's top plus its offset. */
const CHAR_HEIGHT = 10;

type Run = string | { text: string; format: number };
const BOLD = 1;
const paragraphJson = (id: string, runs: Run[]) => ({
  type: 'paragraph',
  version: 1,
  format: '',
  indent: 0,
  direction: null,
  $: { blockId: id },
  children: runs.map((run) => ({
    type: 'text',
    version: 1,
    text: typeof run === 'string' ? run : run.text,
    format: typeof run === 'string' ? 0 : run.format,
    detail: 0,
    mode: 'normal',
    style: '',
  })),
});
/** Sixty paragraphs `Text i`; `blocks` replaces some by index. */
const documentState = (blocks: Record<number, Run[]>) =>
  JSON.stringify({
    root: {
      type: 'root',
      version: 1,
      format: '',
      indent: 0,
      direction: null,
      children: Array.from({ length: BLOCKS }, (_, i) =>
        paragraphJson(`b${i}`, blocks[i] ?? [`Text ${i}`]),
      ),
    },
  });
const estimateBlockHeight = () => BLOCK_HEIGHT;

// happy-dom has no layout. Blocks stack inside their editable root at BLOCK_HEIGHT unless
// `heights` overrides one by its text; recycler slots sit at their translateY; the viewport scrolls.
let viewport: HTMLDivElement;
const heights = new Map<string, number>();
const isEditable = (element: Element | null) => !!element?.hasAttribute('contenteditable');
function heightOf(element: Element): number {
  if (isEditable(element.parentElement))
    return heights.get(element.textContent ?? '') ?? BLOCK_HEIGHT;
  if (isEditable(element)) return [...element.children].reduce((sum, c) => sum + heightOf(c), 0);
  return 0;
}
function topOf(element: Element): number {
  const parent = element.parentElement;
  if (element === viewport || !parent) return 0;
  let top = topOf(parent) - (parent === viewport ? viewport.scrollTop : 0);
  const shift = /translateY\((-?[\d.]+)px\)/.exec((element as HTMLElement).style.transform);
  if (shift) top += Number(shift[1]);
  if (isEditable(parent))
    for (
      let sibling = element.previousElementSibling;
      sibling;
      sibling = sibling.previousElementSibling
    )
      top += heightOf(sibling);
  return top;
}
function topLevelBlock(node: Node): HTMLElement | null {
  for (let element = node.parentElement; element; element = element.parentElement)
    if (isEditable(element.parentElement)) return element;
  return null;
}
function rangeBox(range: Range): DOMRect {
  const block = topLevelBlock(range.startContainer);
  if (!block) return new DOMRect(0, 0, 0, 0);
  const before = document.createRange();
  before.setStart(block, 0);
  before.setEnd(range.startContainer, range.startOffset);
  return new DOMRect(0, topOf(block) + before.toString().length * CHAR_HEIGHT, 60, 20);
}

class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
class FakeHighlight {
  priority = 0;
  ranges: Range[];
  constructor(...ranges: Range[]) {
    this.ranges = ranges;
  }
}
const highlights = new Map<string, FakeHighlight>();
const shown = (name: string) =>
  (highlights.get(name)?.ranges ?? []).map((range) => range.toString());
const currentRange = () => highlights.get('haklex-find-current')?.ranges[0] ?? null;

let master: LexicalEditor;
let roots: Root[] = [];
const finds: DocumentFind[] = [];

function CaptureMaster() {
  const [editor] = useLexicalComposerContext();
  useLayoutEffect(() => {
    master = editor;
  });
  return null;
}
function Fixture({ virtual, state }: { virtual: boolean; state: string }) {
  return (
    <LexicalComposer
      initialConfig={{
        namespace: 'document-find-test',
        editorState: state,
        onError: (error) => {
          throw error;
        },
      }}
    >
      <EditorSurfaceProvider>
        <CaptureMaster />
        <EditorSurfaceHost />
        {virtual && (
          <VirtualizationPlugin
            estimateBlockHeight={estimateBlockHeight}
            overscan={0}
            preserveCapacity={0}
            scrollContainer={viewport}
          />
        )}
      </EditorSurfaceProvider>
    </LexicalComposer>
  );
}

const settle = (ms = 40) =>
  act(async () => {
    await sleep(ms);
  });

async function render(virtual: boolean, blocks: Record<number, Run[]> = {}) {
  const root = createRoot(viewport.appendChild(document.createElement('div')));
  roots.push(root);
  await act(async () => root.render(<Fixture state={documentState(blocks)} virtual={virtual} />));
  for (let i = 0; i < 50 && getBlockLocator(master)?.virtual !== virtual; i++) await settle(10);
  await settle();
  return getBlockLocator(master)!;
}
function find(editor: LexicalEditor, options: DocumentFindOptions = {}) {
  const created = createDocumentFind(editor, { settleMs: 0, ...options });
  finds.push(created);
  return created;
}
async function scrollViewport(top: number) {
  await act(async () => {
    viewport.scrollTop = top;
    viewport.dispatchEvent(new Event('scroll'));
  });
  await settle();
}
const inViewport = (range: Range | null) => {
  const box = range!.getBoundingClientRect();
  return box.top >= 0 && box.bottom <= VIEWPORT_HEIGHT;
};

beforeEach(() => {
  heights.clear();
  highlights.clear();
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal('Highlight', FakeHighlight);
  // happy-dom has no highlight registry; CSS keeps its own members through the prototype.
  vi.stubGlobal('CSS', Object.assign(Object.create(globalThis.CSS), { highlights }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return new DOMRect(0, topOf(this), 800, this === viewport ? VIEWPORT_HEIGHT : heightOf(this));
  });
  vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (this: Range) {
    return rangeBox(this);
  });
  vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
  viewport = document.createElement('div');
  viewport.style.overflowY = 'auto';
  Object.defineProperty(viewport, 'clientHeight', { value: VIEWPORT_HEIGHT });
  Object.defineProperty(viewport, 'scrollHeight', { value: 100 * VIEWPORT_HEIGHT });
  document.body.append(viewport);
});
afterEach(() => {
  for (const one of finds.splice(0)) one.dispose();
  act(() => roots.forEach((root) => root.unmount()));
  roots = [];
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const NEEDLE_SPLIT: Run[] = ['a Nee', { text: 'dle', format: BOLD }, ' here'];

describe.each([
  ['standard', false],
  ['virtualized', true],
] as const)('document find on the %s surface', (_, virtual) => {
  it('counts matches in blocks that are not mounted and reveals and marks one on move', async () => {
    const locator = await render(virtual, { 0: NEEDLE_SPLIT, 59: ['last needle'] });
    expect(locator.element('b59') === null).toBe(virtual);
    const documentFind = find(master);
    const changes = vi.fn();
    documentFind.subscribe(changes);

    documentFind.setQuery('needle');
    expect(documentFind.getSnapshot().query).toBe('needle');
    await vi.waitFor(() =>
      expect(documentFind.getSnapshot()).toEqual({ query: 'needle', total: 2, current: 0 }),
    );
    expect(changes).toHaveBeenCalled();
    // Split over plain and bold text, it is still one match, marked across both.
    await vi.waitFor(() => expect(shown('haklex-find-current')).toEqual(['Needle']));
    expect(shown('haklex-find')).toEqual(virtual ? ['Needle'] : ['Needle', 'needle']);

    act(() => documentFind.move(1));
    expect(documentFind.getSnapshot().current).toBe(1);
    await vi.waitFor(() => expect(shown('haklex-find-current')).toEqual(['needle']));
    expect(locator.element('b59')!.contains(currentRange()!.startContainer)).toBe(true);
    expect(inViewport(currentRange())).toBe(true);

    act(() => documentFind.move(1));
    expect(documentFind.getSnapshot().current).toBe(0);
    await vi.waitFor(() => expect(shown('haklex-find-current')).toEqual(['Needle']));
    act(() => documentFind.move(-1));
    expect(documentFind.getSnapshot().current).toBe(1);
  });

  it('follows an edit and keeps the current match', async () => {
    const locator = await render(virtual, { 0: NEEDLE_SPLIT, 59: ['last needle'] });
    const documentFind = find(master);
    documentFind.setQuery('needle');
    await vi.waitFor(() => expect(documentFind.getSnapshot().total).toBe(2));
    act(() => documentFind.move(1));
    await vi.waitFor(() => expect(shown('haklex-find-current')).toEqual(['needle']));

    await act(async () =>
      master.update(
        () => {
          const block = $getRoot().getChildAtIndex(5);
          if (!$isElementNode(block)) throw new Error('b5 is a paragraph');
          block.append($createTextNode(' with a needle and a NEEDLE'));
        },
        { discrete: true },
      ),
    );
    await vi.waitFor(() => expect(documentFind.getSnapshot().total).toBe(4));
    expect(documentFind.getSnapshot().current).toBe(3);
    await vi.waitFor(() =>
      expect(locator.element('b59')!.contains(currentRange()!.startContainer)).toBe(true),
    );
    if (!virtual) await vi.waitFor(() => expect(shown('haklex-find')).toContain('NEEDLE'));
  });

  it("starts a new query at the first match at or below the top of the reader's view", async () => {
    await render(virtual, {
      2: ['needle thread'],
      20: ['needle'],
      33: ['needle'],
      45: ['thread'],
      50: ['needle thread'],
    });
    await scrollViewport(3000);
    const documentFind = find(master);
    documentFind.setQuery('needle');
    await vi.waitFor(() => expect(documentFind.getSnapshot().total).toBe(4));
    // b33 is mounted and in view.
    expect(documentFind.getSnapshot().current).toBe(2);
    await vi.waitFor(() => expect(inViewport(currentRange())).toBe(true));

    // Below the view only an unmounted block (under virtualization) holds a match.
    documentFind.setQuery('thread');
    await vi.waitFor(() => expect(documentFind.getSnapshot().total).toBe(3));
    expect(documentFind.getSnapshot().current).toBe(1);
    await vi.waitFor(() => expect(shown('haklex-find-current')).toEqual(['thread']));
    expect(inViewport(currentRange())).toBe(true);
  });

  // The inset keeps matches clear of a sticky header when showing them; it does not make the
  // reader's view start lower, or a reader at the top of the document would skip its first match.
  it('starts at the first match for a reader at the top of the document, whatever the inset', async () => {
    await render(virtual, { 0: ['needle'], 3: ['needle'] });
    const documentFind = find(master, { inset: { top: 96, bottom: 64 } });
    documentFind.setQuery('needle');
    await vi.waitFor(() => expect(documentFind.getSnapshot().total).toBe(2));
    expect(documentFind.getSnapshot().current).toBe(0);
  });

  it('brings each match of a block taller than the viewport into view', async () => {
    const gap = ' '.repeat(294);
    const tall = `needle${gap}needle${gap}needle`;
    heights.set(tall, tall.length * CHAR_HEIGHT + 20);
    await render(virtual, { 0: NEEDLE_SPLIT, 5: [tall], 59: ['last needle'] });
    const documentFind = find(master);
    documentFind.setQuery('needle');
    await vi.waitFor(() => expect(documentFind.getSnapshot().total).toBe(5));
    expect(documentFind.getSnapshot().current).toBe(0);

    for (const at of [1, 2, 3]) {
      act(() => documentFind.move(1));
      expect(documentFind.getSnapshot().current).toBe(at);
      await vi.waitFor(() => {
        expect(topLevelBlock(currentRange()!.startContainer)?.textContent).toBe(tall);
        expect(inViewport(currentRange())).toBe(true);
      });
    }
    // Each match took its own scroll: the last one sits in the middle of the viewport.
    const box = currentRange()!.getBoundingClientRect();
    expect(box.top + box.height / 2).toBe(VIEWPORT_HEIGHT / 2);
  });

  it('shows only the latest of moves asked for in a row', async () => {
    const locator = await render(virtual, {
      10: ['needle'],
      30: ['needle'],
      50: ['needle'],
      55: ['needle'],
    });
    const documentFind = find(master);
    documentFind.setQuery('needle');
    await vi.waitFor(() => expect(documentFind.getSnapshot().total).toBe(4));
    await vi.waitFor(() => expect(currentRange()).not.toBeNull());
    expect(locator.element('b10')!.contains(currentRange()!.startContainer)).toBe(true);
    const reveal = vi.spyOn(locator, 'reveal');

    act(() => {
      documentFind.move(1);
      documentFind.move(1);
      documentFind.move(1);
    });
    expect(documentFind.getSnapshot().current).toBe(3);
    await vi.waitFor(() => {
      expect(locator.element('b55')?.contains(currentRange()!.startContainer)).toBe(true);
      expect(inViewport(currentRange())).toBe(true);
    });
    expect(reveal.mock.calls.map(([id]) => id)).toEqual(virtual ? ['b55'] : []);
  });

  it('removes both highlights on dispose and stops following the document', async () => {
    await render(virtual, { 0: NEEDLE_SPLIT, 59: ['last needle'] });
    const documentFind = find(master);
    const changes = vi.fn();
    documentFind.subscribe(changes);
    documentFind.setQuery('needle');
    await vi.waitFor(() => expect(shown('haklex-find')).not.toEqual([]));
    expect(highlights.has('haklex-find-current')).toBe(true);

    documentFind.dispose();
    expect(highlights.has('haklex-find')).toBe(false);
    expect(highlights.has('haklex-find-current')).toBe(false);
    changes.mockClear();
    await act(async () =>
      master.update(() => $getRoot().getFirstChildOrThrow().remove(), { discrete: true }),
    );
    await settle();
    expect(changes).not.toHaveBeenCalled();
    expect(highlights.size).toBe(0);
  });
});

describe('useDocumentFind', () => {
  let result: (DocumentFindSnapshot & Pick<DocumentFind, 'setQuery' | 'move'>) | null = null;
  function Probe({ editor, active }: { editor: LexicalEditor | null; active: boolean }) {
    const found = useDocumentFind(editor, active, {
      settleMs: 0,
      highlights: { all: 'mine', current: 'mine-current' },
    });
    useLayoutEffect(() => {
      result = found;
    });
    return null;
  }

  it('finds while active, under the given highlight names, and clears when inactive', async () => {
    await render(false, { 0: NEEDLE_SPLIT, 59: ['last needle'] });
    const root = createRoot(document.createElement('div'));
    roots.push(root);
    await act(async () => root.render(<Probe active={false} editor={master} />));
    expect(result).toBeNull();
    await act(async () => root.render(<Probe active editor={null} />));
    expect(result).toBeNull();

    await act(async () => root.render(<Probe active editor={master} />));
    expect(result).toMatchObject({ query: '', total: 0, current: -1 });
    act(() => result!.setQuery('needle'));
    await vi.waitFor(() => expect(result).toMatchObject({ query: 'needle', total: 2, current: 0 }));
    act(() => result!.move(1));
    expect(result!.current).toBe(1);
    await vi.waitFor(() => expect(shown('mine-current')).toEqual(['needle']));

    await act(async () => root.render(<Probe active={false} editor={master} />));
    expect(result).toBeNull();
    expect(highlights.size).toBe(0);
  });
});

describe('document find over the editor state', () => {
  function newEditor() {
    return createEditor({
      namespace: 'document-find-headless',
      nodes: [LinkNode, ListNode, ListItemNode, TableNode, TableRowNode, TableCellNode],
      onError: (error) => {
        throw error;
      },
    });
  }
  const block = <T extends LexicalNode>(id: string, node: T): T => {
    $setState(node, blockIdState, id);
    return node;
  };
  const paragraph = (...children: LexicalNode[]) => $createParagraphNode().append(...children);
  const text = (value: string, format?: 'bold' | 'code' | 'italic'): TextNode => {
    const node = $createTextNode(value);
    if (format) node.toggleFormat(format);
    return node;
  };
  function fill(editor: LexicalEditor, build: () => LexicalNode[]) {
    editor.update(
      () =>
        $getRoot()
          .clear()
          .append(...build()),
      { discrete: true },
    );
  }
  async function total(documentFind: DocumentFind, query: string) {
    documentFind.setQuery(query);
    await vi.waitFor(() => expect(documentFind.getSnapshot().query).toBe(query));
    await sleep(20);
    return documentFind.getSnapshot().total;
  }

  it('counts a match split over bold, italic, inline code and a link once, whatever its case', async () => {
    const editor = newEditor();
    fill(editor, () => [
      block(
        'a',
        paragraph(
          text('find the Nee'),
          text('dl', 'bold'),
          $createLinkNode('https://example.com/').append(text('e', 'italic')),
          text(' and '),
          text('NEEDLE', 'code'),
        ),
      ),
    ]);
    const documentFind = find(editor);
    expect(await total(documentFind, 'needle')).toBe(2);
    expect(documentFind.getSnapshot().current).toBe(0);
  });

  it('searches list items and table cells, never running from one line into the next', async () => {
    const editor = newEditor();
    fill(editor, () => [
      block(
        'list',
        $createListNode('bullet').append(
          $createListItemNode().append(text('alpha one')),
          $createListItemNode().append(
            text('two '),
            $createListNode('bullet').append($createListItemNode().append(text('alpha nested'))),
          ),
        ),
      ),
      block(
        'table',
        $createTableNode().append(
          $createTableRowNode().append(
            $createTableCellNode().append(paragraph(text('cell alpha'))),
            $createTableCellNode().append(paragraph(text('one'))),
          ),
        ),
      ),
      block('lines', paragraph(text('alpha'), $createLineBreakNode(), text('one'))),
    ]);
    const documentFind = find(editor);
    expect(await total(documentFind, 'alpha')).toBe(4);
    expect(await total(documentFind, 'alpha one')).toBe(1);
    expect(await total(documentFind, 'one two')).toBe(0);
    expect(await total(documentFind, 'alphaone')).toBe(0);
    expect(await total(documentFind, 'onetwo')).toBe(0);
    expect(documentFind.getSnapshot().current).toBe(-1);
  });

  it('follows edits, added and removed blocks, and a whole earlier state put back', async () => {
    const editor = newEditor();
    fill(editor, () => [
      block('a', paragraph(text('needle'))),
      block('b', paragraph(text('hay'))),
      block('c', paragraph(text('hay needle'))),
    ]);
    const earlier = editor.getEditorState();
    const documentFind = find(editor);
    expect(await total(documentFind, 'needle')).toBe(2);
    const count = () => documentFind.getSnapshot().total;

    editor.update(
      () => {
        const b = $getRoot().getChildAtIndex(1);
        const words = $isElementNode(b) ? b.getFirstChild() : null;
        if (!$isTextNode(words)) throw new Error('block b holds one text node');
        words.setTextContent('hay needle needle');
      },
      { discrete: true },
    );
    await vi.waitFor(() => expect(count()).toBe(4));

    editor.update(
      () => {
        $getRoot().getFirstChildOrThrow().remove();
        $getRoot().append(block('d', paragraph(text('last needle'))));
      },
      { discrete: true },
    );
    await vi.waitFor(() => expect(count()).toBe(4));
    editor.update(() => $getRoot().getChildAtIndex(1)!.remove(), { discrete: true });
    await vi.waitFor(() => expect(count()).toBe(3));

    // History puts back a whole earlier state: the same node keys, older text.
    editor.setEditorState(earlier);
    await vi.waitFor(() => expect(count()).toBe(2));
  });
});
