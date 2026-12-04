import { vars } from '@haklex/rich-style-token';
import { useState } from 'react';

import { flag } from './focus';
import { formatChartValue } from './format';
import { waffleCells } from './geometry';
import type { ChartLayout } from './layout';
import { rowColor, rowLabel, rowNumber } from './layout';
import { ChartTooltip } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const GAP = 4;
const ROW_H = 30;

function cellSize(layout: ChartLayout): number {
  return layout.compact ? Math.min(24, (layout.width - 9 * GAP) / 10) : 22;
}

export function waffleHeight(spec: ChartSpec, layout: ChartLayout): number {
  const grid = 10 * cellSize(layout) + 9 * GAP;
  return layout.compact ? grid + 16 + spec.data.length * ROW_H : grid;
}

export function WaffleChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, compact } = layout;
  const H = waffleHeight(spec, layout);
  const size = cellSize(layout);
  const grid = 10 * size + 9 * GAP;
  const key = spec.series[0].key;
  const values = spec.data.map((row) => Math.max(0, rowNumber(row, key) ?? 0));
  const cells = waffleCells(values, 100);
  const starts = cells.map((_, i) => cells.slice(0, i).reduce((a, b) => a + b, 0));
  const lx = compact ? 0 : grid + 56;
  const [hover, setHover] = useState<number | null>(null);
  const dim = (i: number) => flag(hover != null && hover !== i);
  const track = (i: number) => ({ enter: () => setHover(i), leave: () => setHover(null) });
  const total = values.reduce((a, b) => a + b, 0);
  const cellAt = (n: number) => ({
    x: Math.floor(n / 10) * (size + GAP),
    y: (n % 10) * (size + GAP),
  });
  const tip = (() => {
    if (hover == null || !cells[hover]) return null;
    const last = cellAt(starts[hover] + cells[hover] - 1);
    const first = cellAt(starts[hover]);
    const x = (first.x + last.x) / 2 + size / 2;
    return {
      x: compact ? x : last.x + size,
      y: Math.max(0, first.y),
      side: (compact && x > W / 2 ? 'left' : 'right') as 'left' | 'right',
      title: rowLabel(spec.data[hover], spec.x),
      rows: [
        {
          color: rowColor(spec, hover),
          label: `${total ? ((values[hover] / total) * 100).toFixed(1) : 0}%`,
          value: formatChartValue(values[hover], spec.format),
        },
      ],
    };
  })();
  const ly0 = compact ? grid + 16 + ROW_H / 2 : (grid - spec.data.length * ROW_H) / 2 + ROW_H / 2;

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} viewBox={`0 0 ${W} ${H}`}>
        {spec.data.map((row, i) => {
          const rest = spec.rest === rowLabel(row, spec.x) ? '' : undefined;
          return (
            <g
              className={s.mark}
              data-dim={dim(i)}
              data-rest={rest}
              data-waffle-row={i}
              key={i}
              {...pointTarget(events, pointOf(spec, 0, i), track(i))}
            >
              {Array.from({ length: cells[i] }, (_, k) => {
                const n = starts[i] + k;
                return (
                  <rect
                    data-waffle-cell={i}
                    fill={rowColor(spec, i)}
                    height={size}
                    key={k}
                    rx={size / 4.4}
                    width={size}
                    {...cellAt(n)}
                  />
                );
              })}
            </g>
          );
        })}
        {spec.data.map((row, i) => {
          const y = ly0 + i * ROW_H;
          return (
            <g
              className={s.mark}
              data-dim={dim(i)}
              data-rest={spec.rest === rowLabel(row, spec.x) ? '' : undefined}
              data-waffle-key={i}
              key={i}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            >
              <rect fill="transparent" height={ROW_H} width={W - lx} x={lx} y={y - ROW_H / 2} />
              <rect fill={rowColor(spec, i)} height={10} rx={2} width={10} x={lx} y={y - 5} />
              <text
                fill={hover === i ? vars.color.text : vars.color.textSecondary}
                fontSize={13}
                fontWeight={hover === i ? 600 : undefined}
                x={lx + 20}
                y={y + 4}
              >
                {rowLabel(row, spec.x)}
              </text>
              <text className={s.tick} textAnchor="end" x={W - 56} y={y + 4}>
                {formatChartValue(values[i], spec.format)}
              </text>
              <text
                fill={vars.color.text}
                fontSize={13}
                fontWeight={600}
                textAnchor="end"
                x={W}
                y={y + 4}
              >
                {cells[i]}%
              </text>
            </g>
          );
        })}
      </svg>
      {tip && <ChartTooltip height={H} state={tip} width={W} />}
    </div>
  );
}
