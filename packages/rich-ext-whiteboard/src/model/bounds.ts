import type { ExcalidrawElement } from '../scene/types';
import type { Bounds, Point } from './geometry';
import { angleOf, boundsContain, boundsOfPoints, distanceToSegment, rotatePoint } from './geometry';

export const FRAME_NAME_HEIGHT = 20;

type WithPoints = ExcalidrawElement & { points: Array<[number, number]> };

export function isLinear(el: ExcalidrawElement): el is WithPoints {
  return el.type === 'line' || el.type === 'arrow' || el.type === 'freedraw';
}

function pointsOf(el: WithPoints): Point[] {
  return el.points && el.points.length > 0 ? el.points : [[0, 0]];
}

const linearLocalBoundsCache = new WeakMap<WithPoints, Bounds>();

function localPointBounds(el: WithPoints): Bounds {
  const cached = linearLocalBoundsCache.get(el);
  if (cached) return cached;
  const bounds = boundsOfPoints(pointsOf(el));
  linearLocalBoundsCache.set(el, bounds);
  return bounds;
}

export function getElementCenter(el: ExcalidrawElement): Point {
  if (isLinear(el)) {
    const [minX, minY, maxX, maxY] = localPointBounds(el);
    return [el.x + (minX + maxX) / 2, el.y + (minY + maxY) / 2];
  }
  return [el.x + el.width / 2, el.y + el.height / 2];
}

export function getLinearAbsolutePoints(el: WithPoints): Point[] {
  const angle = angleOf(el);
  if (!angle) {
    return pointsOf(el).map(([px, py]) => [el.x + px, el.y + py] as Point);
  }
  const center = getElementCenter(el);
  return pointsOf(el).map(([px, py]) => rotatePoint([el.x + px, el.y + py], center, angle));
}

export function getElementAbsoluteCorners(el: ExcalidrawElement): Point[] {
  if (isLinear(el)) return getLinearAbsolutePoints(el);
  const center = getElementCenter(el);
  const { x, y, width: w, height: h } = el;
  const corners: Point[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  return corners.map((p) => rotatePoint(p, center, angleOf(el)));
}

export function getElementBounds(el: ExcalidrawElement): Bounds {
  const angle = angleOf(el);
  if (!angle) {
    if (isLinear(el)) {
      const [minX, minY, maxX, maxY] = localPointBounds(el);
      return [el.x + minX, el.y + minY, el.x + maxX, el.y + maxY];
    }
    const x1 = el.x + el.width;
    const y1 = el.y + el.height;
    return [Math.min(el.x, x1), Math.min(el.y, y1), Math.max(el.x, x1), Math.max(el.y, y1)];
  }
  return boundsOfPoints(getElementAbsoluteCorners(el));
}

export function getCommonBounds(elements: readonly ExcalidrawElement[]): Bounds {
  if (elements.length === 0) return [0, 0, 0, 0];
  return boundsOfPoints(elements.flatMap((el) => getElementAbsoluteCorners(el)));
}

export function toLocalPoint(el: ExcalidrawElement, p: Point): Point {
  const angle = angleOf(el);
  if (!angle) return [p[0] - el.x, p[1] - el.y];
  const [x, y] = rotatePoint(p, getElementCenter(el), -angle);
  return [x - el.x, y - el.y];
}

const isFilled = (el: ExcalidrawElement) =>
  !!el.backgroundColor && el.backgroundColor !== 'transparent';

function hitRectangle(w: number, h: number, [lx, ly]: Point, tol: number, filled: boolean) {
  const inside = lx >= -tol && lx <= w + tol && ly >= -tol && ly <= h + tol;
  if (!inside) return false;
  if (filled) return true;
  return lx <= tol || lx >= w - tol || ly <= tol || ly >= h - tol;
}

function hitEllipse(w: number, h: number, [lx, ly]: Point, tol: number, filled: boolean) {
  if (lx < -tol || lx > w + tol || ly < -tol || ly > h + tol) return false;
  const rx = w / 2;
  const ry = h / 2;
  if (rx <= 0 || ry <= 0) return false;
  const dx = lx - rx;
  const dy = ly - ry;
  const norm = Math.sqrt((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry));
  const edgeDistance = Math.abs(norm - 1) * Math.min(rx, ry);
  if (filled && norm <= 1) return true;
  return edgeDistance <= tol;
}

function hitDiamond(w: number, h: number, p: Point, tol: number, filled: boolean) {
  if (p[0] < -tol || p[0] > w + tol || p[1] < -tol || p[1] > h + tol) return false;
  if (filled && w > 0 && h > 0) {
    const inside = Math.abs(p[0] - w / 2) / (w / 2) + Math.abs(p[1] - h / 2) / (h / 2) <= 1;
    if (inside) return true;
  }
  const top: Point = [w / 2, 0];
  const right: Point = [w, h / 2];
  const bottom: Point = [w / 2, h];
  const left: Point = [0, h / 2];
  return (
    distanceToSegment(p, top, right) <= tol ||
    distanceToSegment(p, right, bottom) <= tol ||
    distanceToSegment(p, bottom, left) <= tol ||
    distanceToSegment(p, left, top) <= tol
  );
}

function hitPolyline(points: readonly Point[], p: Point, tol: number) {
  if (points.length === 1) return distanceToSegment(p, points[0], points[0]) <= tol;
  for (let i = 0; i < points.length - 1; i++) {
    if (distanceToSegment(p, points[i], points[i + 1]) <= tol) return true;
  }
  return false;
}

export function hitTestElement(el: ExcalidrawElement, p: Point, tolerance: number): boolean {
  if (el.isDeleted) return false;
  const tol = tolerance + (Number.isFinite(el.strokeWidth) ? el.strokeWidth : 0) / 2;
  if (isLinear(el)) {
    const [minX, minY, maxX, maxY] = localPointBounds(el);
    const angle = angleOf(el);
    let lx: number;
    let ly: number;
    if (!angle) {
      lx = p[0] - el.x;
      ly = p[1] - el.y;
    } else {
      const center: Point = [el.x + (minX + maxX) / 2, el.y + (minY + maxY) / 2];
      const [rx, ry] = rotatePoint(p, center, -angle);
      lx = rx - el.x;
      ly = ry - el.y;
    }
    if (lx < minX - tol || lx > maxX + tol || ly < minY - tol || ly > maxY + tol) return false;
    return hitPolyline(pointsOf(el), [lx, ly], tol);
  }
  const local = toLocalPoint(el, p);
  const { width: w, height: h } = el;
  switch (el.type) {
    case 'rectangle':
    case 'embeddable':
    case 'iframe': {
      return hitRectangle(w, h, local, tol, isFilled(el));
    }
    case 'ellipse': {
      return hitEllipse(w, h, local, tol, isFilled(el));
    }
    case 'diamond': {
      return hitDiamond(w, h, local, tol, isFilled(el));
    }
    case 'frame':
    case 'magicframe': {
      const [lx, ly] = local;
      const onLabel = lx >= 0 && lx <= w && ly >= -FRAME_NAME_HEIGHT && ly < 0;
      return onLabel || hitRectangle(w, h, local, tol, false);
    }
    default: {
      return hitRectangle(w, h, local, tol, true);
    }
  }
}

export function elementsInBox<T extends ExcalidrawElement>(
  elements: readonly T[],
  box: Bounds,
): T[] {
  return elements.filter((el) => !el.isDeleted && boundsContain(box, getElementBounds(el)));
}
