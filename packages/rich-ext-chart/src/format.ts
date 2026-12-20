import type { ChartFormat } from './types';

const COMPACT_STEPS: [number, string][] = [
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'k'],
];

const PREFIX_UNITS = new Set(['$', '¥', '€', '£']);
const ATTACHED_UNITS = new Set(['%', '×', 'x']);

export interface ShownFormat extends ChartFormat {
  digits?: number;
}

export function dataDigits(rows: readonly Record<string, unknown>[]): number {
  let most = 0;
  for (const row of rows)
    for (const value of Object.values(row)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) continue;
      const text = String(value);
      if (text.includes('e')) return 6;
      const dot = text.indexOf('.');
      if (dot >= 0) most = Math.max(most, text.length - dot - 1);
    }
  return Math.min(most, 6);
}

export function formatChartValue(
  value: number | null | undefined,
  format: ShownFormat = {},
): string {
  if (value == null || Number.isNaN(value)) return '—';
  if (format.digits != null && format.decimals == null)
    value = Number(value.toFixed(format.digits));
  const abs = Math.abs(value);
  let body: string;
  const step = format.compact !== false ? COMPACT_STEPS.find(([d]) => abs >= d) : undefined;
  if (step) {
    const q = abs / step[0];
    body = (q < 10 ? q.toFixed(1) : String(Math.round(q))).replace(/\.0$/, '') + step[1];
  } else if (format.decimals != null) {
    body = abs.toFixed(format.decimals);
  } else {
    body = String(+abs.toFixed(2));
  }
  const sign = value < 0 ? '−' : format.signed && value > 0 ? '+' : '';
  const { unit } = format;
  if (!unit) return sign + body;
  if (PREFIX_UNITS.has(unit)) return sign + unit + body;
  if (ATTACHED_UNITS.has(unit)) return sign + body + unit;
  return `${sign}${body} ${unit}`;
}

export function formatTick(value: number, format: ChartFormat = {}, withUnit = false): string {
  return formatChartValue(value, {
    ...format,
    digits: undefined,
    signed: false,
    unit: withUnit ? format.unit : undefined,
  });
}

export function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of text) width += ch.charCodeAt(0) > 0x2E80 ? fontSize : fontSize * 0.58;
  return width;
}
