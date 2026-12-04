export interface Rect {
  h: number;
  w: number;
  x: number;
  y: number;
}

export interface Tile extends Rect {
  index: number;
}

export interface SwarmDot {
  index: number;
  x: number;
  y: number;
}

export function waffleCells(values: number[], total: number): number[] {
  const sum = values.reduce((a, v) => a + Math.max(0, v), 0);
  if (!sum) return values.map(() => 0);
  const raw = values.map((v) => (Math.max(0, v) / sum) * total);
  const cells = raw.map(Math.floor);
  const left = total - cells.reduce((a, b) => a + b, 0);
  raw
    .map((v, i) => ({ i, r: v - Math.floor(v) }))
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .slice(0, left)
    .forEach(({ i }) => cells[i]++);
  return cells;
}

export function squarify(values: number[], rect: Rect): Tile[] {
  const items = values
    .map((v, index) => ({ index, v }))
    .filter((d) => d.v > 0)
    .sort((a, b) => b.v - a.v);
  const total = items.reduce((s, d) => s + d.v, 0);
  const out: Tile[] = [];
  if (!total || rect.w <= 0 || rect.h <= 0) return out;
  const scale = (rect.w * rect.h) / total;
  let rest = items.map((d) => ({ index: d.index, area: d.v * scale }));
  const r = { ...rect };
  const sum = (row: typeof rest) => row.reduce((s, d) => s + d.area, 0);
  while (rest.length) {
    const side = Math.min(r.w, r.h);
    const worst = (row: typeof rest) => {
      const s = sum(row);
      const mx = Math.max(...row.map((d) => d.area));
      const mn = Math.min(...row.map((d) => d.area));
      return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
    };
    let n = 1;
    while (n < rest.length && worst(rest.slice(0, n + 1)) <= worst(rest.slice(0, n))) n++;
    const row = rest.slice(0, n);
    rest = rest.slice(n);
    const s = sum(row);
    if (r.w >= r.h) {
      const cw = rest.length ? s / r.h : r.w;
      let y = r.y;
      for (const d of row) {
        const h = (d.area / s) * r.h;
        out.push({ index: d.index, x: r.x, y, w: cw, h });
        y += h;
      }
      r.x += cw;
      r.w -= cw;
    } else {
      const rh = rest.length ? s / r.w : r.h;
      let x = r.x;
      for (const d of row) {
        const w = (d.area / s) * r.w;
        out.push({ index: d.index, x, y: r.y, w, h: rh });
        x += w;
      }
      r.y += rh;
      r.h -= rh;
    }
  }
  return out;
}

export function swarm(xs: number[], radius: number): SwarmDot[] {
  const d = radius * 2;
  const order = xs.map((x, index) => ({ index, x })).sort((a, b) => a.x - b.x);
  const placed: SwarmDot[] = [];
  let start = 0;
  for (const dot of order) {
    while (start < placed.length && dot.x - placed[start].x >= d) start++;
    const near = placed.slice(start);
    const candidates = [0];
    for (const p of near) {
      const dy = Math.sqrt(Math.max(0, d * d - (dot.x - p.x) ** 2));
      candidates.push(p.y + dy, p.y - dy);
    }
    candidates.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
    const y =
      candidates.find((c) => near.every((p) => Math.hypot(p.x - dot.x, p.y - c) >= d - 1e-9)) ?? 0;
    const at = { index: dot.index, x: dot.x, y };
    let k = placed.length;
    while (k > start && placed[k - 1].x > at.x) k--;
    placed.splice(k, 0, at);
  }
  return placed.sort((a, b) => a.index - b.index);
}

export function rankMoves(before: number[], after: number[]): number[] {
  const rank = (values: number[]) => {
    const order = values.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v || a.i - b.i);
    const out: number[] = [];
    order.forEach(({ i }, r) => (out[i] = r));
    return out;
  };
  const a = rank(before);
  const b = rank(after);
  return a.map((r, i) => r - b[i]);
}

export function relaxLabels(ys: number[], gap: number, lo: number, hi: number): number[] {
  const items = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i);
  for (let k = 0; k < items.length; k++) {
    if (items[k].y < lo) items[k].y = lo;
    if (k > 0 && items[k].y - items[k - 1].y < gap) items[k].y = items[k - 1].y + gap;
  }
  const last = items.at(-1);
  if (last && last.y > hi) {
    last.y = hi;
    for (let k = items.length - 2; k >= 0; k--)
      if (items[k + 1].y - items[k].y < gap) items[k].y = items[k + 1].y - gap;
  }
  const out: number[] = [];
  for (const it of items) out[it.i] = it.y;
  return out;
}
