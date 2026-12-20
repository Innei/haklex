import { vars } from '@haklex/rich-style-token';
import { scaleLinear } from '@visx/scale';
import { area, line } from '@visx/shape';
import { useId, useMemo, useRef } from 'react';

import { extendsPast, forecastOf } from './forecast';
import { estimateTextWidth, formatChartValue } from './format';
import { useRowHover } from './hover';
import type { ChartLayout } from './layout';
import {
  buildYAxis,
  MARGIN_TOP,
  rowIds,
  rowLabel,
  rowNumber,
  seriesColor,
  seriesName,
} from './layout';
import { useHeldDomain, usePrevious } from './motion/memory';
import { gapPosition, KEY_JOIN } from './motion/rows';
import type { Group, Target } from './motion/scene';
import { useScene } from './motion/useScene';
import { chartVars } from './palette.css';
import type { TooltipRow, TooltipState } from './parts';
import { ChartTooltip, XLabels, YGrid } from './parts';
import { type PointEvents, pointOf, pointTarget, svgPoint } from './points';
import * as s from './styles.css';
import type { ChartSpec } from './types';

interface Point {
  forecast: number | null;
  hi: number;
  i: number;
  lo: number;
  pos: number;
  projected: number;
  value: number | null;
}

const END_LABEL_GAP = 16;

const endValue = (p: Point | undefined) => p?.forecast ?? p?.value ?? null;

