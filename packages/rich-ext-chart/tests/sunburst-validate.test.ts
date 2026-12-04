import { describe, expect, it } from 'vitest';

import { validateChartSpec } from '../src/validate';

const sun = {
  version: 1,
  type: 'sunburst',
  x: 'file',
  group: 'dir',
  series: [{ key: 'mb' }],
  rest: 'other',
  data: [
    { dir: 'viewer/', file: 'editor', mb: 7.6 },
    { dir: 'other', file: 'misc', mb: 1 },
  ],
};

const paths = (input: unknown) => {
  const r = validateChartSpec(input);
  return r.ok ? [] : r.issues.map((i) => i.path);
};

describe('sunburst spec', () => {
  it('accepts a grouped spec whose rest names a group', () => {
    expect(validateChartSpec(sun).ok).toBe(true);
  });

  it('needs a group field, one series, sizes of zero or more and at most 6 groups', () => {
    expect(paths({ ...sun, group: undefined })).toContain('group');
    expect(paths({ ...sun, series: [{ key: 'mb' }, { key: 'kb' }] })).toContain('series');
    expect(paths({ ...sun, data: [{ dir: 'a', file: 'x', mb: -1 }] })).toContain('data[0].mb');
    const many = Array.from({ length: 7 }, (_, i) => ({ dir: `d${i}`, file: 'f', mb: 1 }));
    expect(paths({ ...sun, rest: undefined, data: many })).toContain('group');
  });

  it('checks rest and highlight against group names', () => {
    expect(paths({ ...sun, rest: 'misc' })).toContain('rest');
    expect(paths({ ...sun, highlight: 'viewer/' })).toEqual([]);
    expect(paths({ ...sun, highlight: 'editor' })).toContain('highlight');
  });
});
