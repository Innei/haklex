import { EASE, type Ease, OUT, TIMING } from './easing';

export type Value = number | string | readonly number[];
export type Props = Record<string, Value>;

export interface Timing {
  delay?: number;
  dur?: number;
  ease?: Ease;
  /** Separate timing for the `o` (opacity) prop. */
  fade?: { delay?: number; dur: number };
}

export interface Item<P extends Props = Props> extends Timing {
  /** Where an item that was not on screen starts; defaults to `p` with `o: 0`. */
  enter?: P;
  p: P;
}

export type Group = Map<string, Item>;

export interface Target {
  /** Timing for items that were not on screen, in place of their own. */
  enterTiming?: Record<string, Timing>;
  /** Where an item that left goes, laid out on the new scales; defaults to its last props with `o: 0`. */
  exits?: Record<string, (key: string, shown: Props) => Props>;
  exitTiming?: Record<string, Timing>;
  groups: Record<string, Group>;
}

export interface Shown {
  leaving: boolean;
  p: Props;
}

export type Frame = Record<string, Map<string, Shown>>;

interface Step extends Timing {
  from: Props;
  group: string;
  key: string;
  leaving: boolean;
  to: Props;
}

function mix(a: Value | undefined, b: Value, e: number): Value {
  if (e >= 1) return b;
  if (typeof b === 'number') return typeof a === 'number' ? a + (b - a) * e : b;
  if (typeof b === 'string') return b;
  if (Array.isArray(a) && a.length === b.length)
    return b.map((v, i) => (a[i] as number) + (v - (a[i] as number)) * e);
  return b;
}

export function lerpProps(a: Props, b: Props, e: number): Props {
  const out: Props = { ...a };
  for (const k in b) out[k] = mix(a[k], b[k], e);
  return out;
}

const DEFAULT_EXIT: Timing = { dur: TIMING.fade, ease: OUT };

/**
 * Items keyed within groups, moving from what is on screen to a new target. A new target while
 * moving starts from the current in-between values; leaving items stay until they have left.
 */
export class Scene {
  shown: Frame = {};
  private steps: Step[] = [];
  private scale = 1;
  private total = 0;

  jump(target: Target) {
    const next: Frame = {};
    for (const [g, items] of Object.entries(target.groups)) {
      next[g] = new Map();
      for (const [k, item] of items) next[g].set(k, { p: item.p, leaving: false });
    }
    this.shown = next;
    this.steps = [];
    this.total = 0;
  }

  /** Plans a move to `target`; returns its length in ms after `scale`. */
  start(target: Target, scale = 1): number {
    this.scale = scale;
    const steps: Step[] = [];
    const groups = new Set([...Object.keys(this.shown), ...Object.keys(target.groups)]);
    for (const g of groups) {
      const before = this.shown[g] ?? new Map<string, Shown>();
      const after = target.groups[g] ?? new Map<string, Item>();
      for (const k of new Set([...before.keys(), ...after.keys()])) {
        const want = after.get(k);
        const had = before.get(k);
        if (want) {
          const from = had ? had.p : (want.enter ?? { ...want.p, o: 0 });
          const timing = had ? want : { ...want, ...target.enterTiming?.[g] };
          steps.push({ ...timing, group: g, key: k, from, to: want.p, leaving: false });
        } else if (had) {
          const exit = target.exits?.[g];
          const to = exit ? exit(k, had.p) : { ...had.p, o: 0 };
          steps.push({
            ...DEFAULT_EXIT,
            ...target.exitTiming?.[g],
            group: g,
            key: k,
            from: had.p,
            to,
            leaving: true,
          });
        }
      }
    }
    this.steps = steps;
    let total = 0;
    for (const s of steps) {
      total = Math.max(total, (s.delay ?? 0) + (s.dur ?? TIMING.morph));
      if (s.fade) total = Math.max(total, (s.fade.delay ?? 0) + s.fade.dur);
    }
    this.total = total * scale;
    this.at(0);
    return this.total;
  }

  /** Writes `shown` for `t` ms into the move; true once every item has arrived. */
  at(t: number): boolean {
    const done = t >= this.total;
    const next: Frame = {};
    for (const s of this.steps) {
      if (done && s.leaving) continue;
      const dur = (s.dur ?? TIMING.morph) * this.scale;
      const delay = (s.delay ?? 0) * this.scale;
      const q = done || dur <= 0 ? 1 : Math.min(1, Math.max(0, (t - delay) / dur));
      const p = lerpProps(s.from, s.to, (s.ease ?? EASE)(q));
      if (s.fade && typeof s.to.o === 'number') {
        const fd = s.fade.dur * this.scale;
        const fl = (s.fade.delay ?? 0) * this.scale;
        const fq = done || fd <= 0 ? 1 : Math.min(1, Math.max(0, (t - fl) / fd));
        const from = typeof s.from.o === 'number' ? s.from.o : 1;
        p.o = from + (s.to.o - from) * OUT(fq);
      }
      (next[s.group] ??= new Map()).set(s.key, { p, leaving: s.leaving });
    }
    this.shown = next;
    if (done) this.steps = [];
    return done;
  }

  get moving() {
    return this.steps.length > 0;
  }
}

/** True when two targets would draw the same thing, so a re-render with equal data starts no move. */
export function sameTarget(a: Target | null, b: Target): boolean {
  if (!a) return false;
  const ga = Object.keys(a.groups);
  const gb = Object.keys(b.groups);
  if (ga.length !== gb.length) return false;
  for (const g of gb) {
    const A = a.groups[g];
    const B = b.groups[g];
    if (!A || A.size !== B.size) return false;
    for (const [k, item] of B) {
      const other = A.get(k);
      if (!other) return false;
      for (const prop in item.p) {
        const x = item.p[prop];
        const y = other.p[prop];
        if (Array.isArray(x) && Array.isArray(y)) {
          if (x.length !== y.length || x.some((v, i) => v !== y[i])) return false;
        } else if (x !== y) return false;
      }
    }
  }
  return true;
}
