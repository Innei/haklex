import { stack } from '@visx/shape';

import { rowNumber } from './layout';
import type { ChartSpec } from './types';

export interface Segment {
  rounded: boolean;
  series: number;
  value: number;
  y0: number;
  y1: number;
}

export function buildSegments(spec: ChartSpec): Segment[][] {
  const keys = spec.series.map((x) => x.key);
  const layers = stack<Record<string, number>, string>({ keys, offset: 'diverging' })(
    spec.data.map((row) => Object.fromEntries(keys.map((k) => [k, rowNumber(row, k) ?? 0]))),
  );
  return spec.data.map((_, i) => {
    const segs = layers.map((layer, j) => ({
      series: j,
      value: rowNumber(spec.data[i], keys[j]) ?? 0,
      y0: layer[i][0],
      y1: layer[i][1],
      rounded: false,
    }));
    const top = segs.filter((g) => g.value > 0).sort((a, b) => b.y1 - a.y1)[0];
    const bottom = segs.filter((g) => g.value < 0).sort((a, b) => a.y0 - b.y0)[0];
    if (top) top.rounded = true;
    if (bottom) bottom.rounded = true;
    return segs;
  });
}
