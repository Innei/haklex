// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { ChartView } from '../src/ChartView';
import { removeSeries, renameField, setCell } from '../src/config/spec-edit';
import { buildSegments } from '../src/segments';
import type { ChartIssue, ChartSpec } from '../src/types';
import { validateChartSpec } from '../src/validate';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
});

function render(spec: ChartSpec, defaultView: 'chart' | 'table' = 'chart') {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<ChartView hideToggle defaultView={defaultView} spec={spec} />));
}

const wide = () => host.querySelector('[role="img"] > div')!;
const allWide = (selector: string) => [...wide().querySelectorAll(selector)];

const weekly: ChartSpec = {
  version: 1,
  type: 'bar',
  x: 'week',
  series: [
    { key: 'signups', label: 'Signups' },
    { key: 'logins', label: 'Logins' },
  ],
  data: [
    { week: '11-23', signups: 94, logins: 80 },
    { week: '11-30', signups: 46, logins: 46 },
    { week: '12-07', signups: 16, logins: 16 },
  ],
  forecast: { '12-07': { signups: 37, logins: 37 } },
};

function issuesOf(input: unknown): ChartIssue[] {
  const result = validateChartSpec(input);
  if (result.ok) throw new Error('expected validation to fail');
  return result.issues;
}

describe('forecast validation', () => {
  it('accepts projections keyed by row label and series key', () => {
    const result = validateChartSpec(weekly);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.spec.forecast).toEqual({ '12-07': { signups: 37, logins: 37 } });
  });

  it('rejects a forecast that is not an object', () => {
    expect(issuesOf({ ...weekly, forecast: [37] })).toEqual([
      expect.objectContaining({ path: 'forecast' }),
    ]);
  });

  it('names the rows when a forecast points at a missing one', () => {
    expect(issuesOf({ ...weekly, forecast: { '12-14': { signups: 1 } } })).toEqual([
      expect.objectContaining({
        path: 'forecast.12-14',
        message: 'is "12-14", which is not a row',
        hint: 'Rows: "11-23", "11-30", "12-07"',
      }),
    ]);
  });

  it('rejects unknown series keys and non-numeric projections', () => {
    const issues = issuesOf({ ...weekly, forecast: { '12-07': { posts: 3, logins: '37' } } });
    expect(issues.map((i) => i.path)).toEqual(['forecast.12-07.posts', 'forecast.12-07.logins']);
    expect(issues[0].hint).toBe('Series keys: "signups", "logins"');
    expect(issues[1].message).toBe('must be a number, got "37"');
  });

  it('rejects a row entry that is not an object', () => {
    expect(issuesOf({ ...weekly, forecast: { '12-07': 37 } })).toEqual([
      expect.objectContaining({ path: 'forecast.12-07' }),
    ]);
  });
});

describe('stacked segments with a forecast', () => {
  it('stacks each series at its projected size and marks where the actual part ends', () => {
    const segs = buildSegments({ ...weekly, stacked: true })[2];
    expect(segs.map((g) => [g.y0, g.split, g.y1])).toEqual([
      [0, 16, 37],
      [37, 53, 74],
    ]);
    expect(segs.map((g) => g.rounded)).toEqual([false, true]);
  });

  it('ignores a forecast below the actual value', () => {
    const segs = buildSegments({
      ...weekly,
      stacked: true,
      forecast: { '12-07': { signups: 5 } },
    })[2];
    expect(segs.map((g) => [g.y0, g.split, g.y1])).toEqual([
      [0, 16, 16],
      [16, 32, 32],
    ]);
  });
});

describe('forecast rendering', () => {
  it('extends each grouped bar past its actual value and adds a legend item', () => {
    render(weekly);
    expect(allWide('[data-forecast]')).toHaveLength(2);
    expect(wide().querySelector('[data-forecast-key]')?.textContent).toBe('Forecast');
  });

  it('lets the forecast raise the value axis', () => {
    render({ ...weekly, forecast: { '12-07': { signups: 300 } } });
    const ticks = allWide('text').map((t) => t.textContent);
    expect(ticks).toContain('300');
  });

  it('draws stacked extensions and labels the total with its projection', () => {
    render({ ...weekly, stacked: true });
    expect(allWide('[data-forecast]')).toHaveLength(2);
    expect(allWide('text').map((t) => t.textContent)).toContain('32 → 74');
  });

  it('extends horizontal bars', () => {
    render({ ...weekly, horizontal: true });
    expect(allWide('[data-forecast]')).toHaveLength(2);
  });

  it('dashes a line from the previous point to the projection and labels the end with it', () => {
    render({ ...weekly, type: 'line' });
    expect(allWide('[data-forecast-line]')).toHaveLength(2);
    expect(allWide('[data-forecast-point]')).toHaveLength(2);
    expect(allWide('[data-forecast-connector]')).toHaveLength(2);
    const ends = allWide('text').map((t) => t.textContent);
    expect(ends).toContain('37Signups');
    expect(wide().querySelector('[data-forecast-key]')).not.toBeNull();
  });

  it('fills the gap between the actual and projected edge on an area', () => {
    render({ ...weekly, type: 'area' });
    expect(allWide('[data-forecast-band]')).toHaveLength(2);
  });

  it('dashes each stacked area layer to its projected top', () => {
    render({ ...weekly, type: 'area', stacked: true });
    expect(allWide('[data-forecast-line]')).toHaveLength(2);
    expect(allWide('[data-forecast-band]')).toHaveLength(0);
  });

  it('ignores forecast on chart types that do not draw it', () => {
    render({
      ...weekly,
      type: 'radar',
      data: [...weekly.data, { week: '12-14', signups: 1, logins: 1 }],
    });
    expect(host.querySelector('[data-forecast], [data-forecast-key]')).toBeNull();
  });

  it('shows actual → projected in the data table', () => {
    render(weekly, 'table');
    const cells = [...host.querySelectorAll('td')].map((td) => td.textContent);
    expect(cells).toContain('16 → 37');
    expect(cells).toContain('46');
  });
});

describe('forecast in the config draft', () => {
  const draft = { ...weekly } as never;

  it('follows a renamed series key', () => {
    expect(renameField(draft, 'logins', 'active').forecast).toEqual({
      '12-07': { signups: 37, active: 37 },
    });
  });

  it('drops a removed series', () => {
    expect(removeSeries(draft, 'logins').forecast).toEqual({ '12-07': { signups: 37 } });
  });

  it('follows a renamed row label', () => {
    expect(setCell(draft, 2, 'week', '12-07*').forecast).toEqual({
      '12-07*': { signups: 37, logins: 37 },
    });
  });
});
