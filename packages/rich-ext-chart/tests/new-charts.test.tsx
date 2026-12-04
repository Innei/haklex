// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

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

function render(spec: ChartSpec) {
  const onPointClick = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<ChartView hideToggle spec={spec} onPointClick={onPointClick} />));
  return onPointClick;
}

const all = (selector: string) => [...host.querySelectorAll(selector)];
const click = (id: string) =>
  act(() =>
    host
      .querySelector(`[data-point="${id}"]`)!
      .dispatchEvent(new MouseEvent('click', { bubbles: true })),
  );
const label = () => host.querySelector('[role="img"]')!.getAttribute('aria-label');

describe('slope', () => {
  const spec: ChartSpec = {
    version: 1,
    type: 'slope',
    x: 'type',
    highlight: 'fix',
    series: [
      { key: 'oct', label: 'Oct' },
      { key: 'nov', label: 'Nov' },
    ],
    data: [
      { type: 'feat', oct: 217, nov: 389 },
      { type: 'chore', oct: 172, nov: 188 },
      { type: 'fix', oct: 111, nov: 281 },
    ],
  };

  it('draws one line per row with a point at each end and its rank move', () => {
    const onPointClick = render(spec);
    expect(all('[data-slope-row]')).toHaveLength(6);
    expect(all('[data-rank-move]').map((e) => e.getAttribute('data-rank-move'))).toEqual([
      '0',
      '-1',
      '1',
      '0',
      '-1',
      '1',
    ]);
    click('nov:2');
    expect(onPointClick).toHaveBeenCalledWith({ series: 'nov', x: 'fix', value: 281, index: 2 });
    expect(label()).toContain('Slope chart');
  });
});

describe('horizontal bar', () => {
  it('lays bars along x, one point per row and series', () => {
    const onPointClick = render({
      version: 1,
      type: 'bar',
      horizontal: true,
      x: 'package',
      series: [{ key: 'lines' }],
      data: [
        { package: 'rich-editor', lines: 17893 },
        { package: 'rich-ext-chart', lines: 3167 },
      ],
    });
    expect(all('[data-point]')).toHaveLength(4);
    expect(all('[data-bar-horizontal]').length).toBeGreaterThan(0);
    click('lines:1');
    expect(onPointClick).toHaveBeenCalledWith({
      series: 'lines',
      x: 'rich-ext-chart',
      value: 3167,
      index: 1,
    });
    expect(label()).toContain('Horizontal bar chart');
  });
});

describe('treemap', () => {
  it('draws a tile per row and a frame per group', () => {
    render({
      version: 1,
      type: 'treemap',
      x: 'file',
      group: 'dir',
      series: [{ key: 'mb' }],
      data: [
        { dir: 'viewer/', file: 'editor', mb: 7.6 },
        { dir: 'viewer/', file: 'chunks', mb: 13.7 },
        { file: 'runtime/', mb: 7.6 },
        { dir: 'native', file: 'wasm', mb: 4.1 },
      ],
    });
    expect(all('[data-point]')).toHaveLength(8);
    expect(all('[data-tree-group]')).toHaveLength(4);
    expect(label()).toContain('Treemap');
  });
});

const shares: ChartSpec = {
  version: 1,
  type: 'waffle',
  x: 'type',
  rest: 'other',
  series: [{ key: 'commits' }],
  data: [
    { type: 'feat', commits: 389 },
    { type: 'fix', commits: 281 },
    { type: 'other', commits: 111 },
  ],
};

describe('waffle', () => {
  it('fills a hundred cells and draws the rest muted', () => {
    render(shares);
    const wide = all('[data-waffle-cell]').slice(0, 100);
    expect(all('[data-waffle-cell]')).toHaveLength(200);
    expect(wide.filter((c) => c.getAttribute('data-waffle-cell') === '2')).toHaveLength(14);
    expect(all('[data-rest]').length).toBeGreaterThan(0);
    expect(label()).toContain('Waffle chart');
  });
});

describe('split', () => {
  it('draws one segment per row and leads small ones out', () => {
    const onPointClick = render({
      ...shares,
      type: 'split',
      data: [...shares.data, { type: 'ci', commits: 4 }],
      rest: undefined,
    });
    expect(all('[data-point]')).toHaveLength(8);
    expect(all('[data-leader]').length).toBeGreaterThan(0);
    click('commits:0');
    expect(onPointClick).toHaveBeenCalledWith({
      series: 'commits',
      x: 'feat',
      value: 389,
      index: 0,
    });
    expect(label()).toContain('Split bar');
  });
});

describe('radar', () => {
  it('draws a polygon per series with a vertex per axis', () => {
    render({
      version: 1,
      type: 'radar',
      x: 'metric',
      normalize: true,
      series: [{ key: 'editor' }, { key: 'chart' }],
      data: [
        { metric: 'Lines', editor: 17893, chart: 3167 },
        { metric: 'Files', editor: 189, chart: 31 },
        { metric: 'Tests', editor: 38, chart: 6 },
      ],
    });
    expect(all('[data-radar-series]')).toHaveLength(4);
    expect(all('[data-point]')).toHaveLength(12);
    expect(label()).toContain('Radar chart');
  });
});

describe('beeswarm', () => {
  it('draws a dot per row in its lane and marks values past a reference', () => {
    render({
      version: 1,
      type: 'beeswarm',
      x: 'file',
      group: 'area',
      scale: 'log',
      series: [{ key: 'lines' }],
      refs: [{ y: 500, label: 'limit' }],
      data: [
        { area: 'document', file: 'a.ts', lines: 120 },
        { area: 'document', file: 'b.ts', lines: 130 },
        { area: 'slides', file: 'c.ts', lines: 640 },
      ],
    });
    expect(all('[data-point]')).toHaveLength(6);
    expect(all('[data-swarm-lane]')).toHaveLength(4);
    expect(all('[data-over-ref]')).toHaveLength(2);
    expect(label()).toContain('Beeswarm');
  });
});
