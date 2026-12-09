import { vars } from '@haklex/rich-style-token';

import type { ChartSpec } from './types';
import { FORECAST_TYPES } from './types';

export function forecastOf(spec: ChartSpec, index: number, key: string): number | null {
  if (!spec.forecast || !FORECAST_TYPES.includes(spec.type)) return null;
  const label = spec.data[index]?.[spec.x];
  if (label == null) return null;
  const v = spec.forecast[String(label)]?.[key];
  return typeof v === 'number' ? v : null;
}

export function hasForecast(spec: ChartSpec): boolean {
  return spec.data.some((_, i) => spec.series.some((se) => forecastOf(spec, i, se.key) != null));
}

export function forecastRows(spec: ChartSpec): string[] {
  return spec.data.flatMap((row, i) =>
    spec.series.some((se) => forecastOf(spec, i, se.key) != null) ? [String(row[spec.x])] : [],
  );
}

export function forecastBar(color: string) {
  return {
    'fill': `color-mix(in srgb, ${color} 16%, ${vars.color.bg})`,
    'stroke': color,
    'strokeWidth': 1.25,
    'strokeDasharray': '3 2',
    'data-forecast': '',
  } as const;
}

export function extendsPast(actual: number | null, forecast: number | null): forecast is number {
  if (forecast == null) return false;
  const v = actual ?? 0;
  return forecast >= 0 ? v >= 0 && forecast > v : v <= 0 && forecast < v;
}
