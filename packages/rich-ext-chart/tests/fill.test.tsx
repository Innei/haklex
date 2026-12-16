// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ChartView } from '../src/ChartView';
import type { ChartSpec } from '../src/types';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

/** ResizeObserver stand-in: tests decide when and what each observed box measures. */
class FakeResizeObserver {
  static live = new Set<FakeResizeObserver>();
  targets = new Set<Element>();
  constructor(private callback: ResizeObserverCallback) {
    FakeResizeObserver.live.add(this);
  }
  observe(el: Element) {
    this.targets.add(el);
  }
  unobserve(el: Element) {
    this.targets.delete(el);
  }
  disconnect() {
    FakeResizeObserver.live.delete(this);
  }
  fire(el: Element, width: number, height: number) {
    const entry = { target: el, contentRect: { width, height } } as ResizeObserverEntry;
    this.callback([entry], this as unknown as ResizeObserver);
  }
}

const realResizeObserver = globalThis.ResizeObserver;
beforeEach(() => {
  globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
});

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  FakeResizeObserver.live.clear();
  globalThis.ResizeObserver = realResizeObserver;
});

function render(spec: ChartSpec, fill?: boolean) {
  const onPointClick = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(<ChartView hideToggle fill={fill} spec={spec} onPointClick={onPointClick} />),
  );
  return onPointClick;
}

const area = () => host.querySelector('[data-chart-area]')!;
const plotBox = () => host.querySelector<HTMLElement>('[data-chart-plot]')!;
const chart = () => host.querySelector('[role="img"]')!;

/** Measure the chart area at `width` × `height` CSS px. */
function resize(width: number, height: number) {
  const el = area();
  act(() => {
    for (const observer of FakeResizeObserver.live)
      if (observer.targets.has(el)) observer.fire(el, width, height);
  });
}

const viewBoxes = () =>
  [...chart().querySelectorAll('svg[viewBox]')].map((svg) => svg.getAttribute('viewBox'));

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
const line: ChartSpec = {
  version: 1,
  type: 'line',
  x: 'month',
  series: [{ key: 'web' }, { key: 'app' }],
  data: months.map((month, i) => ({ month, web: 100 + i * 20, app: 80 + i * 7 })),
};
const bar: ChartSpec = { ...line, type: 'bar' };
const hbar = (rows: number): ChartSpec => ({
  version: 1,
  type: 'bar',
  horizontal: true,
  x: 'name',
  series: [{ key: 'v' }],
  data: Array.from({ length: rows }, (_, i) => ({ name: `row ${i}`, v: (i + 1) * 3 })),
});
const shares: ChartSpec = {
  version: 1,
  type: 'pie',
  x: 'type',
  series: [{ key: 'commits' }],
  data: [
    { type: 'feat', commits: 389 },
    { type: 'fix', commits: 281 },
    { type: 'other', commits: 111 },
  ],
};
const grouped = {
  version: 1 as const,
  x: 'file',
  group: 'dir',
  series: [{ key: 'mb' }],
  data: [
    { dir: 'viewer/', file: 'editor', mb: 7.6 },
    { dir: 'viewer/', file: 'chunks', mb: 13.7 },
    { dir: 'native', file: 'wasm', mb: 4.1 },
  ],
};
const waterfall: ChartSpec = {
  version: 1,
  type: 'waterfall',
  x: 'path',
  rowKey: 'id',
  series: [
    { key: 'start', label: 'Start' },
    { key: 'end', label: 'End' },
  ],
  data: Array.from({ length: 40 }, (_, i) => ({ id: i, path: `f${i}`, start: i, end: i + 2 })),
};

const every: Record<string, ChartSpec> = {
  line,
  area: { ...line, type: 'area', stacked: true },
  bar,
  hbar: hbar(4),
  scatter: {
    version: 1,
    type: 'scatter',
    x: 'size',
    series: [{ key: 'ms' }],
    data: [
      { size: 1, ms: 3 },
      { size: 4, ms: 9 },
      { size: 9, ms: 14 },
    ],
  },
  pie: shares,
  waffle: { ...shares, type: 'waffle' },
  split: { ...shares, type: 'split' },
  slope: {
    version: 1,
    type: 'slope',
    x: 'type',
    series: [{ key: 'oct' }, { key: 'nov' }],
    data: [
      { type: 'feat', oct: 217, nov: 389 },
      { type: 'fix', oct: 111, nov: 281 },
    ],
  },
  radar: {
    version: 1,
    type: 'radar',
    x: 'metric',
    series: [{ key: 'a' }, { key: 'b' }],
    data: [
      { metric: 'Lines', a: 5, b: 3 },
      { metric: 'Files', a: 4, b: 2 },
      { metric: 'Tests', a: 3, b: 5 },
    ],
  },
  treemap: { ...grouped, type: 'treemap' },
  sunburst: { ...grouped, type: 'sunburst' },
  beeswarm: { ...grouped, type: 'beeswarm' },
  waterfall,
};

