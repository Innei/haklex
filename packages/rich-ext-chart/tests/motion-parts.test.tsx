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
const a = rows(['p', 'x', 40], ['q', 'x', 30], ['r', 'y', 20], ['s', 'y', 10]);
const b = rows(['p', 'x', 40], ['q', 'x', 34], ['r', 'y', 12], ['t', 'y', 14]);
const cases: Record<string, { make: (data: Row[]) => ChartSpec; marks: string }> = {
  'treemap': {
    make: (data) => ({ version: 1, type: 'treemap', x: 'n', series: [{ key: 'v' }], data }),
    marks: 'rect',
  },
  'grouped treemap': {
    make: (data) =>
      ({
        version: 1,
        type: 'treemap',
        x: 'n',
        group: 'g',
        series: [{ key: 'v' }],
        data,
      }) as ChartSpec,
    marks: 'rect',
  },
  'waffle': {
    make: (data) => ({ version: 1, type: 'waffle', x: 'n', series: [{ key: 'v' }], data }),
    marks: 'rect[rx]',
  },
  'split': {
    make: (data) => ({ version: 1, type: 'split', x: 'n', series: [{ key: 'v' }], data }),
    marks: 'rect',
  },
};

let h = motionHarness();
afterEach(() => {
  h.unmount();
  h = motionHarness();
});

const shape = (sel: string) =>
  [...h.host().querySelectorAll('svg')[0].querySelectorAll(sel)].map((el) =>
    ['x', 'y', 'width', 'height', 'fill', 'opacity'].map((k) => el.getAttribute(k)).join(','),
  );

for (const [name, c] of Object.entries(cases)) {
  describe(name, () => {
    it('parts move to the new shares and the end matches a still render', () => {
      h.draw(c.make(a));
      const before = shape(c.marks);
      h.draw(c.make(b));
      h.advance(120);
      const mid = shape(c.marks);
      h.advance(1200);
      const end = shape(c.marks);
      expect(mid).not.toEqual(before);
      expect(mid).not.toEqual(end);
      expect(normalize(h.host().innerHTML)).toBe(staticRender(c.make(a), c.make(b)));
    });
  });
}
