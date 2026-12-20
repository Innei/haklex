// @vitest-environment happy-dom
import { act, useMemo, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { MotionContext, type MotionSettings } from '../src/motion/context';
import type { Target } from '../src/motion/scene';
import { useScene } from '../src/motion/useScene';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

function fakeClock() {
  let t = 0;
  let queue: (() => void)[] = [];
  return {
    now: () => t,
    frame: (cb: () => void) => {
      queue.push(cb);
      return queue.length;
    },
    cancel: () => {
      queue = [];
    },
    advance(ms: number) {
      t += ms;
      const run = queue;
      queue = [];
      act(() => run.forEach((cb) => cb()));
    },
  };
}

function Probe({ x }: { x: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const target = useMemo<Target>(() => ({ groups: { g: new Map([['a', { p: { x } }]]) } }), [x]);
  const frame = useScene(target, ref);
  return (
    <svg ref={ref}>
      <text data-x={String(frame.g?.get('a')?.p.x)} />
    </svg>
  );
}

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
});

function mount(settings: Partial<MotionSettings>, x: number) {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  const value = { enabled: true, scale: 1, visible: () => true, ...settings } as MotionSettings;
  const draw = (v: number) =>
    act(() =>
      root!.render(
        <MotionContext value={value}>
          <Probe x={v} />
        </MotionContext>,
      ),
    );
  draw(x);
  return draw;
}
const shown = () => Number(host.querySelector('text')!.getAttribute('data-x'));

describe('useScene', () => {
  it('draws the first target at once, then moves to the next over the timing', () => {
    const clock = fakeClock();
    const draw = mount({ clock }, 0);
    expect(shown()).toBe(0);
    draw(100);
    expect(shown()).toBe(0);
    clock.advance(240);
    expect(shown()).toBeGreaterThan(10);
    expect(shown()).toBeLessThan(90);
    clock.advance(240);
    expect(shown()).toBe(100);
  });

  it('jumps when motion is off', () => {
    const clock = fakeClock();
    const draw = mount({ clock, enabled: false }, 0);
    draw(100);
    expect(shown()).toBe(100);
  });

  it('jumps when the chart is not visible', () => {
    const clock = fakeClock();
    const draw = mount({ clock, visible: () => false }, 0);
    draw(100);
    expect(shown()).toBe(100);
  });

  it('a new value mid-move turns from where it is, without snapping back', () => {
    const clock = fakeClock();
    const draw = mount({ clock }, 0);
    draw(100);
    clock.advance(240);
    const mid = shown();
    draw(0);
    expect(shown()).toBeCloseTo(mid);
    clock.advance(480);
    expect(shown()).toBe(0);
  });

  it('scale stretches the move', () => {
    const clock = fakeClock();
    const draw = mount({ clock, scale: 2 }, 0);
    draw(100);
    clock.advance(480);
    expect(shown()).toBeLessThan(100);
    clock.advance(480);
    expect(shown()).toBe(100);
  });
});
