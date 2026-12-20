import { type RefObject, useMemo, useRef } from 'react';

import { estimateTextWidth } from './format';
import type { YAxis } from './layout';
import { uniqueKeys } from './layout';
import { TIMING } from './motion/easing';
import type { Target } from './motion/scene';
import { useScene } from './motion/useScene';
import * as s from './styles.css';

export interface TooltipRow {
  color: string;
  forecast?: string;
  label: string;
  value: string;
}

export interface TooltipState {
  rows: TooltipRow[];
  side: 'left' | 'right';
  title: string;
  x: number;
  y: number;
}

export function ChartTooltip({
  state,
  width,
  height,
}: {
  state: TooltipState;
  width: number;
  height: number;
}) {
  const left = `${(state.x / width) * 100}%`;
  const top = `${(state.y / height) * 100}%`;
  const transform = state.side === 'left' ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)';
  return (
    <div aria-hidden className={s.tooltip} data-chart-tooltip="" style={{ left, top, transform }}>
      {state.title && <div className={s.tooltipTitle}>{state.title}</div>}
      {state.rows.map((row) => (
        <div className={s.tooltipRow} key={row.label}>
          <i className={s.tooltipKey} style={{ background: row.color }} />
          <span className={s.tooltipValue}>
            {row.value}
            {row.forecast && <span className={s.tooltipForecast}> → {row.forecast}</span>}
          </span>
          <span className={s.tooltipLabel}>{row.label}</span>
        </div>
      ))}
    </div>
  );
}

export function useTicks(axis: YAxis, ref: RefObject<Element | null>) {
  const target = useMemo<Target>(
    () => ({
      groups: {
        ticks: new Map(
          axis.ticks.map((t, i) => [
            String(t),
            {
              p: { o: 1, label: axis.labels[i] },
              enter: { o: 0, label: axis.labels[i] },
              dur: 0,
              fade: { delay: TIMING.tickInDelay, dur: TIMING.tickIn },
            },
          ]),
        ),
      },
      exitTiming: { ticks: { dur: 0, fade: { dur: TIMING.tickOut } } },
    }),
    [axis],
  );
  const frame = useScene(target, ref);
  return [...(frame.ticks ?? [])].map(([key, { p }]) => ({
    key,
    value: Number(key),
    label: p.label as string,
    o: p.o as number,
  }));
}

export function YGrid({
  axis,
  y,
  left,
  right,
}: {
  axis: YAxis;
  y: (v: number) => number;
  left: number;
  right: number;
}) {
  const ref = useRef<SVGGElement>(null);
  const ticks = useTicks(axis, ref);
  return (
    <g ref={ref}>
      {ticks.map((t) => {
        const ty = y(t.value);
        return (
          <g data-tick={t.key} key={t.key} opacity={t.o}>
            <line
              className={t.value === 0 ? s.baseLine : s.gridLine}
              x1={left}
              x2={right}
              y1={ty}
              y2={ty}
            />
            <text className={s.tick} textAnchor="end" x={left - 8} y={ty + 4}>
              {t.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function XLabels({
  labels,
  centers,
  y,
  rotate,
}: {
  labels: string[];
  centers: number[];
  y: number;
  rotate: boolean;
}) {
  const keys = uniqueKeys(labels);
  if (rotate) {
    return (
      <g>
        {labels.map((label, i) => (
          <text
            className={s.xLabel}
            key={keys[i]}
            textAnchor="end"
            transform={`rotate(-38 ${centers[i]} ${y - 4})`}
            x={centers[i]}
            y={y}
          >
            {label}
          </text>
        ))}
      </g>
    );
  }
  // Skip labels that would overlap the previous visible one.
  const visible: number[] = [];
  let lastRight = -Infinity;
  for (const [i, label] of labels.entries()) {
    const half = estimateTextWidth(label, 12) / 2;
    if (centers[i] - half < lastRight + 14) continue;
    lastRight = centers[i] + half;
    visible.push(i);
  }
  return (
    <g>
      {visible.map((i) => (
        <text className={s.xLabel} key={keys[i]} textAnchor="middle" x={centers[i]} y={y}>
          {labels[i]}
        </text>
      ))}
    </g>
  );
}
