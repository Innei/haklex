import type { ExcalidrawElement, FixedSegment, LinearElement } from '../scene/types';
import { isBindable } from './bindable';
import { getElementBounds, getLinearAbsolutePoints } from './bounds';
import type { Bounds, Point } from './geometry';
import { angleOf, boundsOfPoints } from './geometry';
import { bumpVersion } from './mutate';

export const ELBOW_PADDING = 20;
const BEND_PENALTY = 60;

export type Heading = [number, number];

export interface ElbowRouteOptions {
  endHeading?: Heading;
  endTarget?: ExcalidrawElement | null;
  obstacles: readonly Bounds[];
  startHeading?: Heading;
  startTarget?: ExcalidrawElement | null;
}

const DIRS: Heading[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

const dirIndex = ([x, y]: Heading) => DIRS.findIndex((d) => d[0] === x && d[1] === y);
const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

export function headingForPoint(target: ExcalidrawElement, p: Point): Heading {
  const [minX, minY, maxX, maxY] = getElementBounds(target);
  const dx = (p[0] - (minX + maxX) / 2) / Math.max((maxX - minX) / 2, 1e-9);
  const dy = (p[1] - (minY + maxY) / 2) / Math.max((maxY - minY) / 2, 1e-9);
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? [-1, 0] : [1, 0];
  return dy < 0 ? [0, -1] : [0, 1];
}

function towards(from: Point, to: Point): Heading {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? [-1, 0] : [1, 0];
  return dy < 0 ? [0, -1] : [0, 1];
}

const expand = ([minX, minY, maxX, maxY]: Bounds, pad: number): Bounds => [
  minX - pad,
  minY - pad,
  maxX + pad,
  maxY + pad,
];

const strictlyInside = ([x, y]: Point, [minX, minY, maxX, maxY]: Bounds) =>
  x > minX && x < maxX && y > minY && y < maxY;

function crosses(a: Point, b: Point, [minX, minY, maxX, maxY]: Bounds): boolean {
  const x0 = Math.min(a[0], b[0]);
  const x1 = Math.max(a[0], b[0]);
  const y0 = Math.min(a[1], b[1]);
  const y1 = Math.max(a[1], b[1]);
  if (x0 === x1) return x0 > minX && x0 < maxX && y1 > minY && y0 < maxY;
  if (y0 === y1) return y0 > minY && y0 < maxY && x1 > minX && x0 < maxX;
  return x1 > minX && x0 < maxX && y1 > minY && y0 < maxY;
}

function exitPoint(
  p: Point,
  heading: Heading,
  target: ExcalidrawElement | null | undefined,
): Point {
  if (!target) return p;
  const [minX, minY, maxX, maxY] = expand(getElementBounds(target), ELBOW_PADDING);
  if (heading[0] > 0) return [Math.max(maxX, p[0]), p[1]];
  if (heading[0] < 0) return [Math.min(minX, p[0]), p[1]];
  if (heading[1] > 0) return [p[0], Math.max(maxY, p[1])];
  return [p[0], Math.min(minY, p[1])];
}

const CORRIDOR_MARGIN = ELBOW_PADDING * 4;

class MinHeap {
  private keys = new Int32Array(256);
  private fs = new Float64Array(256);
  private hs = new Float64Array(256);
  private seqs = new Int32Array(256);
  private len = 0;
  private seq = 0;

  get size() {
    return this.len;
  }

  peekF(): number {
    return this.fs[0];
  }

  push(key: number, f: number, h: number) {
    if (this.len === this.keys.length) this.grow();
    let i = this.len++;
    const s = this.seq++;
    const { keys, fs, hs, seqs } = this;
    keys[i] = key;
    fs[i] = f;
    hs[i] = h;
    seqs[i] = s;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    const top = this.keys[0];
    const last = --this.len;
    if (last > 0) {
      this.keys[0] = this.keys[last];
      this.fs[0] = this.fs[last];
      this.hs[0] = this.hs[last];
      this.seqs[0] = this.seqs[last];
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < last && this.less(l, m)) m = l;
        if (r < last && this.less(r, m)) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }

  private grow() {
    const nextCap = this.keys.length * 2;
    const nextKeys = new Int32Array(nextCap);
    const nextFs = new Float64Array(nextCap);
    const nextHs = new Float64Array(nextCap);
    const nextSeqs = new Int32Array(nextCap);
    nextKeys.set(this.keys);
    nextFs.set(this.fs);
    nextHs.set(this.hs);
    nextSeqs.set(this.seqs);
    this.keys = nextKeys;
    this.fs = nextFs;
    this.hs = nextHs;
    this.seqs = nextSeqs;
  }

  private less(a: number, b: number): boolean {
    const fa = this.fs[a];
    const fb = this.fs[b];
    if (fa !== fb) return fa < fb;
    const ha = this.hs[a];
    const hb = this.hs[b];
    if (ha !== hb) return ha < hb;
    return this.seqs[a] < this.seqs[b];
  }

  private swap(a: number, b: number) {
    const tk = this.keys[a];
    this.keys[a] = this.keys[b];
    this.keys[b] = tk;
    const tf = this.fs[a];
    this.fs[a] = this.fs[b];
    this.fs[b] = tf;
    const th = this.hs[a];
    this.hs[a] = this.hs[b];
    this.hs[b] = th;
    const ts = this.seqs[a];
    this.seqs[a] = this.seqs[b];
    this.seqs[b] = ts;
  }
}

function sortedUnique(values: Float64Array): Float64Array {
  values.sort();
  let write = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (write === 0 || values[write - 1] !== v) values[write++] = v;
  }
  return values.subarray(0, write);
}

