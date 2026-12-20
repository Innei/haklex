import { vars } from '@haklex/rich-style-token';
import { scaleLinear } from '@visx/scale';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { formatChartValue, formatTick } from './format';
import type { ChartLayout } from './layout';
import {
  buildYAxis,
  MARGIN_RIGHT,
  MARGIN_TOP,
  rowIds,
  rowNumber,
  seriesColor,
  seriesName,
} from './layout';
import { OUT, TIMING } from './motion/easing';
import { KEY_JOIN } from './motion/rows';
import type { Group, Target } from './motion/scene';
import { useScene } from './motion/useScene';
import type { TooltipState } from './parts';
import { ChartTooltip, XLabels, YGrid } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import * as s from './styles.css';
import type { ChartSpec } from './types';

export function ScatterChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, height: H, compact } = layout;
  const [hover, setHover] = useState<{ i: number; j: number } | null>(null);
  const ids = useMemo(() => rowIds(spec), [spec]);
  const held = useRef<readonly [number, number] | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const geo = useMemo(() => {
    const xs = spec.data.map((row) => rowNumber(row, spec.x)).filter((v): v is number => v != null);
    let min = 0;
    let max = 0;
    for (const row of spec.data)
      for (const se of spec.series) {
        const v = rowNumber(row, se.key);
        if (v == null) continue;
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
    const axis = buildYAxis(min, max, spec.format, compact, spec.y, held.current);
    const ml = axis.width;
    const mb = 28;
    const lo = Math.min(...xs, 0);
    const hi = Math.max(...xs, lo + 1);
    const x = scaleLinear<number>({
      domain: [lo, hi],
      range: [ml + 8, W - MARGIN_RIGHT - 8],
      nice: compact ? 3 : 5,
    });
    const y = scaleLinear<number>({ domain: axis.domain, range: [H - mb, MARGIN_TOP] });
    const ticks = x.ticks(compact ? 3 : 5);
    return { axis, ml, mb, x, y, ticks };
  }, [spec, W, H, compact]);

  const target = useMemo<Target>(() => {
    const [xlo, xhi] = geo.x.domain();
    const pts: Group = new Map();
    spec.series.forEach((se, j) =>
      spec.data.forEach((row, i) => {
        const px = rowNumber(row, spec.x);
        const py = rowNumber(row, se.key);
        if (px == null || py == null) return;
        pts.set(se.key + KEY_JOIN + ids[i], {
          p: { vx: px, vy: py, o: 1, r: 1, j },
          enter: { vx: px, vy: py, o: 0, r: 0, j },
        });
      }),
    );
    return {
      groups: {
        frame: new Map([
          ['f', { p: { ylo: geo.axis.domain[0], yhi: geo.axis.domain[1], xlo, xhi, ml: geo.ml } }],
        ]),
        pts,
      },
      enterTiming: { pts: { dur: TIMING.enter, ease: OUT } },
      exits: { pts: (_, shown) => ({ ...shown, o: 0, r: 0 }) },
    };
  }, [geo, ids, spec]);
  useLayoutEffect(() => {
    held.current = geo.axis.domain;
  }, [geo]);
  const shown = useScene(target, svgRef);
  const f = shown.frame?.get('f')?.p ?? {};
  const { axis, mb, ticks } = geo;
  const ml = (f.ml as number) ?? geo.ml;
  const x = scaleLinear<number>({
    domain: [(f.xlo as number) ?? geo.x.domain()[0], (f.xhi as number) ?? geo.x.domain()[1]],
    range: [ml + 8, W - MARGIN_RIGHT - 8],
  });
  const y = scaleLinear<number>({
    domain: [(f.ylo as number) ?? axis.domain[0], (f.yhi as number) ?? axis.domain[1]],
    range: [H - mb, MARGIN_TOP],
  });
  const yv = (v: number) => y(v) ?? 0;
  const xv = (v: number) => x(v) ?? 0;
  const leaving = [...(shown.pts ?? [])].filter(([, v]) => v.leaving);

  let tip: TooltipState | null = null;
  if (hover) {
    const row = spec.data[hover.i];
    const px = rowNumber(row, spec.x) ?? 0;
    tip = {
      x: xv(px),
      y: yv(rowNumber(row, spec.series[hover.j].key) ?? 0),
      title: `${spec.xLabel || spec.x} ${formatChartValue(px, { ...spec.format, unit: undefined })}`,
      rows: [
        {
          color: seriesColor(spec, hover.j),
          label: seriesName(spec, hover.j),
          value: formatChartValue(rowNumber(row, spec.series[hover.j].key), spec.format),
        },
      ],
      side: xv(px) > ml + (W - ml) / 2 ? 'left' : 'right',
    };
  }

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} ref={svgRef} viewBox={`0 0 ${W} ${H}`}>
        <YGrid axis={axis} left={ml} right={W - MARGIN_RIGHT} y={yv} />
        <XLabels
          centers={ticks.map(xv)}
          labels={ticks.map((t, i) => formatTick(t, undefined, i === ticks.length - 1))}
          rotate={false}
          y={H - mb + 18}
        />
        {spec.series.map((se, j) =>
          spec.data.map((row, i) => {
            const at = shown.pts?.get(se.key + KEY_JOIN + ids[i])?.p;
            if (!at) return null;
            const on = hover?.i === i && hover.j === j;
            const grow = at.r as number;
            return (
              <circle
                cx={xv(at.vx as number)}
                cy={yv(at.vy as number)}
                fill={seriesColor(spec, j)}
                fillOpacity={(on ? 1 : 0.75) * (at.o as number)}
                key={`${se.key}-${ids[i]}`}
                r={(on ? 6 : 4.5) * grow}
                stroke={vars.color.bg}
                strokeWidth={1.5}
                {...pointTarget(events, pointOf(spec, j, i), {
                  enter: () => setHover({ i, j }),
                  leave: () => setHover(null),
                })}
              />
            );
          }),
        )}
        {leaving.map(([key, { p }]) => (
          <circle
            cx={xv(p.vx as number)}
            cy={yv(p.vy as number)}
            fill={seriesColor(spec, p.j as number)}
            fillOpacity={0.75 * (p.o as number)}
            key={key}
            pointerEvents="none"
            r={4.5 * (p.r as number)}
            stroke={vars.color.bg}
            strokeWidth={1.5}
          />
        ))}
      </svg>
      {tip && <ChartTooltip height={H} state={tip} width={W} />}
    </div>
  );
}
