// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { ChartSpec } from '../src/types';
import { motionHarness, normalize, staticRender } from './motion-helpers';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

let h = motionHarness();
afterEach(() => {
  h.unmount();
  h = motionHarness();
});

const radar = (data: Record<string, string | number>[]): ChartSpec => ({
  version: 1,
  type: 'radar',
  x: 'n',
  series: [{ key: 'a' }, { key: 'b' }],
  data,
});

describe('radar', () => {
  it('shapes move to the new values and a new axis opens in, ending on a still render', () => {
    const a = radar([
      { n: 'p', a: 4, b: 2 },
      { n: 'q', a: 3, b: 5 },
      { n: 'r', a: 5, b: 3 },
    ]);
    const b = radar([
      { n: 'p', a: 2, b: 2 },
      { n: 'q', a: 3, b: 5 },
      { n: 'r', a: 5, b: 4 },
      { n: 's', a: 4, b: 1 },
    ]);
    const shape = () =>
      [...h.host().querySelectorAll('svg')[0].querySelectorAll('[data-radar-series] polygon')].map(
        (p) => p.getAttribute('points'),
      );
    h.draw(a);
    const before = shape();
    h.draw(b);
    h.advance(240);
    const mid = shape();
    h.advance(1000);
    expect(mid).not.toEqual(before);
    expect(mid).not.toEqual(shape());
    expect(normalize(h.host().innerHTML)).toBe(staticRender(a, b));
  });
});

const waterfall = (end: number): ChartSpec => ({
  version: 1,
  type: 'waterfall',
  x: 'path',
  rowKey: 'id',
  series: [{ key: 'start' }, { key: 'end' }],
  data: [
    { id: 'r1', path: 'a', start: 0, end: 60 },
    { id: 'r2', path: 'b', start: 70, end: 300 },
    { id: 'r3', path: 'c', start: 100, end },
  ],
});
const wide = () => h.host().querySelector('[data-waterfall="wide"]')!;
const windowOf = () => wide().getAttribute('data-window')!.split(',').map(Number);
const barOf = (id: string) =>
  wide().querySelector(`[data-point="start:${id}"]`)?.getAttribute('d') ?? '';

describe('waterfall', () => {
  it('the time axis glides to new bounds instead of jumping', () => {
    h.draw(waterfall(400));
    const before = barOf('1');
    h.draw(waterfall(800));
    h.advance(300);
    const mid = barOf('1');
    h.advance(1000);
    const end = barOf('1');
    expect(mid).not.toBe(before);
    expect(mid).not.toBe(end);
  });

  it('keeps a zoom the reader set when new data arrives', () => {
    h.draw(waterfall(400));
    const wheel = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
    Object.defineProperty(wheel, 'ctrlKey', { value: true });
    Object.defineProperty(wheel, 'clientX', { value: 400 });
    act(() => {
      wide().dispatchEvent(wheel);
    });
    const zoomed = windowOf();
    expect(zoomed).not.toEqual([0, 400]);
    const zoomedBar = barOf('1');
    h.advance(2000);
    expect(barOf('1')).toBe(zoomedBar);
    h.draw(waterfall(500));
    expect(windowOf()).toEqual(zoomed);
  });
});