function lowerBound(arr: Float64Array, value: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function edgeBlockedExact(a: Point, b: Point, boxes: readonly Bounds[]): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    if (!strictlyInside(a, box) && !strictlyInside(b, box) && crosses(a, b, box)) return true;
  }
  return false;
}

function rasterizeDiff(diff: Int32Array, rows: number, cols: number, out: Uint8Array): void {
  const diffW = cols + 1;
  for (let r = 0; r < rows; r++) {
    let rowSum = 0;
    const rowOff = r * diffW;
    const prevOff = (r - 1) * diffW;
    const outOff = r * cols;
    for (let c = 0; c < cols; c++) {
      rowSum += diff[rowOff + c];
      const val = r > 0 ? rowSum + diff[prevOff + c] : rowSum;
      diff[rowOff + c] = val;
      out[outOff + c] = val > 0 ? 1 : 0;
    }
  }
}

function addDiffRect(
  diff: Int32Array,
  diffW: number,
  r0: number,
  r1: number,
  c0: number,
  c1: number,
): void {
  if (r0 >= r1 || c0 >= c1) return;
  diff[r0 * diffW + c0] += 1;
  diff[r0 * diffW + c1] -= 1;
  diff[r1 * diffW + c0] -= 1;
  diff[r1 * diffW + c1] += 1;
}

