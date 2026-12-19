import type { LexicalEditor } from 'lexical';
import { use, useCallback, useSyncExternalStore } from 'react';

import { EditorSurfaceContext } from './EditorSurfaceContext';

/** Addresses top-level blocks by their blockIdState id, whichever surface renders the document. */
export interface BlockLocator {
  /** The editor whose DOM holds the block (an island under virtualization, else the document editor); null when not mounted. */
  editorOf: (blockId: string) => LexicalEditor | null;
  /** The mounted top-level block element for a blockIdState id, or null when not mounted/unknown. */
  element: (blockId: string) => HTMLElement | null;
  /** Top of the block in px from the top of the editor content element: measured when it has been laid out, estimated otherwise; null for an unknown id. */
  offset: (blockId: string) => number | null;
  /** Scroll so the block is visible ('start' default, or 'center'), resolve with its element once mounted and measured (null for an unknown id). */
  reveal: (
    blockId: string,
    options?: { block?: 'start' | 'center'; behavior?: ScrollBehavior },
  ) => Promise<HTMLElement | null>;
  /** Called after the mounted set, block heights or block order change. Returns unsubscribe. */
  subscribe: (listener: () => void) => () => void;
  /** True when the virtualized surface renders the document. */
  readonly virtual: boolean;
}

const locators = new WeakMap<LexicalEditor, BlockLocator>();
const watchers = new WeakMap<LexicalEditor, Set<() => void>>();

/** Install the locator of the surface rendering `editor`; the returned function removes it. */
export function registerBlockLocator(editor: LexicalEditor, locator: BlockLocator) {
  const changed = () => watchers.get(editor)?.forEach((listener) => listener());
  locators.set(editor, locator);
  changed();
  return () => {
    if (locators.get(editor) !== locator) return;
    locators.delete(editor);
    changed();
  };
}

/** Non-hook access by document editor. */
export function getBlockLocator(editor: LexicalEditor): BlockLocator | null {
  return locators.get(editor) ?? null;
}

/** Calls `listener` whenever the locator installed for `editor` is set or removed. Returns unsubscribe. */
export function watchBlockLocator(editor: LexicalEditor, listener: () => void) {
  let set = watchers.get(editor);
  if (!set) {
    set = new Set();
    watchers.set(editor, set);
  }
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

/** Inside RichEditor: the active surface's locator. Outside it: pass the document (master) editor from onEditorReady. Null until a surface has mounted. Re-renders when the surface changes. */
export function useBlockLocator(editor?: LexicalEditor | null): BlockLocator | null {
  const surface = use(EditorSurfaceContext);
  const target = editor === undefined ? (surface?.documentEditor ?? null) : editor;
  const subscribe = useCallback(
    (listener: () => void) => (target ? watchBlockLocator(target, listener) : () => {}),
    [target],
  );
  const read = () => (target ? getBlockLocator(target) : null);
  return useSyncExternalStore(subscribe, read, read);
}
