import { describe, expect, it } from 'vitest';

import type { ChartSpec } from '../src/types';
import {
  formatTime,
  panDomain,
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

describe('timeTicks', () => {
  it('returns round ticks inside the domain', () => {
    const ticks = timeTicks([0, 49_500], 6);
    expect(ticks[0]).toBe(0);
    expect(ticks.every((t) => t >= 0 && t <= 49_500)).toBe(true);
    expect(ticks.length).toBeLessThanOrEqual(7);
  });
});
