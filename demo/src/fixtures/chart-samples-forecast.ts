import type { ChartSpec } from '@haklex/rich-ext-chart';

import type { ChartSample } from './chart-samples';

const weeks = ['10-19', '10-26', '11-02', '11-09', '11-16', '11-23', '11-30', '12-07*'];
const signups = [111, 32, 32, 22, 48, 94, 46, 16];
const logins = [19, 19, 12, 12, 34, 80, 46, 16];
const published = [10, 7, 10, 6, 20, 31, 24, 7];

const weekly: ChartSpec = {
  version: 1,
  type: 'bar',
  title: '每周注册、登录与 7 天内发布',
  subtitle: '按注册周分组，12-07 这周只有 3 天',
  x: 'week',
  series: [
    { key: 'signups', label: '注册/申请' },
    { key: 'logins', label: '登录' },
    { key: 'published', label: '7 天内发布' },
  ],
  data: weeks.map((week, i) => ({
    week,
    signups: signups[i],
    logins: logins[i],
    published: published[i],
  })),
  forecast: { '12-07*': { signups: 37, logins: 37, published: 16 } },
  note: '12-07 的预计值为示意。',
};

const funnel: ChartSpec = {
  version: 1,
  type: 'bar',
  stacked: true,
  title: '每周注册的去向',
  subtitle: '按注册周分组，12-07 这周只有 3 天',
  x: 'week',
  series: [
    { key: 'published', label: '已发布' },
    { key: 'loggedIn', label: '已登录未发布' },
    { key: 'idle', label: '未登录' },
  ],
  data: weeks.map((week, i) => ({
    week,
    published: published[i],
    loggedIn: logins[i] - published[i],
    idle: signups[i] - logins[i],
  })),
  forecast: { '12-07*': { published: 16, loggedIn: 21 } },
};

const trend: ChartSpec = {
  version: 1,
  type: 'line',
  title: '每周注册与登录',
  subtitle: '12-07 这周只有 3 天',
  x: 'week',
  series: [
    { key: 'signups', label: '注册/申请' },
    { key: 'logins', label: '登录' },
  ],
  data: weeks.map((week, i) => ({ week, signups: signups[i], logins: logins[i] })),
  forecast: { '12-07*': { signups: 37, logins: 33 } },
};

export const forecastChartSamples: ChartSample[] = [
  {
    key: 'bar-forecast',
    group: 'bar',
    label: 'Grouped bar · forecast',
    description: '`forecast` projects the incomplete last week; bars extend with a dashed segment.',
    value: weekly,
  },
  {
    key: 'bar-stacked-forecast',
    group: 'bar',
    label: 'Stacked bar · forecast',
    description: 'Each segment extends by its own projection; the total reads actual → projected.',
    value: funnel,
  },
  {
    key: 'bar-horizontal-forecast',
    group: 'bar',
    label: 'Horizontal bar · forecast',
    description: 'The same projection laid along x.',
    value: { ...weekly, horizontal: true, note: undefined },
  },
  {
    key: 'line-forecast',
    group: 'line',
    label: 'Line · forecast',
    description: 'Solid to the partial value, dashed to the hollow projected point.',
    value: trend,
  },
  {
    key: 'area-forecast',
    group: 'area',
    label: 'Area · forecast',
    description: 'The band between the actual and projected edge takes a lighter fill.',
    value: {
      ...trend,
      type: 'area',
      title: '每周注册',
      series: [{ key: 'signups', label: '注册/申请' }],
      forecast: { '12-07*': { signups: 37 } },
    },
  },
  {
    key: 'area-stacked-forecast',
    group: 'area',
    label: 'Stacked area · forecast',
    description: 'Each layer dashes to its projected top.',
    value: { ...trend, type: 'area', stacked: true },
  },
];
