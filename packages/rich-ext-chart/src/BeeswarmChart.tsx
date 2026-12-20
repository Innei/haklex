import { vars } from '@haklex/rich-style-token';
import { useMemo, useRef, useState } from 'react';

import { dimmedBy, flag, groupFocus, useChartFocus } from './focus';
import { formatChartValue } from './format';
import type { ChartLayout } from './layout';
import { fitText, groupColor, paletteColor, rowIds, rowLabel } from './layout';
import { OUT, TIMING } from './motion/easing';
import type { Group, Target } from './motion/scene';
import { useScene } from './motion/useScene';
import { chartVars } from './palette.css';
import type { TooltipState } from './parts';
import { ChartTooltip } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import { BEESWARM_AXIS_H as AXIS_H, BEESWARM_TOP as TOP, buildSwarm } from './sizing';
import * as s from './styles.css';
import type { ChartSpec } from './types';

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
  const svgRef = useRef<SVGSVGElement>(null);
  const ids = useMemo(() => rowIds(spec), [spec]);
  const target = useMemo<Target>(() => {
    const dots: Group = new Map();
    lanes.forEach((lane, j) => {
      const color = spec.group ? groupColor(spec, names, lane.name) : paletteColor(j);
      for (const d of lane.dots)
        dots.set(ids[d.row], {
          p: { x: d.x, y: lane.cy + d.y, o: 1, r: 1, color },
          enter: { x: d.x, y: lane.cy + d.y, o: 0, r: 0, color },
        });
    });
    return {
      groups: { dots },
      enterTiming: { dots: { dur: TIMING.enter, ease: OUT } },
      exits: { dots: (_, shown) => ({ ...shown, o: 0, r: 0 }) },
    };
  }, [lanes, names, ids, spec]);
  const shown = useScene(target, svgRef);
  const dotAt = (row: number) => shown.dots?.get(ids[row])?.p;
  const leaving = [...(shown.dots ?? [])].filter(([, v]) => v.leaving);
  const focus = useChartFocus();
  const refs = spec.refs ?? [];
  const over = (v: number) => refs.some((ref) => v > ref.y);
  const colorOf = (name: string, j: number) =>
    spec.group ? groupColor(spec, names, name) : paletteColor(j);

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} ref={svgRef} viewBox={`0 0 ${W} ${H}`}>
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
                const at = dotAt(d.row);
                const grow = (at?.r as number) ?? 1;
                return (
                  <circle
                    cx={(at?.x as number) ?? d.x}
                    cy={(at?.y as number) ?? lane.cy + d.y}
                    data-active={flag(active)}
                    data-over-ref={hot ? '' : undefined}
                    data-swarm-dot=""
                    fill={color}
                    fillOpacity={hot || active ? 1 : 0.75}
                    key={ids[d.row]}
                    opacity={(at?.o as number) ?? 1}
                    pointerEvents="none"
                    r={(active ? r + 2.2 : r) * grow}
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
                    key={`h-${ids[d.row]}`}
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
        {leaving.map(([id, { p }]) => (
          <circle
            cx={p.x as number}
            cy={p.y as number}
            fill={p.color as string}
            fillOpacity={0.75}
            key={id}
            opacity={p.o as number}
            pointerEvents="none"
            r={r * (p.r as number)}
          />
        ))}
      </svg>
      {tip && <ChartTooltip height={H} state={tip} width={W} />}
    </div>
  );
}
