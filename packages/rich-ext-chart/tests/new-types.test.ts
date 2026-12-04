import { describe, expect, it } from 'vitest';

import type { ChartIssue } from '../src/types';
import { validateChartSpec } from '../src/validate';

function issuesOf(input: unknown): ChartIssue[] {
  const result = validateChartSpec(input);
  if (result.ok) throw new Error('expected validation to fail');
  return result.issues;
}

const slope = {
  version: 1,
  type: 'slope',
  x: 'type',
  series: [{ key: 'oct' }, { key: 'nov' }],
  highlight: 'fix',
  data: [
    { type: 'feat', oct: 217, nov: 389 },
    { type: 'fix', oct: 111, nov: 281 },
  ],
};

const treemap = {
  version: 1,
  type: 'treemap',
  x: 'file',
  group: 'dir',
  series: [{ key: 'mb' }],
  data: [
    { dir: 'viewer/', file: 'editor', mb: 7.6 },
    { dir: 'viewer/', file: 'css', mb: 0.8 },
    { file: 'runtime/', mb: 7.6 },
  ],
};

const share = {
  version: 1,
  type: 'waffle',
  x: 'type',
  series: [{ key: 'commits' }],
  rest: 'other',
  data: [
    { type: 'feat', commits: 389 },
    { type: 'other', commits: 111 },
  ],
};

const radar = {
  version: 1,
  type: 'radar',
  x: 'metric',
  normalize: true,
  series: [{ key: 'editor' }, { key: 'chart' }],
  data: [
    { metric: 'Lines', editor: 17893, chart: 3167 },
    { metric: 'Files', editor: 189, chart: 31 },
    { metric: 'Tests', editor: 38, chart: 6 },
  ],
};

const swarmSpec = {
  version: 1,
  type: 'beeswarm',
  x: 'file',
  group: 'area',
  scale: 'log',
  series: [{ key: 'lines' }],
  refs: [{ y: 500, label: '500-line limit' }],
  data: [
    { area: 'document', file: 'a.ts', lines: 120 },
    { area: 'slides', file: 'b.ts', lines: 640 },
  ],
};

describe('new chart types', () => {
  it('accepts a valid spec of each new type', () => {
    for (const spec of [
      slope,
      treemap,
      share,
      { ...share, type: 'split' },
      radar,
      swarmSpec,
      { ...radar, type: 'bar', horizontal: true },
    ]) {
      const result = validateChartSpec(spec);
      expect(result.ok, JSON.stringify(result)).toBe(true);
    }
  });

  it('a slope compares exactly two series', () => {
    expect(issuesOf({ ...slope, series: [{ key: 'oct' }] })).toEqual([
      expect.objectContaining({ path: 'series', message: expect.stringContaining('exactly 2') }),
    ]);
  });

  it('a slope, waffle or split highlights a row, not a series', () => {
    expect(issuesOf({ ...slope, highlight: 'docs' })).toEqual([
      expect.objectContaining({ path: 'highlight', hint: 'Rows: "feat", "fix"' }),
    ]);
  });

  it('waffle and split take at most six non-negative rows like a pie', () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ type: 't' + i, commits: 1 }));
    expect(issuesOf({ ...share, rest: undefined, data: rows })[0]).toMatchObject({ path: 'data' });
    expect(
      issuesOf({
        ...share,
        type: 'split',
        data: [
          { type: 'feat', commits: -1 },
          { type: 'other', commits: 1 },
        ],
      })[0],
    ).toMatchObject({ path: 'data[0].commits' });
  });

  it('rest must name a row', () => {
    expect(issuesOf({ ...share, rest: 'misc' })).toEqual([
      expect.objectContaining({ path: 'rest', hint: 'Rows: "feat", "other"' }),
    ]);
  });

  it('a treemap needs non-negative sizes and at most six groups', () => {
    expect(issuesOf({ ...treemap, data: [{ file: 'x', mb: -1 }] })[0]).toMatchObject({
      path: 'data[0].mb',
    });
    const many = Array.from({ length: 7 }, (_, i) => ({ dir: 'd' + i, file: 'f' + i, mb: 1 }));
    expect(issuesOf({ ...treemap, data: many })[0]).toMatchObject({
      path: 'group',
      message: expect.stringContaining('7 groups'),
    });
  });

  it('group must name a field the rows have', () => {
    expect(issuesOf({ ...treemap, group: 'folder' })[0]).toMatchObject({ path: 'group' });
  });

  it('a treemap or beeswarm highlights one of its groups', () => {
    expect(validateChartSpec({ ...treemap, highlight: 'viewer/' }).ok).toBe(true);
    expect(issuesOf({ ...swarmSpec, highlight: 'artboard' })[0]).toMatchObject({
      path: 'highlight',
      hint: 'Groups: "document", "slides"',
    });
  });

  it('a radar needs at least three axes and no negative values', () => {
    expect(issuesOf({ ...radar, data: radar.data.slice(0, 2) })[0]).toMatchObject({ path: 'data' });
    expect(
      issuesOf({
        ...radar,
        data: [...radar.data.slice(0, 2), { metric: 'Tests', editor: -1, chart: 6 }],
      })[0],
    ).toMatchObject({ path: 'data[2].editor' });
  });

  it('a beeswarm plots one series, and a log scale needs positive values', () => {
    expect(
      issuesOf({ ...swarmSpec, series: [{ key: 'lines' }, { key: 'area' }] })[0],
    ).toMatchObject({
      path: 'series',
    });
    expect(
      issuesOf({ ...swarmSpec, data: [{ area: 'document', file: 'a.ts', lines: 0 }] })[0],
    ).toMatchObject({ path: 'data[0].lines', message: expect.stringContaining('log scale') });
  });

  it('scale is linear or log', () => {
    expect(issuesOf({ ...swarmSpec, scale: 'sqrt' })[0]).toMatchObject({ path: 'scale' });
  });
});
