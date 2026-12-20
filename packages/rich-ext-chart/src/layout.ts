import { vars } from '@haklex/rich-style-token';

import { forecastRows } from './forecast';
import { estimateTextWidth, formatTick } from './format';
import { motionDomain, niceTicks } from './motion/domain';
import { chartVars, seriesColors } from './palette.css';
import type { ChartFormat, ChartRow, ChartSpec } from './types';
import { GROUP_FALLBACK_TYPES, ROW_HIGHLIGHT_TYPES } from './types';

export interface ChartLayout {
  compact: boolean;
  height: number;
  width: number;
}

export const WIDE_LAYOUT: ChartLayout = { width: 720, height: 300, compact: false };
export const COMPACT_LAYOUT: ChartLayout = { width: 340, height: 240, compact: true };

export const MARGIN_TOP = 12;
export const MARGIN_RIGHT = 8;

export interface YAxis {
  domain: [number, number];
  labels: string[];
  ticks: number[];
  width: number;
}

export function buildYAxis(
  min: number,
  max: number,
  format: ChartFormat | undefined,
  compact: boolean,
  bounds?: { min?: number; max?: number },
  current?: readonly [number, number] | null,
): YAxis {
  const count = compact ? 3 : 4;
  const lo = bounds?.min ?? min;
  const hi = bounds?.max ?? max;
  const domain = motionDomain([lo, hi === lo ? lo + 1 : hi], {
    count,
    current,
    pad: bounds?.max == null ? 0.04 : 0,
  });
  const ticks = niceTicks(domain[0], domain[1], count);
  const labels = ticks.map((t, i) => formatTick(t, format, i === ticks.length - 1));
  const width = Math.max(...labels.map((l) => estimateTextWidth(l, 11))) + 12;
  return { ticks, domain, width, labels };
}

export function rowNumber(row: ChartRow, key: string): number | null {
  const v = row[key];
  return typeof v === 'number' ? v : null;
}

export function rowLabel(row: ChartRow, x: string): string {
  const v = row[x];
  return v == null ? '' : String(v);
}

/** Unique, content-derived React keys: repeated values get an occurrence suffix. */
export function uniqueKeys(values: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return values.map((value) => {
    const n = seen.get(value) ?? 0;
    seen.set(value, n + 1);
    return n ? `${value}\u0000${n}` : value;
  });
}

/** Stable identities for `spec.data` rows: the rowKey field when the spec names one, else the x label. */
export function rowIds(spec: ChartSpec): string[] {
  return uniqueKeys(spec.data.map((row) => rowLabel(row, spec.rowKey ?? spec.x)));
}

/** React keys for `spec.data` rows, derived from their x labels. */
export function rowKeys(spec: ChartSpec): string[] {
  return uniqueKeys(spec.data.map((row) => rowLabel(row, spec.x)));
}

export function seriesColor(spec: ChartSpec, index: number): string {
  const s = spec.series[index];
  if (
    spec.highlight &&
    (spec.type === 'bar' ||
      spec.type === 'line' ||
      spec.type === 'area' ||
      spec.type === 'scatter' ||
      spec.type === 'radar') &&
    s.key !== spec.highlight
  )
    return chartVars.muted;
  const slot = s.color != null ? s.color - 1 : index;
  return seriesColors[((slot % seriesColors.length) + seriesColors.length) % seriesColors.length];
}

export function seriesName(spec: ChartSpec, index: number): string {
  const s = spec.series[index];
  return s.label || s.key;
}

export function barPath(x: number, w: number, base: number, end: number, radius: number): string {
  const h = Math.abs(end - base);
  const r = Math.min(radius, w / 2, h);
  if (end <= base) {
    return `M${x},${base}V${end + r}Q${x},${end} ${x + r},${end}H${x + w - r}Q${x + w},${end} ${x + w},${end + r}V${base}Z`;
  }
  return `M${x},${base}V${end - r}Q${x},${end} ${x + r},${end}H${x + w - r}Q${x + w},${end} ${x + w},${end - r}V${base}Z`;
}

export function paletteColor(index: number): string {
  return seriesColors[((index % seriesColors.length) + seriesColors.length) % seriesColors.length];
}

export function tint(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, ${vars.color.bg})`;
}

export function rowColor(spec: ChartSpec, index: number): string {
  const label = rowLabel(spec.data[index], spec.x);
  if (spec.rest === label) return chartVars.muted;
  if (spec.highlight && ROW_HIGHLIGHT_TYPES.includes(spec.type) && spec.highlight !== label)
    return chartVars.muted;
  return paletteColor(index);
}

export function rowGroup(spec: ChartSpec, row: ChartRow): string | null {
  const g = spec.group ? row[spec.group] : null;
  if (g != null) return String(g);
  return GROUP_FALLBACK_TYPES.includes(spec.type) ? rowLabel(row, spec.x) : null;
}

export function groupNames(spec: ChartSpec): string[] {
  const names: string[] = [];
  for (const row of spec.data) {
    const g = rowGroup(spec, row);
    if (g != null && !names.includes(g)) names.push(g);
  }
  return names;
}

export function groupColor(spec: ChartSpec, names: string[], name: string): string {
  if (spec.rest === name && spec.type === 'sunburst') return chartVars.reference;
  if (spec.rest === name && spec.type === 'waterfall') return chartVars.muted;
  if (spec.highlight && spec.highlight !== name) return chartVars.muted;
  return paletteColor(names.indexOf(name));
}

export function fitText(text: string, width: number, fontSize: number): string {
  if (estimateTextWidth(text, fontSize) <= width) return text;
  let out = text;
  while (out.length > 1 && estimateTextWidth(`${out}…`, fontSize) > width) out = out.slice(0, -1);
  return `${out}…`;
}

const KINDS: Record<ChartSpec['type'], (spec: ChartSpec) => string> = {
  area: () => 'Area chart',
  bar: (spec) =>
    spec.horizontal
      ? spec.stacked
        ? 'Horizontal stacked bar chart'
        : 'Horizontal bar chart'
      : spec.stacked
        ? 'Stacked bar chart'
        : 'Bar chart',
  line: () => 'Line chart',
  pie: (spec) => (spec.donut ? 'Donut chart' : 'Pie chart'),
  scatter: () => 'Scatter chart',
  slope: () => 'Slope chart',
  treemap: () => 'Treemap',
  waffle: () => 'Waffle chart',
  split: () => 'Split bar',
  radar: () => 'Radar chart',
  beeswarm: () => 'Beeswarm chart',
  sunburst: () => 'Sunburst chart',
  waterfall: () => 'Waterfall chart',
};

const NOUNS: Partial<Record<ChartSpec['type'], string>> = {
  pie: 'slices',
  waffle: 'slices',
  split: 'slices',
  scatter: 'points',
  beeswarm: 'points',
  treemap: 'tiles',
  radar: 'axes',
  sunburst: 'arcs',
  waterfall: 'items',
};

export function describeChart(spec: ChartSpec): string {
  const kind = KINDS[spec.type](spec);
  const names = spec.series.map((s) => s.label || s.key).join(', ');
  const head = spec.title ? `${spec.title}. ` : '';
  const rows = forecastRows(spec);
  const tail = rows.length ? ` Forecast for ${rows.join(', ')}.` : '';
  return `${head}${kind} with ${spec.data.length} ${NOUNS[spec.type] ?? 'categories'}; series: ${names}.${tail}`;
}