function searchGrid(
  from: Point,
  to: Point,
  startDir: number,
  endDir: number,
  boxes: readonly Bounds[],
): Point[] | null {
  const xRaw = new Float64Array(boxes.length * 2 + 3);
  const yRaw = new Float64Array(boxes.length * 2 + 3);
  xRaw[0] = from[0];
  xRaw[1] = to[0];
  xRaw[2] = (from[0] + to[0]) / 2;
  yRaw[0] = from[1];
  yRaw[1] = to[1];
  yRaw[2] = (from[1] + to[1]) / 2;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const base = 3 + i * 2;
    xRaw[base] = b[0];
    xRaw[base + 1] = b[2];
    yRaw[base] = b[1];
    yRaw[base + 1] = b[3];
  }
  const xs = sortedUnique(xRaw);
  const ys = sortedUnique(yRaw);
  const cols = xs.length;
  const rows = ys.length;
  const totalNodes = rows * cols;
  const startXi = lowerBound(xs, from[0]);
  const startYi = lowerBound(ys, from[1]);
  const goalXi = lowerBound(xs, to[0]);
  const goalYi = lowerBound(ys, to[1]);
  const startNode = startYi * cols + startXi;
  const goalNode = goalYi * cols + goalXi;

  const vertexBlocked = new Uint8Array(totalNodes);
  const hBlocked = new Uint8Array(totalNodes);
  const vBlocked = new Uint8Array(totalNodes);

  if (boxes.length > 0) {
    const boxIdx = new Int32Array(boxes.length * 4);
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const off = i * 4;
      boxIdx[off] = lowerBound(xs, b[0]);
      boxIdx[off + 1] = lowerBound(xs, b[2]);
      boxIdx[off + 2] = lowerBound(ys, b[1]);
      boxIdx[off + 3] = lowerBound(ys, b[3]);
    }
    const diffW = cols + 1;
    const diff = new Int32Array((rows + 1) * diffW);

    for (let i = 0; i < boxes.length; i++) {
      const off = i * 4;
      addDiffRect(
        diff,
        diffW,
        boxIdx[off + 2] + 1,
        boxIdx[off + 3],
        boxIdx[off] + 1,
        boxIdx[off + 1],
      );
    }
    rasterizeDiff(diff, rows, cols, vertexBlocked);
    vertexBlocked[startNode] = 0;
    vertexBlocked[goalNode] = 0;

    diff.fill(0);
    for (let i = 0; i < boxes.length; i++) {
      const off = i * 4;
      addDiffRect(diff, diffW, boxIdx[off + 2] + 1, boxIdx[off + 3], boxIdx[off], boxIdx[off + 1]);
    }
    rasterizeDiff(diff, rows, cols, hBlocked);

    diff.fill(0);
    for (let i = 0; i < boxes.length; i++) {
      const off = i * 4;
      addDiffRect(diff, diffW, boxIdx[off + 2], boxIdx[off + 3], boxIdx[off] + 1, boxIdx[off + 1]);
    }
    rasterizeDiff(diff, rows, cols, vBlocked);

    // Exact semantics for edges incident to start/goal (which may lie strictly inside a box)
    const specials: Array<[number, number, Point]> = [
      [startXi, startYi, from],
      [goalXi, goalYi, to],
    ];
    for (const [sx, sy, sp] of specials) {
      if (sx + 1 < cols) {
        hBlocked[sy * cols + sx] = edgeBlockedExact(sp, [xs[sx + 1], ys[sy]], boxes) ? 1 : 0;
      }
      if (sx > 0) {
        hBlocked[sy * cols + sx - 1] = edgeBlockedExact([xs[sx - 1], ys[sy]], sp, boxes) ? 1 : 0;
      }
      if (sy + 1 < rows) {
        vBlocked[sy * cols + sx] = edgeBlockedExact(sp, [xs[sx], ys[sy + 1]], boxes) ? 1 : 0;
      }
      if (sy > 0) {
        vBlocked[(sy - 1) * cols + sx] = edgeBlockedExact([xs[sx], ys[sy - 1]], sp, boxes) ? 1 : 0;
      }
    }
  }

  const totalStates = totalNodes * 4;
  const g = new Float64Array(totalStates);
  g.fill(Infinity);
  const parent = new Int32Array(totalStates);
  parent.fill(-1);
  const closed = new Uint8Array(totalStates);
  const heap = new MinHeap();

  const toX = to[0];
  const toY = to[1];
  const startH = Math.abs(from[0] - toX) + Math.abs(from[1] - toY);
  const startKey = startNode * 4 + startDir;
  g[startKey] = 0;
  heap.push(startKey, startH, startH);
  let bestCost = Infinity;
  let bestKey = -1;

  while (heap.size > 0) {
    if (heap.peekF() >= bestCost) break;
    const key = heap.pop();
    if (closed[key]) continue;
    closed[key] = 1;
    const cost = g[key];
    if (cost >= bestCost) break;
    const node = key >> 2;
    const dir = key & 3;
    if (node === goalNode) {
      const total = cost + (dir === endDir ? 0 : BEND_PENALTY * 1.5);
      if (total < bestCost) {
        bestCost = total;
        bestKey = key;
      }
      continue;
    }
    const xi = node % cols;
    const yi = (node - xi) / cols;
    const px = xs[xi];
    const py = ys[yi];

    if (dir !== 2 && xi + 1 < cols) {
      const next = node + 1;
      if (!vertexBlocked[next] && !hBlocked[node]) {
        const nextKey = (next << 2) | 0;
        const qx = xs[xi + 1];
        const ng = cost + (qx - px) + (dir === 0 ? 0 : BEND_PENALTY);
        if (ng < g[nextKey]) {
          const nh = Math.abs(qx - toX) + Math.abs(py - toY);
          if (ng + nh < bestCost) {
            g[nextKey] = ng;
            parent[nextKey] = key;
            heap.push(nextKey, ng + nh, nh);
          }
        }
      }
    }
    if (dir !== 3 && yi + 1 < rows) {
      const next = node + cols;
      if (!vertexBlocked[next] && !vBlocked[node]) {
        const nextKey = (next << 2) | 1;
        const qy = ys[yi + 1];
        const ng = cost + (qy - py) + (dir === 1 ? 0 : BEND_PENALTY);
        if (ng < g[nextKey]) {
          const nh = Math.abs(px - toX) + Math.abs(qy - toY);
          if (ng + nh < bestCost) {
            g[nextKey] = ng;
            parent[nextKey] = key;
            heap.push(nextKey, ng + nh, nh);
          }
        }
      }
    }
    if (dir !== 0 && xi > 0) {
      const next = node - 1;
      if (!vertexBlocked[next] && !hBlocked[next]) {
        const nextKey = (next << 2) | 2;
        const qx = xs[xi - 1];
        const ng = cost + (px - qx) + (dir === 2 ? 0 : BEND_PENALTY);
        if (ng < g[nextKey]) {
          const nh = Math.abs(qx - toX) + Math.abs(py - toY);
          if (ng + nh < bestCost) {
            g[nextKey] = ng;
            parent[nextKey] = key;
            heap.push(nextKey, ng + nh, nh);
          }
        }
      }
    }
    if (dir !== 1 && yi > 0) {
      const next = node - cols;
      if (!vertexBlocked[next] && !vBlocked[next]) {
        const nextKey = (next << 2) | 3;
        const qy = ys[yi - 1];
        const ng = cost + (py - qy) + (dir === 3 ? 0 : BEND_PENALTY);
        if (ng < g[nextKey]) {
          const nh = Math.abs(px - toX) + Math.abs(qy - toY);
          if (ng + nh < bestCost) {
            g[nextKey] = ng;
            parent[nextKey] = key;
            heap.push(nextKey, ng + nh, nh);
          }
        }
      }
    }
  }
  if (bestKey < 0) return null;
  const path: Point[] = [];
  let key = bestKey;
  while (key >= 0) {
    const node = key >> 2;
    if (node === startNode) path.push(from);
    else if (node === goalNode) path.push(to);
    else {
      const xi = node % cols;
      const yi = (node - xi) / cols;
      path.push([xs[xi], ys[yi]]);
    }
    key = parent[key];
  }
  return path.reverse();
}

