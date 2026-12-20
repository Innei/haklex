import { vars } from '@haklex/rich-style-token';
import { arc, pie } from '@visx/shape';
import { useLayoutEffect, useMemo, useRef } from 'react';

import { estimateTextWidth, formatChartValue } from './format';
import { useRowHover } from './hover';
import type { ChartLayout } from './layout';
import { rowIds, rowLabel, rowNumber } from './layout';
import { drawnRows, rowTarget } from './motion/rowScene';
import { useScene } from './motion/useScene';
import { chartVars, seriesColors } from './palette.css';
import { type PointEvents, pointOf, pointTarget } from './points';
import { PIE_ROW_H as ROW_H, pieHeight } from './sizing';
import * as s from './styles.css';
import type { ChartSpec } from './types';

export function PieChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, compact } = layout;
  const H = pieHeight(spec, layout);
  const [hover, setHover] = useRowHover(spec);
  const key = spec.series[0].key;
  const svgRef = useRef<SVGSVGElement>(null);
  const prevIds = useRef<string[] | null>(null);
  const colorOfId = useRef(new Map<string, number>());
  const ids = useMemo(() => rowIds(spec), [spec]);
  const target = useMemo(
    () => rowTarget(spec, { ids, prev: prevIds.current, grow: true, frame: {} }),
    [ids, spec],
  );
  useLayoutEffect(() => {
    prevIds.current = ids;
  }, [ids]);
  const shown = useScene(target, svgRef);
  ids.forEach((id, i) => colorOfId.current.set(id, i));
  const drawn = drawnRows(spec, shown);
  const shownValue = new Map(drawn.map((d) => [d.id, Math.max(0, rowNumber(d.row, key) ?? 0)]));
  const rows = spec.data.map((row, i) => ({
    i,
    label: rowLabel(row, spec.x),
    value: shownValue.get(ids[i]) ?? Math.max(0, rowNumber(row, key) ?? 0),
  }));
  const slices = [...drawn]
    .sort((a, b) => (colorOfId.current.get(a.id) ?? 0) - (colorOfId.current.get(b.id) ?? 0))
    .map((d) => ({
      id: d.id,
      at: d.leaving ? -1 : ids.indexOf(d.id),
      color: colorOfId.current.get(d.id) ?? 0,
      value: shownValue.get(d.id) ?? 0,
    }));
  const total = slices.reduce((a, r) => a + r.value, 0);
  const r = compact ? 96 : H / 2 - 10;
  const cx = compact ? W / 2 : r + 10;
  const cy = compact ? r + 4 : H / 2;
  const inner = spec.donut ? r * 0.62 : 0;
  const arcs = pie<(typeof slices)[number]>({
    value: (d) => d.value,
    sort: null,
    sortValues: null,
  })(slices);
  const arcPath = arc<(typeof arcs)[number]>({ innerRadius: inner, outerRadius: r });

  const colorOf = (i: number) =>
    spec.highlight && spec.highlight !== rows[i]?.label
      ? chartVars.muted
      : seriesColors[i % seriesColors.length];
  const totalNow = rows.reduce((a, r) => a + r.value, 0);
  const pct = (v: number) => (totalNow ? `${Math.round((v / totalNow) * 100)}%` : '—');

  const labelW = Math.max(...rows.map((row) => estimateTextWidth(row.label, 13)));
  const lx = compact ? 8 : cx + r + 56;
  const valueX = compact ? W - 52 : lx + 18 + labelW + 80;
  const pctX = compact ? W - 4 : valueX + 44;
  const ly0 = compact ? cy + r + 30 : cy - (rows.length * ROW_H) / 2 + ROW_H / 2;
  const centerValue = hover == null ? totalNow : rows[hover].value;
  const centerLabel = hover == null ? 'Total' : `${rows[hover].label} · ${pct(rows[hover].value)}`;

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} ref={svgRef} viewBox={`0 0 ${W} ${H}`}>
        <g transform={`translate(${cx} ${cy})`}>
          {arcs.map((a) => {
            const at = a.data.at;
            return (
              <path
                d={arcPath(a) ?? ''}
                fill={at >= 0 ? colorOf(at) : seriesColors[a.data.color % seriesColors.length]}
                key={a.data.id}
                stroke={vars.color.bg}
                strokeLinejoin="round"
                strokeWidth={2}
                {...(at >= 0
                  ? pointTarget(events, pointOf(spec, 0, at), {
                      enter: () => setHover(at),
                      leave: () => setHover(null),
                    })
                  : {})}
                style={{
                  opacity: hover == null || hover === at ? 1 : 0.3,
                  ...(events.onPointClick ? { cursor: 'pointer' } : {}),
                }}
              />
            );
          })}
          {inner > 0 && (
            <>
              <text fill={vars.color.text} fontSize={22} fontWeight={600} textAnchor="middle" y={2}>
                {formatChartValue(centerValue, spec.format)}
              </text>
              <text className={s.tick} textAnchor="middle" y={22}>
                {centerLabel}
              </text>
            </>
          )}
        </g>
        {rows.map((row, i) => {
          const y = ly0 + i * ROW_H;
          return (
            <g
              key={ids[i]}
              style={{ opacity: hover == null || hover === i ? 1 : 0.4 }}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            >
              <rect fill="transparent" height={ROW_H} width={pctX - lx} x={lx} y={y - ROW_H / 2} />
              <rect fill={colorOf(i)} height={10} rx={2} width={10} x={lx} y={y - 5} />
              <text fill={vars.color.textSecondary} fontSize={13} x={lx + 18} y={y + 4}>
                {row.label}
              </text>
              <text
                fill={vars.color.text}
                fontSize={13}
                fontWeight={600}
                textAnchor="end"
                x={valueX}
                y={y + 4}
              >
                {formatChartValue(row.value, spec.format)}
              </text>
              <text className={s.tick} textAnchor="end" x={pctX} y={y + 4}>
                {pct(row.value)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
