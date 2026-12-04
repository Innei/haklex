import { vars } from '@haklex/rich-style-token';
import { useState } from 'react';

import { dimmedBy, flag, seriesFocus, useChartFocus } from './focus';
import { estimateTextWidth, formatChartValue } from './format';
import type { ChartLayout } from './layout';
import { fitText, rowKeys, rowLabel, rowNumber, seriesColor, seriesName } from './layout';
import { chartVars } from './palette.css';
import type { TooltipState } from './parts';
import { ChartTooltip } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import { radarHeight } from './sizing';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const RINGS = [0.25, 0.5, 0.75, 1];

export function RadarChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, compact } = layout;
  const H = radarHeight(layout);
  const [tip, setTip] = useState<TooltipState | null>(null);
  const n = spec.data.length;
  const keys = rowKeys(spec);
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.min(H / 2 - 36, W / 2 - (compact ? 70 : 120));
  const values = spec.data.map((row) =>
    spec.series.map((se) => Math.max(0, rowNumber(row, se.key) ?? 0)),
  );
  const globalMax = Math.max(...values.flat(), 0) || 1;
  const scaleOf = (i: number) => (spec.normalize ? Math.max(...values[i]) || 1 : globalMax);
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const at = (i: number, f: number): [number, number] => [
    cx + Math.cos(angle(i)) * R * f,
    cy + Math.sin(angle(i)) * R * f,
  ];
  const ring = (f: number) => spec.data.map((_, i) => at(i, f).join(',')).join(' ');
  const order = spec.series
    .map((_, j) => j)
    .sort(
      (a, b) =>
        Number(spec.highlight === spec.series[a].key) -
        Number(spec.highlight === spec.series[b].key),
    );

  const [axis, setAxis] = useState<number | null>(null);
  const focus = useChartFocus();
  const enterAxis = (i: number) => {
    setAxis(i);
    showTip(i);
  };
  const leaveAxis = () => {
    setAxis(null);
    setTip(null);
  };
  const wedge = (i: number) => {
    const half = Math.PI / n;
    const reach = R * 1.3;
    const p = (a: number) => `${cx + Math.cos(a) * reach},${cy + Math.sin(a) * reach}`;
    return `M${cx},${cy}L${p(angle(i) - half)}A${reach},${reach} 0 0 1 ${p(angle(i) + half)}Z`;
  };
  const showTip = (i: number) => {
    const [ex, ey] = at(i, 1);
    const [lx, ly] = at(i, compact ? 1.1 : 1.12);
    const dx = lx - cx;
    const labelW = estimateTextWidth(rowLabel(spec.data[i], spec.x), 12);
    const outside = !compact;
    const x = outside
      ? Math.abs(dx) < 4
        ? lx + labelW / 2
        : lx + (dx > 0 ? labelW : -labelW)
      : ex;
    setTip({
      x,
      y: Math.max(0, (outside ? ly : ey) - 20),
      side: outside ? (dx >= -4 ? 'right' : 'left') : ex > cx ? 'left' : 'right',
      title: rowLabel(spec.data[i], spec.x),
      rows: spec.series.map((se, j) => ({
        color: seriesColor(spec, j),
        label: seriesName(spec, j),
        value: formatChartValue(rowNumber(spec.data[i], se.key), spec.format),
      })),
    });
  };

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} viewBox={`0 0 ${W} ${H}`}>
        {RINGS.map((f) => (
          <polygon fill="none" key={f} points={ring(f)} stroke={chartVars.grid} strokeWidth={1.5} />
        ))}
        {spec.data.map((row, i) => {
          const [x, y] = at(i, 1);
          const [lx, ly] = at(i, compact ? 1.1 : 1.12);
          const dx = lx - cx;
          const anchor = Math.abs(dx) < 4 ? 'middle' : dx > 0 ? 'start' : 'end';
          const room = anchor === 'middle' ? W / 2 : dx > 0 ? W - lx : lx;
          return (
            <g key={keys[i]}>
              <line
                stroke={axis === i ? chartVars.crosshair : chartVars.grid}
                strokeWidth={1.5}
                x1={cx}
                x2={x}
                y1={cy}
                y2={y}
              />
              <text
                fill={axis === i ? vars.color.text : vars.color.textSecondary}
                fontSize={compact ? 11 : 12}
                fontWeight={axis === i ? 600 : undefined}
                textAnchor={anchor}
                x={lx}
                y={ly + (ly > cy + 4 ? 10 : ly < cy - 4 ? -2 : 4)}
              >
                {fitText(rowLabel(row, spec.x), room - 4, compact ? 11 : 12)}
              </text>
            </g>
          );
        })}
        {order.map((j) => {
          const color = seriesColor(spec, j);
          const pts = spec.data.map((_, i) => at(i, values[i][j] / scaleOf(i)));
          return (
            <g
              className={s.mark}
              data-dim={flag(dimmedBy(focus.key, seriesFocus(spec.series[j].key)))}
              data-radar-series=""
              key={spec.series[j].key}
            >
              <polygon
                fill={color}
                fillOpacity={focus.key === seriesFocus(spec.series[j].key) ? 0.22 : 0.1}
                points={pts.map((p) => p.join(',')).join(' ')}
                stroke={color}
                strokeLinejoin="round"
                strokeWidth={2}
              />
              {pts.map(([x, y], i) => (
                <circle
                  cx={x}
                  cy={y}
                  data-active={flag(axis === i)}
                  data-radar-dot=""
                  fill={color}
                  key={keys[i]}
                  r={axis === i ? 4.5 : 3}
                  stroke={axis === i ? vars.color.bg : undefined}
                  strokeWidth={2}
                />
              ))}
            </g>
          );
        })}
        {spec.data.map((_, i) => (
          <path
            d={wedge(i)}
            data-radar-axis={i}
            fill="transparent"
            key={keys[i]}
            onPointerEnter={() => enterAxis(i)}
            onPointerLeave={leaveAxis}
          />
        ))}
        {order.map((j) =>
          spec.data.map((_, i) => {
            const [x, y] = at(i, values[i][j] / scaleOf(i));
            return (
              <circle
                cx={x}
                cy={y}
                fill="transparent"
                key={`${spec.series[j].key}-${keys[i]}`}
                r={7}
                {...pointTarget(events, pointOf(spec, j, i), {
                  enter: () => enterAxis(i),
                  leave: leaveAxis,
                })}
              />
            );
          }),
        )}
      </svg>
      {tip && <ChartTooltip height={H} state={tip} width={W} />}
    </div>
  );
}
