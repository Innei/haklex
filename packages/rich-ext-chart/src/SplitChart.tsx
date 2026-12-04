import { vars } from '@haklex/rich-style-token';
import { useState } from 'react';

import { flag } from './focus';
import { estimateTextWidth, formatChartValue } from './format';
import type { ChartLayout } from './layout';
import { rowColor, rowLabel, rowNumber, tint } from './layout';
import { chartVars } from './palette.css';
import { type PointEvents, pointOf, pointTarget } from './points';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const TOTAL_H = 26;
const BAR_H = 40;
const GAP = 3;
const LEADER_H = 36;

interface Segment {
  color: string;
  i: number;
  label: string;
  pct: string;
  w: number;
  x: number;
}

function layoutSegments(spec: ChartSpec, width: number) {
  const key = spec.series[0].key;
  const values = spec.data.map((row) => Math.max(0, rowNumber(row, key) ?? 0));
  const total = values.reduce((a, b) => a + b, 0);
  const usable = width - GAP * (spec.data.length - 1);
  let x = 0;
  const segments: Segment[] = values.map((v, i) => {
    const w = total ? Math.max(2, (v / total) * usable) : usable / values.length;
    const seg = {
      i,
      x,
      w,
      color: rowColor(spec, i),
      label: rowLabel(spec.data[i], spec.x),
      pct: `${total ? ((v / total) * 100).toFixed(1) : '0'}%`,
    };
    x += w + GAP;
    return seg;
  });
  const inside = (g: Segment) => g.w >= estimateTextWidth(`${g.label}  ${g.pct}`, 12.5) + 24;
  return { total, segments, outside: segments.filter((g) => !inside(g)), inside };
}

export function splitHeight(spec: ChartSpec, layout: ChartLayout): number {
  const { outside } = layoutSegments(spec, layout.width);
  return TOTAL_H + BAR_H + (outside.length ? LEADER_H : 4);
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
  const { total, segments, outside, inside } = layoutSegments(spec, W);
  const barBottom = TOTAL_H + BAR_H;
  let cursor = W;
  const leaders = [...outside].reverse().map((g, k) => {
    const text = `${g.label} ${g.pct}`;
    const w = estimateTextWidth(text, 12);
    const right = Math.min(cursor, Math.max(w, g.x + g.w / 2 + w / 2));
    cursor = right - w - 16;
    return { g, right, w, k };
  });
  const clipId = `split-${W}`;
  const [hover, setHover] = useState<number | null>(null);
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
      <svg aria-hidden className={s.svg} viewBox={`0 0 ${W} ${H}`}>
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
          {segments.map((g) => (
            <g
              className={s.mark}
              data-dim={dim(g.i)}
              data-split-seg=""
              key={g.i}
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
            key={g.i}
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
            <g className={s.mark} data-dim={dim(g.i)} data-leader="" key={g.i} {...live(g.i)}>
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
