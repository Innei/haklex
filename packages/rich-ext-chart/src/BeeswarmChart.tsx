import { vars } from '@haklex/rich-style-token';
import { scaleLinear, scaleLog } from '@visx/scale';
import { useMemo, useState } from 'react';

import { dimmedBy, flag, groupFocus, useChartFocus } from './focus';
import { formatChartValue } from './format';
import { swarm } from './geometry';
import type { ChartLayout } from './layout';
import {
  buildYAxis,
  fitText,
  groupColor,
  groupNames,
  paletteColor,
  rowGroup,
  rowLabel,
  rowNumber,
} from './layout';
import { chartVars } from './palette.css';
import type { TooltipState } from './parts';
import { ChartTooltip } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const TOP = 24;
const AXIS_H = 24;
const LANE_PAD = 8;

const NICE = [1, 2, 3, 5];

function niceFloor(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.max(...NICE.map((m) => m * p).filter((c) => c <= v));
}

function niceCeil(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.min(...[...NICE, 10].map((m) => m * p).filter((c) => c >= v));
}

function logTicks(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let p = Math.floor(Math.log10(lo)); p <= Math.ceil(Math.log10(hi)); p++)
    for (const m of [1, 3]) {
      const t = m * 10 ** p;
      if (t >= lo && t <= hi) out.push(t);
    }
  return out;
}

function buildSwarm(spec: ChartSpec, layout: ChartLayout) {
  const { width: W, compact } = layout;
  const key = spec.series[0].key;
  const names = spec.group ? groupNames(spec) : [''];
  const values = spec.data.map((row) => rowNumber(row, key));
  const present = values.filter((v): v is number => v != null);
  const lo = spec.y?.min ?? Math.min(...present);
  const hi = spec.y?.max ?? Math.max(...present);
  const left = compact ? 0 : 96;
  const range: [number, number] = [left + 6, W - 8];
  let ticks: number[];
  let scale: (v: number) => number;
  if (spec.scale === 'log') {
    const domain: [number, number] = [niceFloor(lo), niceCeil(hi)];
    const log = scaleLog<number>({ domain, range });
    scale = (v) => log(Math.max(v, domain[0])) ?? 0;
    ticks = logTicks(domain[0], domain[1]);
  } else {
    const axis = buildYAxis(lo, hi, spec.format, compact, spec.y);
    const lin = scaleLinear<number>({ domain: axis.domain, range });
    scale = (v) => lin(v) ?? 0;
    ticks = axis.ticks;
  }
  const r = compact ? 2.2 : 2.8;
  let y = TOP + (spec.refs?.length ? 6 : 0);
  const lanes = names.map((name) => {
    const rows = spec.data.flatMap((row, i) =>
      values[i] != null && (spec.group ? rowGroup(spec, row) === name : true) ? [i] : [],
    );
    const dots = swarm(
      rows.map((i) => scale(values[i] as number)),
      r + 0.4,
    ).map((d) => ({ ...d, row: rows[d.index] }));
    const ext = Math.max(0, ...dots.map((d) => Math.abs(d.y))) + r;
    const labelH = compact && spec.group ? 16 : 0;
    const cy = y + labelH + ext + LANE_PAD;
    y = cy + ext + LANE_PAD;
    return { name, dots, cy, labelY: compact ? cy - ext - 8 : cy + 4 };
  });
  return { lanes, names, scale, ticks, r, left, bodyBottom: y, values };
}

export function beeswarmHeight(spec: ChartSpec, layout: ChartLayout): number {
  return buildSwarm(spec, layout).bodyBottom + AXIS_H;
}