function simplify(points: readonly Point[], keep: ReadonlySet<string> = new Set()): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    if (out.length > 0 && same(out.at(-1)!, p)) continue;
    out.push(p);
  }
  for (let i = out.length - 2; i > 0; i--) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]];
    const collinear = (a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1]);
    if (collinear && !keep.has(`${b[0]},${b[1]}`)) out.splice(i, 1);
  }
  if (out.length === 1 && points.length >= 2) {
    out.push([out[0][0], out[0][1]]);
  }
  return out;
}

function pathHitsAny(path: readonly Point[], boxes: readonly Bounds[]): boolean {
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    for (let j = 0; j < boxes.length; j++) {
      const box = boxes[j];
      if (!strictlyInside(a, box) && !strictlyInside(b, box) && crosses(a, b, box)) return true;
    }
  }
  return false;
}

export function routeElbowArrow(start: Point, end: Point, opts: ElbowRouteOptions): Point[] {
  const startHeading =
    opts.startHeading ??
    (opts.startTarget ? headingForPoint(opts.startTarget, end) : towards(start, end));
  const endHeading =
    opts.endHeading ??
    (opts.endTarget ? headingForPoint(opts.endTarget, start) : towards(end, start));
  const from = exitPoint(start, startHeading, opts.startTarget);
  const to = exitPoint(end, endHeading, opts.endTarget);
  const targets = [opts.startTarget, opts.endTarget]
    .filter((el): el is ExcalidrawElement => !!el)
    .map((el) => getElementBounds(el));
  const boxes = [...opts.obstacles, ...targets].map((b) => expand(b, ELBOW_PADDING));
  const startDir = dirIndex(startHeading);
  const endDir = (dirIndex(endHeading) + 2) % 4;

  let middle: Point[] | null = null;
  if (boxes.length > 0) {
    const cMinX = Math.min(from[0], to[0]) - CORRIDOR_MARGIN;
    const cMinY = Math.min(from[1], to[1]) - CORRIDOR_MARGIN;
    const cMaxX = Math.max(from[0], to[0]) + CORRIDOR_MARGIN;
    const cMaxY = Math.max(from[1], to[1]) + CORRIDOR_MARGIN;
    const culled: Bounds[] = [];
    const outside: Bounds[] = [];
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b[0] <= cMaxX && b[2] >= cMinX && b[1] <= cMaxY && b[3] >= cMinY) {
        culled.push(b);
      } else {
        outside.push(b);
      }
    }
    if (outside.length > 0) {
      const candidate = searchGrid(from, to, startDir, endDir, culled);
      if (candidate && !pathHitsAny(candidate, outside)) {
        middle = candidate;
      }
    }
  }
  middle ??= searchGrid(from, to, startDir, endDir, boxes);
  if (!middle) {
    const mx = (from[0] + to[0]) / 2;
    return simplify([start, from, [mx, from[1]], [mx, to[1]], to, end]);
  }
  return simplify([start, ...middle, end]);
}

