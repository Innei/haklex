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

const rows = ['a', 'b', 'c', 'd', 'e', 'f'].map((t, i) => ({ t, v: 10 + i * 7, w: 30 - i * 3 }));
const spec = (data: typeof rows, type: 'line' | 'area' = 'line'): ChartSpec => ({
  version: 1,
  type,
  stacked: type === 'area',
  x: 't',
  series: [{ key: 'v' }, { key: 'w' }],
  data,
});

let h = motionHarness();
afterEach(() => {
  h.unmount();
  h = motionHarness();
});

const strokes = (host: HTMLElement) =>
  [...host.querySelectorAll('svg')[0].querySelectorAll('path[stroke-width="2"][fill="none"]')].map(
    (p) => p.getAttribute('d') ?? '',
  );

for (const type of ['line', 'area'] as const) {
  describe(type, () => {
    it('slides the window: the leaving row is still drawn mid-move and the end matches a still render', () => {
      const host = h.draw(spec(rows.slice(0, 5), type));
      const before = strokes(host);
      h.draw(spec(rows.slice(1, 6), type));
      h.advance(240);
      const mid = strokes(host);
      expect(mid[0]).not.toBe(before[0]);
      expect((mid[0].match(/L/g) ?? []).length).toBeGreaterThan(
        (before[0].match(/L/g) ?? []).length,
      );
      h.advance(400);
      expect(normalize(h.host().innerHTML)).toBe(
        staticRender(spec(rows.slice(0, 5), type), spec(rows.slice(1, 6), type)),
      );
    });
  });
}

describe('end labels', () => {
  it('stay inside the plot while a new row slides in from past the right edge', () => {
    const host = h.draw(spec(rows.slice(0, 5)));
    h.draw(spec(rows.slice(1, 6)));
    h.advance(16);
    h.advance(120);
    const svg = host.querySelectorAll('svg')[0];
    const clip = svg.querySelector('clipPath rect')!;
    const right = Number(clip.getAttribute('x')) + Number(clip.getAttribute('width')) - 4;
    const dots = [...svg.querySelectorAll('circle[r="4"]')].map((c) =>
      Number(c.getAttribute('cx')),
    );
    expect(dots.length).toBeGreaterThan(0);
    for (const cx of dots) expect(cx).toBeLessThanOrEqual(right + 0.01);
    const labels = [...svg.querySelectorAll('text')].filter((t) => t.querySelector('tspan'));
    for (const t of labels) expect(Number(t.getAttribute('x'))).toBeLessThanOrEqual(right + 10.01);
  });
});
