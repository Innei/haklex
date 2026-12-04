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
const wide = (selector: string) => [
  ...host.querySelector('[role="img"] > div')!.querySelectorAll(selector),
];
const over = (el: Element) =>
  act(() => {
    el.dispatchEvent(
      new PointerEvent('pointerover', { bubbles: true, relatedTarget: document.body }),
    );
  });
const out = (el: Element) =>
  act(() => {
    el.dispatchEvent(
      new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }),
    );
  });
const point = (id: string) => host.querySelector(`[data-point="${id}"]`)!;
const tooltips = () => all('[data-chart-tooltip]').length;

const commits = [
  { type: 'feat', oct: 217, nov: 389 },
  { type: 'chore', oct: 172, nov: 188 },
  { type: 'fix', oct: 111, nov: 281 },
];

describe('slope hover', () => {
  it('keeps the hovered row and fades the others, with a tooltip', () => {
    render({
      version: 1,
      type: 'slope',
      x: 'type',
      series: [{ key: 'oct' }, { key: 'nov' }],
      data: commits,
    });
    over(point('nov:0'));
    expect(wide('[data-slope-row][data-dim]')).toHaveLength(2);
    expect(wide('[data-slope-row][data-active]')).toHaveLength(1);
    expect(tooltips()).toBe(1);
    out(point('nov:0'));
    expect(all('[data-dim]')).toHaveLength(0);
    expect(tooltips()).toBe(0);
  });
});

const shares: ChartSpec = {
  version: 1,
  type: 'waffle',
  x: 'type',
  series: [{ key: 'commits' }],
  data: [
    { type: 'feat', commits: 389 },
    { type: 'fix', commits: 281 },
    { type: 'other', commits: 111 },
  ],
};

describe('waffle hover', () => {
  it('links a legend row to its cells', () => {
    render(shares);
    over(wide('[data-waffle-key="1"]')[0]);
    expect(
      wide('[data-waffle-row][data-dim]').map((e) => e.getAttribute('data-waffle-row')),
    ).toEqual(['0', '2']);
    expect(wide('[data-waffle-key][data-dim]')).toHaveLength(2);
  });

  it('shows a tooltip for the hovered cells', () => {
    render(shares);
    over(point('commits:2'));
    expect(wide('[data-waffle-row][data-dim]')).toHaveLength(2);
    expect(tooltips()).toBe(1);
  });
});

describe('split hover', () => {
  it('fades the other segments and puts the hovered row in the header', () => {
    render({ ...shares, type: 'split' });
    over(point('commits:1'));
    expect(wide('[data-split-seg][data-dim]')).toHaveLength(2);
    expect(wide('[data-split-total]')[0].getAttribute('data-row')).toBe('1');
  });
});

const tree: ChartSpec = {
  version: 1,
  type: 'treemap',
  x: 'file',
  group: 'dir',
  series: [{ key: 'mb' }],
  data: [
    { dir: 'viewer/', file: 'editor', mb: 7.6 },
    { dir: 'viewer/', file: 'chunks', mb: 13.7 },
    { dir: 'native', file: 'wasm', mb: 4.1 },
    { dir: 'native', file: 'daemon', mb: 3.6 },
  ],
};

describe('treemap hover', () => {
  it('outlines the hovered tile with a tooltip', () => {
    render(tree);
    over(point('mb:2'));
    expect(wide('[data-tree-leaf][data-active]')).toHaveLength(1);
    expect(tooltips()).toBe(1);
  });

  it('fades other groups while a legend group is hovered', () => {
    render(tree);
    over(all('[data-group-key]')[1]);
    expect(wide('[data-tree-leaf][data-dim]')).toHaveLength(2);
    expect(all('[data-group-key][data-dim]')).toHaveLength(2);
  });
});

const radar: ChartSpec = {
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
};

describe('radar hover', () => {
  it('marks every series on the hovered axis', () => {
    render(radar);
    over(wide('[data-radar-axis="1"]')[0]);
    expect(wide('[data-radar-dot][data-active]')).toHaveLength(2);
    expect(tooltips()).toBe(1);
  });

  it('fades other series while a legend series is hovered', () => {
    render(radar);
    over(all('[data-series-key]')[0]);
    expect(wide('[data-radar-series][data-dim]')).toHaveLength(1);
  });
});

const swarm: ChartSpec = {
  version: 1,
  type: 'beeswarm',
  x: 'file',
  group: 'area',
  series: [{ key: 'lines' }],
  data: [
    { area: 'document', file: 'a.ts', lines: 120 },
    { area: 'document', file: 'b.ts', lines: 130 },
    { area: 'slides', file: 'c.ts', lines: 640 },
  ],
};

describe('beeswarm hover', () => {
  it('enlarges the hovered dot', () => {
    render(swarm);
    over(point('lines:1'));
    expect(wide('[data-swarm-dot][data-active]')).toHaveLength(1);
    expect(tooltips()).toBe(1);
  });

  it('fades other lanes while a legend group is hovered', () => {
    render(swarm);
    over(all('[data-group-key]')[1]);
    expect(wide('[data-swarm-lane][data-dim]')).toHaveLength(1);
  });
});

const sun: ChartSpec = {
  version: 1,
  type: 'sunburst',
  x: 'file',
  group: 'dir',
  series: [{ key: 'mb' }],
  data: [
    { dir: 'viewer/', file: 'editor', mb: 7.6 },
    { dir: 'viewer/', file: 'chunks', mb: 13.7 },
    { dir: 'native', file: 'wasm', mb: 4.1 },
  ],
};

describe('sunburst', () => {
  it('draws an inner arc per group and an outer arc per row', () => {
    const onPointClick = render(sun);
    expect(wide('[data-sunburst-ring="0"]')).toHaveLength(2);
    expect(wide('[data-sunburst-ring="1"]')).toHaveLength(3);
    act(() => point('mb:2').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(onPointClick).toHaveBeenCalledWith({ series: 'mb', x: 'wasm', value: 4.1, index: 2 });
    expect(host.querySelector('[role="img"]')!.getAttribute('aria-label')).toContain('Sunburst');
  });

  it('keeps the hovered arc and its parent, and names it in the center', () => {
    render(sun);
    over(point('mb:1'));
    expect(wide('[data-sunburst-ring][data-dim]')).toHaveLength(3);
    expect(wide('[data-sunburst-center]')[0].getAttribute('data-row')).toBe('1');
  });
});
