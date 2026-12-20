// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { ChartView } from '../src/ChartView';
import type { ChartSpec } from '../src/types';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
});

function mount(spec: ChartSpec) {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<ChartView hideToggle spec={spec} />));
}
const rerender = (spec: ChartSpec) => act(() => root!.render(<ChartView hideToggle spec={spec} />));
const over = (el: Element) =>
  act(() => {
    el.dispatchEvent(
      new PointerEvent('pointerover', { bubbles: true, relatedTarget: document.body }),
    );
  });

const rows = [
  { name: 'alpha', g: 'one', a: 30, b: 20 },
  { name: 'beta', g: 'one', a: 20, b: 25 },
  { name: 'gamma', g: 'two', a: 10, b: 40 },
];
const one = [{ key: 'a' }];
const two = [{ key: 'a' }, { key: 'b' }];
const SPECS: [string, ChartSpec][] = [
  ['line', { version: 1, type: 'line', x: 'name', series: two, data: rows }],
  ['pie', { version: 1, type: 'pie', donut: true, x: 'name', series: one, data: rows }],
  ['split', { version: 1, type: 'split', x: 'name', series: one, data: rows }],
  ['slope', { version: 1, type: 'slope', x: 'name', series: two, data: rows }],
  ['treemap', { version: 1, type: 'treemap', x: 'name', series: one, data: rows }],
  ['sunburst', { version: 1, type: 'sunburst', x: 'name', group: 'g', series: one, data: rows }],
  ['waffle', { version: 1, type: 'waffle', x: 'name', series: one, data: rows }],
];

describe('hover follows the row, not its index', () => {
  for (const [name, spec] of SPECS) {
    it(`${name}: data shrinking under a hovered row does not throw`, () => {
      mount(spec);
      const target = host.querySelector(`[data-point="${spec.series[0].key}:2"]`);
      expect(target).not.toBeNull();
      over(target!);
      expect(() => rerender({ ...spec, data: rows.slice(0, 2) })).not.toThrow();
    });
  }

  it('pie: the hovered slice keeps its label when rows reorder', () => {
    const spec = SPECS[1][1];
    mount(spec);
    over(host.querySelector('[data-point="a:1"]')!);
    rerender({ ...spec, data: [rows[1], rows[0], rows[2]] });
    const center = [...host.querySelectorAll('text')].map((t) => t.textContent ?? '');
    expect(center.some((t) => t.startsWith('beta ·'))).toBe(true);
    expect(center.some((t) => t.startsWith('alpha ·'))).toBe(false);
  });
});
