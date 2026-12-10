import type { ChartSampleGroup } from '../fixtures/chart-samples';
import { chartSamples } from '../fixtures/chart-samples';

export interface ChartKind {
  key: ChartSampleGroup;
  label: string;
}

export const chartKinds: ChartKind[] = [
  { key: 'bar', label: 'Bar' },
  { key: 'line', label: 'Line' },
  { key: 'area', label: 'Area' },
  { key: 'pie', label: 'Pie' },
  { key: 'slope', label: 'Slope' },
  { key: 'treemap', label: 'Treemap' },
  { key: 'waffle', label: 'Waffle' },
  { key: 'split', label: 'Split bar' },
  { key: 'radar', label: 'Radar' },
  { key: 'beeswarm', label: 'Beeswarm' },
  { key: 'sunburst', label: 'Sunburst' },
  { key: 'waterfall', label: 'Waterfall' },
  { key: 'state', label: 'States' },
];

export function chartSamplesOf(kind: ChartSampleGroup) {
  return chartSamples.filter((s) => s.group === kind);
}
