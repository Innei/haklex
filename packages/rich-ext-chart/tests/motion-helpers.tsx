import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ChartView } from '../src/ChartView';
import { MotionContext, type MotionSettings } from '../src/motion/context';
import type { ChartSpec } from '../src/types';

export function motionHarness() {
  let t = 0;
  let next = 0;
  let queue = new Map<number, () => void>();
  const clock = {
    now: () => t,
    frame: (cb: () => void) => {
      queue.set(++next, cb);
      return next;
    },
    cancel: (id: number) => {
      queue.delete(id);
    },
  };
  const settings: MotionSettings = { enabled: true, scale: 1, clock, visible: () => true };
  let root: Root | null = null;
  let host: HTMLElement | null = null;
  const wrap = (node: ReactNode, enabled = true) => (
    <MotionContext value={enabled ? settings : { ...settings, enabled: false }}>
      {node}
    </MotionContext>
  );
  return {
    draw(spec: ChartSpec, enabled = true) {
      if (!host) {
        host = document.createElement('div');
        document.body.append(host);
        root = createRoot(host);
      }
      act(() => root!.render(wrap(<ChartView hideToggle fill={false} spec={spec} />, enabled)));
      return host;
    },
    advance(ms: number) {
      t += ms;
      const run = [...queue.values()];
      queue = new Map();
      act(() => run.forEach((cb) => cb()));
    },
    host: () => host!,
    unmount() {
      act(() => root?.unmount());
      host?.remove();
      root = null;
      host = null;
    },
  };
}

const ids = (html: string) => html.replaceAll(/(line|bar|plot)-clip-[\w-]+/g, 'clip');

export function staticRender(...specs: ChartSpec[]): string {
  const h = motionHarness();
  let html = '';
  for (const spec of specs) html = h.draw(spec, false).innerHTML;
  h.unmount();
  return ids(html);
}

export const normalize = ids;
