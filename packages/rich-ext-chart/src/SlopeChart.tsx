import { vars } from '@haklex/rich-style-token';
import { scaleLinear } from '@visx/scale';
import { useState } from 'react';

import { flag } from './focus';
import { formatChartValue } from './format';
import { rankMoves, relaxLabels } from './geometry';
import type { ChartLayout } from './layout';
import { fitText, paletteColor, rowKeys, rowLabel, rowNumber, seriesName } from './layout';
import { chartVars } from './palette.css';
import { ChartTooltip } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import { slopeHeight } from './sizing';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const TOP = 40;
const BOTTOM = 12;
const GAP = 16;

const moveMark = (move: number) => (move > 0 ? `↑${move}` : move < 0 ? `↓${-move}` : '=');

export function SlopeChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, compact } = layout;
  const H = slopeHeight(layout);
  const [a, b] = spec.series;
  const before = spec.data.map((row) => rowNumber(row, a.key) ?? 0);
  const after = spec.data.map((row) => rowNumber(row, b.key) ?? 0);
  const labels = spec.data.map((row) => rowLabel(row, spec.x));
  const keys = rowKeys(spec);
  const lo = Math.min(...before, ...after);
  const hi = Math.max(...before, ...after);
  const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.1 || 1;
  const domain: [number, number] = [spec.y?.min ?? lo - pad, spec.y?.max ?? hi + pad];
  const y = scaleLinear<number>({ domain, range: [H - BOTTOM, TOP] });
  const yv = (v: number) => y(v) ?? 0;
  const xl = compact ? 132 : 260;
  const xr = compact ? W - 70 : W - 260;
  const moves = rankMoves(before, after);
  const leftY = relaxLabels(before.map(yv), GAP, TOP, H - BOTTOM);
  const rightY = relaxLabels(after.map(yv), GAP, TOP, H - BOTTOM);

  const colorOf = (i: number) => {
    if (spec.highlight && spec.highlight !== labels[i]) return chartVars.reference;
    if (after[i] > before[i]) return paletteColor(0);
    if (after[i] < before[i]) return paletteColor(1);
    return chartVars.reference;
  };
  const [hover, setHover] = useState<number | null>(null);
  const strong = (i: number) => hover === i || (hover == null && spec.highlight === labels[i]);
  const dim = (i: number) => hover != null && hover !== i;
  const activeColor = (i: number) => {
    const c = colorOf(i);
    if (c !== chartVars.reference) return c;
    if (after[i] > before[i]) return paletteColor(0);
    if (after[i] < before[i]) return paletteColor(1);
    return vars.color.text;
  };
  const lineColor = (i: number) => (hover === i ? activeColor(i) : colorOf(i));
  const rank = (i: number) => (hover === i ? 2 : spec.highlight === labels[i] ? 1 : 0);
  const order = spec.data.map((_, i) => i).sort((p, q) => rank(p) - rank(q));
  const track = (i: number) => ({
    onPointerEnter: () => setHover(i),
    onPointerLeave: () => setHover(null),
  });
  const delta = (i: number) => {
    const d = after[i] - before[i];
    const signed = formatChartValue(d, { ...spec.format, signed: true });
    if (!before[i]) return signed;
    const pct = Math.round((d / Math.abs(before[i])) * 100);
    return `${signed} · ${pct > 0 ? '+' : ''}${pct}%`;
  };
  const tip =
    hover == null
      ? null
      : {
          x: compact ? (xl + xr) / 2 : xr + 84,
          y: Math.max(
            0,
            (compact ? Math.min(yv(before[hover]), yv(after[hover])) : rightY[hover]) - 20,
          ),
          side: 'right' as const,
          title: labels[hover],
          rows: [
            {
              color: chartVars.reference,
              label: seriesName(spec, 0),
              value: formatChartValue(before[hover], spec.format),
            },
            {
              color: activeColor(hover),
              label: seriesName(spec, 1),
              value: formatChartValue(after[hover], spec.format),
            },
            { color: 'transparent', label: 'Change', value: delta(hover) },
          ],
        };

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} viewBox={`0 0 ${W} ${H}`}>
        {(
          [
            ['before', xl],
            ['after', xr],
          ] as const
        ).map(([side, cx], j) => (
          <g key={side}>
            <text className={s.xLabel} textAnchor="middle" x={cx} y={16}>
              {seriesName(spec, j)}
            </text>
            <line stroke={chartVars.grid} strokeWidth={1.5} x1={cx} x2={cx} y1={26} y2={H - 4} />
          </g>
        ))}
        {order.map((i) => {
          const color = lineColor(i);
          return (
            <g
              className={s.mark}
              data-active={flag(hover === i)}
              data-dim={flag(dim(i))}
              data-slope-row=""
              key={i}
              {...track(i)}
            >
              <line
                stroke="transparent"
                strokeWidth={14}
                x1={xl}
                x2={xr}
                y1={yv(before[i])}
                y2={yv(after[i])}
              />
              <line
                pointerEvents="none"
                stroke={color}
                strokeLinecap="round"
                strokeWidth={hover === i ? 2.75 : strong(i) ? 2.25 : 1.5}
                x1={xl}
                x2={xr}
                y1={yv(before[i])}
                y2={yv(after[i])}
              />
              <circle
                cx={xl}
                cy={yv(before[i])}
                fill={color}
                r={hover === i ? 4.5 : 3.5}
                stroke={hover === i ? vars.color.bg : undefined}
                strokeWidth={2}
                {...pointTarget(events, pointOf(spec, 0, i))}
              />
              <circle
                cx={xr}
                cy={yv(after[i])}
                fill={color}
                r={hover === i ? 4.5 : 3.5}
                stroke={hover === i ? vars.color.bg : undefined}
                strokeWidth={2}
                {...pointTarget(events, pointOf(spec, 1, i))}
              />
            </g>
          );
        })}
        {spec.data.map((_, i) => {
          const ly = leftY[i];
          const ry = rightY[i];
          return (
            <g className={s.mark} data-dim={flag(dim(i))} key={keys[i]} {...track(i)}>
              {Math.abs(ly - yv(before[i])) > 2 && (
                <path
                  d={`M${xl - 10} ${ly}L${xl - 5} ${yv(before[i])}`}
                  fill="none"
                  stroke={chartVars.muted}
                />
              )}
              <text fontSize={12} textAnchor="end" x={xl - 12} y={ly + 4}>
                <tspan
                  fill={strong(i) ? vars.color.text : vars.color.textSecondary}
                  fontWeight={strong(i) ? 600 : undefined}
                >
                  {fitText(labels[i], xl - 70, 12)}
                </tspan>
                <tspan dx={8} fill={vars.color.text} fontWeight={500}>
                  {formatChartValue(before[i], spec.format)}
                </tspan>
              </text>
              {Math.abs(ry - yv(after[i])) > 2 && (
                <path
                  d={`M${xr + 5} ${yv(after[i])}L${xr + 10} ${ry}`}
                  fill="none"
                  stroke={chartVars.muted}
                />
              )}
              <text data-rank-move={moves[i]} fontSize={12} x={xr + 12} y={ry + 4}>
                <tspan fill={vars.color.text} fontWeight={500}>
                  {formatChartValue(after[i], spec.format)}
                </tspan>
                <tspan
                  dx={8}
                  fill={strong(i) ? activeColor(i) : vars.color.textTertiary}
                  fontSize={11}
                  fontWeight={strong(i) ? 600 : undefined}
                >
                  {moveMark(moves[i])}
                </tspan>
              </text>
            </g>
          );
        })}
      </svg>
      {tip && <ChartTooltip height={H} state={tip} width={W} />}
    </div>
  );
}
