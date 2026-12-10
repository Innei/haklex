import { scaleLinear } from '@visx/scale';

import { formatChartValue } from './format';
import { rowLabel, rowNumber } from './layout';
import type { ChartFormat, ChartSpec } from './types';

export interface WaterfallItem {
  drawEnd: number;
  end: number | null;
  group: string | null;
  index: number;
  start: number;
  sub: number;
}

export interface WaterfallRow {
  items: WaterfallItem[];
  label: string;
  subRows: number;
}

export type TimeDomain = [number, number];

export function dataExtent(spec: ChartSpec): TimeDomain {
  const [start, end] = spec.series.map((s) => s.key);
  let lo = Infinity;
  let hi = -Infinity;
  for (const row of spec.data) {
    const s = rowNumber(row, start);
    if (s == null) continue;
    const e = rowNumber(row, end);
    lo = Math.min(lo, s);
    hi = Math.max(hi, s, e ?? s);
  }
  if (lo === Infinity) return [0, 1];
  return [lo, hi === lo ? lo + 1 : hi];
}

export function waterfallRows(spec: ChartSpec): WaterfallRow[] {
  const [startKey, endKey] = spec.series.map((s) => s.key);
  const last = dataExtent(spec)[1];
  const items: (WaterfallItem & { label: string; lane: string | null })[] = [];
  spec.data.forEach((row, index) => {
    const start = rowNumber(row, startKey);
    if (start == null) return;
    const end = rowNumber(row, endKey);
    const g = spec.group ? row[spec.group] : null;
    const l = spec.lane ? row[spec.lane] : null;
    items.push({
      index,
      start,
      end,
      drawEnd: end ?? Math.max(last, start),
      group: g == null ? null : String(g),
      sub: 0,
      label: rowLabel(row, spec.x),
      lane: spec.lane ? (l == null ? '' : String(l)) : null,
    });
  });
  if (!spec.lane)
    return items.map(({ label, lane: _lane, ...item }) => ({ label, items: [item], subRows: 1 }));

  const lanes = new Map<string, WaterfallItem[]>();
  for (const { label: _label, lane, ...item } of items) {
    const key = lane ?? '';
    if (!lanes.has(key)) lanes.set(key, []);
    lanes.get(key)!.push(item);
  }
  return [...lanes].map(([label, laneItems]) => {
    const ends: number[] = [];
    for (const item of [...laneItems].sort((a, b) => a.start - b.start || a.index - b.index)) {
      let sub = ends.findIndex((end) => end <= item.start);
      if (sub === -1) sub = ends.length;
      ends[sub] = item.drawEnd;
      item.sub = sub;
    }
    return { label, items: laneItems, subRows: Math.max(1, ends.length) };
  });
}

export function timeDomain(spec: ChartSpec): TimeDomain {
  const [lo, hi] = dataExtent(spec);
  const from = lo >= 0 && lo < hi - lo ? 0 : lo;
  const min = spec.y?.min ?? from;
  const max = spec.y?.max ?? hi;
  return max > min ? [min, max] : [min, min + 1];
}

export function zoomDomain(
  domain: TimeDomain,
  at: number,
  factor: number,
  bounds: TimeDomain,
): TimeDomain {
  const full = bounds[1] - bounds[0];
  const span = Math.min(full, Math.max(full / 1e6, (domain[1] - domain[0]) * factor));
  const anchor = domain[0] + at * (domain[1] - domain[0]);
  const lo = Math.max(bounds[0], Math.min(bounds[1] - span, anchor - at * span));
  return [lo, lo + span];
}

export function panDomain(domain: TimeDomain, delta: number, bounds: TimeDomain): TimeDomain {
  const span = domain[1] - domain[0];
  const lo = Math.max(bounds[0], Math.min(bounds[1] - span, domain[0] + delta * span));
  return [lo, lo + span];
}

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

function msText(ms: number): string {
  const abs = Math.abs(ms);
  if (abs >= 1000) return `${trim(ms / 1000, abs >= 10_000 ? 1 : 2)}s`;
  if (abs >= 100) return `${Math.round(ms)}ms`;
  if (abs >= 10) return `${trim(ms, 1)}ms`;
  return `${trim(ms, 2)}ms`;
}

export function formatTime(value: number, format: ChartFormat = {}): string {
  if (value === 0) return '0';
  if (format.unit === 'ms') return msText(value);
  if (format.unit === 's') return Math.abs(value) < 1 ? msText(value * 1000) : `${trim(value, 2)}s`;
  return formatChartValue(value, { ...format, compact: false, signed: false });
}

export function timeTicks(domain: TimeDomain, count: number): number[] {
  return scaleLinear<number>({ domain }).ticks(count);
}
