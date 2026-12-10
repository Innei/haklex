import type { ChartIssue, ChartSpec, ChartValidationResult } from './types';
import {
  CHART_PALETTE_SIZE,
  CHART_TYPES,
  GROUP_FALLBACK_TYPES,
  GROUP_TYPES,
  ROW_HIGHLIGHT_TYPES,
  SHARE_TYPES,
  WATERFALL_MAX_ROWS,
} from './types';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const describe = (v: unknown) => (typeof v === 'string' ? `"${v}"` : JSON.stringify(v));

const quoteList = (values: string[]) => values.map((v) => `"${v}"`).join(', ');

const SERIES_COUNT: Partial<Record<string, [number, string]>> = {
  slope: [2, 'the before and after values'],
  beeswarm: [1, 'the value each dot sits at'],
  sunburst: [1, 'the size of each outer arc'],
  waterfall: [2, 'the start and the end of each item'],
};

export function parseChartSource(source: string): ChartValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    return {
      ok: false,
      issues: [
        {
          path: '(root)',
          message: `is not valid JSON: ${(error as Error).message}`,
          hint: 'The <chart> body must be one JSON object inside CDATA',
        },
      ],
    };
  }
  return validateChartSpec(parsed);
}

export function validateChartSpec(input: unknown): ChartValidationResult {
  const issues: ChartIssue[] = [];
  if (!isRecord(input)) {
    return { ok: false, issues: [{ path: '(root)', message: 'must be an object' }] };
  }
  const { type, x, series, data } = input;

  if (!CHART_TYPES.includes(type as never)) {
    issues.push({
      path: 'type',
      message: `is ${describe(type)}, which is not supported`,
      hint: `Use one of: ${CHART_TYPES.join(', ')}`,
    });
  }
  if (typeof x !== 'string' || !x) {
    issues.push({ path: 'x', message: 'must name the field used for categories' });
  }
  if (!Array.isArray(series) || series.length === 0) {
    issues.push({ path: 'series', message: 'must be a non-empty array of { key, label? }' });
  }
  if (!Array.isArray(data)) {
    issues.push({ path: 'data', message: 'must be an array of rows' });
  }
  if (issues.some((i) => i.path !== 'type')) return { ok: false, issues };

  const rows = data as unknown[];
  const seriesList = series as unknown[];
  const fields = new Set<string>();
  rows.forEach((row, i) => {
    if (!isRecord(row)) {
      issues.push({ path: `data[${i}]`, message: 'must be an object' });
      return;
    }
    for (const k of Object.keys(row)) fields.add(k);
  });

  if (seriesList.length > CHART_PALETTE_SIZE) {
    issues.push({
      path: 'series',
      message: `has ${seriesList.length} entries; at most ${CHART_PALETTE_SIZE} are allowed`,
      hint: 'Merge the smallest series into one named "Other", or split into several charts',
    });
  }
  const count = SERIES_COUNT[type as string];
  if (count && seriesList.length !== count[0]) {
    issues.push({
      path: 'series',
      message: `has ${seriesList.length} entries; a ${type as string} needs exactly ${count[0]}: ${count[1]}`,
    });
  }
  if (SHARE_TYPES.includes(type as never) && rows.length > CHART_PALETTE_SIZE) {
    issues.push({
      path: 'data',
      message:
        type === 'pie'
          ? `has ${rows.length} slices; a pie allows at most ${CHART_PALETTE_SIZE}`
          : `has ${rows.length} rows; a ${type as string} allows at most ${CHART_PALETTE_SIZE}`,
      hint: 'Merge the smallest slices into one row named "Other"',
    });
  }
  if (type === 'radar' && rows.length < 3) {
    issues.push({
      path: 'data',
      message: `has ${rows.length} rows; a radar needs at least 3 axes`,
      hint: 'Each row is one axis; use a bar chart for fewer',
    });
  }

  if (type === 'waterfall' && rows.length > WATERFALL_MAX_ROWS) {
    issues.push({
      path: 'data',
      message: `has ${rows.length} rows; a waterfall draws at most ${WATERFALL_MAX_ROWS}`,
      hint: 'Filter to the items that matter, such as those over a duration threshold',
    });
  }

  const known = [...fields].map((f) => `"${f}"`).join(', ') || '(none)';
  if (rows.length > 0 && !fields.has(x as string)) {
    issues.push({
      path: 'x',
      message: `is ${describe(x)}, but no row has that field`,
      hint: `Fields present in data: ${known}`,
    });
  }

  const keys: string[] = [];
  seriesList.forEach((s, j) => {
    if (!isRecord(s) || typeof s.key !== 'string' || !s.key) {
      issues.push({ path: `series[${j}]`, message: 'must be { key: string, label?: string }' });
      return;
    }
    keys.push(s.key);
    if (rows.length > 0 && !fields.has(s.key)) {
      issues.push({
        path: `series[${j}].key`,
        message: `is ${describe(s.key)}, but no row has that field`,
        hint: `Fields present in data: ${known}`,
      });
    }
  });

  rows.forEach((row, i) => {
    if (!isRecord(row)) return;
    for (const key of keys) {
      const v = row[key];
      if (v === null || v === undefined) continue;
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        issues.push({
          path: `data[${i}].${key}`,
          message: `must be a number, got ${describe(v)}`,
          hint:
            type === 'waterfall' && typeof v === 'string' && !Number.isNaN(Date.parse(v))
              ? 'Times must be numbers: convert each to an offset, such as ms since the first item'
              : typeof v === 'string' && /\d/.test(v)
                ? 'Write the bare number and put the unit in format.unit'
                : undefined,
        });
      }
    }
  });

  if (type === 'scatter') {
    rows.forEach((row, i) => {
      if (!isRecord(row)) return;
      const v = row[x as string];
      if (v === null || v === undefined) return;
      if (typeof v !== 'number' || !Number.isFinite(v))
        issues.push({
          path: `data[${i}].${x as string}`,
          message: `must be a number on a scatter x axis, got ${describe(v)}`,
        });
    });
  }

  const nonNegative =
    SHARE_TYPES.includes(type as never) ||
    GROUP_FALLBACK_TYPES.includes(type as never) ||
    type === 'radar';
  if (nonNegative) {
    const checked = type === 'radar' ? keys : keys.slice(0, 1);
    rows.forEach((row, i) => {
      if (!isRecord(row)) return;
      for (const key of checked) {
        if (typeof row[key] === 'number' && (row[key] as number) < 0) {
          issues.push({
            path: `data[${i}].${key}`,
            message:
              type === 'pie'
                ? 'is negative; pie slices must be ≥ 0'
                : `is negative; ${type as string} values must be ≥ 0`,
          });
        }
      }
    });
  }

  if (input.scale !== undefined && input.scale !== 'linear' && input.scale !== 'log') {
    issues.push({ path: 'scale', message: `is ${describe(input.scale)}; use "linear" or "log"` });
  } else if (input.scale === 'log') {
    rows.forEach((row, i) => {
      if (!isRecord(row)) return;
      for (const key of keys) {
        if (typeof row[key] === 'number' && (row[key] as number) <= 0) {
          issues.push({
            path: `data[${i}].${key}`,
            message: 'must be greater than 0 on a log scale',
            hint: 'Drop the row or use scale "linear"',
          });
        }
      }
    });
  }

  if (type === 'waterfall') issues.push(...waterfallIssues(input, rows, keys, fields, known));

  const labels = rows.flatMap((row) =>
    isRecord(row) && row[x as string] != null ? [String(row[x as string])] : [],
  );
  const group = input.group;
  let groups: string[] | null = null;
  if (group === undefined && type === 'sunburst') {
    issues.push({
      path: 'group',
      message: 'must name the field for the inner ring',
      hint: `Fields present in data: ${known}`,
    });
  } else if (group !== undefined) {
    if (typeof group !== 'string' || !group) {
      issues.push({ path: 'group', message: 'must name the field that groups rows' });
    } else if (rows.length > 0 && !fields.has(group)) {
      issues.push({
        path: 'group',
        message: `is ${describe(group)}, but no row has that field`,
        hint: `Fields present in data: ${known}`,
      });
    } else {
      groups = [
        ...new Set(
          rows.flatMap((row) => {
            if (!isRecord(row)) return [];
            const g =
              row[group] ??
              (GROUP_FALLBACK_TYPES.includes(type as never) ? row[x as string] : null);
            return g == null ? [] : [String(g)];
          }),
        ),
      ];
      if (GROUP_TYPES.includes(type as never) && groups.length > CHART_PALETTE_SIZE) {
        issues.push({
          path: 'group',
          message: `gives ${groups.length} groups; at most ${CHART_PALETTE_SIZE} are allowed`,
          hint: 'Merge the smallest groups into one named "Other"',
        });
      }
    }
  }

  if (input.rest !== undefined) {
    if (typeof input.rest !== 'string') {
      issues.push({ path: 'rest', message: 'must be a string' });
    } else if (type === 'sunburst' || type === 'waterfall') {
      if (groups && !groups.includes(input.rest))
        issues.push({
          path: 'rest',
          message: `is ${describe(input.rest)}, which is not a group`,
          hint: `Groups: ${quoteList(groups)}`,
        });
    } else if (!labels.includes(input.rest)) {
      issues.push({
        path: 'rest',
        message: `is ${describe(input.rest)}, which is not a row`,
        hint: `Rows: ${quoteList(labels)}`,
      });
    }
  }

  const forecast = input.forecast;
  if (forecast !== undefined) {
    if (!isRecord(forecast)) {
      issues.push({
        path: 'forecast',
        message: 'must be an object of { "<row>": { "<series key>": number } }',
      });
    } else {
      for (const [row, values] of Object.entries(forecast)) {
        const at = `forecast.${row}`;
        if (!labels.includes(row)) {
          issues.push({
            path: at,
            message: `is ${describe(row)}, which is not a row`,
            hint: `Rows: ${quoteList(labels)}`,
          });
          continue;
        }
        if (!isRecord(values)) {
          issues.push({ path: at, message: 'must be an object of { "<series key>": number }' });
          continue;
        }
        for (const [key, v] of Object.entries(values)) {
          if (!keys.includes(key)) {
            issues.push({
              path: `${at}.${key}`,
              message: `is ${describe(key)}, which is not a series key`,
              hint: `Series keys: ${quoteList(keys)}`,
            });
          } else if (typeof v !== 'number' || !Number.isFinite(v)) {
            issues.push({ path: `${at}.${key}`, message: `must be a number, got ${describe(v)}` });
          }
        }
      }
    }
  }

  const highlight = input.highlight;
  if (highlight !== undefined && typeof highlight !== 'string') {
    issues.push({ path: 'highlight', message: 'must be a string' });
  } else if (typeof highlight === 'string' && type !== 'pie') {
    if (ROW_HIGHLIGHT_TYPES.includes(type as never)) {
      if (!labels.includes(highlight))
        issues.push({
          path: 'highlight',
          message: `is ${describe(highlight)}, which is not a row`,
          hint: `Rows: ${quoteList(labels)}`,
        });
    } else if (type === 'waterfall' && !groups) {
      issues.push({
        path: 'highlight',
        message: 'needs a group: a waterfall highlights one group',
        hint: 'Add group naming the field that colors the bars, or drop highlight',
      });
    } else if (GROUP_TYPES.includes(type as never)) {
      const options = groups ?? labels;
      if (!options.includes(highlight))
        issues.push({
          path: 'highlight',
          message: `is ${describe(highlight)}, which is not a ${groups ? 'group' : 'row'}`,
          hint: `${groups ? 'Groups' : 'Rows'}: ${quoteList(options)}`,
        });
    } else if (!keys.includes(highlight)) {
      issues.push({
        path: 'highlight',
        message: `is ${describe(highlight)}, which is not a series key`,
        hint: `Series keys: ${keys.map((k) => `"${k}"`).join(', ')}`,
      });
    }
  }

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, spec: { ...(input as unknown as ChartSpec), version: 1 } };
}

