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

export interface BarEdges {
  left: boolean;
  right: boolean;
}

export function joinedEdges(
  items: WaterfallItem[],
  x: (t: number) => number,
  [lo, hi]: TimeDomain,
): Map<number, BarEdges> {
  const edges = new Map<number, BarEdges>();
  const subs = new Map<number, WaterfallItem[]>();
  for (const item of items) {
    edges.set(item.index, { left: item.start < lo, right: item.drawEnd > hi });
    if (!subs.has(item.sub)) subs.set(item.sub, []);
    subs.get(item.sub)!.push(item);
  }
  for (const list of subs.values()) {
    list.sort((a, b) => a.start - b.start);
    for (let i = 1; i < list.length; i++) {
      if (x(list[i].start) - x(list[i - 1].drawEnd) >= 1) continue;
      edges.get(list[i - 1].index)!.right = true;
      edges.get(list[i].index)!.left = true;
    }
  }
  return edges;
}

export function barPath(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  { left, right }: BarEdges,
): string {
  const r = Math.min(radius, w / 2, h / 2);
  const lr = left ? 0 : r;
  const rr = right ? 0 : r;
  const arc = (k: number, tx: number, ty: number) => (k ? `A${k},${k} 0 0 1 ${tx},${ty}` : '');
  return [
    `M${x + lr},${y}H${x + w - rr}`,
    arc(rr, x + w, y + rr),
    `V${y + h - rr}`,
    arc(rr, x + w - rr, y + h),
    `H${x + lr}`,
    arc(lr, x, y + h - lr),
    `V${y + lr}`,
    arc(lr, x + lr, y),
    'Z',
  ].join('');
}

export function revealScroll(
  rows: { h: number; hit: boolean; y: number }[],
  top: number,
  bottom: number,
  pad: number,
): number | null {
  if (rows.some((r) => r.hit && r.y + r.h > top && r.y < bottom)) return null;
  let best: number | null = null;
  let dist = Infinity;
  for (const r of rows) {
    if (!r.hit) continue;
    const below = r.y >= bottom;
    const d = below ? r.y - bottom : top - (r.y + r.h);
    if (d >= dist) continue;
    dist = d;
    best = below ? r.y - pad : r.y + r.h - (bottom - top) + pad;
  }
  return best == null ? null : Math.max(0, best);
}

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

function msText(ms: number): string {
  const abs = Math.abs(ms);
  if (abs >= 1000) return `${trim(ms / 1000, abs >= 10_000 ? 1 : 2)}s`;
  if (abs >= 100) return `${Math.round(ms)}ms`;
  if (abs >= 10) return `${trim(ms, 1)}ms`;
  return `${trim(ms, 2)}ms`;
}

const pad = (n: number) => String(n).padStart(2, '0');

function clockText(value: number): string {
  const d = new Date(value);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.getSeconds() ? `${hm}:${pad(d.getSeconds())}` : hm;
}

function durationText(ms: number): string {
  const abs = Math.abs(ms);
  if (abs < 60_000) return msText(ms);
  const minutes = Math.round(abs / 60_000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const sign = ms < 0 ? '−' : '';
  if (!h) return `${sign}${m}m`;
  return m ? `${sign}${h}h ${m}m` : `${sign}${h}h`;
}

export function formatTime(value: number, format: ChartFormat = {}): string {
  if (format.unit === 'time') return clockText(value);
  if (value === 0) return '0';
  if (format.unit === 'ms') return msText(value);
  if (format.unit === 's') return Math.abs(value) < 1 ? msText(value * 1000) : `${trim(value, 2)}s`;
  return formatChartValue(value, { ...format, compact: false, signed: false });
}

export function formatSpan(value: number, format: ChartFormat = {}): string {
  return format.unit === 'time' ? durationText(value) : formatTime(value, format);
}

const CLOCK_STEPS = [
  1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10_800, 21_600, 43_200, 86_400,
].map((s) => s * 1000);

function clockTicks([lo, hi]: TimeDomain, count: number): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const step = CLOCK_STEPS.find((s) => span / s <= count) ?? CLOCK_STEPS.at(-1)!;
  const midnight = new Date(lo);
  midnight.setHours(0, 0, 0, 0);
  const base = midnight.getTime();
  const ticks: number[] = [];
  for (let t = base + Math.ceil((lo - base) / step) * step; t <= hi; t += step) ticks.push(t);
  return ticks;
}

export function timeTicks(domain: TimeDomain, count: number, format: ChartFormat = {}): number[] {
  if (format.unit === 'time') return clockTicks(domain, count);
  return scaleLinear<number>({ domain }).ticks(count);
}
