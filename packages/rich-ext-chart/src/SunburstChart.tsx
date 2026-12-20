import { vars } from '@haklex/rich-style-token';
import { arc } from '@visx/shape';
import { useState } from 'react';

import { flag } from './focus';
import { estimateTextWidth, formatChartValue } from './format';
import type { ChartLayout } from './layout';
import {
  fitText,
  groupColor,
  groupNames,
  rowGroup,
  rowIds,
  rowLabel,
  rowNumber,
  tint,
} from './layout';
import { type PointEvents, pointOf, pointTarget } from './points';
import { SUNBURST_ROW_H as ROW_H, sunburstHeight, sunburstRings as ringSize } from './sizing';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const SHADES = [46, 38, 32, 27, 23, 20];
const PAD = 0.008;

interface Angles {
  endAngle: number;
  startAngle: number;
}

function buildRings(spec: ChartSpec) {
  const key = spec.series[0].key;
  const value = (i: number) => Math.max(0, rowNumber(spec.data[i], key) ?? 0);
  const names = groupNames(spec);
  const groups = names
    .map((name) => {
      const rows = spec.data
        .flatMap((row, i) => (rowGroup(spec, row) === name ? [i] : []))
        .sort((p, q) => value(q) - value(p));
      return { name, rows, total: rows.reduce((t, i) => t + value(i), 0) };
    })
    .sort(
      (p, q) => Number(p.name === spec.rest) - Number(q.name === spec.rest) || q.total - p.total,
    );
  const total = groups.reduce((t, g) => t + g.total, 0);
  const turn = (v: number) => (total ? (v / total) * Math.PI * 2 : 0);
  let a = 0;
  const inner = groups.map((g) => {
    const angles = { startAngle: a, endAngle: a + turn(g.total) };
    let b = a;
    const leaves = g.rows.map((i, k) => {
      const leaf = { i, k, startAngle: b, endAngle: b + turn(value(i)) };
      b = leaf.endAngle;
      return leaf;
    });
    a = angles.endAngle;
    return { ...g, ...angles, leaves };
  });
  return { names, inner, total, value };
}

const centroid = (r: number, { startAngle, endAngle }: Angles) => {
  const m = (startAngle + endAngle) / 2;
  return [Math.sin(m) * r, -Math.cos(m) * r] as const;
};