function waterfallIssues(
  input: Record<string, unknown>,
  rows: unknown[],
  keys: string[],
  fields: Set<string>,
  known: string,
): ChartIssue[] {
  const issues: ChartIssue[] = [];
  const x = input.x as string;
  for (const name of ['lane', 'rowKey'] as const) {
    const field = input[name];
    if (field === undefined) continue;
    if (typeof field !== 'string' || !field) {
      issues.push({ path: name, message: 'must name a field of the rows' });
    } else if (rows.length > 0 && !fields.has(field)) {
      issues.push({
        path: name,
        message: `is ${describe(field)}, but no row has that field`,
        hint: `Fields present in data: ${known}`,
      });
    }
  }

  if (keys.length === 2) {
    const [start, end] = keys;
    rows.forEach((row, i) => {
      if (!isRecord(row)) return;
      const s = row[start];
      const e = row[end];
      if (s === null || s === undefined) {
        issues.push({
          path: `data[${i}].${start}`,
          message: 'is missing; every item needs a start',
          hint: 'Drop the row, or give it the time it started',
        });
      } else if (typeof s === 'number' && typeof e === 'number' && e < s) {
        issues.push({
          path: `data[${i}].${end}`,
          message: `is ${e}, before the start ${s}`,
          hint: `The second series is the end time, not a duration; write null when the item never finished`,
        });
      }
    });
  }

  const y = input.y;
  if (isRecord(y) && typeof y.min === 'number' && typeof y.max === 'number' && y.min >= y.max) {
    issues.push({
      path: 'y',
      message: `opens the window at ${y.min}, not before its end ${y.max}`,
      hint: 'y.min is where the opening window starts and y.max where it ends',
    });
  }

  const rowKey = typeof input.rowKey === 'string' && fields.has(input.rowKey) ? input.rowKey : null;
  const anchor = rowKey ?? (input.rowKey === undefined ? x : null);
  if (anchor) {
    rows.forEach((row, i) => {
      if (isRecord(row) && row[anchor] == null)
        issues.push({
          path: `data[${i}].${anchor}`,
          message: 'is missing; comments on this item would have nothing to hold on to',
          hint: rowKey
            ? 'Give every row a unique value in the rowKey field'
            : 'Give the row a name, or name a field unique on every row in rowKey',
        });
    });
  }
  if (rowKey) {
    const seen = new Set<string>();
    const repeats = new Set<string>();
    for (const row of rows) {
      if (!isRecord(row) || row[rowKey] == null) continue;
      const id = String(row[rowKey]);
      if (seen.has(id)) repeats.add(id);
      seen.add(id);
    }
    if (repeats.size > 0)
      issues.push({
        path: 'rowKey',
        message: `is ${describe(rowKey)}, but its values repeat: ${quoteList([...repeats].slice(0, 5))}`,
        hint: 'rowKey must be unique on every row; comments anchor to it',
      });
  } else if (input.rowKey === undefined) {
    const seen = new Set<string>();
    const repeats = new Set<string>();
    for (const row of rows) {
      if (!isRecord(row) || row[x] == null) continue;
      const label = String(row[x]);
      if (seen.has(label)) repeats.add(label);
      seen.add(label);
    }
    if (repeats.size > 0)
      issues.push({
        path: 'rowKey',
        message: `is missing, and x repeats: ${quoteList([...repeats].slice(0, 5))}`,
        hint: 'Add a field that is unique on every row, such as "id", and name it in rowKey',
      });
  }
  return issues;
}
