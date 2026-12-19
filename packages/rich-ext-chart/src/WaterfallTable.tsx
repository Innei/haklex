import { rowKeys, rowLabel, rowNumber, seriesName } from './layout';
import * as s from './styles.css';
import type { ChartSpec } from './types';
import { formatSpan, formatTime } from './waterfall';

export function WaterfallTable({ spec }: { spec: ChartSpec }) {
  const [start, end] = spec.series.map((se) => se.key);
  const keys = rowKeys(spec);
  return (
    <table className={s.table}>
      <thead>
        <tr>
          <th scope="col">{spec.xLabel || spec.x}</th>
          {spec.lane && <th scope="col">{spec.lane}</th>}
          {spec.group && <th scope="col">{spec.group}</th>}
          <th scope="col">{seriesName(spec, 0)}</th>
          <th scope="col">{seriesName(spec, 1)}</th>
          <th scope="col">Duration</th>
        </tr>
      </thead>
      <tbody>
        {spec.data.map((row, i) => {
          const a = rowNumber(row, start);
          const b = rowNumber(row, end);
          return (
            <tr key={keys[i]}>
              <td>{rowLabel(row, spec.x)}</td>
              {spec.lane && <td>{rowLabel(row, spec.lane)}</td>}
              {spec.group && <td>{rowLabel(row, spec.group)}</td>}
              <td>{a == null ? '—' : formatTime(a, spec.format)}</td>
              <td>{b == null ? '—' : formatTime(b, spec.format)}</td>
              <td>{a == null || b == null ? '—' : formatSpan(b - a, spec.format)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
