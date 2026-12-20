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

type Row = Record<string, string | number>;
const cases: Record<
  string,
  { make: (data: Row[]) => ChartSpec; a: Row[]; b: Row[]; marks: string }
> = {
  scatter: {
    make: (data) =>
      ({
        version: 1,
        type: 'scatter',
        x: 'x',
        rowKey: 'n',
        series: [{ key: 'y' }],
        data,
      }) as ChartSpec,
    a: [
      { n: 'p', x: 1, y: 10 },
      { n: 'q', x: 2, y: 20 },
      { n: 'r', x: 3, y: 30 },
    ],
    b: [
      { n: 'p', x: 1, y: 14 },
      { n: 'q', x: 2.5, y: 20 },
      { n: 's', x: 4, y: 26 },
    ],
    marks: 'circle[stroke]',
  },
  slope: {
    make: (data) => ({
      version: 1,
      type: 'slope',
      x: 'n',
      series: [{ key: 'a' }, { key: 'b' }],
      data,
    }),
    a: [
      { n: 'p', a: 10, b: 20 },
      { n: 'q', a: 30, b: 15 },
      { n: 'r', a: 12, b: 12 },
    ],
    b: [
      { n: 'p', a: 10, b: 28 },
      { n: 'q', a: 30, b: 15 },
      { n: 's', a: 20, b: 22 },
    ],
    marks: 'line',
  },
  beeswarm: {
    make: (data) => ({ version: 1, type: 'beeswarm', x: 'n', series: [{ key: 'v' }], data }),
    a: Array.from({ length: 12 }, (_, i) => ({ n: `r${i}`, v: 10 + ((i * 7) % 30) })),
    b: Array.from({ length: 12 }, (_, i) => ({ n: `r${i + 2}`, v: 12 + ((i * 5) % 30) })),
    marks: 'circle[data-swarm-dot]',
  },
};

let h = motionHarness();
afterEach(() => {
  h.unmount();
  h = motionHarness();
});

const shape = (sel: string) =>
  [...h.host().querySelectorAll('svg')[0].querySelectorAll(sel)].map((el) =>
    ['cx', 'cy', 'r', 'x1', 'y1', 'x2', 'y2', 'opacity'].map((k) => el.getAttribute(k)).join(','),
  );

for (const [name, c] of Object.entries(cases)) {
  describe(name, () => {
    it('marks move to the new data and the end matches a still render', () => {
      const a = c.make(c.a);
      const b = c.make(c.b);
      h.draw(a);
      const before = shape(c.marks);
      h.draw(b);
      h.advance(240);
      const mid = shape(c.marks);
      h.advance(1000);
      const end = shape(c.marks);
      expect(mid).not.toEqual(before);
      expect(mid).not.toEqual(end);
      expect(normalize(h.host().innerHTML)).toBe(staticRender(a, b));
    });
  });
}