export function LineChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, height: H, compact } = layout;
  const [hover, setHover] = useRowHover(spec);
  const isArea = spec.type === 'area';
  const stacked = isArea && !!spec.stacked;
  const [held, hold] = useHeldDomain();
  const svgRef = useRef<SVGSVGElement>(null);
  const clipId = `line-clip-${useId().replaceAll(/[^\w-]/g, '')}`;

  const geo = useMemo(() => {
    const n = spec.data.length;
    const acc = spec.data.map(() => 0);
    const projectedAcc = spec.data.map(() => 0);
    const layers: Point[][] = spec.series.map((se) =>
      spec.data.map((row, i) => {
        const value = rowNumber(row, se.key);
        const forecast = forecastOf(spec, i, se.key);
        const v = value ?? 0;
        const lo = stacked ? acc[i] : 0;
        const hi = stacked ? (acc[i] += v) : v;
        const own = stacked ? (extendsPast(v, forecast) ? forecast : v) : (forecast ?? v);
        const projected = stacked ? (projectedAcc[i] += own) : own;
        return { i, pos: i, value, forecast, lo, hi, projected };
      }),
    );
    let min = 0;
    let max = 0;
    for (const L of layers) {
      for (const p of L) {
        if (p.forecast != null) {
          min = Math.min(min, p.projected);
          max = Math.max(max, p.projected);
        }
        if (p.value == null) continue;
        min = Math.min(min, p.lo, p.hi);
        max = Math.max(max, p.hi);
      }
    }
    for (const r of spec.refs ?? []) max = Math.max(max, r.y);
    const axis = buildYAxis(min, max, spec.format, compact, spec.y, held);
    const direct = !compact && spec.series.length <= 3;
    const last = n - 1;
    const mr = direct
      ? Math.max(
          ...spec.series.map(
            (_, j) =>
              estimateTextWidth(seriesName(spec, j), 12) +
              estimateTextWidth(formatChartValue(endValue(layers[j][last]), spec.format), 12),
          ),
        ) + 24
      : 8;
    const ml = axis.width;
    const mb = 28;
    const plotW = W - ml - mr;
    const x = (i: number) => ml + (n === 1 ? plotW / 2 : (i * plotW) / (n - 1));
    const y = scaleLinear<number>({ domain: axis.domain, range: [H - mb, MARGIN_TOP] });
    return { n, layers, axis, direct, ml, mb, plotW, x, y };
  }, [spec, W, H, compact, stacked, held]);

  const ids = useMemo(() => rowIds(spec), [spec]);
  const prevIds = usePrevious(ids);
  const target = useMemo<Target>(() => {
    const prev = prevIds;
    const frame: Group = new Map([
      [
        'f',
        {
          p: {
            lo: geo.axis.domain[0],
            hi: geo.axis.domain[1],
            span: Math.max(0, geo.n - 1),
            ml: geo.ml,
            plotW: geo.plotW,
          },
        },
      ],
    ]);
    const pts: Group = new Map();
    geo.layers.forEach((points, j) =>
      points.forEach((p, i) => {
        const at = { lo: p.lo, hi: p.hi, projected: p.projected };
        const from = prev && !prev.includes(ids[i]) ? gapPosition(ids[i], ids, prev) : i;
        pts.set(spec.series[j].key + KEY_JOIN + ids[i], {
          p: { ...at, pos: i },
          enter: { ...at, pos: from },
        });
      }),
    );
    return {
      groups: { frame, pts },
      exits: {
        pts: (key, shown) => ({
          ...shown,
          pos: prev
            ? gapPosition(key.slice(key.indexOf(KEY_JOIN) + 1), prev, ids)
            : (shown.pos as number),
        }),
      },
    };
  }, [geo, ids, prevIds, spec.series]);
  hold(geo.axis.domain);
  const shownFrame = useScene(target, svgRef);

  const { n, axis, direct, mb } = geo;
  const f = shownFrame.frame?.get('f')?.p ?? {};
  const ml = (f.ml as number) ?? geo.ml;
  const plotW = (f.plotW as number) ?? geo.plotW;
  const span = (f.span as number) ?? Math.max(0, n - 1);
  const X = (pos: number) => ml + (span <= 0 ? plotW / 2 : (pos * plotW) / span);
  const y = scaleLinear<number>({
    domain: [(f.lo as number) ?? axis.domain[0], (f.hi as number) ?? axis.domain[1]],
    range: [H - mb, MARGIN_TOP],
  });
  const shownOf = (j: number, i: number) =>
    shownFrame.pts?.get(spec.series[j].key + KEY_JOIN + ids[i])?.p;
  const layers: Point[][] = geo.layers.map((points, j) =>
    points.map((p) => {
      const sp = shownOf(j, p.i);
      return sp
        ? {
            ...p,
            pos: sp.pos as number,
            lo: sp.lo as number,
            hi: sp.hi as number,
            projected: sp.projected as number,
          }
        : p;
    }),
  );
  const leaving: Point[][] = spec.series.map((se) =>
    [...(shownFrame.pts ?? [])]
      .filter(([key, v]) => v.leaving && key.startsWith(se.key + KEY_JOIN))
      .map(([, v]) => ({
        i: -1,
        pos: v.p.pos as number,
        lo: v.p.lo as number,
        hi: v.p.hi as number,
        projected: v.p.projected as number,
        value: v.p.hi as number,
        forecast: null,
      })),
  );
  const drawn = (j: number) => [...layers[j], ...leaving[j]].sort((a, b) => a.pos - b.pos);
  const x = (i: number) => X(layers[0]?.[i]?.pos ?? i);
  const yv = (v: number) => y(v) ?? 0;
  const labels = spec.data.map((row) => rowLabel(row, spec.x));
  const order = [...spec.series.keys()].sort(
    (a, b) =>
      Number(spec.series[a].key === spec.highlight) - Number(spec.series[b].key === spec.highlight),
  );
  const defined = (p: Point) => p.value != null;
  const linePath = line<Point>({ x: (p) => X(p.pos), y: (p) => yv(p.hi), defined });
  const areaPath = area<Point>({
    x: (p) => X(p.pos),
    y0: (p) => yv(p.lo),
    y1: (p) => yv(p.hi),
    defined,
  });

  const edge = ml + plotW;
  const endX = Math.min(x(n - 1), edge);
  const hiAt = (j: number, px: number) => {
    const pts = drawn(j).filter(defined);
    for (let i = 1; i < pts.length; i++) {
      const a = X(pts[i - 1].pos);
      const b = X(pts[i].pos);
      if (px >= a && px <= b)
        return b === a
          ? pts[i].hi
          : pts[i - 1].hi + ((px - a) / (b - a)) * (pts[i].hi - pts[i - 1].hi);
    }
    return layers[j][n - 1].hi;
  };
  const endHi = (j: number) => (x(n - 1) > edge ? hiAt(j, edge) : layers[j][n - 1].hi);
  const endY = (j: number) => {
    const p = layers[j][n - 1];
    return yv(p.forecast == null || x(n - 1) > edge ? endHi(j) : p.projected);
  };
  const ends = direct
    ? order
        .map((j) => ({ j, y: endY(j) }))
        .filter(({ j }) => endValue(layers[j][n - 1]) != null)
        .sort((a, b) => a.y - b.y)
    : [];
  const projections = order.flatMap((j) =>
    layers[j].flatMap((p) => (p.forecast == null ? [] : [{ j, p, prev: layers[j][p.i - 1] }])),
  );
  for (let i = 1; i < ends.length; i++) {
    if (ends[i].y - ends[i - 1].y < END_LABEL_GAP) ends[i].y = ends[i - 1].y + END_LABEL_GAP;
  }

  let tip: TooltipState | null = null;
  if (hover != null) {
    const js = stacked
      ? [...spec.series.keys()].reverse()
      : [...spec.series.keys()].sort(
          (a, b) => (layers[b][hover].value ?? -Infinity) - (layers[a][hover].value ?? -Infinity),
        );
    const rows: TooltipRow[] = js.map((j) => {
      const f = layers[j][hover].forecast;
      return {
        color: seriesColor(spec, j),
        value: formatChartValue(layers[j][hover].value, spec.format),
        forecast: f == null ? undefined : formatChartValue(f, spec.format),
        label: seriesName(spec, j),
      };
    });
    if (stacked && spec.series.length > 1) {
      rows.push({
        color: 'transparent',
        value: formatChartValue(layers.at(-1)![hover].hi, spec.format),
        label: 'Total',
      });
    }
    tip = {
      x: x(hover),
      y: MARGIN_TOP,
      title: labels[hover],
      rows,
      side: x(hover) > ml + plotW / 2 ? 'left' : 'right',
    };
  }

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} ref={svgRef} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <clipPath id={clipId}>
            <rect height={H} width={plotW + 8} x={ml - 4} y={0} />
          </clipPath>
        </defs>
        <YGrid axis={axis} left={ml} right={ml + plotW} y={yv} />
        {spec.refs?.map((r) => (
          <g key={`${r.label}-${r.y}`}>
            <line
              shapeRendering="crispEdges"
              stroke={chartVars.reference}
              strokeDasharray="4 3"
              x1={ml}
              x2={ml + plotW}
              y1={yv(r.y)}
              y2={yv(r.y)}
            />
            <text className={s.tick} x={ml + 4} y={yv(r.y) - 6}>
              {`${r.label} ${formatChartValue(r.y, spec.format)}`}
            </text>
          </g>
        ))}
        <g clipPath={`url(#${clipId})`}>
          {isArea &&
            (stacked ? [...order].reverse() : order).map((j) => (
              <path
                d={areaPath(drawn(j)) ?? ''}
                fill={seriesColor(spec, j)}
                key={`a-${j}`}
                style={{ fillOpacity: stacked ? chartVars.areaOpacity : 0.1 }}
              />
            ))}
          {order.map((j) => (
            <g key={`l-${j}`}>
              {stacked && j > 0 && (
                <path
                  d={linePath(drawn(j)) ?? ''}
                  fill="none"
                  stroke={vars.color.bg}
                  strokeWidth={4}
                />
              )}
              <path
                d={linePath(drawn(j)) ?? ''}
                fill="none"
                stroke={seriesColor(spec, j)}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
              />
            </g>
          ))}
        </g>
        {isArea &&
          !stacked &&
          projections.map(({ j, p, prev }) =>
            prev?.value == null ? null : (
              <path
                d={`M${x(prev.i)},${yv(prev.hi)}L${x(p.i)},${yv(p.projected)}L${x(p.i)},${yv(p.value == null ? 0 : p.hi)}Z`}
                data-forecast-band=""
                fill={seriesColor(spec, j)}
                key={`fb-${j}-${p.i}`}
                style={{ fillOpacity: 0.05 }}
              />
            ),
          )}
        {projections.map(({ j, p, prev }) => {
          const color = seriesColor(spec, j);
          const fy = yv(p.projected);
          return (
            <g key={`f-${j}-${p.i}`}>
              {prev?.value != null && (
                <path
                  d={`M${x(prev.i)},${yv(prev.hi)}L${x(p.i)},${fy}`}
                  data-forecast-line=""
                  fill="none"
                  stroke={color}
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                  strokeWidth={2}
                />
              )}
              {!stacked && p.value != null && (
                <>
                  <line
                    data-forecast-connector=""
                    stroke={color}
                    strokeDasharray="2 3"
                    strokeOpacity={0.7}
                    strokeWidth={1.25}
                    x1={x(p.i)}
                    x2={x(p.i)}
                    y1={yv(p.hi)}
                    y2={fy}
                  />
                  <circle
                    cx={x(p.i)}
                    cy={yv(p.hi)}
                    fill={color}
                    r={3}
                    stroke={vars.color.bg}
                    strokeWidth={1.5}
                  />
                </>
              )}
              <circle
                cx={x(p.i)}
                cy={fy}
                data-forecast-point=""
                fill={vars.color.bg}
                r={4}
                stroke={color}
                strokeWidth={2}
              />
            </g>
          );
        })}
        {ends.map(({ j, y: ly }) => {
          const muted = !!spec.highlight && spec.series[j].key !== spec.highlight;
          const end = layers[j][n - 1];
          return (
            <g key={`e-${j}`}>
              {end.forecast == null && (
                <circle
                  cx={endX}
                  cy={yv(endHi(j))}
                  fill={seriesColor(spec, j)}
                  r={4}
                  stroke={vars.color.bg}
                  strokeWidth={2}
                />
              )}
              <text className={s.endLabel} x={endX + 10} y={ly + 4}>
                <tspan
                  fill={muted ? vars.color.textTertiary : vars.color.text}
                  fontWeight={muted ? 400 : 600}
                >
                  {formatChartValue(endValue(end), spec.format)}
                </tspan>
                <tspan dx={5} fill={vars.color.textTertiary}>
                  {seriesName(spec, j)}
                </tspan>
              </text>
            </g>
          );
        })}
        <XLabels
          centers={labels.map((_, i) => x(i))}
          labels={labels}
          rotate={false}
          y={H - mb + 18}
        />
        {hover != null && (
          <g>
            <line
              shapeRendering="crispEdges"
              stroke={chartVars.crosshair}
              x1={x(hover)}
              x2={x(hover)}
              y1={MARGIN_TOP}
              y2={H - mb}
            />
            {spec.series.map((se, j) =>
              layers[j][hover].value == null ? null : (
                <circle
                  cx={x(hover)}
                  cy={yv(layers[j][hover].hi)}
                  fill={seriesColor(spec, j)}
                  key={se.key}
                  r={4}
                  stroke={vars.color.bg}
                  strokeWidth={2}
                />
              ),
            )}
          </g>
        )}
        <rect
          fill="transparent"
          height={H - mb - MARGIN_TOP}
          width={plotW}
          x={ml}
          y={MARGIN_TOP}
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const px = svgPoint(e, W);
            const idx = n === 1 ? 0 : Math.round(((px - ml) / plotW) * (n - 1));
            setHover(Math.max(0, Math.min(n - 1, idx)));
          }}
        />
        {layers.map((points, j) =>
          points.map((p) =>
            p.value == null ? null : (
              <circle
                cx={x(p.i)}
                cy={yv(p.hi)}
                fill="transparent"
                key={`h-${spec.series[j].key}-${p.i}`}
                r={7}
                {...pointTarget(events, pointOf(spec, j, p.i), {
                  enter: () => setHover(p.i),
                  leave: () => setHover(null),
                })}
              />
            ),
          ),
        )}
      </svg>
      {tip && <ChartTooltip height={H} state={tip} width={W} />}
    </div>
  );
}