export function SunburstChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, compact } = layout;
  const H = sunburstHeight(spec, layout);
  const { outer, mid, inner: hole } = ringSize(layout);
  const { names, inner, total, value } = buildRings(spec);
  const ids = rowIds(spec);
  const [held, setHeld] = useState<{ group: string; row: string | null } | null>(null);
  const heldRow = held?.row == null ? null : ids.indexOf(held.row);
  const hover =
    held && (heldRow == null || heldRow >= 0) && names.includes(held.group)
      ? { group: held.group, row: heldRow }
      : null;
  const setHover = (next: { group: string; row: number | null } | null) =>
    setHeld(
      next ? { group: next.group, row: next.row == null ? null : (ids[next.row] ?? null) } : null,
    );
  const cx = compact ? W / 2 : outer + 8;
  const cy = outer + 8;
  const groupArc = arc<Angles>({
    innerRadius: hole,
    outerRadius: mid - 2,
    padAngle: PAD,
    cornerRadius: 3,
  });
  const leafArc = (active: boolean) =>
    arc<Angles>({
      innerRadius: mid,
      outerRadius: outer + (active ? 6 : 0),
      padAngle: PAD,
      cornerRadius: 3,
    });
  const pct = (v: number) => `${total ? ((v / total) * 100).toFixed(1) : '0'}%`;
  const dimGroup = (name: string) => !!hover && hover.group !== name;
  const dimLeaf = (group: string, i: number) =>
    !!hover && (hover.row != null ? hover.row !== i : hover.group !== group);
  const enterGroup = (name: string) => setHover({ group: name, row: null });
  const leave = () => setHover(null);

  const focused = hover?.row != null ? hover.row : null;
  const focusedGroup = hover ? inner.find((g) => g.name === hover.group) : undefined;
  const centerTitle =
    focused != null ? rowLabel(spec.data[focused], spec.x) : (focusedGroup?.name ?? 'Total');
  const centerValue = focused != null ? value(focused) : focusedGroup ? focusedGroup.total : total;

  const lx = compact ? 0 : cx + outer + 56;
  const ly0 = compact ? cy + outer + 24 + ROW_H / 2 : cy - (inner.length * ROW_H) / 2 + ROW_H / 2;

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} viewBox={`0 0 ${W} ${H}`}>
        <g transform={`translate(${cx} ${cy})`}>
          {inner.map((g) => {
            const color = groupColor(spec, names, g.name);
            const [tx, ty] = centroid((hole + mid) / 2, g);
            const room = (g.endAngle - g.startAngle) * ((hole + mid) / 2);
            return (
              <g key={g.name}>
                <path
                  className={s.mark}
                  d={groupArc(g) ?? ''}
                  data-active={flag(hover?.group === g.name)}
                  data-dim={flag(dimGroup(g.name))}
                  data-sunburst-ring="0"
                  fill={color}
                  onPointerEnter={() => enterGroup(g.name)}
                  onPointerLeave={leave}
                />
                {room > 54 && estimateTextWidth(g.name, 11.5) <= Math.min(room, mid - hole) - 8 && (
                  <text
                    className={s.mark}
                    data-dim={flag(dimGroup(g.name))}
                    fill="#fff"
                    fontSize={11.5}
                    fontWeight={600}
                    pointerEvents="none"
                    textAnchor="middle"
                    x={tx}
                    y={ty + 4}
                  >
                    {g.name}
                  </text>
                )}
                {g.leaves.map((leaf) => {
                  const active = hover?.row === leaf.i;
                  const [lxx, lyy] = centroid((mid + outer) / 2, leaf);
                  const span = (leaf.endAngle - leaf.startAngle) * ((mid + outer) / 2);
                  return (
                    <g
                      className={s.mark}
                      data-dim={flag(dimLeaf(g.name, leaf.i))}
                      data-sunburst-ring="1"
                      key={leaf.i}
                    >
                      <path
                        d={leafArc(active)(leaf) ?? ''}
                        data-active={flag(active)}
                        fill={tint(color, active ? 70 : (SHADES[leaf.k] ?? 16))}
                        {...pointTarget(events, pointOf(spec, 0, leaf.i), {
                          enter: () => setHover({ group: g.name, row: leaf.i }),
                          leave,
                        })}
                      />
                      {span > 64 && (
                        <text
                          fill={vars.color.text}
                          fontSize={11}
                          pointerEvents="none"
                          textAnchor="middle"
                          x={lxx}
                          y={lyy + 4}
                        >
                          {fitText(
                            rowLabel(spec.data[leaf.i], spec.x),
                            Math.min(span, 96) - 10,
                            11,
                          )}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          <g
            data-group={hover?.group}
            data-row={focused ?? undefined}
            data-sunburst-center=""
            pointerEvents="none"
          >
            <text className={s.tick} textAnchor="middle" y={-16}>
              {fitText(centerTitle, hole * 2 - 16, 11)}
            </text>
            <text fill={vars.color.text} fontSize={20} fontWeight={600} textAnchor="middle" y={8}>
              {formatChartValue(centerValue, spec.format)}
            </text>
            <text className={s.tick} textAnchor="middle" y={26}>
              {hover ? pct(centerValue) : `${inner.length} groups`}
            </text>
          </g>
        </g>
        {inner.map((g, k) => {
          const y = ly0 + k * ROW_H;
          const valueX = W - 56;
          return (
            <g
              className={s.mark}
              data-dim={flag(dimGroup(g.name))}
              data-sunburst-key=""
              key={g.name}
              onPointerEnter={() => enterGroup(g.name)}
              onPointerLeave={leave}
            >
              <rect fill="transparent" height={ROW_H} width={W - lx} x={lx} y={y - ROW_H / 2} />
              <circle cx={lx + 5} cy={y} fill={groupColor(spec, names, g.name)} r={5} />
              <text
                fill={hover?.group === g.name ? vars.color.text : vars.color.textSecondary}
                fontSize={13}
                fontWeight={hover?.group === g.name ? 600 : undefined}
                x={lx + 18}
                y={y + 4}
              >
                {fitText(g.name, valueX - lx - 80, 13)}
              </text>
              <text
                fill={vars.color.text}
                fontSize={13}
                fontWeight={600}
                textAnchor="end"
                x={valueX}
                y={y + 4}
              >
                {formatChartValue(g.total, spec.format)}
              </text>
              <text className={s.tick} textAnchor="end" x={W} y={y + 4}>
                {pct(g.total)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
