import { scaleLinear, scaleLog } from '@visx/scale';

import { estimateTextWidth } from './format';
import { swarm } from './geometry';
import type { ChartLayout } from './layout';
import {
  buildYAxis,
  groupNames,
  MARGIN_TOP,
  rowColor,
  rowGroup,
  rowLabel,
  rowNumber,
} from './layout';
import type { ChartSpec } from './types';

// Per-chart heights and the layout pieces they share with their chart components.

export function treemapHeight(layout: ChartLayout): number {
  return layout.compact ? 300 : 360;
}

export function radarHeight(layout: ChartLayout): number {
  return layout.compact ? 300 : 380;
}

export function slopeHeight(layout: ChartLayout): number {
  return layout.compact ? 280 : 320;
}

export const PIE_ROW_H = 28;

export function pieHeight(spec: ChartSpec, layout: ChartLayout): number {
  if (!layout.compact) return 260;
  return 200 + 16 + spec.data.length * PIE_ROW_H;
}

const HBAR_AXIS_H = 24;

export function hbarRowHeight(spec: ChartSpec): number {
  const k = spec.stacked ? 1 : spec.series.length;
  return k === 1 ? 26 : 10 + k * 12;
}

export function hbarHeight(spec: ChartSpec): number {
  return MARGIN_TOP + spec.data.length * hbarRowHeight(spec) + HBAR_AXIS_H;
}

export const WAFFLE_GAP = 4;
export const WAFFLE_ROW_H = 30;

export function waffleCellSize(layout: ChartLayout): number {
  return layout.compact ? Math.min(24, (layout.width - 9 * WAFFLE_GAP) / 10) : 22;
}

export function waffleHeight(spec: ChartSpec, layout: ChartLayout): number {
  const grid = 10 * waffleCellSize(layout) + 9 * WAFFLE_GAP;
  return layout.compact ? grid + 16 + spec.data.length * WAFFLE_ROW_H : grid;
}

export const SUNBURST_ROW_H = 28;

export function sunburstRings(layout: ChartLayout) {
  const outer = layout.compact ? 130 : 140;
  return { outer, mid: outer * 0.64, inner: outer * 0.36 };
}

export function sunburstHeight(spec: ChartSpec, layout: ChartLayout): number {
  const { outer } = sunburstRings(layout);
  if (!layout.compact) return outer * 2 + 16;
  return outer * 2 + 8 + 16 + groupNames(spec).length * SUNBURST_ROW_H;
}

export const SPLIT_TOTAL_H = 26;
export const SPLIT_BAR_H = 40;
const SPLIT_GAP = 3;
const SPLIT_LEADER_H = 36;

export interface SplitSegment {
  color: string;
  i: number;
  label: string;
  pct: string;
  w: number;
  x: number;
}

export function splitSegments(spec: ChartSpec, width: number) {
  const key = spec.series[0].key;
  const values = spec.data.map((row) => Math.max(0, rowNumber(row, key) ?? 0));
  const total = values.reduce((a, b) => a + b, 0);
  const usable = width - SPLIT_GAP * (spec.data.length - 1);
  const segments: SplitSegment[] = [];
  let x = 0;
  for (const [i, v] of values.entries()) {
    const w = total ? Math.max(2, (v / total) * usable) : usable / values.length;
    segments.push({
      i,
      x,
      w,
      color: rowColor(spec, i),
      label: rowLabel(spec.data[i], spec.x),
      pct: `${total ? ((v / total) * 100).toFixed(1) : '0'}%`,
    });
    x += w + SPLIT_GAP;
  }
  const inside = (g: SplitSegment) => g.w >= estimateTextWidth(`${g.label}  ${g.pct}`, 12.5) + 24;
  return { total, segments, outside: segments.filter((g) => !inside(g)), inside };
}

export function splitHeight(spec: ChartSpec, layout: ChartLayout): number {
  const { outside } = splitSegments(spec, layout.width);
  return SPLIT_TOTAL_H + SPLIT_BAR_H + (outside.length ? SPLIT_LEADER_H : 4);
}

export const BEESWARM_TOP = 24;
export const BEESWARM_AXIS_H = 24;
const BEESWARM_LANE_PAD = 8;

const NICE = [1, 2, 3, 5];

function niceFloor(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.max(...NICE.map((m) => m * p).filter((c) => c <= v));
}

function niceCeil(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.min(...[...NICE, 10].map((m) => m * p).filter((c) => c >= v));
}

function logTicks(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let p = Math.floor(Math.log10(lo)); p <= Math.ceil(Math.log10(hi)); p++)
    for (const m of [1, 3]) {
      const t = m * 10 ** p;
      if (t >= lo && t <= hi) out.push(t);
    }
  return out;
}

export function buildSwarm(spec: ChartSpec, layout: ChartLayout) {
  const { width: W, compact } = layout;
  const key = spec.series[0].key;
  const names = spec.group ? groupNames(spec) : [''];
  const values = spec.data.map((row) => rowNumber(row, key));
  const present = values.filter((v): v is number => v != null);
  const lo = spec.y?.min ?? Math.min(...present);
  const hi = spec.y?.max ?? Math.max(...present);
  const left = compact ? 0 : 96;
  const range: [number, number] = [left + 6, W - 8];
  let ticks: number[];
  let scale: (v: number) => number;
  if (spec.scale === 'log') {
    const domain: [number, number] = [niceFloor(lo), niceCeil(hi)];
    const log = scaleLog<number>({ domain, range });
    scale = (v) => log(Math.max(v, domain[0])) ?? 0;
    ticks = logTicks(domain[0], domain[1]);
  } else {
    const axis = buildYAxis(lo, hi, spec.format, compact, spec.y);
    const lin = scaleLinear<number>({ domain: axis.domain, range });
    scale = (v) => lin(v) ?? 0;
    ticks = axis.ticks;
  }
  const r = compact ? 2.2 : 2.8;
  let y = BEESWARM_TOP + (spec.refs?.length ? 6 : 0);
  const lanes = names.map((name) => {
    const rows = spec.data.flatMap((row, i) =>
      values[i] != null && (spec.group ? rowGroup(spec, row) === name : true) ? [i] : [],
    );
    const dots = swarm(
      rows.map((i) => scale(values[i] as number)),
      r + 0.4,
    ).map((d) => ({ ...d, row: rows[d.index] }));
    const ext = Math.max(0, ...dots.map((d) => Math.abs(d.y))) + r;
    const labelH = compact && spec.group ? 16 : 0;
    const cy = y + labelH + ext + BEESWARM_LANE_PAD;
    y = cy + ext + BEESWARM_LANE_PAD;
    return { name, dots, cy, labelY: compact ? cy - ext - 8 : cy + 4 };
  });
  return { lanes, names, scale, ticks, r, left, bodyBottom: y, values };
}

export function beeswarmHeight(spec: ChartSpec, layout: ChartLayout): number {
  return buildSwarm(spec, layout).bodyBottom + BEESWARM_AXIS_H;
}
