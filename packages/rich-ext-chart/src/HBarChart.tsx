import { vars } from '@haklex/rich-style-token';
import { scaleLinear } from '@visx/scale';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { extendsPast, forecastBar, forecastOf } from './forecast';
import { estimateTextWidth, formatChartValue } from './format';
import type { ChartLayout } from './layout';
import {
  buildYAxis,
  fitText,
  MARGIN_TOP,
  rowIds,
  rowLabel,
  rowNumber,
  seriesColor,
  seriesName,
  uniqueKeys,
} from './layout';
import { drawnRows, frameValue, rowTarget } from './motion/rowScene';
import { useScene } from './motion/useScene';
import { chartVars } from './palette.css';
import type { TooltipState } from './parts';
import { ChartTooltip, useTicks } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import { buildSegments } from './segments';
import { hbarHeight, hbarRowHeight as rowHeight } from './sizing';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const GAP = 2;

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
  const held = useRef<readonly [number, number] | null>(null);
  const prevIds = useRef<string[] | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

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
          const f = forecastOf(spec, i, se.key) ?? v;
          min = Math.min(min, v, f);
          max = Math.max(max, v, f);
        }
    });
    const axis = buildYAxis(min, max, spec.format, compact, spec.y, held.current);
    const labels = spec.data.map((row) => rowLabel(row, spec.x));
    const labelW =
      Math.min(Math.max(...labels.map((l) => estimateTextWidth(l, 12))), compact ? 110 : 200) + 14;
    const valueRoom = !segments && k <= 2 ? 48 : 12;
    const x = scaleLinear<number>({ domain: axis.domain, range: [labelW, W - valueRoom] });
    return { axis, labels, keys: uniqueKeys(labels), labelW, valueRoom, x, segments };
  }, [spec, W, compact, k]);

  const ids = useMemo(() => rowIds(spec), [spec]);
  const target = useMemo(
    () =>
      rowTarget(spec, {
        ids,
        prev: prevIds.current,
        grow: true,
        frame: { lo: geo.axis.domain[0], hi: geo.axis.domain[1], labelW: geo.labelW },
      }),
    [geo, ids, spec],
  );
  useLayoutEffect(() => {
    held.current = geo.axis.domain;
    prevIds.current = ids;
  }, [geo, ids]);
  const shown = useScene(target, svgRef);
  const ticks = useTicks(geo.axis, svgRef);
  const drawn = drawnRows(spec, shown);
  const drawSpec: ChartSpec = { ...spec, data: drawn.map((d) => d.row) };
  const segments = spec.stacked ? buildSegments(drawSpec) : null;
  const labelW = frameValue(shown, 'labelW', geo.labelW);
  const x = scaleLinear<number>({
    domain: [
      frameValue(shown, 'lo', geo.axis.domain[0]),
      frameValue(shown, 'hi', geo.axis.domain[1]),
    ],
    range: [labelW, W - geo.valueRoom],
  });
  const { axis, labels, keys } = geo;
  const xv = (v: number) => x(v) ?? 0;
  const bodyBottom = MARGIN_TOP + spec.data.length * rowH;
  const showValues = !segments && k <= 2;

  const showTip = (i: number) =>
    setTip({
      x: Math.min(xv(axis.domain[1]), W - 160),
      y: MARGIN_TOP + i * rowH,
      title: labels[i],
      side: 'left',
      rows: spec.series.map((se, j) => {
        const f = forecastOf(spec, i, se.key);
        return {
          color: seriesColor(spec, j),
          label: seriesName(spec, j),
          value: formatChartValue(rowNumber(spec.data[i], se.key), spec.format),
          forecast: f == null ? undefined : formatChartValue(f, spec.format),
        };
      }),
    });

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} ref={svgRef} viewBox={`0 0 ${W} ${H}`}>
        {ticks.map((t) => (
          <g data-tick={t.key} key={t.key} opacity={t.o}>
            <line
              className={t.value === 0 ? s.baseLine : s.gridLine}
              x1={xv(t.value)}
              x2={xv(t.value)}
              y1={MARGIN_TOP}
              y2={bodyBottom}
            />
            <text className={s.tick} textAnchor="middle" x={xv(t.value)} y={H - 6}>
              {t.label}
            </text>
          </g>
        ))}
        {drawSpec.data.map((row, i) => {
          const top = MARGIN_TOP + drawn[i].pos * rowH;
          const at = drawn[i].leaving ? -1 : ids.indexOf(drawn[i].id);
          const label = rowLabel(row, spec.x);
          const hover = { enter: () => at >= 0 && showTip(at), leave: () => setTip(null) };
          return (
            <g key={drawn[i].id} opacity={drawn[i].o}>
              {at >= 0 && tip?.title === labels[at] && (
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
                {fitText(label, labelW - 14, 12)}
              </text>
              {segments
                ? segments[i].map((g) => {
                    if (g.size === 0) return null;
                    const pos = g.size > 0;
                    const base = pos ? g.y0 : g.y1;
                    const end = pos ? g.y1 : g.y0;
                    const start = xv(base) + (base === 0 ? 0 : pos ? GAP / 2 : -GAP / 2);
                    const y = top + (rowH - 14) / 2;
                    const ahead = g.split !== end;
                    const color = seriesColor(spec, g.series);
                    return (
                      <g key={g.series}>
                        {g.value !== 0 && (
                          <path
                            data-bar-horizontal=""
                            fill={color}
                            d={hbarPath(
                              start,
                              xv(ahead ? g.split : end),
                              y,
                              14,
                              !ahead && g.rounded ? 3 : 0,
                            )}
                          />
                        )}
                        {ahead && (
                          <path
                            d={hbarPath(
                              xv(g.split),
                              xv(end),
                              y + 0.625,
                              12.75,
                              g.rounded ? 2.5 : 0,
                            )}
                            {...forecastBar(color)}
                          />
                        )}
                        <path
                          d={hbarPath(start, xv(end), y, 14, 0)}
                          fill="transparent"
                          {...(at >= 0
                            ? pointTarget(events, pointOf(spec, g.series, at), hover)
                            : {})}
                        />
                      </g>
                    );
                  })
                : spec.series.map((se, j) => {
                    const v = rowNumber(row, se.key);
                    const f = forecastOf(drawSpec, i, se.key);
                    if (v == null && f == null) return null;
                    const bh = k === 1 ? 14 : 10;
                    const y = top + (rowH - k * bh - (k - 1) * GAP) / 2 + j * (bh + GAP);
                    const strong = spec.highlight === se.key;
                    const color = seriesColor(spec, j);
                    const ahead = extendsPast(v, f);
                    const tip = ahead ? f : (v ?? f!);
                    return (
                      <g key={se.key}>
                        {v != null && v !== 0 && (
                          <path
                            d={hbarPath(xv(0), xv(v), y, bh, ahead ? 0 : 3)}
                            data-bar-horizontal=""
                            fill={color}
                          />
                        )}
                        {ahead && (
                          <path
                            d={hbarPath(xv(v ?? 0), xv(f), y + 0.625, bh - 1.25, 2.5)}
                            {...forecastBar(color)}
                          />
                        )}
                        {!ahead && f != null && (
                          <line
                            data-forecast=""
                            stroke={vars.color.bg}
                            strokeDasharray="3 2"
                            strokeWidth={1.5}
                            x1={xv(f)}
                            x2={xv(f)}
                            y1={y}
                            y2={y + bh}
                          />
                        )}
                        <path
                          d={hbarPath(xv(0), xv(tip), y, bh, 0)}
                          fill="transparent"
                          {...(at >= 0 ? pointTarget(events, pointOf(spec, j, at), hover) : {})}
                        />
                        {showValues && (!spec.highlight || strong) && (
                          <text
                            className={strong ? s.valueLabelStrong : s.valueLabel}
                            textAnchor={tip >= 0 ? 'start' : 'end'}
                            x={xv(tip) + (tip >= 0 ? 6 : -6)}
                            y={y + bh / 2 + 4}
                          >
                            {f == null
                              ? formatChartValue(v, spec.format)
                              : `${formatChartValue(v, spec.format)} → ${formatChartValue(f, spec.format)}`}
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
