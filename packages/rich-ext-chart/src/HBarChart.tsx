import { vars } from '@haklex/rich-style-token';
import { scaleLinear } from '@visx/scale';
import { useMemo, useState } from 'react';

import { buildSegments } from './BarChart';
import { estimateTextWidth, formatChartValue } from './format';
import type { ChartLayout } from './layout';
import {
  buildYAxis,
  fitText,
  MARGIN_TOP,
  rowLabel,
  rowNumber,
  seriesColor,
  seriesName,
} from './layout';
import { chartVars } from './palette.css';
import type { TooltipState } from './parts';
import { ChartTooltip } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const AXIS_H = 24;
const GAP = 2;

function rowHeight(spec: ChartSpec): number {
  const k = spec.stacked ? 1 : spec.series.length;
  return k === 1 ? 26 : 10 + k * 12;
}

export function hbarHeight(spec: ChartSpec): number {
  return MARGIN_TOP + spec.data.length * rowHeight(spec) + AXIS_H;
}

function hbarPath(x0: number, x1: number, y: number, h: number, radius: number): string {
  const r = Math.min(radius, h / 2, Math.abs(x1 - x0));
  if (x1 >= x0)
    return `M${x0},${y}H${x1 - r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 - r},${y + h}H${x0}Z`;
  return `M${x0},${y}H${x1 + r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 + r},${y + h}H${x0}Z`;
}

export function HBarChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, compact } = layout;
  const H = hbarHeight(spec);
  const rowH = rowHeight(spec);
  const k = spec.series.length;
  const [tip, setTip] = useState<TooltipState | null>(null);

  const geo = useMemo(() => {
    const segments = spec.stacked ? buildSegments(spec) : null;
    let min = 0;
    let max = 0;
    spec.data.forEach((row, i) => {
      if (segments)
        for (const g of segments[i]) {
          min = Math.min(min, g.y0);
          max = Math.max(max, g.y1);
        }
      else
        for (const se of spec.series) {
          const v = rowNumber(row, se.key) ?? 0;
          min = Math.min(min, v);
          max = Math.max(max, v);
        }
    });
    const axis = buildYAxis(min, max, spec.format, compact, spec.y);
    const labels = spec.data.map((row) => rowLabel(row, spec.x));
    const labelW =
      Math.min(Math.max(...labels.map((l) => estimateTextWidth(l, 12))), compact ? 110 : 200) + 14;
    const valueRoom = !segments && k <= 2 ? 48 : 12;
    const x = scaleLinear<number>({ domain: axis.domain, range: [labelW, W - valueRoom] });
    return { axis, labels, labelW, x, segments };
  }, [spec, W, compact, k]);

  const { axis, labels, labelW, x, segments } = geo;
  const xv = (v: number) => x(v) ?? 0;
  const bodyBottom = MARGIN_TOP + spec.data.length * rowH;
  const showValues = !segments && k <= 2;

  const showTip = (i: number) =>
    setTip({
      x: Math.min(xv(axis.domain[1]), W - 160),
      y: MARGIN_TOP + i * rowH,
      title: labels[i],
      side: 'left',
      rows: spec.series.map((se, j) => ({
        color: seriesColor(spec, j),
        label: seriesName(spec, j),
        value: formatChartValue(rowNumber(spec.data[i], se.key), spec.format),
      })),
    });

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} viewBox={`0 0 ${W} ${H}`}>
        {axis.ticks.map((t, i) => (
          <g key={t}>
            <line
              className={t === 0 ? s.baseLine : s.gridLine}
              x1={xv(t)}
              x2={xv(t)}
              y1={MARGIN_TOP}
              y2={bodyBottom}
            />
            <text className={s.tick} textAnchor="middle" x={xv(t)} y={H - 6}>
              {axis.labels[i]}
            </text>
          </g>
        ))}
        {spec.data.map((row, i) => {
          const top = MARGIN_TOP + i * rowH;
          const hover = { enter: () => showTip(i), leave: () => setTip(null) };
          return (
            <g key={i}>
              {tip?.title === labels[i] && (
                <rect
                  fill={chartVars.hoverWash}
                  height={rowH}
                  rx={4}
                  width={W - labelW + 6}
                  x={labelW - 6}
                  y={top}
                />
              )}
              <text
                fill={vars.color.textSecondary}
                fontSize={12}
                textAnchor="end"
                x={labelW - 10}
                y={top + rowH / 2 + 4}
              >
                {fitText(labels[i], labelW - 14, 12)}
              </text>
              {segments
                ? segments[i].map((g) =>
                    g.value === 0 ? null : (
                      <path
                        data-bar-horizontal=""
                        fill={seriesColor(spec, g.series)}
                        key={g.series}
                        d={hbarPath(
                          xv(g.y0) + (g.y0 === 0 ? 0 : GAP / 2),
                          xv(g.y1),
                          top + (rowH - 14) / 2,
                          14,
                          g.rounded ? 3 : 0,
                        )}
                        {...pointTarget(events, pointOf(spec, g.series, i), hover)}
                      />
                    ),
                  )
                : spec.series.map((se, j) => {
                    const v = rowNumber(row, se.key);
                    if (v == null) return null;
                    const bh = k === 1 ? 14 : 10;
                    const y = top + (rowH - k * bh - (k - 1) * GAP) / 2 + j * (bh + GAP);
                    const strong = spec.highlight === se.key;
                    return (
                      <g key={se.key}>
                        <path
                          d={hbarPath(xv(0), xv(v), y, bh, 3)}
                          data-bar-horizontal=""
                          fill={seriesColor(spec, j)}
                          {...pointTarget(events, pointOf(spec, j, i), hover)}
                        />
                        {showValues && (!spec.highlight || strong) && (
                          <text
                            className={strong ? s.valueLabelStrong : s.valueLabel}
                            textAnchor={v >= 0 ? 'start' : 'end'}
                            x={xv(v) + (v >= 0 ? 6 : -6)}
                            y={y + bh / 2 + 4}
                          >
                            {formatChartValue(v, spec.format)}
                          </text>
                        )}
                      </g>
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
