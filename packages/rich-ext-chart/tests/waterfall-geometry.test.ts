import { describe, expect, it } from 'vitest';

import type { ChartSpec } from '../src/types';
import {
  barPath,
  formatSpan,
  formatTime,
  joinedEdges,
  panDomain,
  revealScroll,
  timeDomain,
  timeTicks,
  waterfallRows,
  zoomDomain,
} from '../src/waterfall';

const spec = (patch: Partial<ChartSpec> = {}): ChartSpec => ({
  version: 1,
  type: 'waterfall',
  x: 'path',
  series: [{ key: 'start' }, { key: 'end' }],
  data: [
    { path: 'a', tid: 1, start: 0, end: 10 },
    { path: 'b', tid: 2, start: 5, end: 20 },
    { path: 'c', tid: 1, start: 8, end: 12 },
    { path: 'd', tid: 1, start: 12, end: null },
  ],
  ...patch,
});

describe('waterfallRows', () => {
  it('keeps data order, one row per item', () => {
    const rows = waterfallRows(spec());
    expect(rows.map((r) => r.label)).toEqual(['a', 'b', 'c', 'd']);
    expect(rows.every((r) => r.items.length === 1 && r.subRows === 1)).toBe(true);
  });

  it('runs an unfinished item to the last moment of the data', () => {
    const d = waterfallRows(spec())[3].items[0];
    expect(d.end).toBeNull();
    expect(d.drawEnd).toBe(20);
  });

  it('merges a lane by first appearance and staggers overlapping items', () => {
    const rows = waterfallRows(spec({ lane: 'tid' }));
    expect(rows.map((r) => r.label)).toEqual(['1', '2']);
    const lane1 = rows[0];
    expect(lane1.items.map((i) => i.index)).toEqual([0, 2, 3]);
    expect(lane1.items.map((i) => i.sub)).toEqual([0, 1, 0]);
    expect(lane1.subRows).toBe(2);
  });
});

describe('timeDomain', () => {
  it('starts at zero for offsets near zero and ends at the last moment', () => {
    expect(timeDomain(spec())).toEqual([0, 20]);
  });

  it('starts at the first item for absolute times', () => {
    const data = [
      { path: 'a', start: 1_000_000, end: 1_000_050 },
      { path: 'b', start: 1_000_020, end: 1_000_100 },
    ];
    expect(timeDomain(spec({ data }))).toEqual([1_000_000, 1_000_100]);
  });

  it('honours y.min and y.max as the initial window', () => {
    expect(timeDomain(spec({ y: { min: 4, max: 9 } }))).toEqual([4, 9]);
  });
});

describe('zoom and pan', () => {
  const bounds: [number, number] = [0, 100];

  it('zooms around the anchor', () => {
    expect(zoomDomain([0, 100], 0.5, 0.5, bounds)).toEqual([25, 75]);
    expect(zoomDomain([0, 100], 0, 0.5, bounds)).toEqual([0, 50]);
  });

  it('never zooms out past the bounds', () => {
    expect(zoomDomain([20, 60], 0.5, 10, bounds)).toEqual([0, 100]);
  });

  it('keeps a minimum span', () => {
    const [lo, hi] = zoomDomain([0, 100], 0.5, 1e-9, bounds);
    expect(hi - lo).toBeGreaterThan(0);
  });

  it('pans by a fraction of the span and stops at the edges', () => {
    expect(panDomain([20, 40], 0.5, bounds)).toEqual([30, 50]);
    expect(panDomain([20, 40], -5, bounds)).toEqual([0, 20]);
    expect(panDomain([20, 40], 50, bounds)).toEqual([80, 100]);
  });
});

describe('formatTime', () => {
  it('switches ms to s by magnitude', () => {
    expect(formatTime(0.046, { unit: 'ms' })).toBe('0.05ms');
    expect(formatTime(59.403, { unit: 'ms' })).toBe('59.4ms');
    expect(formatTime(275.3, { unit: 'ms' })).toBe('275ms');
    expect(formatTime(2290, { unit: 'ms' })).toBe('2.29s');
    expect(formatTime(22558.7, { unit: 'ms' })).toBe('22.6s');
    expect(formatTime(0, { unit: 'ms' })).toBe('0');
  });

  it('writes small seconds as ms', () => {
    expect(formatTime(0.25, { unit: 's' })).toBe('250ms');
    expect(formatTime(3.5, { unit: 's' })).toBe('3.5s');
  });

  it('falls back to plain numbers for other units', () => {
    expect(formatTime(1500, { unit: 'cycles' })).toBe('1500 cycles');
  });
});