export function BeeswarmChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W } = layout;
  const geo = useMemo(() => buildSwarm(spec, layout), [spec, layout]);
  const { lanes, names, scale, ticks, r, left, bodyBottom, values } = geo;
  const H = bodyBottom + AXIS_H;
  const [tip, setTip] = useState<TooltipState | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const focus = useChartFocus();
  const refs = spec.refs ?? [];
  const over = (v: number) => refs.some((ref) => v > ref.y);
  const colorOf = (name: string, j: number) =>
    spec.group ? groupColor(spec, names, name) : paletteColor(j);

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} viewBox={`0 0 ${W} ${H}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line className={s.gridLine} x1={scale(t)} x2={scale(t)} y1={TOP - 4} y2={bodyBottom} />
            <text className={s.tick} textAnchor="middle" x={scale(t)} y={H - 6}>
              {formatChartValue(t, { ...spec.format, unit: undefined })}
            </text>
          </g>
        ))}
        <line className={s.baseLine} x1={left} x2={W - 8} y1={bodyBottom} y2={bodyBottom} />
        {refs.map((ref) => {
          const count = values.filter((v) => v != null && v > ref.y).length;
          return (
            <g key={ref.label}>
              <line
                stroke={chartVars.reference}
                strokeDasharray="4 3"
                x1={scale(ref.y)}
                x2={scale(ref.y)}
                y1={TOP - 8}
                y2={bodyBottom}
              />
              <text fontSize={11} textAnchor="end" x={scale(ref.y) - 6} y={TOP - 10}>
                <tspan fill={vars.color.textSecondary}>{ref.label}</tspan>
                <tspan dx={6} fill={vars.color.text} fontWeight={600}>
                  {count} over
                </tspan>
              </text>
            </g>
          );
        })}
        {lanes.map((lane, j) => {
          const color = colorOf(lane.name, j);
          return (
            <g
              className={s.mark}
              data-dim={flag(!!spec.group && dimmedBy(focus.key, groupFocus(lane.name)))}
              data-swarm-lane=""
              key={lane.name}
            >
              {spec.group && (
                <text
                  fontSize={12}
                  fontWeight={lane.dots.some((d) => d.row === hover) ? 600 : undefined}
                  x={0}
                  y={lane.labelY}
                  fill={
                    lane.dots.some((d) => d.row === hover)
                      ? vars.color.text
                      : vars.color.textSecondary
                  }
                >
                  {fitText(lane.name, left ? left - 8 : W, 12)}
                </text>
              )}
              {lane.dots.map((d) => {
                const v = values[d.row] as number;
                const hot = over(v);
                const active = hover === d.row;
                return (
                  <circle
                    cx={d.x}
                    cy={lane.cy + d.y}
                    data-active={flag(active)}
                    data-over-ref={hot ? '' : undefined}
                    data-swarm-dot=""
                    fill={color}
                    fillOpacity={hot || active ? 1 : 0.75}
                    key={d.row}
                    pointerEvents="none"
                    r={active ? r + 2.2 : r}
                    stroke={active || hot ? vars.color.text : undefined}
                    strokeWidth={active ? 1.5 : hot ? 1 : undefined}
                  />
                );
              })}
              {lane.dots.map((d) => {
                const v = values[d.row] as number;
                return (
                  <circle
                    cx={d.x}
                    cy={lane.cy + d.y}
                    fill="transparent"
                    key={`h-${d.row}`}
                    r={r + 3}
                    {...pointTarget(events, pointOf(spec, 0, d.row), {
                      enter: () => {
                        setHover(d.row);
                        setTip({
                          x: d.x,
                          y: Math.max(0, lane.cy + d.y - 24),
                          side: d.x > W / 2 ? 'left' : 'right',
                          title: rowLabel(spec.data[d.row], spec.x),
                          rows: [
                            {
                              color,
                              label: spec.series[0].label || spec.series[0].key,
                              value: formatChartValue(v, spec.format),
                            },
                          ],
                        });
                      },
                      leave: () => {
                        setHover(null);
                        setTip(null);
                      },
                    })}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
      {tip && <ChartTooltip height={H} state={tip} width={W} />}
    </div>
  );
}
