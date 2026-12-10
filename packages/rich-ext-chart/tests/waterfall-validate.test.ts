import { describe, expect, it } from 'vitest';

import type { ChartSpec } from '../src/types';
import { WATERFALL_MAX_ROWS } from '../src/types';
import { validateChartSpec } from '../src/validate';

const base = (patch: Partial<ChartSpec> & Record<string, unknown> = {}) => ({
  version: 1,
  type: 'waterfall',
  x: 'path',
  series: [
    { key: 'start', label: 'Start' },
    { key: 'end', label: 'End' },
  ],
  data: [
    { id: 'a', path: '~/.claude', tid: 1, op: 'open', start: 0, end: 60 },
    { id: 'b', path: '~/.git', tid: 2, op: 'stat', start: 10, end: null },
  ],
  ...patch,
});

const paths = (input: unknown) => {
  const result = validateChartSpec(input);
  return result.ok ? [] : result.issues.map((i) => i.path);
};

describe('waterfall validation', () => {
  it('accepts start/end rows, a null end, lane, rowKey and group', () => {
    const result = validateChartSpec(base({ lane: 'tid', rowKey: 'id', group: 'op' }));
    expect(result.ok).toBe(true);
  });

  it('needs exactly two series', () => {
    expect(paths(base({ series: [{ key: 'start' }] }))).toContain('series');
  });

  it('needs a start on every row', () => {
    expect(paths(base({ data: [{ path: 'a', start: null, end: 3 }] }))).toContain('data[0].start');
  });

  it('rejects an end before the start', () => {
    expect(paths(base({ data: [{ path: 'a', start: 5, end: 3 }] }))).toContain('data[0].end');
  });

  it('needs rowKey when x repeats', () => {
    const data = [
      { path: 'same', start: 0, end: 1 },
      { path: 'same', start: 2, end: 3 },
    ];
    const result = validateChartSpec(base({ data }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const issue = result.issues.find((i) => i.path === 'rowKey');
    expect(issue?.hint).toBeTruthy();
  });

  it('rejects rowKey values that repeat', () => {
    const data = [
      { id: 'x', path: 'a', start: 0, end: 1 },
      { id: 'x', path: 'b', start: 2, end: 3 },
    ];
    expect(paths(base({ data, rowKey: 'id' }))).toContain('rowKey');
  });

  it('rejects lane or rowKey naming a missing field', () => {
    expect(paths(base({ lane: 'thread' }))).toContain('lane');
    expect(paths(base({ rowKey: 'uid' }))).toContain('rowKey');
  });

  it('caps groups at the palette size and checks rest and highlight against groups', () => {
    const data = Array.from({ length: 7 }, (_, i) => ({
      path: `p${i}`,
      op: `g${i}`,
      start: i,
      end: i + 1,
    }));
    expect(paths(base({ data, group: 'op' }))).toContain('group');
    expect(paths(base({ group: 'op', rest: 'nope' }))).toContain('rest');
    expect(paths(base({ group: 'op', highlight: 'nope' }))).toContain('highlight');
    expect(validateChartSpec(base({ group: 'op', rest: 'stat', highlight: 'open' })).ok).toBe(true);
  });

  it('caps the number of rows', () => {
    const data = Array.from({ length: WATERFALL_MAX_ROWS + 1 }, (_, i) => ({
      id: i,
      path: 'p',
      start: i,
      end: i + 1,
    }));
    expect(paths(base({ data, rowKey: 'id' }))).toContain('data');
  });

  it('tells agents to convert date strings to offsets', () => {
    const result = validateChartSpec(
      base({ data: [{ path: 'a', start: '2026-12-10T10:00:00Z', end: null }] }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const issue = result.issues.find((i) => i.path === 'data[0].start');
    expect(issue?.hint).toMatch(/offset/);
  });

  it('needs a group before highlight', () => {
    expect(paths(base({ highlight: '~/.claude' }))).toContain('highlight');
  });

  it('needs a rowKey value on every row', () => {
    const data = [
      { id: 'a', path: 'p', start: 0, end: 1 },
      { path: 'q', start: 1, end: 2 },
    ];
    expect(paths(base({ data, rowKey: 'id' }))).toContain('data[1].id');
  });

  it('needs a name on every row without rowKey', () => {
    expect(paths(base({ data: [{ path: null, start: 0, end: 1 }] }))).toContain('data[0].path');
  });

  it('rejects an inverted window', () => {
    expect(paths(base({ y: { min: 9, max: 4 } }))).toContain('y');
  });
});