describe('clock time', () => {
  const at = (h: number, m: number, s = 0, day = 19) => new Date(2026, 11, day, h, m, s).getTime();

  it('writes a time-of-day value as hours and minutes, with seconds only when it has them', () => {
    expect(formatTime(at(21, 0), { unit: 'time' })).toBe('21:00');
    expect(formatTime(at(9, 5), { unit: 'time' })).toBe('09:05');
    expect(formatTime(at(21, 0, 30), { unit: 'time' })).toBe('21:00:30');
  });

  it('writes a span of a clock-time chart as a duration', () => {
    expect(formatSpan(45_000, { unit: 'time' })).toBe('45s');
    expect(formatSpan(12 * 60_000, { unit: 'time' })).toBe('12m');
    expect(formatSpan(65 * 60_000, { unit: 'time' })).toBe('1h 5m');
    expect(formatSpan(2 * 3_600_000, { unit: 'time' })).toBe('2h');
    expect(formatSpan(2290, { unit: 'ms' })).toBe('2.29s');
  });

  it('puts ticks on whole local hours across midnight', () => {
    const ticks = timeTicks([at(21, 7), at(2, 50, 0, 20)], 6, { unit: 'time' });
    expect(ticks.map((t) => formatTime(t, { unit: 'time' }))).toEqual([
      '22:00',
      '23:00',
      '00:00',
      '01:00',
      '02:00',
    ]);
  });

  it('puts ticks on round minutes for a short window', () => {
    const ticks = timeTicks([at(21, 3), at(21, 41)], 6, { unit: 'time' });
    expect(ticks.map((t) => formatTime(t, { unit: 'time' }))).toEqual([
      '21:10',
      '21:20',
      '21:30',
      '21:40',
    ]);
  });
});

describe('timeTicks', () => {
  it('returns round ticks inside the domain', () => {
    const ticks = timeTicks([0, 49_500], 6);
    expect(ticks[0]).toBe(0);
    expect(ticks.every((t) => t >= 0 && t <= 49_500)).toBe(true);
    expect(ticks.length).toBeLessThanOrEqual(7);
  });
});

describe('joinedEdges', () => {
  const item = (index: number, start: number, end: number, sub = 0) => ({
    index,
    start,
    end,
    drawEnd: end,
    group: null,
    sub,
  });
  const x = (t: number) => t;

  it('squares the edges where two bars in one sub-row touch', () => {
    const edges = joinedEdges([item(0, 0, 10), item(1, 10, 20), item(2, 40, 50)], x, [0, 100]);
    expect(edges.get(0)).toEqual({ left: false, right: true });
    expect(edges.get(1)).toEqual({ left: true, right: false });
    expect(edges.get(2)).toEqual({ left: false, right: false });
  });

  it('joins bars less than a pixel apart, in any data order', () => {
    const edges = joinedEdges([item(0, 10.6, 20), item(1, 0, 10)], x, [0, 100]);
    expect(edges.get(1)!.right).toBe(true);
    expect(edges.get(0)!.left).toBe(true);
  });

  it('keeps bars in different sub-rows apart', () => {
    const edges = joinedEdges([item(0, 0, 10, 0), item(1, 10, 20, 1)], x, [0, 100]);
    expect(edges.get(0)!.right).toBe(false);
    expect(edges.get(1)!.left).toBe(false);
  });

  it('squares an edge cut off by the time window', () => {
    const edges = joinedEdges([item(0, -5, 10), item(1, 90, 120)], x, [0, 100]);
    expect(edges.get(0)).toEqual({ left: true, right: false });
    expect(edges.get(1)).toEqual({ left: false, right: true });
  });
});

describe('barPath', () => {
  const arcs = (d: string) => d.match(/A/g)?.length ?? 0;

  it('rounds every corner of a lone bar', () => {
    expect(arcs(barPath(0, 0, 20, 10, 2, { left: false, right: false }))).toBe(4);
  });

  it('draws square corners on joined sides', () => {
    expect(arcs(barPath(0, 0, 20, 10, 2, { left: true, right: false }))).toBe(2);
    expect(arcs(barPath(0, 0, 20, 10, 2, { left: true, right: true }))).toBe(0);
  });
});

describe('revealScroll', () => {
  const rows = (hits: number[]) =>
    Array.from({ length: 100 }, (_, i) => ({ y: i * 10, h: 10, hit: hits.includes(i) }));

  it('stays put while a row in the window is on screen', () => {
    expect(revealScroll(rows([3, 90]), 0, 100, 10)).toBeNull();
  });

  it('scrolls to the nearest row in the window, not the first', () => {
    expect(revealScroll(rows([2, 75]), 600, 700, 10)).toBe(740);
  });

  it('brings a row above the screen in at the bottom edge', () => {
    expect(revealScroll(rows([40, 99]), 600, 700, 10)).toBe(320);
  });

  it('does nothing when no row is in the window', () => {
    expect(revealScroll(rows([]), 0, 100, 10)).toBeNull();
  });
});
