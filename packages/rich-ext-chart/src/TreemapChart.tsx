import { vars } from '@haklex/rich-style-token';
import { useMemo, useRef } from 'react';

import { flag, groupFocus, useChartFocus } from './focus';
import { formatChartValue } from './format';
import type { Rect } from './geometry';
import { squarify } from './geometry';
import { useRowHoverWith } from './hover';
import type { ChartLayout } from './layout';
import {
  fitText,
  groupColor,
  groupNames,
  paletteColor,
  rowGroup,
  rowIds,
  rowLabel,
  rowNumber,
  tint,
} from './layout';
import { OUT, TIMING } from './motion/easing';
import type { Group, Props, Target } from './motion/scene';
import { useScene } from './motion/useScene';
import { chartVars } from './palette.css';
import { ChartTooltip } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import { treemapHeight } from './sizing';
import * as s from './styles.css';
import type { ChartSpec } from './types';

const HEADER = 24;
const SHADES = [40, 32, 26, 22, 20];

interface Node {
  name: string;
  rows: number[];
  total: number;
}

function inset(r: Rect, by: number): Rect {
  return { x: r.x + by, y: r.y + by, w: Math.max(0, r.w - by * 2), h: Math.max(0, r.h - by * 2) };
}

function treeOf(spec: ChartSpec, W: number, H: number) {
  const key = spec.series[0].key;
  const value = (i: number) => Math.max(0, rowNumber(spec.data[i], key) ?? 0);
  const grouped = !!spec.group;
  const names = grouped ? groupNames(spec) : [];
  const nodes: Node[] = grouped
    ? names.map((name) => {
        const rows = spec.data.flatMap((row, i) => (rowGroup(spec, row) === name ? [i] : []));
        return { name, rows, total: rows.reduce((t, i) => t + value(i), 0) };
      })
    : spec.data.map((row, i) => ({ name: rowLabel(row, spec.x), rows: [i], total: value(i) }));
  const tops = squarify(
    nodes.map((n) => n.total),
    { x: 0, y: 0, w: W, h: H },
  );
  const kidsOf = (node: Node, tile: Rect) => {
    const frame = inset(tile, 1.5);
    const framed = frame.w >= 90 && frame.h >= 64;
    const inner = framed
      ? { x: frame.x + 3, y: frame.y + HEADER, w: frame.w - 6, h: frame.h - HEADER - 3 }
      : frame;
    return { frame, framed, kids: squarify(node.rows.map(value), inner) };
  };
  const single = (node: Node) =>
    !grouped || (node.rows.length === 1 && rowLabel(spec.data[node.rows[0]], spec.x) === node.name);
  return { value, grouped, names, nodes, tops, kidsOf, single };
}

const rectProps = (r: Rect): Props => ({ x: r.x, y: r.y, w: r.w, h: r.h, o: 1 });
const point = (r: Rect): Props => ({ x: r.x + r.w / 2, y: r.y + r.h / 2, w: 0, h: 0, o: 0 });
const rectOf = (p: Props): Rect => ({
  x: p.x as number,
  y: p.y as number,
  w: p.w as number,
  h: p.h as number,
});

function treeTarget(spec: ChartSpec, W: number, H: number, ids: readonly string[]): Target {
  const { nodes, tops, kidsOf, single } = treeOf(spec, W, H);
  const leaves: Group = new Map();
  const groups: Group = new Map();
  for (const tile of tops) {
    const node = nodes[tile.index];
    if (single(node)) {
      leaves.set(ids[node.rows[0]], { p: rectProps(tile), enter: point(tile) });
      continue;
    }
    groups.set(node.name, { p: rectProps(tile), enter: point(tile) });
    for (const k of kidsOf(node, tile).kids)
      leaves.set(ids[node.rows[k.index]], { p: rectProps(k), enter: point(k) });
  }
  const shrink = (_: string, p: Props) => point(rectOf(p));
  const enter = { dur: TIMING.enter, ease: OUT };
  return {
    groups: { leaves, groups },
    enterTiming: { leaves: enter, groups: enter },
    exits: { leaves: shrink, groups: shrink },
  };
}