describe('ChartView without fill', () => {
  it.each(Object.keys(every))('renders %s exactly as before', (name) => {
    render(every[name]);
    // Tests share one vanilla-extract file scope, so class counters run across files; a build
    // scopes each file. Compare everything but those counters.
    expect(host.innerHTML.replaceAll(/vitest__\w+/g, 'class')).toMatchSnapshot();
  });
});

describe('ChartView fill', () => {
  it('leaves the area empty until it is measured', () => {
    render(line, true);
    expect(area()).toBeTruthy();
    expect(area().children).toHaveLength(0);
  });

  it('draws one line chart at exactly the measured box, 1:1', () => {
    render(line, true);
    resize(800.4, 300.6);
    expect(viewBoxes()).toEqual(['0 0 800 300']);
    expect(plotBox().getAttribute('data-chart-scale')).toBe('1');
    expect(plotBox().style.width).toBe('800px');
  });

  it('redraws when the box changes size', () => {
    render(bar, true);
    resize(800, 300);
    resize(640, 420);
    expect(viewBoxes()).toEqual(['0 0 640 420']);
  });

  it('switches to the compact layout at 520 px and below', () => {
    render(line, true);
    resize(521, 300);
    // A two-series line labels its ends directly when wide, and shows a key when compact.
    expect(chart().querySelectorAll('[data-series-key]')).toHaveLength(0);
    resize(520, 300);
    expect(viewBoxes()).toEqual(['0 0 520 300']);
    expect(chart().querySelectorAll('[data-series-key]')).toHaveLength(2);
  });

  it('scales an intrinsic-height chart down to fit, centred at the scaled width', () => {
    // 20 rows × 26 + 12 top + 24 axis = 556 high.
    render(hbar(20), true);
    resize(800, 278);
    expect(viewBoxes()).toEqual(['0 0 800 556']);
    expect(plotBox().getAttribute('data-chart-scale')).toBe('0.5');
    expect(plotBox().style.width).toBe('400px');
  });

  it('never scales an intrinsic-height chart up', () => {
    render(hbar(3), true);
    resize(800, 1000);
    expect(viewBoxes()).toEqual([`0 0 800 ${12 + 3 * 26 + 24}`]);
    expect(plotBox().getAttribute('data-chart-scale')).toBe('1');
    expect(plotBox().style.width).toBe('800px');
  });

  it('keeps fixed-offset layouts at their design width and scales them to the box', () => {
    render(shares, true);
    resize(600, 1000);
    expect(viewBoxes()).toEqual(['0 0 720 260']);
    expect(Number(plotBox().getAttribute('data-chart-scale'))).toBeCloseTo(0.83, 2);
  });

  it('maps the pointer to the hovered point at the measured size', () => {
    render(line, true);
    resize(600, 300);
    const svg = chart().querySelector('svg')!;
    svg.getBoundingClientRect = () => new DOMRect(100, 0, 600, 300);
    const cx = Number(host.querySelector('[data-point="web:3"]')!.getAttribute('cx'));
    const overlay = [...svg.querySelectorAll('rect')].at(-1)!;
    act(() => {
      overlay.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 100 + cx }));
    });
    expect(host.querySelector('[data-chart-tooltip]')?.textContent).toContain('Apr');
  });

  it('reports clicks on a scaled chart as the right point', () => {
    const onPointClick = render(hbar(20), true);
    resize(800, 278);
    act(() => {
      host
        .querySelector('[data-point="v:7"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onPointClick).toHaveBeenCalledWith(expect.objectContaining({ index: 7, x: 'row 7' }));
  });

  it('gives a waterfall the available height as its scroll box', () => {
    render(waterfall, true);
    resize(900, 300);
    const scroll = host.querySelector<HTMLElement>('[data-waterfall-scroll]')!;
    // 300 − 18 hint − 34 axis − 1 border.
    expect(scroll.style.maxHeight).toBe('247px');
    expect(plotBox().getAttribute('data-chart-scale')).toBe('1');
  });

  const tiny = {
    ...every,
    rotatedBar: {
      ...bar,
      data: months.map((month, i) => ({ month: `${month} quarter review`, web: i, app: i })),
    },
  };
  it.each(Object.keys(tiny))('draws %s in a tiny box without broken geometry', (name) => {
    render(tiny[name], true);
    resize(40, 20);
    const html = chart().innerHTML;
    expect(html).not.toMatch(/NaN|Infinity/);
    for (const el of chart().querySelectorAll('[width], [height], [r]'))
      for (const attr of ['width', 'height', 'r']) {
        const v = el.getAttribute(attr);
        if (v != null && !v.endsWith('%')) expect(Number(v)).toBeGreaterThanOrEqual(0);
      }
  });

  it('falls back to the wide layout without ResizeObserver', () => {
    globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver;
    render(line, true);
    expect(viewBoxes()).toEqual(['0 0 720 300']);
  });
});
