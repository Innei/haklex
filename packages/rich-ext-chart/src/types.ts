export type ChartType =
  | 'bar'
  | 'line'
  | 'area'
  | 'pie'
  | 'scatter'
  | 'slope'
  | 'treemap'
  | 'waffle'
  | 'split'
  | 'radar'
  | 'beeswarm'
  | 'sunburst'
  | 'waterfall';

export type ChartScale = 'linear' | 'log';

export type ChartValue = string | number | null;

export type ChartRow = Record<string, ChartValue>;

export interface ChartSeries {
  color?: number;
  key: string;
  label?: string;
}

export interface ChartFormat {
  compact?: boolean;
  decimals?: number;
  signed?: boolean;
  unit?: string;
}

export interface ChartReferenceLine {
  label: string;
  y: number;
}

export type ChartForecast = Record<string, Record<string, number>>;

export interface ChartSpec {
  data: ChartRow[];
  donut?: boolean;
  forecast?: ChartForecast;
  format?: ChartFormat;
  group?: string;
  highlight?: string;
  horizontal?: boolean;
  lane?: string;
  normalize?: boolean;
  note?: string;
  refs?: ChartReferenceLine[];
  rest?: string;
  rowKey?: string;
  scale?: ChartScale;
  series: ChartSeries[];
  source?: string;
  stacked?: boolean;
  subtitle?: string;
  title?: string;
  type: ChartType;
  version: 1;
  x: string;
  xLabel?: string;
  y?: { min?: number; max?: number };
}

export interface ChartIssue {
  hint?: string;
  message: string;
  path: string;
}

export type ChartValidationResult =
  { ok: true; spec: ChartSpec } | { ok: false; issues: ChartIssue[] };

export const CHART_TYPES: readonly ChartType[] = [
  'bar',
  'line',
  'area',
  'pie',
  'scatter',
  'slope',
  'treemap',
  'waffle',
  'split',
  'radar',
  'beeswarm',
  'sunburst',
  'waterfall',
];

export const ROW_HIGHLIGHT_TYPES: readonly ChartType[] = ['pie', 'slope', 'waffle', 'split'];
export const GROUP_TYPES: readonly ChartType[] = ['treemap', 'beeswarm', 'sunburst', 'waterfall'];
export const GROUP_FALLBACK_TYPES: readonly ChartType[] = ['treemap', 'sunburst'];
export const FORECAST_TYPES: readonly ChartType[] = ['bar', 'line', 'area'];
export const SHARE_TYPES: readonly ChartType[] = ['pie', 'waffle', 'split'];

export interface ChartPoint {
  index: number;
  series: string;
  value: number | null;
  x: ChartValue;
}

export const CHART_PALETTE_SIZE = 6;

export const WATERFALL_MAX_ROWS = 3000;
