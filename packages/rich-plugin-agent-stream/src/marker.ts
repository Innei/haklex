import { $getNodeByKey, type EditorState, type LexicalEditor, type NodeKey } from 'lexical';

import { clearRanges, publishRanges, supportsHighlights, textRange } from './dom';
import type { RevealSegment } from './plan';
import * as styles from './styles.css';
import { CHANGED_HIGHLIGHTS } from './styles.css';

const ENTER_MS = 240;
const ENTER_STAGGER_MS = 80;
const ENTER_MAX_DELAY_MS = 360;
const ENTER_EASING = 'cubic-bezier(0.2, 0, 0, 1)';
const FLASH_STEPS_MS = [1200, 300, 300];
const GUTTER_GAP = 12;

export interface ChangeMarker {
  clear: () => void;
  dispose: () => void;
  mark: (prev: EditorState, next: EditorState, segments: RevealSegment[]) => number;
  reposition: () => void;
}

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createChangeMarker(editor: LexicalEditor): ChangeMarker {
  const owner = {};
  const canHighlight = supportsHighlights();
  const marks = new Map<NodeKey, HTMLDivElement>();
  let flashTimers: ReturnType<typeof setTimeout>[] = [];

  const showTier = (ranges: Range[], tier: number) => {
    CHANGED_HIGHLIGHTS.forEach((name, index) =>
      publishRanges(owner, name, index === tier ? ranges : []),
    );
  };

  const clearFlash = () => {
    flashTimers.forEach(clearTimeout);
    flashTimers = [];
    if (canHighlight) clearRanges(owner);
  };

  const flash = (ranges: Range[]) => {
    if (!canHighlight || ranges.length === 0) return;
    showTier(ranges, 0);
    let at = 0;
    FLASH_STEPS_MS.forEach((ms, tier) => {
      at += ms;
      flashTimers.push(setTimeout(() => showTier(ranges, tier + 1), at));
    });
  };

  const removeMark = (key: NodeKey) => {
    marks.get(key)?.remove();
    marks.delete(key);
  };

  const place = (key: NodeKey, mark: HTMLDivElement) => {
    const element = editor.getElementByKey(key);
    const host = editor.getRootElement()?.parentElement;
    if (!element?.isConnected || !host) {
      removeMark(key);
      return;
    }
    if (mark.parentElement !== host) host.append(mark);
    const origin = (mark.offsetParent as HTMLElement | null) ?? document.body;
    const base = origin.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const left = box.left - base.left - origin.clientLeft + origin.scrollLeft - GUTTER_GAP;
    const top = box.top - base.top - origin.clientTop + origin.scrollTop;
    mark.style.transform = `translate(${left}px, ${top}px)`;
    mark.style.height = `${box.height}px`;
  };

  const clear = () => {
    clearFlash();
    for (const key of marks.keys()) removeMark(key);
  };

  const reposition = () => {
    for (const [key, mark] of marks) place(key, mark);
  };

  const enter = (keys: NodeKey[]) => {
    const animate = !prefersReducedMotion();
    let settle = 0;
    keys.forEach((key, index) => {
      const delay = Math.min(index * ENTER_STAGGER_MS, ENTER_MAX_DELAY_MS);
      settle = delay + ENTER_MS;
      if (!animate) return;
      for (const target of [editor.getElementByKey(key), marks.get(key)]) {
        if (typeof target?.animate !== 'function') continue;
        target.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: ENTER_MS,
          delay,
          easing: ENTER_EASING,
          fill: 'backwards',
        });
      }
    });
    return settle;
  };

  let resizeObserver: ResizeObserver | null = null;
  const unregisterRoot = editor.registerRootListener((root) => {
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (root && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(reposition);
      resizeObserver.observe(root);
    }
  });
  window.addEventListener('resize', reposition);

  return {
    clear,
    mark(prev, next, segments) {
      clear();
      const keys = [...new Set(segments.map((segment) => segment.blockKey))];
      for (const key of keys) {
        const mark = document.createElement('div');
        mark.className = styles.mark;
        mark.dataset.agentStreamMark = key;
        mark.setAttribute('aria-hidden', 'true');
        marks.set(key, mark);
        place(key, mark);
      }
      flash(
        segments.flatMap((segment) => {
          if (segment.kind !== 'text') return [];
          const range = textRange(editor, segment.blockKey, segment.from, segment.to);
          return range ? [range] : [];
        }),
      );
      const fresh = prev.read(() => keys.filter((key) => $getNodeByKey(key) === null));
      return enter(fresh);
    },
    reposition,
    dispose() {
      clear();
      resizeObserver?.disconnect();
      unregisterRoot();
      window.removeEventListener('resize', reposition);
    },
  };
}
