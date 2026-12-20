import type { ChartRow, ChartSpec } from '../types';
import { OUT, TIMING } from './easing';
import { gapPosition } from './rows';
import type { Frame, Group, Props, Target, Timing } from './scene';

export interface RowSceneOptions {
  /** Frame-wide values that ease with the rows: domain, margins, row count. */
  frame: Props;
  /** New rows grow from zero and leaving ones shrink to zero, instead of keeping their values. */
  grow: boolean;
  ids: readonly string[];
  /** Timing for rows that stay (default: the morph). */
  keep?: Timing;
  prev: readonly string[] | null;
}

const value = (key: string) => `v:${key}`;
const missing = (key: string) => `n:${key}`;

/** A target whose items are spec rows: their values, label and position ease together. */
export function rowTarget(
  spec: ChartSpec,
  { frame, grow, ids, keep, prev }: RowSceneOptions,
): Target {
  const rows: Group = new Map();
  let born = 0;
  const zeroed = (p: Props) => {
    const out: Props = { ...p };
    for (const se of spec.series) out[value(se.key)] = 0;
    return out;
  };
  spec.data.forEach((row, i) => {
    const p: Props = { pos: i, o: 1, label: String(row[spec.x] ?? ''), at: String(i) };
    for (const se of spec.series) {
      const v = row[se.key];
      p[value(se.key)] = typeof v === 'number' ? v : 0;
      p[missing(se.key)] = typeof v === 'number' ? 'n' : 'y';
    }
    const id = ids[i];
    if (prev && !prev.includes(id)) {
      const from = gapPosition(id, ids, prev);
      rows.set(id, {
        p,
        enter: grow ? { ...zeroed(p), pos: from } : { ...p, pos: from, o: 0 },
        dur: TIMING.enter,
        ease: OUT,
        delay: Math.min(born++ * TIMING.stagger, TIMING.staggerMax),
      });
    } else rows.set(id, { p, ...keep });
  });
  return {
    groups: { frame: new Map([['f', { p: frame }]]), rows },
    exits: {
      rows: (key, shown) => {
        const pos = prev ? gapPosition(key, prev, ids) : (shown.pos as number);
        return grow ? { ...zeroed(shown), pos, o: 0 } : { ...shown, pos, o: 0 };
      },
    },
    exitTiming: { rows: { dur: TIMING.morph, ease: OUT } },
  };
}

export interface DrawnRow {
  /** Index in the data the row was last part of; a leaving row keeps its old one. */
  at: number;
  id: string;
  leaving: boolean;
  o: number;
  pos: number;
  row: ChartRow;
}

/** The rows on screen this frame, leaving ones included, in position order. */
export function drawnRows(spec: ChartSpec, frame: Frame): DrawnRow[] {
  return [...(frame.rows ?? [])]
    .map(([id, { p, leaving }]) => {
      const row: ChartRow = { [spec.x]: p.label as string };
      for (const se of spec.series)
        row[se.key] = p[missing(se.key)] === 'y' ? null : (p[value(se.key)] as number);
      return { at: Number(p.at), id, leaving, o: (p.o as number) ?? 1, pos: p.pos as number, row };
    })
    .sort((a, b) => a.pos - b.pos);
}

export function frameValue(frame: Frame, key: string, fallback: number): number {
  const v = frame.frame?.get('f')?.p[key];
  return typeof v === 'number' ? v : fallback;
}
