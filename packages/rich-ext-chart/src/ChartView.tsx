import { useMemo, useState } from 'react';

import { BarChart } from './BarChart';
import { BeeswarmChart } from './BeeswarmChart';
import { ChartErrorCard } from './ChartErrorCard';
import { ChartFocusContext, dimmedBy, flag, groupFocus, seriesFocus, useChartFocus } from './focus';
import { forecastOf, hasForecast } from './forecast';
import { formatChartValue } from './format';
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
  hideToggle?: boolean;
  spec: ChartSpec;
}

function ChartBody({
  spec,
  layout,
  events,
}: {
  events: PointEvents;
  layout: ChartLayout;
  spec: ChartSpec;
}) {
  const sized = (height: number) => ({ ...layout, height });
  if (spec.type === 'bar' && spec.horizontal)
    return <HBarChart events={events} layout={sized(hbarHeight(spec))} spec={spec} />;
  if (spec.type === 'bar') return <BarChart events={events} layout={layout} spec={spec} />;
  if (spec.type === 'slope')
    return <SlopeChart events={events} layout={sized(slopeHeight(layout))} spec={spec} />;
  if (spec.type === 'treemap')
    return <TreemapChart events={events} layout={sized(treemapHeight(layout))} spec={spec} />;
  if (spec.type === 'waffle')
    return <WaffleChart events={events} layout={sized(waffleHeight(spec, layout))} spec={spec} />;
  if (spec.type === 'split')
    return <SplitChart events={events} layout={sized(splitHeight(spec, layout))} spec={spec} />;
  if (spec.type === 'radar')
    return <RadarChart events={events} layout={sized(radarHeight(layout))} spec={spec} />;
  if (spec.type === 'beeswarm')
    return (
      <BeeswarmChart events={events} layout={sized(beeswarmHeight(spec, layout))} spec={spec} />
    );
  if (spec.type === 'sunburst')
    return (
      <SunburstChart events={events} layout={sized(sunburstHeight(spec, layout))} spec={spec} />
    );
  if (spec.type === 'waterfall')
    return <WaterfallChart events={events} layout={layout} spec={spec} />;
  if (spec.type === 'scatter') return <ScatterChart events={events} layout={layout} spec={spec} />;
  if (spec.type === 'pie')
    return (
      <PieChart
        events={events}
        layout={{ ...layout, height: pieHeight(spec, layout) }}
        spec={spec}
      />
    );
  return <LineChart events={events} layout={layout} spec={spec} />;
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
  onPointClick,
  onPointHover,
}: ChartViewProps) {
  const events: PointEvents = { onPointClick, onPointHover };
  const [view, setView] = useState<ChartViewMode>(defaultView);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const focus = useMemo(() => ({ key: focusKey, set: setFocusKey }), [focusKey]);
  const isEmpty = spec.data.length === 0;
  const showTable = view === 'table' && !isEmpty;

  return (
    <figure className={s.root}>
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
        <ChartTable spec={spec} />
      ) : (
        <ChartFocusContext value={focus}>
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
        </ChartFocusContext>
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
