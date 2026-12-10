import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { dimmedBy, flag, groupFocus, useChartFocus } from './focus';
import { estimateTextWidth } from './format';
import type { ChartLayout } from './layout';
import { groupColor, groupNames, MARGIN_RIGHT, seriesColor, seriesName } from './layout';
import { chartVars } from './palette.css';
import type { TooltipRow } from './parts';
import { type PointEvents, pointOf, pointTarget } from './points';
import * as s from './styles.css';
import type { ChartSpec } from './types';
import { useTimeZoom } from './useTimeZoom';
import type { WaterfallItem } from './waterfall';
import { formatTime, timeDomain, timeTicks, waterfallRows } from './waterfall';
import * as w from './waterfall.css';

const ITEM_ROW = 18;
const BAR = 10;
const SUB_ROW = 14;
const LANE_PAD = 8;
const AXIS_H = 34;
const OVERSCAN = 240;
export const WATERFALL_PRINT_ROWS = 200;

function fitTail(text: string, width: number, fontSize: number): string {
  if (estimateTextWidth(text, fontSize) <= width) return text;
  let out = text;
  while (out.length > 1 && estimateTextWidth(`…${out}`, fontSize) > width) out = out.slice(1);
  return `…${out}`;
}

function usePrinting() {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    // A beforeprint update scheduled normally renders after the browser has captured the page.
    // oxlint-disable-next-line @eslint-react/dom-no-flush-sync
    const on = () => flushSync(() => setPrinting(true));
    const off = () => setPrinting(false);
    window.addEventListener('beforeprint', on);
    window.addEventListener('afterprint', off);
    return () => {
      window.removeEventListener('beforeprint', on);
      window.removeEventListener('afterprint', off);
    };
  }, []);
  return printing;
}

interface Tip {
  rows: TooltipRow[];
  title: string;
  top: number;
  x: number;
}

