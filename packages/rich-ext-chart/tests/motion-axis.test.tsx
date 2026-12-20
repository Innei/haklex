// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { buildYAxis } from '../src/layout';
import { MotionContext, type MotionSettings } from '../src/motion/context';
import { YGrid } from '../src/parts';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

describe('buildYAxis', () => {
  it('holds the current domain while the data still fills most of it', () => {
    expect(buildYAxis(0, 70, undefined, false, undefined, [0, 100]).domain).toEqual([0, 100]);
    expect(buildYAxis(0, 30, undefined, false, undefined, [0, 100]).domain).not.toEqual([0, 100]);
  });
  it('uses steps of 1, 2, 2.5 and 5', () => {
    expect(buildYAxis(0, 90, undefined, false).ticks).toEqual([0, 25, 50, 75, 100]);
  });
});

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
});

describe('YGrid', () => {
  it('fades leaving ticks out and arriving ticks in while the scale moves', () => {
    let t = 0;
    let queue: (() => void)[] = [];
    const clock = {
      now: () => t,
      frame: (cb: () => void) => queue.push(cb),
      cancel: () => {
        queue = [];
      },
    };
    const advance = (ms: number) => {
      t += ms;
      const run = queue;
      queue = [];
      act(() => run.forEach((cb) => cb()));
    };
    const settings = { enabled: true, scale: 1, clock, visible: () => true } as MotionSettings;
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    const draw = (max: number) => {
      const axis = buildYAxis(0, max, undefined, false);
      act(() =>
        root!.render(
          <MotionContext value={settings}>
            <svg>
              <YGrid axis={axis} left={40} right={300} y={(v) => 200 - v} />
            </svg>
          </MotionContext>,
        ),
      );
    };
    const tick = (v: string) => host.querySelector(`[data-tick="${v}"]`);
    draw(90);
    expect(tick('25')).not.toBeNull();
    draw(180);
    advance(200);
    expect(Number(tick('25')!.getAttribute('opacity'))).toBeLessThan(1);
    expect(tick('150')).not.toBeNull();
    expect(Number(tick('150')!.getAttribute('opacity'))).toBeLessThan(1);
    advance(600);
    expect(tick('25')).toBeNull();
    expect(Number(tick('150')!.getAttribute('opacity'))).toBe(1);
  });
});
