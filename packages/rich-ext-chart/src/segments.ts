import { stack } from '@visx/shape';

import { extendsPast, forecastOf } from './forecast';
import { rowNumber } from './layout';
import type { ChartSpec } from './types';

export interface Segment {
  rounded: boolean;
  series: number;
  size: number;
  split: number;
  value: number;
  y0: number;
  y1: number;
}

export function buildSegments(spec: ChartSpec): Segment[][] {
  const keys = spec.series.map((x) => x.key);
  const projected = spec.data.map((row, i) =>
    Object.fromEntries(
      keys.map((k) => {
        const v = rowNumber(row, k) ?? 0;
        const f = forecastOf(spec, i, k);
        return [k, extendsPast(v, f) ? f : v];
      }),
    ),
  );
  const layers = stack<Record<string, number>, string>({ keys, offset: 'diverging' })(projected);
  return spec.data.map((_, i) => {
    const segs = layers.map((layer, j) => {
      const value = rowNumber(spec.data[i], keys[j]) ?? 0;
      const size = projected[i][keys[j]];
      const [y0, y1] = layer[i];
      return {
        series: j,
        value,
        size,
        y0,
        y1,
        split: (size >= 0 ? y0 : y1) + value,
        rounded: false,
      };
    });
    const top = segs.filter((g) => g.size > 0).sort((a, b) => b.y1 - a.y1)[0];
    const bottom = segs.filter((g) => g.size < 0).sort((a, b) => a.y0 - b.y0)[0];
    if (top) top.rounded = true;
    if (bottom) bottom.rounded = true;
    return segs;
  });
}
