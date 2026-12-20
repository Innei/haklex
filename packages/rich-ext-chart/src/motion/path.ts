type Pt = [number, number];

const NUM = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

function shape(d: string) {
  return d.replaceAll(NUM, '#');
}

function numbers(d: string): number[] {
  return (d.match(NUM) ?? []).map(Number);
}

/** Polylines for each subpath of an M/L/H/V/Q/C/A/Z path, curves sampled at `steps` points. */
export function flatten(d: string, steps = 16): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  const tokens = d.match(/[MLHVQCAZmlhvqcaz]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? [];
  let i = 0;
  let cmd = '';
  const n = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) cmd = tokens[i++];
    const C = cmd.toUpperCase();
    if (C === 'Z') {
      cur.push([sx, sy]);
      x = sx;
      y = sy;
      continue;
    }
    if (C === 'M') {
      if (cur.length) out.push(cur);
      x = n();
      y = n();
      sx = x;
      sy = y;
      cur = [[x, y]];
      cmd = 'L';
    } else if (C === 'L') {
      x = n();
      y = n();
      cur.push([x, y]);
    } else if (C === 'H') {
      x = n();
      cur.push([x, y]);
    } else if (C === 'V') {
      y = n();
      cur.push([x, y]);
    } else if (C === 'Q') {
      const [cx, cy, ex, ey] = [n(), n(), n(), n()];
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const v = 1 - t;
        cur.push([
          v * v * x + 2 * v * t * cx + t * t * ex,
          v * v * y + 2 * v * t * cy + t * t * ey,
        ]);
      }
      x = ex;
      y = ey;
    } else if (C === 'C') {
      const [c1x, c1y, c2x, c2y, ex, ey] = [n(), n(), n(), n(), n(), n()];
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const v = 1 - t;
        cur.push([
          v * v * v * x + 3 * v * v * t * c1x + 3 * v * t * t * c2x + t * t * t * ex,
          v * v * v * y + 3 * v * v * t * c1y + 3 * v * t * t * c2y + t * t * t * ey,
        ]);
      }
      x = ex;
      y = ey;
    } else if (C === 'A') {
      i += 5;
      x = n();
      y = n();
      cur.push([x, y]);
    } else {
      i++;
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

/** `n` points along a polyline: at even x steps when x never decreases, else at even arc length. */
export function resample(points: Pt[], n: number, by: 'x' | 'length' = 'x'): Pt[] {
  if (points.length === 0) return Array.from({ length: n }, () => [0, 0] as Pt);
  if (points.length === 1) return Array.from({ length: n }, () => [...points[0]] as Pt);
  const monotone = points.every((p, i) => i === 0 || p[0] >= points[i - 1][0]);
  if (by === 'x' && monotone && points.at(-1)![0] > points[0][0]) {
    const x0 = points[0][0];
    const x1 = points.at(-1)![0];
    const out: Pt[] = [];
    let j = 0;
    for (let k = 0; k < n; k++) {
      const x = x0 + ((x1 - x0) * k) / (n - 1);
      while (j < points.length - 2 && points[j + 1][0] < x) j++;
      const [ax, ay] = points[j];
      const [bx, by2] = points[j + 1];
      const t = bx === ax ? 0 : (x - ax) / (bx - ax);
      out.push([x, ay + (by2 - ay) * t]);
    }
    return out;
  }
  const lengths = [0];
  for (let k = 1; k < points.length; k++)
    lengths.push(
      lengths[k - 1] + Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]),
    );
  const total = lengths.at(-1)! || 1;
  const out: Pt[] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const at = (total * k) / (n - 1);
    while (j < points.length - 2 && lengths[j + 1] < at) j++;
    const span = lengths[j + 1] - lengths[j] || 1;
    const t = Math.min(1, Math.max(0, (at - lengths[j]) / span));
    out.push([
      points[j][0] + (points[j + 1][0] - points[j][0]) * t,
      points[j][1] + (points[j + 1][1] - points[j][1]) * t,
    ]);
  }
  return out;
}

/**
 * A function from progress (0–1) to a path between `from` and `to`. Paths with the same command
 * structure interpolate number by number; others are resampled to the same point count (one per
 * 2 px of width, 48–600) so the in-between frames never scramble.
 */
export function interpolatePath(from: string, to: string): (t: number) => string {
  if (from === to) return () => to;
  if (!from) return () => to;
  if (shape(from) === shape(to)) {
    const a = numbers(from);
    const b = numbers(to);
    return (t) => {
      if (t >= 1) return to;
      let k = 0;
      return to.replaceAll(NUM, () => {
        const v = a[k] + (b[k] - a[k]) * t;
        k++;
        return String(Math.round(v * 100) / 100);
      });
    };
  }
  const A = flatten(from);
  const B = flatten(to);
  const count = Math.max(A.length, B.length);
  const closed = /z\s*$/i.test(from) && /z\s*$/i.test(to);
  const pairs = Array.from({ length: count }, (_, k) => {
    const p = A[Math.min(k, A.length - 1)] ?? [];
    const q = B[Math.min(k, B.length - 1)] ?? [];
    const width =
      Math.max(
        ...[p, q].map((P) =>
          P.length ? Math.max(...P.map((v) => v[0])) - Math.min(...P.map((v) => v[0])) : 0,
        ),
      ) || 100;
    const n = Math.min(600, Math.max(48, Math.round(width / 2)));
    const mode = closed ? 'length' : 'x';
    return [resample(p, n, mode), resample(q, n, mode)] as const;
  });
  return (t) => {
    if (t >= 1) return to;
    return pairs
      .map(
        ([p, q]) =>
          'M' +
          p
            .map((a, k) => {
              const b = q[k];
              return `${Math.round((a[0] + (b[0] - a[0]) * t) * 100) / 100},${Math.round((a[1] + (b[1] - a[1]) * t) * 100) / 100}`;
            })
            .join('L') +
          (closed ? 'Z' : ''),
      )
      .join('');
  };
}
