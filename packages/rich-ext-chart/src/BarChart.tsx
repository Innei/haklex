import { vars } from '@haklex/rich-style-token';
import { scaleBand, scaleLinear } from '@visx/scale';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { extendsPast, forecastBar, forecastOf } from './forecast';
import { estimateTextWidth, formatChartValue } from './format';
import type { ChartLayout } from './layout';
import {
  barPath,
  buildYAxis,
  MARGIN_RIGHT,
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
import type { TooltipRow, TooltipState } from './parts';
import { ChartTooltip, XLabels, YGrid } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import { buildSegments } from './segments';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const BAR_MAX = 24;
const STACK_MAX = 28;
const GAP = 2;
/** Plot height rotated labels always leave, so short boxes keep a drawable plot. */
const MIN_PLOT_H = 24;

export function BarChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, height: H, compact } = layout;
  const [tip, setTip] = useState<(TooltipState & { band: number }) | null>(null);
  const held = useRef<readonly [number, number] | null>(null);
  const prevIds = useRef<string[] | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const geo = useMemo(() => {
    const n = spec.data.length;
    const segments = spec.stacked ? buildSegments(spec) : null;
    let min = 0;
    let max = 0;
    for (const [i, row] of spec.data.entries()) {
      if (segments) {
        for (const g of segments[i]) {
          min = Math.min(min, g.y0, g.y1);
          max = Math.max(max, g.y0, g.y1);
        }
      } else {
        for (const se of spec.series) {
          const v = rowNumber(row, se.key) ?? 0;
          const f = forecastOf(spec, i, se.key) ?? v;
          min = Math.min(min, v, f);
          max = Math.max(max, v, f);
        }
      }
    }
    const axis = buildYAxis(min, max, spec.format, compact, spec.y, held.current);
    const labels = spec.data.map((row) => rowLabel(row, spec.x));
    const ml = axis.width;
    const plotW = W - ml - MARGIN_RIGHT;
    const maxLabel = Math.max(...labels.map((l) => estimateTextWidth(l, 12)));
    const rotate = maxLabel > plotW / n - 8;
    const mb = Math.min(
      rotate ? Math.min(maxLabel, 120) * 0.62 + 20 : 28,
      H - MARGIN_TOP - MIN_PLOT_H,
    );
    const x = scaleBand<number>({
      domain: [...Array.from({ length: n }).keys()],
      range: [ml, W - MARGIN_RIGHT],
    });
    const y = scaleLinear<number>({ domain: axis.domain, range: [H - mb, MARGIN_TOP] });
    const band = x.bandwidth();
    const centers = labels.map((_, i) => (x(i) ?? 0) + band / 2);
    const keys = uniqueKeys(labels);
    return { axis, labels, keys, ml, mb, rotate, x, y, band, centers, segments };
  }, [spec, W, H, compact]);

  const ids = useMemo(() => rowIds(spec), [spec]);
  const target = useMemo(
    () =>
      rowTarget(spec, {
        ids,
        prev: prevIds.current,
        grow: true,
        frame: {
          lo: geo.axis.domain[0],
          hi: geo.axis.domain[1],
          ml: geo.ml,
          count: Math.max(1, spec.data.length),
        },
      }),
    [geo, ids, spec],
  );
  useLayoutEffect(() => {
    held.current = geo.axis.domain;
    prevIds.current = ids;
  }, [geo, ids]);
  const shown = useScene(target, svgRef);
  const drawn = drawnRows(spec, shown);
  const drawSpec: ChartSpec = { ...spec, data: drawn.map((d) => d.row) };
  const drawSegments = spec.stacked ? buildSegments(drawSpec) : null;
  const drawMl = frameValue(shown, 'ml', geo.ml);
  const drawBand = (W - MARGIN_RIGHT - drawMl) / frameValue(shown, 'count', spec.data.length || 1);
  const drawCenters = drawn.map((d) => drawMl + (d.pos + 0.5) * drawBand);
  const drawY = scaleLinear<number>({
    domain: [
      frameValue(shown, 'lo', geo.axis.domain[0]),
      frameValue(shown, 'hi', geo.axis.domain[1]),
    ],
    range: [H - geo.mb, MARGIN_TOP],
  });
  const dyv = (v: number) => drawY(v) ?? 0;

  const { axis, labels, keys, ml, mb, rotate, y, band, centers, segments } = geo;
  const yv = (v: number) => y(v) ?? 0;
  const zero = yv(0);
  const k = spec.series.length;
  const showValues = !segments && k <= 2 && (!compact || !!spec.highlight);
  const plotBottom = H - mb;

  const rowsFor = (i: number): TooltipRow[] => {
    const order = segments ? [...spec.series.keys()].reverse() : [...spec.series.keys()];
    const out: TooltipRow[] = order.map((j) => {
      const f = forecastOf(spec, i, spec.series[j].key);
      return {
        color: seriesColor(spec, j),
        value: formatChartValue(rowNumber(spec.data[i], spec.series[j].key), spec.format),
        forecast: f == null ? undefined : formatChartValue(f, spec.format),
        label: seriesName(spec, j),
      };
    });
    if (segments && k > 1) {
      const total = segments[i].reduce((a, g) => a + g.value, 0);
      const projected = segments[i].reduce((a, g) => a + g.size, 0);
      out.push({
        color: 'transparent',
        value: formatChartValue(total, spec.format),
        forecast: projected === total ? undefined : formatChartValue(projected, spec.format),
        label: 'Total',
      });
    }
    return out;
  };

  const showTip = (i: number, anchor: number) => {
    const right = centers[i] > ml + (W - ml) / 2;
    setTip({
      x: anchor,
      y: MARGIN_TOP,
      title: labels[i],
      rows: rowsFor(i),
      side: right ? 'left' : 'right',
      band: i,
    });
  };

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} ref={svgRef} viewBox={`0 0 ${W} ${H}`}>
        {tip && (
          <rect
            fill={chartVars.hoverWash}
            height={plotBottom - MARGIN_TOP}
            rx={4}
            width={Math.max(0, band - 8)}
            x={centers[tip.band] - band / 2 + 4}
            y={MARGIN_TOP}
          />
        )}
        <YGrid axis={axis} left={drawMl} right={W - MARGIN_RIGHT} y={dyv} />
        {drawSpec.data.map((row, i) => {
          if (drawSegments) {
            const bw = Math.min(STACK_MAX, drawBand * 0.56);
            const x0 = drawCenters[i] - bw / 2;
            const total = drawSegments[i].reduce((a, g) => a + Math.max(0, g.value), 0);
            const projected = drawSegments[i].reduce((a, g) => a + Math.max(0, g.size), 0);
            return (
              <g key={drawn[i].id} opacity={drawn[i].o}>
                {drawSegments[i].map((g) => {
                  if (g.size === 0) return null;
                  const pos = g.size > 0;
                  const color = seriesColor(spec, g.series);
                  const base =
                    dyv(pos ? g.y0 : g.y1) +
                    (g.y0 === 0 || g.y1 === 0 ? 0 : pos ? -GAP / 2 : GAP / 2);
                  const end = dyv(pos ? g.y1 : g.y0) + (g.rounded ? 0 : pos ? GAP / 2 : -GAP / 2);
                  const ahead = g.split !== (pos ? g.y1 : g.y0);
                  if (!ahead)
                    return (
                      <path
                        d={barPath(x0, bw, base, end, g.rounded ? 4 : 0)}
                        fill={color}
                        key={g.series}
                      />
                    );
                  const split = dyv(g.split);
                  return (
                    <g key={g.series}>
                      {g.value !== 0 && <path d={barPath(x0, bw, base, split, 0)} fill={color} />}
                      <path
                        d={barPath(x0 + 0.625, bw - 1.25, split, end, g.rounded ? 3.5 : 0)}
                        {...forecastBar(color)}
                      />
                    </g>
                  );
                })}
                {!compact && projected > 0 && (
                  <text
                    className={s.valueLabel}
                    textAnchor="middle"
                    x={drawCenters[i]}
                    y={dyv(projected) - 7}
                  >
                    {projected === total
                      ? formatChartValue(total, spec.format)
                      : `${formatChartValue(total, spec.format)} → ${formatChartValue(projected, spec.format)}`}
                  </text>
                )}
              </g>
            );
          }
          const bw = Math.min(BAR_MAX, (drawBand * 0.72 - (k - 1) * GAP) / k);
          const gw = k * bw + (k - 1) * GAP;
          return (
            <g key={drawn[i].id} opacity={drawn[i].o}>
              {spec.series.map((se, j) => {
                const v = rowNumber(row, se.key);
                const f = forecastOf(drawSpec, i, se.key);
                if (v == null && f == null) return null;
                const x0 = drawCenters[i] - gw / 2 + j * (bw + GAP);
                const color = seriesColor(spec, j);
                const ahead = extendsPast(v, f);
                const tip = ahead ? f : (v ?? f!);
                const end = dyv(tip);
                const strong = spec.highlight === se.key;
                return (
                  <g key={se.key}>
                    {v != null && v !== 0 && (
                      <path d={barPath(x0, bw, dyv(0), dyv(v), ahead ? 0 : 4)} fill={color} />
                    )}
                    {ahead && (
                      <path
                        d={barPath(x0 + 0.625, bw - 1.25, dyv(v ?? 0), end, 3.5)}
                        {...forecastBar(color)}
                      />
                    )}
                    {!ahead && f != null && (
                      <line
                        data-forecast=""
                        stroke={vars.color.bg}
                        strokeDasharray="3 2"
                        strokeWidth={1.5}
                        x1={x0}
                        x2={x0 + bw}
                        y1={dyv(f)}
                        y2={dyv(f)}
                      />
                    )}
                    {showValues && (!spec.highlight || strong) && (
                      <text
                        className={strong ? s.valueLabelStrong : s.valueLabel}
                        textAnchor="middle"
                        x={x0 + bw / 2}
                        y={tip >= 0 ? end - 6 : end + 14}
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
        <XLabels
          centers={drawCenters}
          labels={drawn.map((d) => rowLabel(d.row, spec.x))}
          rotate={rotate}
          y={H - mb + 18}
        />
        {centers.map((c, i) => (
          <rect
            fill="transparent"
            height={plotBottom - MARGIN_TOP}
            key={keys[i]}
            width={band}
            x={c - band / 2}
            y={MARGIN_TOP}
            onPointerEnter={() => showTip(i, c + (c > ml + (W - ml) / 2 ? -band / 4 : band / 4))}
            onPointerLeave={() => setTip(null)}
          />
        ))}
        {spec.data.map((row, i) => {
          const tipAt = centers[i] + (centers[i] > ml + (W - ml) / 2 ? -band / 4 : band / 4);
          const hover = { enter: () => showTip(i, tipAt), leave: () => setTip(null) };
          if (segments) {
            const bw = Math.min(STACK_MAX, band * 0.56);
            return segments[i].map((g) =>
              g.size === 0 ? null : (
                <path
                  fill="transparent"
                  key={`h-${keys[i]}-${g.series}`}
                  d={barPath(
                    centers[i] - bw / 2,
                    bw,
                    yv(g.size > 0 ? g.y0 : g.y1),
                    yv(g.size > 0 ? g.y1 : g.y0),
                    0,
                  )}
                  {...pointTarget(events, pointOf(spec, g.series, i), hover)}
                />
              ),
            );
          }
          const bw = Math.min(BAR_MAX, (band * 0.72 - (k - 1) * GAP) / k);
          const gw = k * bw + (k - 1) * GAP;
          return spec.series.map((se, j) => {
            const v = rowNumber(row, se.key);
            const f = forecastOf(spec, i, se.key);
            if (v == null && f == null) return null;
            const tip = extendsPast(v, f) ? f : (v ?? f!);
            return (
              <path
                d={barPath(centers[i] - gw / 2 + j * (bw + GAP), bw, zero, yv(tip), 4)}
                fill="transparent"
                key={`h-${keys[i]}-${se.key}`}
                {...pointTarget(events, pointOf(spec, j, i), hover)}
              />
            );
          });
        })}
      </svg>
      {tip && <ChartTooltip height={H} state={tip} width={W} />}
    </div>
  );
}
