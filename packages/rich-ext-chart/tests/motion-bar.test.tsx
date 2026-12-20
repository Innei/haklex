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

const bar = (data: { n: string; v: number }[], horizontal = false): ChartSpec => ({
  version: 1,
  type: 'bar',
  horizontal,
  x: 'n',
  series: [{ key: 'v' }],
  data,
});
const rows = (...pairs: [string, number][]) => pairs.map(([n, v]) => ({ n, v }));

let h = motionHarness();
afterEach(() => {
  h.unmount();
  h = motionHarness();
});

const firstSvg = () => h.host().querySelectorAll('svg')[0];
const barPaths = () =>
  [...firstSvg().querySelectorAll('path[fill^="var(--rc-chart"]')].map(
    (p) => p.getAttribute('d') ?? '',
  );

for (const horizontal of [false, true]) {
  describe(horizontal ? 'hbar' : 'bar', () => {
    it('a changed value moves its bar, and the end matches a still render', () => {
      const a = bar(rows(['x', 10], ['y', 20], ['z', 30]), horizontal);
      const b = bar(rows(['x', 10], ['y', 28], ['z', 30]), horizontal);
      h.draw(a);
      const before = barPaths();
      h.draw(b);
      expect(barPaths()).toEqual(before);
      h.advance(240);
      expect(barPaths()[1]).not.toBe(before[1]);
      h.advance(800);
      expect(normalize(h.host().innerHTML)).toBe(staticRender(a, b));
    });

    it('a new row grows in from zero and a removed row is still drawn while it shrinks', () => {
      const a = bar(rows(['x', 10], ['y', 20], ['z', 30]), horizontal);
      const b = bar(rows(['y', 20], ['z', 30], ['w', 40]), horizontal);
      h.draw(a);
      h.draw(b);
      h.advance(200);
      const mid = barPaths();
      expect(mid.length).toBe(4);
      h.advance(1000);
      const end = barPaths();
      expect(end.length).toBe(3);
      expect(mid.at(-1)).not.toBe(end.at(-1));
      expect(normalize(h.host().innerHTML)).toBe(staticRender(a, b));
    });
  });
}
