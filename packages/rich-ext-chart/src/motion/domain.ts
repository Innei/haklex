const STEPS = [1, 2, 2.5, 5, 10];

export function niceStep(span: number, count = 4): number {
  const raw = Math.abs(span) / Math.max(1, count) || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const r = raw / mag;
  let best = 1;
  for (const m of STEPS) if (Math.abs(Math.log(m / r)) < Math.abs(Math.log(best / r))) best = m;
  return best * mag;
}

export function niceTicks(lo: number, hi: number, count = 4): number[] {
  const step = niceStep(hi - lo, count);
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step)
    out.push(Number(v.toPrecision(12)));
  return out;
}

export interface DomainOptions {
  count?: number;
  current?: readonly [number, number] | null;
  keep?: number;
  pad?: number;
  zero?: boolean;
}

export function motionDomain(
  values: readonly number[],
  { current, zero = true, count = 4, keep = 0.6, pad = 0 }: DomainOptions = {},
): [number, number] {
  const finite = values.filter(Number.isFinite);
  let lo = finite.length ? Math.min(...finite) : 0;
  let hi = finite.length ? Math.max(...finite) : 1;
  if (zero) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  if (current) {
    const [c0, c1] = current;
    if (lo >= c0 && hi <= c1 && hi - lo >= keep * (c1 - c0)) return [c0, c1];
  }
  const span = hi - lo || Math.abs(hi) || 1;
  if (hi > 0) hi += span * pad;
  if (lo < 0) lo -= span * pad;
  if (hi === lo) hi = lo + 1;
  let step = 0;
  for (let i = 0; i < 10; i++) {
    const next = niceStep(hi - lo, count);
    if (next === step) break;
    step = next;
    lo = Math.floor(lo / step + 1e-9) * step;
    hi = Math.ceil(hi / step - 1e-9) * step;
  }
  return [Number(lo.toPrecision(12)), Number(hi.toPrecision(12))];
}