export function TreemapChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W } = layout;
  const H = treemapHeight(layout);
  const { value, grouped, names, nodes, tops, kidsOf, single } = useMemo(
    () => treeOf(spec, W, H),
    [spec, W, H],
  );
  const ids = useMemo(() => rowIds(spec), [spec]);
  const svgRef = useRef<SVGSVGElement>(null);
  const target = useMemo(() => treeTarget(spec, W, H, ids), [spec, W, H, ids]);
  const shown = useScene(target, svgRef);
  const shownRect = (group: 'leaves' | 'groups', key: string, fallback: Rect): Rect => {
    const p = shown[group]?.get(key)?.p;
    return p ? rectOf(p) : fallback;
  };
  const leaving = (group: 'leaves' | 'groups') =>
    [...(shown[group] ?? [])].filter(([, v]) => v.leaving);

  const [hover, setHover] = useRowHoverWith<{ r: Rect; color: string }>(spec);
  const focus = useChartFocus();
  const total = nodes.reduce((a, n) => a + n.total, 0);
  const groupOf = (i: number) => (grouped ? rowGroup(spec, spec.data[i]) : null);
  const faded = (i: number) => {
    if (!grouped || !focus.key?.startsWith('group:')) return false;
    return focus.key !== groupFocus(groupOf(i) ?? '');
  };

  const dimGroup = (name: string) =>
    !!focus.key?.startsWith('group:') && focus.key !== groupFocus(name);
  const tip = (() => {
    if (!hover) return null;
    const v = value(hover.i);
    const g = groupOf(hover.i);
    const right = hover.r.x + hover.r.w / 2 > W / 2;
    return {
      x: right ? hover.r.x : hover.r.x + hover.r.w,
      y: hover.r.y + 4,
      side: (right ? 'left' : 'right') as 'left' | 'right',
      title: g && g !== rowLabel(spec.data[hover.i], spec.x) ? g : '',
      rows: [
        {
          color: hover.color,
          label: rowLabel(spec.data[hover.i], spec.x),
          value: formatChartValue(v, spec.format),
        },
        {
          color: 'transparent',
          label: 'of total',
          value: `${total ? ((v / total) * 100).toFixed(1) : 0}%`,
        },
      ],
    };
  })();

  const leaf = (i: number, at: Rect, color: string, shade: number, strong = false) => {
    const r = shownRect('leaves', ids[i], at);
    const t = inset(r, 1.5);
    const showLabel = t.w >= 60 && t.h >= 34;
    const active = hover?.i === i;
    return (
      <g
        className={s.mark}
        data-active={flag(active)}
        data-dim={flag(faded(i))}
        data-tree-leaf=""
        key={ids[i]}
      >
        <rect
          fill={tint(color, active ? shade + 14 : shade)}
          height={t.h}
          rx={4}
          stroke={active ? vars.color.text : undefined}
          strokeWidth={active ? 1.5 : undefined}
          width={t.w}
          x={t.x}
          y={t.y}
          {...pointTarget(events, pointOf(spec, 0, i), {
            enter: () => setHover({ i, r: t, color }),
            leave: () => setHover(null),
          })}
        />
        {showLabel && (
          <g pointerEvents="none">
            <text
              fill={vars.color.text}
              fontSize={12}
              fontWeight={strong ? 600 : 500}
              x={t.x + 8}
              y={t.y + 17}
            >
              {fitText(rowLabel(spec.data[i], spec.x), t.w - 14, 12)}
            </text>
            <text fill={vars.color.textSecondary} fontSize={11} x={t.x + 8} y={t.y + 32}>
              {formatChartValue(value(i), spec.format)}
            </text>
          </g>
        )}
      </g>
    );
  };

  return (
    <div className={s.plot}>
      <svg aria-hidden className={s.svg} ref={svgRef} viewBox={`0 0 ${W} ${H}`}>
        {tops.map((tile) => {
          const node = nodes[tile.index];
          if (!grouped) {
            const muted = spec.highlight && spec.highlight !== node.name;
            const rank = [...nodes].sort((p, q) => q.total - p.total).indexOf(node);
            return leaf(
              node.rows[0],
              tile,
              muted ? chartVars.muted : paletteColor(0),
              Math.max(18, 44 - rank * 4),
            );
          }
          const color = groupColor(spec, names, node.name);
          if (single(node)) return leaf(node.rows[0], tile, color, 30, true);
          const { framed, kids } = kidsOf(node, tile);
          const frame = inset(shownRect('groups', node.name, tile), 1.5);
          const order = [...node.rows].sort((p, q) => value(q) - value(p));
          return (
            <g data-tree-group="" key={node.name}>
              {framed && (
                <rect
                  fill="transparent"
                  height={HEADER}
                  width={frame.w}
                  x={frame.x}
                  y={frame.y}
                  onPointerEnter={() => focus.set(groupFocus(node.name))}
                  onPointerLeave={() => focus.set(null)}
                />
              )}
              {framed && (
                <>
                  <rect
                    className={s.mark}
                    data-dim={flag(dimGroup(node.name))}
                    fill={tint(color, 12)}
                    height={frame.h}
                    pointerEvents="none"
                    rx={6}
                    width={frame.w}
                    x={frame.x}
                    y={frame.y}
                  />
                  <text
                    className={s.mark}
                    data-dim={flag(dimGroup(node.name))}
                    fill={vars.color.text}
                    fontSize={12}
                    fontWeight={600}
                    pointerEvents="none"
                    x={frame.x + 8}
                    y={frame.y + 16}
                  >
                    {fitText(node.name, frame.w - 80, 12)}
                  </text>
                  <text
                    className={s.mark}
                    data-dim={flag(dimGroup(node.name))}
                    fill={vars.color.textSecondary}
                    fontSize={11}
                    pointerEvents="none"
                    textAnchor="end"
                    x={frame.x + frame.w - 8}
                    y={frame.y + 16}
                  >
                    {formatChartValue(node.total, spec.format)}
                  </text>
                </>
              )}
              {kids.map((k) => {
                const row = node.rows[k.index];
                return leaf(row, k, color, SHADES[order.indexOf(row)] ?? 18);
              })}
            </g>
          );
        })}
        {[...leaving('groups'), ...leaving('leaves')].map(([key, { p }]) => {
          const t = inset(rectOf(p), 1.5);
          return (
            <rect
              fill={chartVars.muted}
              height={t.h}
              key={`out-${key}`}
              opacity={p.o as number}
              pointerEvents="none"
              rx={4}
              width={t.w}
              x={t.x}
              y={t.y}
            />
          );
        })}
      </svg>
      {tip && <ChartTooltip height={H} state={tip} width={W} />}
    </div>
  );
}