function sidePoint(target: ExcalidrawElement, heading: Heading, gap: number): Point {
  const [minX, minY, maxX, maxY] = getElementBounds(target);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  if (heading[0] > 0) return [maxX + gap, cy];
  if (heading[0] < 0) return [minX - gap, cy];
  if (heading[1] > 0) return [cx, maxY + gap];
  return [cx, minY - gap];
}

const centerOf = (el: ExcalidrawElement): Point => {
  const [minX, minY, maxX, maxY] = getElementBounds(el);
  return [(minX + maxX) / 2, (minY + maxY) / 2];
};

export function elbowObstacles(elements: readonly ExcalidrawElement[], arrowId: string): Bounds[] {
  return elements
    .filter((el) => el.id !== arrowId && isBindable(el))
    .map((el) => getElementBounds(el));
}

function lookupTarget(
  byId: ReadonlyMap<string, ExcalidrawElement>,
  id: string | undefined,
): ExcalidrawElement | null {
  const el = id ? byId.get(id) : undefined;
  return el && !el.isDeleted ? el : null;
}

export function updateElbowArrow(
  arrow: LinearElement,
  elements: readonly ExcalidrawElement[],
): LinearElement {
  const byId = new Map(elements.map((el) => [el.id, el]));
  const abs = getLinearAbsolutePoints(arrow);
  if (abs.length < 2) return arrow;
  const startTarget = lookupTarget(byId, arrow.startBinding?.elementId);
  const endTarget = lookupTarget(byId, arrow.endBinding?.elementId);
  const fixed = [...(arrow.fixedSegments ?? [])]
    .sort((a, b) => a.index - b.index)
    .map((seg) => ({
      start: [arrow.x + seg.start[0], arrow.y + seg.start[1]] as Point,
      end: [arrow.x + seg.end[0], arrow.y + seg.end[1]] as Point,
    }))
    .filter((seg) => !same(seg.start, seg.end));

  const firstAnchor = fixed[0]?.start ?? (endTarget ? centerOf(endTarget) : abs.at(-1)!);
  const lastAnchor = fixed.at(-1)?.end ?? (startTarget ? centerOf(startTarget) : abs[0]);
  let start = abs[0];
  let startHeading: Heading | undefined;
  if (startTarget) {
    startHeading = headingForPoint(startTarget, firstAnchor);
    start = sidePoint(startTarget, startHeading, arrow.startBinding?.gap ?? 4);
  }
  let end = abs.at(-1)!;
  let endHeading: Heading | undefined;
  if (endTarget) {
    endHeading = headingForPoint(endTarget, lastAnchor);
    end = sidePoint(endTarget, endHeading, arrow.endBinding?.gap ?? 4);
  }

  const obstacles = elbowObstacles(elements, arrow.id);
  const route: Point[] = [];
  let from = start;
  let fromHeading = startHeading;
  let fromTarget = startTarget;
  for (const seg of fixed) {
    const d = towards(seg.start, seg.end);
    route.push(
      ...routeElbowArrow(from, seg.start, {
        obstacles,
        startTarget: fromTarget,
        startHeading: fromHeading,
        endHeading: [-d[0], -d[1]],
      }),
    );
    from = seg.end;
    fromHeading = d;
    fromTarget = null;
  }
  route.push(
    ...routeElbowArrow(from, end, {
      obstacles,
      startTarget: fromTarget,
      startHeading: fromHeading,
      endTarget,
      endHeading,
    }),
  );

  const keep = new Set(fixed.flatMap((seg) => [seg.start, seg.end]).map((p) => `${p[0]},${p[1]}`));
  const points = simplify(route, keep);
  const [ox, oy] = points[0];
  const rel = points.map(([x, y]) => [x - ox, y - oy] as [number, number]);
  const unchanged =
    ox === arrow.x &&
    oy === arrow.y &&
    rel.length === arrow.points.length &&
    rel.every((p, i) => same(p, arrow.points[i]));
  if (unchanged && angleOf(arrow) === 0) return arrow;

  const fixedSegments: FixedSegment[] = [];
  for (const seg of fixed) {
    const k = points.findIndex(
      (p, i) => i > 0 && same(points[i - 1], seg.start) && same(p, seg.end),
    );
    if (k > 0)
      fixedSegments.push({
        index: k,
        start: [seg.start[0] - ox, seg.start[1] - oy],
        end: [seg.end[0] - ox, seg.end[1] - oy],
      });
  }
  const [minX, minY, maxX, maxY] = boundsOfPoints(rel);
  return bumpVersion(arrow, {
    x: ox,
    y: oy,
    angle: 0,
    points: rel,
    width: maxX - minX,
    height: maxY - minY,
    fixedSegments: arrow.fixedSegments ? fixedSegments : arrow.fixedSegments,
  });
}
