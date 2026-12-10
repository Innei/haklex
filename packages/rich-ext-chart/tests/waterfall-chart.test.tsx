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

function render(spec: ChartSpec, view: 'chart' | 'table' = 'chart') {
  const onPointClick = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <ChartView hideToggle defaultView={view} spec={spec} onPointClick={onPointClick} />,
    ),
  );
  return onPointClick;
}

const wide = () => host.querySelector('[data-waterfall="wide"]')!;
const inWide = (selector: string) => [...wide().querySelectorAll(selector)];
const wheel = (init: { ctrlKey?: boolean; deltaX?: number; deltaY?: number; clientX: number }) => {
  const event = new WheelEvent('wheel', {
    deltaX: init.deltaX ?? 0,
    deltaY: init.deltaY ?? 0,
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, 'ctrlKey', { value: init.ctrlKey ?? false });
  Object.defineProperty(event, 'clientX', { value: init.clientX });
  return event;
};
const windowOf = () => wide().getAttribute('data-window')!.split(',').map(Number);

const spec = (patch: Partial<ChartSpec> = {}): ChartSpec => ({
  version: 1,
  type: 'waterfall',
  x: 'path',
  rowKey: 'id',
  series: [
    { key: 'start', label: 'Start' },
    { key: 'end', label: 'End' },
  ],
  data: [
    { id: 'r1', path: '~/.claude', tid: 690, op: 'open', start: 0, end: 60 },
    { id: 'r2', path: '~/.claude', tid: 694, op: 'stat', start: 70, end: 300 },
    { id: 'r3', path: '~/.git', tid: 690, op: 'open', start: 40, end: 120 },
    { id: 'r4', path: '~/.claude.json', tid: 694, op: 'fsync', start: 900, end: null },
  ],
  ...patch,
});

const touch = (type: string, pointerId: number, clientX: number) =>
  new PointerEvent(type, { bubbles: true, pointerId, pointerType: 'touch', clientX });

describe('waterfall chart', () => {
  it('zooms with a two-finger pinch on a touch screen', () => {
    render(spec());
    const before = windowOf();
    act(() => {
      wide().dispatchEvent(touch('pointerdown', 1, 380));
      wide().dispatchEvent(touch('pointerdown', 2, 420));
    });
    act(() => {
      wide().dispatchEvent(touch('pointermove', 1, 300));
      wide().dispatchEvent(touch('pointermove', 2, 500));
    });
    const after = windowOf();
    expect(after[1] - after[0]).toBeLessThan(before[1] - before[0]);
  });

  it('switches to print synchronously, before the page is captured', () => {
    const data = Array.from({ length: 260 }, (_, i) => ({
      id: i,
      path: `f${i}`,
      start: i,
      end: i + 2,
    }));
    render(spec({ data }));
    window.dispatchEvent(new Event('beforeprint'));
    expect(inWide('[data-point]')).toHaveLength(200);
    act(() => {
      window.dispatchEvent(new Event('afterprint'));
    });
  });

  it('keeps a window wider than zero after many narrow drags', () => {
    render(spec());
    const axis = wide().querySelector('[data-waterfall-axis]')!;
    const fire = (type: string, clientX: number) =>
      act(() => {
        axis.dispatchEvent(
          new PointerEvent(type, { bubbles: true, clientX, button: 0, pointerType: 'mouse' }),
        );
      });
    for (let i = 0; i < 20; i++) {
      fire('pointerdown', 300);
      fire('pointermove', 307);
      fire('pointerup', 307);
    }
    const [lo, hi] = windowOf();
    expect(hi - lo).toBeGreaterThan(0);
  });

  it('keeps the zoom when the parent redraws with an equal spec', () => {
    const s = spec();
    render(s);
    act(() => {
      wide().dispatchEvent(wheel({ ctrlKey: true, deltaY: -100, clientX: 400 }));
    });
    const zoomed = windowOf();
    act(() => root!.render(<ChartView hideToggle spec={{ ...s, data: [...s.data] }} />));
    expect(windowOf()).toEqual(zoomed);
  });

  it('grays the rest group and ungrouped items in the legend and the bars alike', () => {
    render(spec({ group: 'op', rest: 'stat' }));
    const swatch = [...host.querySelectorAll('[data-group-key]')].find(
      (n) => n.textContent === 'stat',
    )!;
    const color = (swatch.querySelector('i') as HTMLElement).style.background;
    expect(inWide('[data-point="start:1"]')[0].getAttribute('fill')).toBe(color);
  });

  it('draws one bar per item and anchors points on rowKey', () => {
    const onPointClick = render(spec());
    expect(inWide('[data-point]')).toHaveLength(4);
    act(() =>
      inWide('[data-point="start:1"]')[0].dispatchEvent(new MouseEvent('click', { bubbles: true })),
    );
    expect(onPointClick).toHaveBeenCalledWith(
      expect.objectContaining({ series: 'start', index: 1, x: 'r2' }),
    );
  });

  it('marks every bar beside its label for comments', () => {
    render(spec());
    expect(inWide('[data-point-mark]').map((n) => n.getAttribute('data-point-mark'))).toEqual([
      'start:0',
      'start:1',
      'start:2',
      'start:3',
    ]);
  });

  it('draws an unfinished item with an open end', () => {
    render(spec());
    expect(inWide('[data-open-end]')).toHaveLength(1);
  });

  it('merges lanes into rows', () => {
    render(spec({ lane: 'tid' }));
    expect(inWide('[data-waterfall-row]')).toHaveLength(2);
    expect(inWide('[data-point]')).toHaveLength(4);
  });

  it('draws refs as time markers', () => {
    render(spec({ refs: [{ y: 500, label: 'First output' }] }));
    expect(inWide('[data-ref]').length).toBeGreaterThan(0);
  });

  it('shows a group legend only with a group', () => {
    render(spec({ group: 'op' }));
    expect(host.querySelectorAll('[data-group-key]').length).toBeGreaterThanOrEqual(3);
    act(() => root!.unmount());
    root = null;
    host.remove();
    render(spec());
    expect(host.querySelectorAll('[data-group-key], [data-series-key]')).toHaveLength(0);
  });

  it('lists start, end and duration in the table', () => {
    render(spec({ lane: 'tid', group: 'op' }), 'table');
    expect(host.querySelectorAll('th')).toHaveLength(6);
    const last = [...host.querySelectorAll('tbody tr')][3];
    expect(last.querySelectorAll('td')).toHaveLength(6);
  });

  it('zooms with a pinch (ctrl + wheel) and resets on double-click', () => {
    render(spec());
    const before = windowOf();
    act(() => {
      wide().dispatchEvent(wheel({ ctrlKey: true, deltaY: -100, clientX: 400 }));
    });
    const zoomed = windowOf();
    expect(zoomed[1] - zoomed[0]).toBeLessThan(before[1] - before[0]);
    act(() => {
      wide()
        .querySelector('[data-waterfall-axis]')!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    expect(windowOf()).toEqual(before);
  });

  it('pans sideways once zoomed, and not before', () => {
    render(spec());
    const before = windowOf();
    const pan = () =>
      act(() => {
        wide().dispatchEvent(wheel({ deltaX: 200, deltaY: 0, clientX: 400 }));
      });
    pan();
    expect(windowOf()).toEqual(before);
    act(() => {
      wide().dispatchEvent(wheel({ ctrlKey: true, deltaY: -200, clientX: 300 }));
    });
    const zoomed = windowOf();
    pan();
    expect(windowOf()[0]).toBeGreaterThan(zoomed[0]);
  });

  it('zooms to a range dragged on the axis', () => {
    render(spec());
    const axis = wide().querySelector('[data-waterfall-axis]')!;
    const fire = (type: string, clientX: number) =>
      act(() => {
        axis.dispatchEvent(
          new PointerEvent(type, { bubbles: true, clientX, button: 0, pointerType: 'mouse' }),
        );
      });
    fire('pointerdown', 300);
    fire('pointermove', 500);
    fire('pointerup', 500);
    const [lo, hi] = windowOf();
    expect(lo).toBeGreaterThan(0);
    expect(hi).toBeLessThan(900);
  });

  it('renders only the rows near the visible part of a long chart', () => {
    const data = Array.from({ length: 1000 }, (_, i) => ({
      id: i,
      path: `f${i}`,
      start: i,
      end: i + 2,
    }));
    render(spec({ data }));
    const first = inWide('[data-point]').length;
    expect(first).toBeLessThan(200);
    const scroller = wide().querySelector('[data-waterfall-scroll]') as HTMLElement;
    act(() => {
      scroller.scrollTop = 8000;
      scroller.dispatchEvent(new Event('scroll'));
    });
    const indexes = inWide('[data-point]').map((n) =>
      Number(n.getAttribute('data-point')!.split(':')[1]),
    );
    expect(Math.min(...indexes)).toBeGreaterThan(100);
  });

  it('prints the first rows in full and counts the rest', () => {
    const data = Array.from({ length: 260 }, (_, i) => ({
      id: i,
      path: `f${i}`,
      start: i,
      end: i + 2,
    }));
    render(spec({ data }));
    act(() => {
      window.dispatchEvent(new Event('beforeprint'));
    });
    expect(inWide('[data-point]')).toHaveLength(200);
    expect(wide().querySelector('[data-print-more]')?.getAttribute('data-print-more')).toBe('60');
    act(() => {
      window.dispatchEvent(new Event('afterprint'));
    });
    expect(wide().querySelector('[data-print-more]')).toBeNull();
  });
});
