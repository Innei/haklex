import type { ChartSpec } from '@haklex/rich-ext-chart';

import type { ChartSample } from './chart-samples';
import { artifactFiles } from './chart-swarm-files';

const packageLines = [
  ['rich-ext-whiteboard', 18953],
  ['rich-editor', 17893],
  ['rich-editor-ui', 7391],
  ['rich-compose', 3340],
  ['rich-ext-chart', 3167],
  ['rich-renderer-linkcard', 2948],
  ['rich-plugin-block-handle', 2803],
  ['rich-agent-core', 2714],
  ['rich-renderer-image', 2499],
  ['rich-ext-ai-agent', 2350],
  ['rich-litexml', 2235],
  ['rich-plugin-image-editor', 1969],
] as const;

const horizontal: ChartSpec = {
  version: 1,
  type: 'bar',
  horizontal: true,
  title: '各包源码行数',
  subtitle: 'src/ 下的 TypeScript，前 12 名',
  x: 'package',
  series: [{ key: 'lines', label: '行数' }],
  data: packageLines.map(([pkg, lines]) => ({ package: pkg, lines })),
  source: 'haklex main @ 0cae13c7',
};

const commitTypes = [
  ['feat', 217, 389],
  ['fix', 111, 281],
  ['chore', 172, 188],
  ['docs', 17, 118],
  ['test', 9, 78],
  ['refactor', 14, 62],
] as const;

const slope: ChartSpec = {
  version: 1,
  type: 'slope',
  title: '各类型提交数，环比',
  subtitle: 'ryugi-cloud main',
  x: 'type',
  series: [
    { key: 'oct', label: '10/5 – 11/4' },
    { key: 'nov', label: '11/4 – 12/4' },
  ],
  highlight: 'fix',
  format: { compact: false },
  data: commitTypes.map(([type, oct, nov]) => ({ type, oct, nov })),
  note: 'fix 超过 chore，成为第二多的提交类型',
  source: 'git log，按 conventional commit 前缀',
};

const conversion: ChartSpec = {
  version: 1,
  type: 'slope',
  title: '各渠道转化率',
  subtitle: 'Q1 → Q2，涨为蓝、跌为橙',
  x: 'channel',
  series: [
    { key: 'q1', label: 'Q1' },
    { key: 'q2', label: 'Q2' },
  ],
  format: { unit: '%', decimals: 1, compact: false },
  data: [
    { channel: 'Direct', q1: 3.9, q2: 3.7 },
    { channel: 'Organic', q1: 3.4, q2: 3.6 },
    { channel: 'Email', q1: 3.1, q2: 4.6 },
    { channel: 'Paid search', q1: 2.8, q2: 2.5 },
    { channel: 'Referral', q1: 2.6, q2: 3.2 },
  ],
};

const dist: ChartSpec = {
  version: 1,
  type: 'treemap',
  title: 'packages/artifacts/dist 的构成',
  subtitle: '本地构建产物，共 46.3 MB',
  x: 'file',
  group: 'dir',
  series: [{ key: 'mb', label: '大小' }],
  format: { unit: 'MB', decimals: 1, compact: false },
  data: [
    { dir: 'viewer/', file: 'other chunks', mb: 13.68 },
    { dir: 'viewer/', file: 'editor chunk', mb: 7.64 },
    { dir: 'viewer/', file: 'index4.css', mb: 0.77 },
    { dir: 'viewer/', file: 'WhiteboardEditor', mb: 0.52 },
    { file: 'runtime/', mb: 7.64 },
    { dir: 'native', file: 'loro_wasm_bg.wasm', mb: 4.06 },
    { dir: 'native', file: 'adeck-daemon', mb: 3.62 },
    { dir: 'native', file: 'ryugi-daemon', mb: 3.49 },
    { dir: 'scripts', file: 'document-engine.cjs', mb: 3.46 },
    { dir: 'scripts', file: 'cli.cjs', mb: 1.27 },
    { dir: 'scripts', file: 'other', mb: 0.16 },
  ],
  source: 'du -k',
};

const flatTree: ChartSpec = {
  ...horizontal,
  type: 'treemap',
  horizontal: undefined,
  title: '各包源码行数（平铺）',
};

const commitShare: ChartSpec = {
  version: 1,
  type: 'waffle',
  title: '本月提交去向',
  subtitle: '1,165 次提交，一格是 1%',
  x: 'type',
  series: [{ key: 'commits', label: '提交' }],
  rest: 'other',
  format: { compact: false },
  data: [
    { type: 'feat', commits: 389 },
    { type: 'fix', commits: 281 },
    { type: 'chore', commits: 188 },
    { type: 'docs', commits: 118 },
    { type: 'test', commits: 78 },
    { type: 'other', commits: 111 },
  ],
};

const languages: ChartSpec = {
  version: 1,
  type: 'split',
  title: '按语言的代码行数',
  subtitle: 'ryugi-cloud 已跟踪文件',
  x: 'language',
  series: [{ key: 'lines', label: '行' }],
  rest: 'other',
  data: [
    { language: 'TypeScript', lines: 296466 },
    { language: 'TSX', lines: 148205 },
    { language: 'Rust', lines: 48130 },
    { language: 'CSS', lines: 12764 },
    { language: 'JavaScript', lines: 12737 },
    { language: 'other', lines: 2733 },
  ],
  source: 'git ls-files | wc -l',
};

