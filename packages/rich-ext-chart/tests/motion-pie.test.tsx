// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { ChartSpec } from '../src/types';
import { motionHarness, normalize, staticRender } from './motion-helpers';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

type Row = { n: string; g: string; v: number };
const rows = (...list: [string, string, number][]): Row[] => list.map(([n, g, v]) => ({ n, g, v }));
const specs: Record<string, (data: Row[]) => ChartSpec> = {
  pie: (data) => ({ version: 1, type: 'pie', x: 'n', series: [{ key: 'v' }], data }),
  donut: (data) => ({ version: 1, type: 'pie', donut: true, x: 'n', series: [{ key: 'v' }], data }),
  sunburst: (data) =>
    ({
      version: 1,
      type: 'sunburst',
      x: 'n',
      group: 'g',
      series: [{ key: 'v' }],
      data,
    }) as ChartSpec,
};

let h = motionHarness();
afterEach(() => {
  h.unmount();
  h = motionHarness();
});

const slices = () =>
  [...h.host().querySelectorAll('svg')[0].querySelectorAll('g[transform] path')].map(
    (p) => p.getAttribute('d') ?? '',
  );

for (const [name, make] of Object.entries(specs)) {
  describe(name, () => {
    it('slices turn to their new share, a new slice opens and a removed one closes', () => {
      const a = make(rows(['a', 'x', 30], ['b', 'x', 20], ['c', 'y', 10]));
      const b = make(rows(['a', 'x', 30], ['b', 'x', 40], ['d', 'y', 15]));
      h.draw(a);
      const before = slices();
      h.draw(b);
      expect(slices()).toEqual(expect.arrayContaining(before));
      h.advance(240);
      const mid = slices();
      expect(mid).not.toEqual(before);
      expect(mid.length).toBeGreaterThan(before.length);
      h.advance(1000);
      const end = slices();
      expect(end.every((d) => mid.includes(d))).toBe(false);
      expect(normalize(h.host().innerHTML)).toBe(staticRender(a, b));
    });
  });
}