export function WaterfallChart({
  spec,
  layout,
  events = {},
}: {
  events?: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const { width: W, compact } = layout;
  const cap = compact ? 360 : 420;
  const labelW = compact ? 96 : 260;
  const plot = { left: labelW, right: W - MARGIN_RIGHT, width: W };
  const startKey = spec.series[0].key;
  const printing = usePrinting();
  const focus = useChartFocus();
  const maskId = `wf-open-${useId().replaceAll(/[^\w-]/g, '')}`;

  const rows = useMemo(() => waterfallRows(spec), [spec]);
  const bounds = useMemo(() => timeDomain(spec), [spec]);
  const names = useMemo(() => (spec.group ? groupNames(spec) : []), [spec]);
  const layoutRows = useMemo(
    () =>
      rows.reduce<{ h: number; row: (typeof rows)[number]; y: number }[]>((acc, row) => {
        const prev = acc.at(-1);
        const h = spec.lane ? LANE_PAD + row.subRows * SUB_ROW : ITEM_ROW;
        acc.push({ row, y: prev ? prev.y + prev.h : 0, h });
        return acc;
      }, []),
    [rows, spec.lane],
  );
  const shownRows = printing ? layoutRows.slice(0, WATERFALL_PRINT_ROWS) : layoutRows;
  const last = shownRows.at(-1);
  const H = last ? last.y + last.h + 4 : 4;

  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [boxWidth, setBoxWidth] = useState(0);
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setBoxWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [tip, setTip] = useState<Tip | null>(null);
  const zoom = useTimeZoom(bounds, plot, wrapRef);
  const [lo, hi] = zoom.domain;
  const x = (t: number) => plot.left + ((t - lo) / (hi - lo)) * (plot.right - plot.left);
  const ratio = (boxWidth || W) / W;

  const viewTop = scrollTop / ratio - OVERSCAN;
  const viewBottom = (scrollTop + cap) / ratio + OVERSCAN;
  const visible = printing
    ? shownRows
    : shownRows.filter(({ y, h }) => y + h >= viewTop && y <= viewBottom);

  const inWindow = (item: WaterfallItem) => item.drawEnd >= lo && item.start <= hi;
  const revealWindow = useEffectEvent(() => {
    const el = scrollerRef.current;
    if (!zoom.zoomed || !el) return;
    if (visible.some(({ row }) => row.items.some(inWindow))) return;
    const first = layoutRows.find(({ row }) => row.items.some(inWindow));
    if (first) el.scrollTop = first.y * ratio;
  });
  useEffect(() => revealWindow(), [lo, hi]);

  const colorOf = (item: WaterfallItem) => {
    if (!spec.group) return seriesColor(spec, 0);
    if (item.group == null) return chartVars.muted;
    return groupColor(spec, names, item.group);
  };

  const tipRows = (item: WaterfallItem): TooltipRow[] => {
    const color = colorOf(item);
    const out: TooltipRow[] = [
      { color, label: seriesName(spec, 0), value: formatTime(item.start, spec.format) },
      {
        color: 'transparent',
        label: seriesName(spec, 1),
        value: item.end == null ? '—' : formatTime(item.end, spec.format),
      },
      {
        color: 'transparent',
        label: 'Duration',
        value: item.end == null ? 'Unfinished' : formatTime(item.end - item.start, spec.format),
      },
    ];
    if (item.group != null)
      out.push({ color: 'transparent', label: spec.group!, value: item.group });
    return out;
  };

  const ticks = timeTicks(zoom.domain, compact ? 3 : 6);
  const refs = (spec.refs ?? []).filter((r) => r.y >= lo && r.y <= hi);
  const more = layoutRows.length - shownRows.length;

  return (
    <div
      className={w.frame}
      data-waterfall={compact ? 'compact' : 'wide'}
      data-window={`${lo},${hi}`}
      ref={wrapRef}
    >
      <div className={w.hint}>
        {zoom.zoomed &&
          `${formatTime(lo, spec.format)} – ${formatTime(hi, spec.format)} · Double-click the axis to reset`}
      </div>
      <div className={w.axisBox}>
        <svg
          aria-hidden
          className={`${s.svg} ${w.axis}`}
          data-waterfall-axis=""
          viewBox={`0 0 ${W} ${AXIS_H}`}
          {...zoom.axisHandlers}
        >
          <rect
            fill="transparent"
            height={AXIS_H}
            width={plot.right - plot.left}
            x={plot.left}
            y={0}
          />
          {ticks.map((t) => (
            <text className={s.tick} key={t} textAnchor="middle" x={x(t)} y={12}>
              {formatTime(t, spec.format)}
            </text>
          ))}
          {refs.map((r, i) => (
            <text
              className={s.valueLabelStrong}
              data-ref=""
              key={`${r.label}-${r.y}`}
              textAnchor={i % 2 ? 'start' : 'end'}
              x={x(r.y) + (i % 2 ? 4 : -4)}
              y={AXIS_H - 4}
            >
              {r.label}
            </text>
          ))}
          {zoom.brush && (
            <rect
              fill={chartVars.hoverWash}
              height={AXIS_H}
              width={Math.abs(zoom.brush.to - zoom.brush.from)}
              x={Math.min(zoom.brush.from, zoom.brush.to)}
              y={0}
            />
          )}
        </svg>
      </div>
      <div
        className={w.scroll}
        data-waterfall-scroll=""
        ref={scrollerRef}
        style={printing ? undefined : { maxHeight: cap }}
        onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      >
        <svg aria-hidden className={s.svg} viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <linearGradient id={`${maskId}-g`} x1="0" x2="1">
              <stop offset="0.55" stopColor="#fff" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <mask id={maskId} maskContentUnits="objectBoundingBox">
              <rect fill={`url(#${maskId}-g)`} height={1} width={1} />
            </mask>
          </defs>
          {ticks.map((t) => (
            <line className={s.gridLine} key={t} x1={x(t)} x2={x(t)} y1={0} y2={H} />
          ))}
          {refs.map((r) => (
            <line
              data-ref=""
              key={`${r.label}-${r.y}`}
              stroke={chartVars.reference}
              strokeDasharray="3 3"
              x1={x(r.y)}
              x2={x(r.y)}
              y1={0}
              y2={H}
            />
          ))}
          {visible.map(({ row, y, h }) => (
            <g data-waterfall-row="" key={`${y}-${row.label}`}>
              <text
                className={w.label}
                fontSize={12}
                x={10}
                y={y + (spec.lane ? Math.min(h / 2, LANE_PAD / 2 + SUB_ROW / 2) : h / 2) + 4}
              >
                {fitTail(row.label, labelW - 18, 12)}
              </text>
              {row.items.map((item) => {
                const by = spec.lane
                  ? y + LANE_PAD / 2 + item.sub * SUB_ROW + (SUB_ROW - BAR) / 2
                  : y + (h - BAR) / 2;
                const point = pointOf(spec, 0, item.index);
                const show = inWindow(item);
                const x0 = x(Math.max(item.start, lo));
                const x1 = x(Math.min(item.drawEnd, hi));
                const hover = {
                  enter: () =>
                    setTip({
                      x: Math.min(x1 + 8, W - 150),
                      top: AXIS_H * ratio + by * ratio - scrollTop + 18,
                      title: String(spec.data[item.index][spec.x] ?? ''),
                      rows: tipRows(item),
                    }),
                  leave: () => setTip(null),
                };
                return (
                  <g key={item.index}>
                    <circle
                      cx={4}
                      cy={by + BAR / 2}
                      data-point-mark={`${startKey}:${item.index}`}
                      fill="transparent"
                      r={2.5}
                    />
                    {show && (
                      <rect
                        className={s.mark}
                        data-open-end={item.end == null ? '' : undefined}
                        fill={colorOf(item)}
                        height={BAR}
                        mask={item.end == null ? `url(#${maskId})` : undefined}
                        rx={2}
                        width={Math.max(2, x1 - x0)}
                        x={x0}
                        y={by}
                        data-dim={flag(
                          !!spec.group && dimmedBy(focus.key, groupFocus(item.group ?? '')),
                        )}
                        {...pointTarget(events, point, hover)}
                      />
                    )}
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      </div>
      {printing && more > 0 && (
        <div className={w.printMore} data-print-more={more}>
          {`${more} more not shown in print`}
        </div>
      )}
      {tip && (
        <div
          aria-hidden
          className={s.tooltip}
          data-chart-tooltip=""
          style={{ left: `${(tip.x / W) * 100}%`, top: tip.top }}
        >
          <div className={s.tooltipTitle}>{tip.title}</div>
          {tip.rows.map((row) => (
            <div className={s.tooltipRow} key={row.label}>
              <i className={s.tooltipKey} style={{ background: row.color }} />
              <span className={s.tooltipValue}>{row.value}</span>
              <span className={s.tooltipLabel}>{row.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
