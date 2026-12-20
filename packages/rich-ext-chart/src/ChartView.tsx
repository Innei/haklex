import type { ComponentType } from 'react';
import { use, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { BarChart } from './BarChart';
import { BeeswarmChart } from './BeeswarmChart';
import { ChartErrorCard } from './ChartErrorCard';
import { ChartFocusContext, dimmedBy, flag, groupFocus, seriesFocus, useChartFocus } from './focus';
import { forecastOf, hasForecast } from './forecast';
import { dataDigits, formatChartValue } from './format';
import { HBarChart } from './HBarChart';
import type { ChartLayout } from './layout';
import {
  COMPACT_LAYOUT,
  describeChart,
  groupColor,
  groupNames,
  rowKeys,
  rowLabel,
  rowNumber,
  seriesColor,
  seriesName,
  WIDE_LAYOUT,
} from './layout';
import { LineChart } from './LineChart';
import { type ChartMotion, MotionContext } from './motion/context';
import { PieChart } from './PieChart';
import type { PointEvents } from './points';
import { RadarChart } from './RadarChart';
import { ScatterChart } from './ScatterChart';
import {
  beeswarmHeight,
  hbarHeight,
  pieHeight,
  radarHeight,
  slopeHeight,
  splitHeight,
  sunburstHeight,
  treemapHeight,
  waffleHeight,
} from './sizing';
import { SlopeChart } from './SlopeChart';
import { SplitChart } from './SplitChart';
import * as s from './styles.css';
import { SunburstChart } from './SunburstChart';
import { TreemapChart } from './TreemapChart';
import type { ChartSpec } from './types';
import { parseChartSource, validateChartSpec } from './validate';
import { WaffleChart } from './WaffleChart';
import { WaterfallChart } from './WaterfallChart';
import { WaterfallTable } from './WaterfallTable';

export type ChartViewMode = 'chart' | 'table';

export interface ChartViewProps extends PointEvents {
  defaultView?: ChartViewMode;
  /**
   * Fill the parent's box: the figure takes its height, and the chart is drawn at the size left
   * after title, key and caption. Charts with their own height are scaled down to fit; the plot
   * element carries the applied scale as `data-chart-scale`.
   */
  fill?: boolean;
  hideToggle?: boolean;
  /** Data changes move marks from where they are; `false` draws each change at once, `scale` slows it (1.5 on a wall dashboard). */
  motion?: ChartMotion;
  spec: ChartSpec;
}

type ChartKind = Exclude<ChartSpec['type'], 'waterfall'> | 'hbar';

const CHARTS: Record<
  ChartKind,
  ComponentType<{ events?: PointEvents; layout: ChartLayout; spec: ChartSpec }>
> = {
  area: LineChart,
  bar: BarChart,
  beeswarm: BeeswarmChart,
  hbar: HBarChart,
  line: LineChart,
  pie: PieChart,
  radar: RadarChart,
  scatter: ScatterChart,
  slope: SlopeChart,
  split: SplitChart,
  sunburst: SunburstChart,
  treemap: TreemapChart,
  waffle: WaffleChart,
};

/** Kinds that draw at their own height; the others draw at `layout.height`. */
const INTRINSIC_HEIGHTS: Partial<
  Record<ChartKind, (spec: ChartSpec, layout: ChartLayout) => number>
> = {
  beeswarm: beeswarmHeight,
  hbar: hbarHeight,
  pie: pieHeight,
  radar: (_, layout) => radarHeight(layout),
  slope: (_, layout) => slopeHeight(layout),
  split: splitHeight,
  sunburst: sunburstHeight,
  treemap: (_, layout) => treemapHeight(layout),
  waffle: waffleHeight,
};

/** Height a chart draws at for `layout`, or undefined when it draws at `layout.height`. */
function intrinsicHeight(spec: ChartSpec, layout: ChartLayout): number | undefined {
  if (spec.type === 'waterfall') return undefined;
  return INTRINSIC_HEIGHTS[spec.type === 'bar' && spec.horizontal ? 'hbar' : spec.type]?.(
    spec,
    layout,
  );
}

function ChartBody({
  spec: given,
  layout,
  events,
  fill,
}: {
  events: PointEvents;
  fill?: boolean;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  // Values between two frames carry float tails; labels round them to the data's own precision.
  const spec = useMemo(() => {
    const digits = dataDigits([...given.data, ...Object.values(given.forecast ?? {})]);
    return { ...given, format: { ...given.format, digits } };
  }, [given]);
  if (spec.type === 'waterfall')
    return (
      <WaterfallChart
        boxHeight={fill ? layout.height : undefined}
        events={events}
        layout={layout}
        spec={spec}
      />
    );
  const Chart = CHARTS[spec.type === 'bar' && spec.horizontal ? 'hbar' : spec.type];
  const own = intrinsicHeight(spec, layout);
  return (
    <Chart events={events} layout={own == null ? layout : { ...layout, height: own }} spec={spec} />
  );
}

/** Widest box that still gets the compact layout, as the container query has it. */
const COMPACT_MAX_WIDTH = 520;
/** Smallest box a fill chart is drawn for; a smaller area lets the chart overflow it. */
const FILL_MIN = { width: 120, height: 80 };

interface ChartFit {
  layout: ChartLayout;
  /** Uniform scale the drawing is shown at, floored to two decimals; never above 1. */
  scale: number;
}

/**
 * Layout and scale for a chart filling a `box`. Charts that draw at `layout.height` take the box
 * as is. Charts with their own height take the box width — never narrower than the fixed layout
 * of the same mode, whose offsets they were designed at — and are scaled down to fit both sides.
 */
function fitChart(spec: ChartSpec, box: { height: number; width: number }): ChartFit {
  const width = Math.max(FILL_MIN.width, box.width);
  const height = Math.max(FILL_MIN.height, box.height);
  const compact = box.width <= COMPACT_MAX_WIDTH;
  const fixed = compact ? COMPACT_LAYOUT : WIDE_LAYOUT;
  const drawn = { width: Math.max(width, fixed.width), height, compact };
  const own = intrinsicHeight(spec, drawn);
  if (own == null) return { layout: { width, height, compact }, scale: 1 };
  const scale = Math.min(1, width / drawn.width, height / own);
  return { layout: drawn, scale: Math.floor(scale * 100 + 1e-9) / 100 };
}

function FillChart({ spec, events }: { events: PointEvents; spec: ChartSpec }) {
  const areaRef = useRef<HTMLDivElement>(null);
  // null until measured; WIDE_LAYOUT-sized without ResizeObserver.
  const [box, setBox] = useState<{ height: number; width: number } | 'fixed' | null>(null);
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    if (typeof ResizeObserver === 'undefined') {
      // Server and first client render agree on an empty area; only then pick the fallback.
      // oxlint-disable-next-line react/set-state-in-effect
      setBox('fixed');
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      const height = Math.floor(entry.contentRect.height);
      // Synchronous so the chart is drawn at the new size in the frame that measured it.
      // oxlint-disable-next-line @eslint-react/dom-no-flush-sync
      flushSync(() =>
        setBox((prev) =>
          prev !== 'fixed' && prev?.width === width && prev.height === height
            ? prev
            : { width, height },
        ),
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fit = box == null || box === 'fixed' ? null : fitChart(spec, box);
  const layout = fit?.layout ?? WIDE_LAYOUT;
  return (
    <>
      {box != null && <ChartKey compact={layout.compact} spec={spec} />}
      <div className={s.fillArea} data-chart-area="" ref={areaRef}>
        {box != null && (
          <div
            className={s.fillPlot}
            data-chart-plot=""
            data-chart-scale={fit?.scale ?? 1}
            style={fit ? { width: layout.width * fit.scale } : undefined}
          >
            <ChartBody events={events} fill={!!fit} layout={layout} spec={spec} />
          </div>
        )}
      </div>
    </>
  );
}

function GroupKey({ spec }: { spec: ChartSpec }) {
  const names = groupNames(spec);
  const focus = useChartFocus();
  return (
    <div className={s.key}>
      {names.map((name) => (
        <span
          className={`${s.keyItem} ${s.keyItemLive}`}
          data-dim={flag(dimmedBy(focus.key, groupFocus(name)))}
          data-group-key=""
          key={name}
          onPointerEnter={() => focus.set(groupFocus(name))}
          onPointerLeave={() => focus.set(null)}
        >
          <i className={s.keySwatch} style={{ background: groupColor(spec, names, name) }} />
          {name}
        </span>
      ))}
    </div>
  );
}

const OWN_LEGEND = new Set<ChartSpec['type']>(['pie', 'slope', 'waffle', 'split', 'sunburst']);

function ChartKey({ spec, compact }: { spec: ChartSpec; compact: boolean }) {
  const focus = useChartFocus();
  const grouped = spec.type === 'treemap' || spec.type === 'beeswarm' || spec.type === 'waterfall';
  if (grouped && spec.group) return <GroupKey spec={spec} />;
  if (OWN_LEGEND.has(spec.type) || grouped) return null;
  const visible =
    spec.series.length >= 2 &&
    (spec.type === 'bar' ||
      spec.type === 'radar' ||
      spec.type === 'scatter' ||
      spec.stacked ||
      compact ||
      spec.series.length > 3);
  const forecast = hasForecast(spec);
  if (!visible && !forecast) return null;
  const asLine = spec.type === 'line';
  const live = spec.type === 'radar';
  return (
    <div className={s.key}>
      {(visible ? spec.series : []).map((se, j) => (
        <span
          className={live ? `${s.keyItem} ${s.keyItemLive}` : s.keyItem}
          data-dim={flag(live && dimmedBy(focus.key, seriesFocus(se.key)))}
          data-series-key=""
          key={se.key}
          onPointerEnter={live ? () => focus.set(seriesFocus(se.key)) : undefined}
          onPointerLeave={live ? () => focus.set(null) : undefined}
        >
          <i
            className={asLine ? s.keyLine : s.keySwatch}
            style={{ background: seriesColor(spec, j) }}
          />
          {seriesName(spec, j)}
        </span>
      ))}
      {forecast && (
        <span className={s.keyItem} data-forecast-key="">
          <i className={spec.type === 'bar' ? s.keyForecast : s.keyForecastLine} />
          Forecast
        </span>
      )}
    </div>
  );
}

function ChartTable({ spec }: { spec: ChartSpec }) {
  if (spec.type === 'waterfall') return <WaterfallTable spec={spec} />;
  const format = { ...spec.format, compact: false };
  const keys = rowKeys(spec);
  return (
    <table className={s.table}>
      <thead>
        <tr>
          {spec.group && <th scope="col">{spec.group}</th>}
          <th scope="col">{spec.xLabel || spec.x}</th>
          {spec.series.map((se, j) => (
            <th key={se.key} scope="col">
              {seriesName(spec, j)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {spec.data.map((row, i) => (
          <tr key={keys[i]}>
            {spec.group && <td>{rowLabel(row, spec.group)}</td>}
            <td>{rowLabel(row, spec.x)}</td>
            {spec.series.map((se) => {
              const actual = formatChartValue(rowNumber(row, se.key), format);
              const f = forecastOf(spec, i, se.key);
              return (
                <td key={se.key}>
                  {f == null ? actual : `${actual} → ${formatChartValue(f, format)}`}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const TableIcon = (
  <svg
    fill="none"
    height={14}
    stroke="currentColor"
    strokeWidth={1.4}
    viewBox="0 0 16 16"
    width={14}
  >
    <rect height={10} rx={1.5} width={12} x={2} y={3} />
    <path d="M2 6.5h12M6.5 6.5V13" />
  </svg>
);

const ChartIcon = (
  <svg
    fill="none"
    height={14}
    stroke="currentColor"
    strokeLinecap="round"
    strokeWidth={1.4}
    viewBox="0 0 16 16"
    width={14}
  >
    <path d="M3 13V8M6.5 13V4M10 13V9.5M13.5 13V6" />
  </svg>
);

export function ChartView({
  spec,
  defaultView = 'chart',
  hideToggle,
  fill,
  onPointClick,
  onPointHover,
  motion,
}: ChartViewProps) {
  const events: PointEvents = { onPointClick, onPointHover };
  const motionOff = motion === false;
  const motionScale = motion ? (motion.scale ?? 1) : 1;
  const outer = use(MotionContext);
  const settings = useMemo(
    () => ({ ...outer, enabled: outer.enabled && !motionOff, scale: motionScale }),
    [outer, motionOff, motionScale],
  );
  const [view, setView] = useState<ChartViewMode>(defaultView);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const focus = useMemo(() => ({ key: focusKey, set: setFocusKey }), [focusKey]);
  const isEmpty = spec.data.length === 0;
  const showTable = view === 'table' && !isEmpty;

  return (
    <figure className={fill ? `${s.root} ${s.rootFill}` : s.root}>
      <div className={s.head}>
        <div>
          {spec.title && <div className={s.title}>{spec.title}</div>}
          {spec.subtitle && <div className={s.subtitle}>{spec.subtitle}</div>}
        </div>
        {!hideToggle && !isEmpty && (
          <button
            aria-pressed={showTable}
            className={s.toggle}
            type="button"
            onClick={() => setView(showTable ? 'chart' : 'table')}
          >
            {showTable ? ChartIcon : TableIcon}
            {showTable ? 'View chart' : 'View data'}
          </button>
        )}
      </div>
      {isEmpty ? (
        <div className={s.empty}>
          <div className={s.emptyLines}>
            {[0, 1, 2, 3].map((i) => (
              <div className={s.emptyLine} key={i} />
            ))}
          </div>
          <div className={s.emptyMessage}>
            No data yet
            <code className={s.emptyHint}>data: []</code>
          </div>
        </div>
      ) : showTable ? (
        fill ? (
          <div className={s.fillScroll}>
            <ChartTable spec={spec} />
          </div>
        ) : (
          <ChartTable spec={spec} />
        )
      ) : (
        <MotionContext value={settings}>
          <ChartFocusContext value={focus}>
            {fill ? (
              <div aria-label={describeChart(spec)} className={s.fillChart} role="img">
                <FillChart events={events} spec={spec} />
              </div>
            ) : (
              <div aria-label={describeChart(spec)} role="img">
                <div className={s.wide}>
                  <ChartKey compact={false} spec={spec} />
                  <ChartBody events={events} layout={WIDE_LAYOUT} spec={spec} />
                </div>
                <div className={s.compact}>
                  <ChartKey compact spec={spec} />
                  <ChartBody events={events} layout={COMPACT_LAYOUT} spec={spec} />
                </div>
              </div>
            )}
          </ChartFocusContext>
        </MotionContext>
      )}
      {(spec.note || spec.source) && (
        <figcaption className={s.caption}>
          {spec.note}
          {spec.note && spec.source && ' · '}
          {spec.source && (
            <>
              <span className={s.captionSource}>Source </span>
              {spec.source}
            </>
          )}
        </figcaption>
      )}
    </figure>
  );
}

export interface ChartRendererProps extends Omit<ChartViewProps, 'spec'> {
  value: unknown;
}

function readRawFields(value: unknown): Record<string, unknown> {
  let raw = value;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' && raw ? (raw as Record<string, unknown>) : {};
}

export function ChartRenderer({ value, ...rest }: ChartRendererProps) {
  const result = useMemo(
    () => (typeof value === 'string' ? parseChartSource(value) : validateChartSpec(value)),
    [value],
  );
  if (!result.ok) {
    const raw = readRawFields(value);
    return (
      <ChartErrorCard
        issues={result.issues}
        rows={Array.isArray(raw.data) ? raw.data.length : undefined}
        title={typeof raw.title === 'string' ? raw.title : undefined}
        type={typeof raw.type === 'string' ? raw.type : undefined}
      />
    );
  }
  return <ChartView spec={result.spec} {...rest} />;
}
