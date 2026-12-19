# @haklex/rich-ext-chart

Charts for Haklex, rendered as static SVG from a library-independent `ChartSpec`.

```tsx
import { ChartRenderer } from '@haklex/rich-ext-chart/static';
import '@haklex/rich-ext-chart/style.css';

<ChartRenderer
  value={{
    version: 1,
    type: 'bar',
    title: 'Render count',
    x: 'component',
    series: [
      { key: 'before', label: 'Before' },
      { key: 'after', label: 'After' },
    ],
    highlight: 'after',
    data: [
      { component: 'Toolbar', before: 36, after: 9 },
      { component: 'BlockHandle', before: 64, after: 14 },
    ],
  }}
/>;
```

`value` may be a `ChartSpec` object or its JSON string. Invalid input renders an error card listing every problem with its path.

- Types: `bar` (grouped / `stacked`, negative values, `horizontal`), `line`, `area` (`stacked`), `pie` (`donut`), `scatter`
- `slope`: exactly two series (before, after); each row is a line, with its rank move beside the new value. Without `highlight`, rising rows take the first color and falling rows the second
- `treemap`: one series of sizes ≥ 0; `group` names a field that gathers rows into framed groups (at most 6). Without it, tiles share one color
- `waffle` and `split`: one series of shares ≥ 0, at most 6 rows; `rest` names a row drawn in gray
- `radar`: one row per axis (at least 3), one polygon per series; `normalize: true` scales each axis to its largest value
- `beeswarm`: one dot per row at the value of its only series, `x` names each dot; `group` splits dots into lanes (at most 6), `scale: "log"` needs values > 0, `y.min`/`y.max` bound the value axis and `refs[].y` marks it
- `sunburst`: one series of sizes ≥ 0; `group` (required) gives the inner ring (at most 6), each row an outer arc; `rest` names a group drawn in gray. The center shows the total, or the hovered arc
- `waterfall`: a timeline; exactly two series, the start and the end of each item (`null` end = never finished, drawn fading to the last moment). Rows follow data order; `lane` merges rows sharing a field value, overlapping items stagger into sub-rows. `rowKey` names a unique field for point anchors and is required when `x` repeats. `group` colors bars (at most 6), `rest` grays a group, `refs[].y` marks moments, `y.min`/`y.max` set the initial window, `format.unit` `"ms"` or `"s"` switches units by magnitude, and `"time"` reads start and end as timestamps in milliseconds: the axis ticks fall on whole local minutes or hours and read as clock time (`21:00`), and durations read as `12m` or `1h 5m`. Readers drag on the time axis or pinch (trackpad or touch) to zoom, swipe sideways to pan, double-click the axis to reset. The body scrolls inside a capped height and renders only nearby rows; printing draws the first 200
- Hovering fades the other marks: a slope row, waffle row, split segment or sunburst arc; treemap tiles get an outline and radar axes a crosshair. Hovering a legend group or radar series fades the rest of the chart too
- `highlight` names a row for `pie`, `slope`, `waffle`, `split`, a group for `treemap`, `beeswarm` and `sunburst`, and a series elsewhere
- `format`: `unit`, `compact` (default `true`: 1.2k / 3.4M), `decimals`, `signed`
- `refs`: horizontal reference lines such as quotas
- `forecast`: `{ "<row x value>": { "<series key>": number } }` projects an incomplete period on `bar`, `line` and `area`. The row keeps its actual value; bars extend with a dashed segment (stacked bars per segment), lines dash from the previous point to a hollow projected point with a dotted connector from the actual one. The legend gains a Forecast item and tooltips and the data table read `actual → projected`
- Wide and compact SVGs are both rendered; a container query picks one, so SSR and client output match
- `fill` (on `ChartRenderer` and `ChartView`) makes the chart fill a sized parent such as a dashboard panel: the figure takes the parent's height, title, key and caption keep theirs, and one SVG is drawn for the box left over, measured with `ResizeObserver` (compact at 520 px wide and below). `line`, `area`, vertical `bar` and `scatter` draw at exactly that size; `waterfall` scrolls its rows in that height. Other types keep their own height, are drawn no narrower than their fixed layout (720 px, or 340 px compact), and are scaled down to fit, never up; the element with `data-chart-plot` carries the applied scale in `data-chart-scale` (`"1"` when unscaled). The area stays empty until measured, so server output holds no chart; without `ResizeObserver` the wide layout is drawn at the parent's width. The data table scrolls inside the box
- Colors come from `--rc-chart-1…6` and follow `data-theme="dark"`
- A host can draw charts itself by registering `Chart: ComponentType<{ spec: string }>` in `rendererConfig`; `ChartNode`, and `ChartEditNode` in both read-only and editing states, render through it, and the editing toolbar, config panel and data table stay built in
