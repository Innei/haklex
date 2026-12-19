// @vitest-environment happy-dom
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $createRangeSelection,
  $getRoot,
  $isTextNode,
  $setSelection,
  type LexicalEditor,
} from 'lexical';
import { act, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EditorSurfaceHost } from '../src/components/EditorSurfaceHost';
import { type BlockLocator, getBlockLocator, useBlockLocator } from '../src/context/BlockLocator';
import { EditorSurfaceProvider } from '../src/context/EditorSurface';
import type { EditorRecycler } from '../src/virtualization/controller';
import { VirtualizationPlugin } from '../src/virtualization/VirtualizationPlugin';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const BLOCKS = 60;
const BLOCK_HEIGHT = 100;
const VIEWPORT_HEIGHT = 600;

const paragraph = (id: string, text: string) => ({
  type: 'paragraph',
  version: 1,
  format: '',
  indent: 0,
  direction: null,
  $: { blockId: id },
  children: [{ type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' }],
});
const documentState = JSON.stringify({
  root: {
    type: 'root',
    version: 1,
    format: '',
    indent: 0,
    direction: null,
    children: Array.from({ length: BLOCKS }, (_, i) => paragraph(`b${i}`, `Text ${i}`)),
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

// Lets a test report a resize to every observer (the recycler measures on resize).
const observers = new Set<ResizeObserverCallback>();
class FakeResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {
    observers.add(callback);
  }
  observe() {}
  unobserve() {}
  disconnect() {
    observers.delete(this.callback);
  }
}

let master: LexicalEditor;
let inside: BlockLocator | null = null;
let outside: Array<BlockLocator | null> = [];
let roots: Root[] = [];

function CaptureMaster() {
  const [editor] = useLexicalComposerContext();
  useLayoutEffect(() => {
    master = editor;
  });
  return null;
}
function InsideProbe() {
  const locator = useBlockLocator();
  useLayoutEffect(() => {
    inside = locator;
  });
  return null;
}
function OutsideProbe({ editor }: { editor: LexicalEditor }) {
  outside.push(useBlockLocator(editor));
  return null;
}
function Fixture({ virtual }: { virtual: boolean }) {
  return (
    <LexicalComposer
      initialConfig={{
        namespace: 'block-locator-test',
        editorState: documentState,
        onError: (error) => {
          throw error;
        },
      }}
    >
      <EditorSurfaceProvider>
        <CaptureMaster />
        <InsideProbe />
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
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

async function render(virtual: boolean) {
  const root = createRoot(viewport.appendChild(document.createElement('div')));
  roots.push(root);
  await act(async () => root.render(<Fixture virtual={virtual} />));
  for (let i = 0; i < 50 && getBlockLocator(master)?.virtual !== virtual; i++) await settle(10);
  await settle();
  return {
    root,
    locator: getBlockLocator(master)!,
    rerender: (next: boolean) => act(async () => root.render(<Fixture virtual={next} />)),
  };
}
const contentElement = (virtual: boolean) =>
  virtual
    ? document.querySelector<HTMLElement>('[data-virtual-editor]')!.parentElement!
    : master.getRootElement()!;
const measuredOffset = (locator: BlockLocator, id: string, virtual: boolean) =>
  locator.element(id)!.getBoundingClientRect().top -
  contentElement(virtual).getBoundingClientRect().top;

beforeEach(() => {
  heights.clear();
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return new DOMRect(0, topOf(this), 800, this === viewport ? VIEWPORT_HEIGHT : heightOf(this));
  });
  viewport = document.createElement('div');
  Object.defineProperty(viewport, 'clientHeight', { value: VIEWPORT_HEIGHT });
  document.body.append(viewport);
});
afterEach(() => {
  act(() => roots.forEach((root) => root.unmount()));
  roots = [];
  inside = null;
  outside = [];
  observers.clear();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe.each([
  ['standard', false],
  ['virtualized', true],
] as const)('block locator on the %s surface', (_, virtual) => {
  it('finds a mounted block, its editor and nothing for an unknown id', async () => {
    const { locator } = await render(virtual);
    expect(locator.virtual).toBe(virtual);
    expect(inside).toBe(locator);
    const first = locator.element('b1');
    expect(first?.textContent).toBe('Text 1');
    const editor = locator.editorOf('b1');
    expect(
      editor?.getElementByKey(editor.read(() => $getRoot().getChildAtIndex(0)!.getKey())),
    ).toBe(virtual ? first : locator.element('b0'));
    expect(editor === master).toBe(!virtual);
    expect(locator.element('missing')).toBeNull();
    expect(locator.editorOf('missing')).toBeNull();
    expect(locator.offset('missing')).toBeNull();
    await expect(locator.reveal('missing')).resolves.toBeNull();
    // Only the virtualized surface leaves far blocks unmounted.
    expect(locator.element('b50') === null).toBe(virtual);
    expect(locator.editorOf('b50') === null).toBe(virtual);
  });

  it('places blocks down the document and measures them once mounted', async () => {
    const { locator } = await render(virtual);
    const offsets = ['b0', 'b5', 'b30', 'b50'].map((id) => locator.offset(id)!);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
    expect(new Set(offsets).size).toBe(offsets.length);
    expect(locator.offset('b2')).toBe(measuredOffset(locator, 'b2', virtual));
    expect(locator.offset('b40')).toBe(40 * BLOCK_HEIGHT);

    heights.set('Text 40', 260);
    await act(() => locator.reveal('b40'));
    expect(locator.offset('b40')).toBe(measuredOffset(locator, 'b40', virtual));
    expect(locator.offset('b41')! - locator.offset('b40')!).toBe(260);
  });

  it('reveals a block, resolving with its element once it is mounted', async () => {
    const scrolled = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
    const { locator } = await render(virtual);
    // Taller than estimated: centring on the estimate is off until the block is measured.
    heights.set('Text 45', 260);
    let revealed: HTMLElement | null = null;
    await act(async () => {
      revealed = await locator.reveal('b45', { block: 'center' });
    });
    expect(revealed).not.toBeNull();
    expect(revealed!.textContent).toBe('Text 45');
    expect(revealed!.isConnected).toBe(true);
    if (virtual) {
      // Centred: the block's middle sits at the middle of the viewport.
      expect(viewport.scrollTop).toBe(45 * BLOCK_HEIGHT - (VIEWPORT_HEIGHT - 260) / 2);
      expect(document.activeElement).toBe(document.body);
    } else {
      expect(scrolled).toHaveBeenCalledWith({ block: 'center', behavior: undefined });
    }
    await settle();
    expect(locator.element('b45')).toBe(revealed);
  });

  it('reveals a block that measuring the landing pushed out of view again', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
    const { locator } = await render(virtual);
    // The blocks around the first landing measure far taller than estimated, so b45 ends up
    // viewports below it, unmounted, until reveal scrolls again.
    for (const i of [41, 42, 43, 44]) heights.set(`Text ${i}`, 1500);
    let revealed: HTMLElement | null = null;
    await act(async () => {
      revealed = await locator.reveal('b45', { block: 'center' });
    });
    expect(revealed?.textContent).toBe('Text 45');
    expect(locator.element('b45')).toBe(revealed);
  });

  it('notifies subscribers when blocks mount or change height', async () => {
    const { locator } = await render(virtual);
    const listener = vi.fn();
    const unsubscribe = locator.subscribe(listener);

    heights.set('Text 0', 250);
    await act(async () => observers.forEach((callback) => callback([], {} as ResizeObserver)));
    await settle();
    expect(listener).toHaveBeenCalled();
    expect(locator.offset('b1')).toBe(250);

    listener.mockClear();
    if (virtual) {
      await act(async () => {
        viewport.scrollTop = 3000;
        viewport.dispatchEvent(new Event('scroll'));
      });
      await settle();
      expect(locator.element('b31')).not.toBeNull();
    } else {
      await act(async () =>
        master.update(
          () => {
            const text = $getRoot().getFirstDescendant();
            if ($isTextNode(text)) text.setTextContent('Edited');
          },
          { discrete: true },
        ),
      );
    }
    expect(listener).toHaveBeenCalled();

    unsubscribe();
    listener.mockClear();
    heights.set('Text 0', 300);
    await act(async () => observers.forEach((callback) => callback([], {} as ResizeObserver)));
    await settle();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('block locator under virtualization', () => {
  it('finds a block inside an island that holds several rows', async () => {
    const { locator } = await render(true);
    const canvas = document.querySelector('[data-virtual-editor]') as HTMLElement & {
      virtualEditor: EditorRecycler;
    };
    const controller = canvas.virtualEditor;
    const slot = controller.pool.slots.find((item) => item.active && item.index === 0)!;
    // An island stays merged while a selection spans its rows, as when a drag extends one.
    await act(async () => {
      controller.extendIsland(slot, 2, true);
      controller.island(slot).editor.update(
        () => {
          const first = $getRoot().getFirstDescendant()!;
          const last = $getRoot().getLastDescendant()!;
          const selection = $createRangeSelection();
          selection.anchor.set(first.getKey(), 0, 'text');
          selection.focus.set(last.getKey(), last.getTextContentSize(), 'text');
          $setSelection(selection);
        },
        { discrete: true },
      );
    });
    await settle();
    expect(controller.island(slot).ids).toEqual(['b0', 'b1', 'b2']);
    const island = controller.island(slot).editor;
    expect(locator.editorOf('b2')).toBe(island);
    expect(locator.editorOf('b0')).toBe(island);
    expect(locator.element('b2')?.textContent).toBe('Text 2');
    expect(locator.element('b2')?.parentElement).toBe(island.getRootElement());
    expect(locator.offset('b2')).toBe(2 * BLOCK_HEIGHT);
  });

  it('is reachable by document editor outside the tree and follows surface swaps', async () => {
    const { rerender } = await render(false);
    const standard = getBlockLocator(master);
    expect(standard?.virtual).toBe(false);

    const probe = createRoot(document.createElement('div'));
    roots.push(probe);
    await act(async () => probe.render(<OutsideProbe editor={master} />));
    expect(outside.at(-1)).toBe(standard);

    await rerender(true);
    for (let i = 0; i < 50 && !getBlockLocator(master)?.virtual; i++) await settle(10);
    const virtual = getBlockLocator(master);
    expect(virtual?.virtual).toBe(true);
    expect(outside.at(-1)).toBe(virtual);
    expect(inside).toBe(virtual);

    await rerender(false);
    expect(getBlockLocator(master)?.virtual).toBe(false);
    expect(outside.at(-1)).toBe(getBlockLocator(master));

    act(() => roots.shift()!.unmount());
    expect(getBlockLocator(master)).toBeNull();
    expect(outside.at(-1)).toBeNull();
  });
});