const packages: ChartSpec = {
  version: 1,
  type: 'radar',
  title: '三个包并排比较',
  subtitle: '每个轴按三者中的最大值缩放',
  x: 'metric',
  normalize: true,
  series: [
    { key: 'editor', label: 'rich-editor' },
    { key: 'whiteboard', label: 'rich-ext-whiteboard' },
    { key: 'chart', label: 'rich-ext-chart' },
  ],
  data: [
    { metric: '源码行数', editor: 17893, whiteboard: 18953, chart: 3167 },
    { metric: '文件数', editor: 189, whiteboard: 183, chart: 31 },
    { metric: '测试文件', editor: 38, whiteboard: 57, chart: 6 },
    { metric: '依赖', editor: 19, whiteboard: 16, chart: 10 },
    { metric: '90 天提交', editor: 108, whiteboard: 41, chart: 59 },
    { metric: '样式行数', editor: 2362, whiteboard: 768, chart: 552 },
  ],
  source: 'haklex main @ 0cae13c7',
};

const fileSizes: ChartSpec = {
  version: 1,
  type: 'beeswarm',
  title: 'packages/artifacts/src 的文件行数',
  subtitle: `三个 viewer 区域的 ${artifactFiles.length} 个 .ts / .tsx，对数刻度`,
  x: 'file',
  group: 'area',
  scale: 'log',
  series: [{ key: 'lines', label: '行数' }],
  refs: [{ y: 500, label: '500 行上限' }],
  data: artifactFiles.map(([area, file, lines]) => ({ area, file, lines })),
  source: 'wc -l',
};

export const moreChartSamples: ChartSample[] = [
  {
    key: 'bar-horizontal',
    group: 'bar',
    label: 'Horizontal bar',
    description: '`horizontal: true` puts long labels on the left and values at the bar ends.',
    value: horizontal,
  },
  {
    key: 'slope-highlight',
    group: 'slope',
    label: 'Slope · highlight',
    description: 'Rank moves beside each new value; `highlight` names one row to keep in color.',
    value: slope,
  },
  {
    key: 'slope-direction',
    group: 'slope',
    label: 'Slope · up and down',
    description: 'Without highlight, rising rows take the first color and falling rows the second.',
    value: conversion,
  },
  {
    key: 'slope-dark',
    group: 'slope',
    label: 'Slope · dark',
    description: 'Inside `data-theme="dark"`.',
    frame: 'dark',
    value: slope,
  },
  {
    key: 'treemap-grouped',
    group: 'treemap',
    label: 'Treemap · grouped',
    description: '`group` gathers rows into framed groups with a header and total.',
    value: dist,
  },
  {
    key: 'treemap-flat',
    group: 'treemap',
    label: 'Treemap · flat',
    description: 'Without `group`, tiles share one color and shade by size.',
    value: flatTree,
  },
  {
    key: 'treemap-dark',
    group: 'treemap',
    label: 'Treemap · dark',
    description: 'Inside `data-theme="dark"`.',
    frame: 'dark',
    value: dist,
  },
  {
    key: 'waffle',
    group: 'waffle',
    label: 'Waffle',
    description: 'Ten by ten, one cell per percent; the `rest` row is gray.',
    value: commitShare,
  },
  {
    key: 'waffle-narrow',
    group: 'waffle',
    label: 'Waffle · narrow',
    description: 'The legend moves under the grid.',
    frame: 'narrow',
    value: commitShare,
  },
  {
    key: 'split',
    group: 'split',
    label: 'Split bar',
    description: 'One 100% bar; labels that do not fit move below on leader lines.',
    value: languages,
  },
  {
    key: 'split-dark',
    group: 'split',
    label: 'Split bar · dark',
    description: 'Inside `data-theme="dark"`.',
    frame: 'dark',
    value: languages,
  },
  {
    key: 'radar',
    group: 'radar',
    label: 'Radar · normalized',
    description:
      '`normalize: true` scales each axis to its largest value, so different units share one chart.',
    value: packages,
  },
  {
    key: 'radar-narrow',
    group: 'radar',
    label: 'Radar · narrow',
    description: 'Axis labels truncate to fit.',
    frame: 'narrow',
    value: packages,
  },
  {
    key: 'beeswarm',
    group: 'beeswarm',
    label: 'Beeswarm · lanes and a limit',
    description:
      'One dot per file, a lane per `group`, log scale; dots past `refs` get an outline.',
    value: fileSizes,
  },
  {
    key: 'beeswarm-narrow',
    group: 'beeswarm',
    label: 'Beeswarm · narrow',
    description: 'Lane names move above each lane.',
    frame: 'narrow',
    value: fileSizes,
  },
  {
    key: 'sunburst',
    group: 'sunburst',
    label: 'Sunburst',
    description:
      'Inner ring per `group`, outer ring per row. Hover an arc or a legend row; the center follows.',
    value: { ...dist, type: 'sunburst', title: 'packages/artifacts/dist 的构成（旭日图）' },
  },
  {
    key: 'sunburst-narrow',
    group: 'sunburst',
    label: 'Sunburst · narrow',
    description: 'The legend moves under the rings.',
    frame: 'narrow',
    value: { ...dist, type: 'sunburst', title: 'packages/artifacts/dist 的构成（旭日图）' },
  },
  {
    key: 'sunburst-dark',
    group: 'sunburst',
    label: 'Sunburst · dark',
    description: 'Inside `data-theme="dark"`.',
    frame: 'dark',
    value: { ...dist, type: 'sunburst', title: 'packages/artifacts/dist 的构成（旭日图）' },
  },
];
