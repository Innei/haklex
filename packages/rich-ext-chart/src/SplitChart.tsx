import { vars } from '@haklex/rich-style-token';
import { useMemo, useRef } from 'react';

import { flag } from './focus';
import { estimateTextWidth, formatChartValue } from './format';
import { useRowHover } from './hover';
import type { ChartLayout } from './layout';
import { rowIds, rowNumber, tint } from './layout';
import type { Group, Target } from './motion/scene';
import { useScene } from './motion/useScene';
import { chartVars } from './palette.css';
import { type PointEvents, pointOf, pointTarget } from './points';
import type { SplitSegment } from './sizing';
import {
  SPLIT_BAR_H as BAR_H,
  SPLIT_TOTAL_H as TOTAL_H,
  splitHeight,
  splitSegments,
} from './sizing';
import * as s from './styles.css';
import type { ChartSpec } from './types';

function splitTarget(goal: readonly SplitSegment[], ids: readonly string[]): Target {
  const segs: Group = new Map();
  for (const g of goal)
    segs.set(ids[g.i], {
      p: { x: g.x, w: g.w, o: 1, color: g.color },
      enter: { x: g.x + g.w / 2, w: 0, o: 0, color: g.color },
    });
  return {
    groups: { segs },
    exits: {
      segs: (_, p) => ({ ...p, x: (p.x as number) + (p.w as number) / 2, w: 0, o: 0 }),
    },
  };
}

export function SplitChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W } = layout;
  const H = splitHeight(spec, layout);
  const split = useMemo(() => splitSegments(spec, W), [spec, W]);
  const { total, segments: goal, outside: goalOutside, inside } = split;
  const ids = useMemo(() => rowIds(spec), [spec]);
  const svgRef = useRef<SVGSVGElement>(null);
  const target = useMemo(() => splitTarget(split.segments, ids), [split, ids]);
  const shown = useScene(target, svgRef);
  const place = <T extends { i: number; x: number; w: number }>(g: T): T => {
    const p = shown.segs?.get(ids[g.i])?.p;
    return p ? { ...g, x: p.x as number, w: p.w as number } : g;
  };
  const segments = goal.map(place);
  const outside = goalOutside.map(place);
  const leavingSegs = [...(shown.segs ?? [])].filter(([, v]) => v.leaving);
  const barBottom = TOTAL_H + BAR_H;
  const leaders: { g: SplitSegment; k: number; right: number; w: number }[] = [];
  let cursor = W;
  for (const [k, g] of [...outside].reverse().entries()) {
    const text = `${g.label} ${g.pct}`;
    const w = estimateTextWidth(text, 12);
    const right = Math.min(cursor, Math.max(w, g.x + g.w / 2 + w / 2));
    cursor = right - w - 16;
    leaders.push({ g, right, w, k });
  }
  const clipId = `split-${W}`;
  const [hover, setHover] = useRowHover(spec);
  const dim = (i: number) => flag(hover != null && hover !== i);
  const track = (i: number) => ({ enter: () => setHover(i), leave: () => setHover(null) });
  const live = (i: number) => ({
    onPointerEnter: () => setHover(i),
    onPointerLeave: () => setHover(null),
  });
  const totalText = formatChartValue(total, { ...spec.format, compact: false }).replace(
    /\d{4,}/,
    (d) => Number(d).toLocaleString('en-US'),
  );
  const hovered = hover == null ? null : segments[hover];
  const hoveredValue =
    hover == null
      ? ''
      : formatChartValue(rowNumber(spec.data[hover], spec.series[0].key), spec.format);

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} ref={svgRef} viewBox={`0 0 ${W} ${H}`}>
        <text
          data-row={hover ?? undefined}
          data-split-total=""
          fill={vars.color.textTertiary}
          fontSize={12}
          textAnchor="end"
          x={W}
          y={16}
        >
          {hovered ? (
            <>
              {hovered.label}{' '}
              <tspan fill={vars.color.text} fontSize={15} fontWeight={600}>
                {hoveredValue}
              </tspan>
              <tspan dx={6}>{hovered.pct}</tspan>
            </>
          ) : (
            <>
              Total{' '}
              <tspan fill={vars.color.text} fontSize={15} fontWeight={600}>
                {totalText}
              </tspan>
            </>
          )}
        </text>
        <defs>
          <clipPath id={clipId}>
            <rect height={BAR_H} rx={8} width={W} x={0} y={TOTAL_H} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          {leavingSegs.map(([key, { p }]) => (
            <rect
              fill={tint(p.color as string, 32)}
              height={BAR_H}
              key={key}
              opacity={p.o as number}
              pointerEvents="none"
              width={p.w as number}
              x={p.x as number}
              y={TOTAL_H}
            />
          ))}
          {segments.map((g) => (
            <g
              className={s.mark}
              data-dim={dim(g.i)}
              data-split-seg=""
              key={ids[g.i]}
              {...pointTarget(events, pointOf(spec, 0, g.i), track(g.i))}
            >
              <rect
                fill={tint(g.color, hover === g.i ? 48 : 32)}
                height={BAR_H}
                width={g.w}
                x={g.x}
                y={TOTAL_H}
              />
              <rect
                fill={g.color}
                height={hover === g.i ? 4 : 3}
                width={g.w}
                x={g.x}
                y={barBottom - (hover === g.i ? 4 : 3)}
              />
            </g>
          ))}
        </g>
        {segments.filter(inside).map((g) => (
          <text
            className={s.mark}
            data-dim={dim(g.i)}
            fontSize={12.5}
            key={ids[g.i]}
            pointerEvents="none"
            x={g.x + 12}
            y={TOTAL_H + BAR_H / 2 + 4}
          >
            <tspan fill={vars.color.text}>{g.label}</tspan>
            <tspan dx={6} fill={vars.color.text} fontWeight={600}>
              {g.pct}
            </tspan>
          </text>
        ))}
        {leaders.map(({ g, right, w, k }) => {
          const cx = g.x + g.w / 2;
          const tx = right - w / 2;
          const elbow = barBottom + 6 + (leaders.length - 1 - k) * 4;
          return (
            <g className={s.mark} data-dim={dim(g.i)} data-leader="" key={ids[g.i]} {...live(g.i)}>
              <path
                d={`M${cx} ${barBottom + 2}V${elbow}H${tx}V${H - 18}`}
                fill="none"
                stroke={chartVars.reference}
              />
              <text fontSize={12} textAnchor="end" x={right} y={H - 4}>
                <tspan fill={vars.color.textSecondary}>{g.label}</tspan>
                <tspan dx={4} fill={vars.color.text} fontWeight={600}>
                  {g.pct}
                </tspan>
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
