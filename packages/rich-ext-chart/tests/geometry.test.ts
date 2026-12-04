import { describe, expect, it } from 'vitest';

import { rankMoves, relaxLabels, squarify, swarm, waffleCells } from '../src/geometry';

describe('waffleCells', () => {
  it('hands out exactly the total by largest remainder', () => {
    const cells = waffleCells([389, 281, 188, 118, 78, 111], 100);
    expect(cells).toEqual([33, 24, 16, 10, 7, 10]);
    expect(cells.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('gives nothing to empty or zero data', () => {
    expect(waffleCells([0, 0], 100)).toEqual([0, 0]);
    expect(waffleCells([], 100)).toEqual([]);
  });
});

describe('squarify', () => {
  it('covers the rectangle with areas proportional to values', () => {
    const rect = { x: 0, y: 0, w: 600, h: 300 };
    const tiles = squarify([50, 30, 15, 5], rect);
    expect(tiles).toHaveLength(4);
    const areas = tiles.map((t) => t.w * t.h);
    expect(areas.reduce((a, b) => a + b, 0)).toBeCloseTo(600 * 300);
    expect(areas[0] / areas[3]).toBeCloseTo(10);
    for (const t of tiles) {
      expect(t.x).toBeGreaterThanOrEqual(-1e-6);
      expect(t.y).toBeGreaterThanOrEqual(-1e-6);
      expect(t.x + t.w).toBeLessThanOrEqual(600 + 1e-6);
      expect(t.y + t.h).toBeLessThanOrEqual(300 + 1e-6);
    }
  });

  it('keeps the input order in its output indexes', () => {
    const tiles = squarify([5, 50, 30], { x: 0, y: 0, w: 100, h: 100 });
    const byIndex = [...tiles].sort((a, b) => a.index - b.index);
    expect(byIndex[1].w * byIndex[1].h).toBeGreaterThan(byIndex[0].w * byIndex[0].h);
  });

  it('skips zero values', () => {
    expect(squarify([0, 10], { x: 0, y: 0, w: 10, h: 10 }).map((t) => t.index)).toEqual([1]);
  });
});

describe('swarm', () => {
  it('places dots so that no two overlap', () => {
    const xs = Array.from({ length: 80 }, (_, i) => 100 + (i % 7));
    const placed = swarm(xs, 3);
    for (let a = 0; a < placed.length; a++)
      for (let b = a + 1; b < placed.length; b++) {
        const d = Math.hypot(placed[a].x - placed[b].x, placed[a].y - placed[b].y);
        expect(d).toBeGreaterThanOrEqual(6 - 1e-6);
      }
  });

  it('keeps a lone dot on the center line', () => {
    expect(swarm([10], 3)).toEqual([{ index: 0, x: 10, y: 0 }]);
  });
});

describe('rankMoves', () => {
  it('reports how many places each row climbed', () => {
    const before = [217, 111, 172, 17, 9, 14];
    const after = [389, 281, 188, 118, 78, 62];
    expect(rankMoves(before, after)).toEqual([0, 1, -1, 0, 1, -1]);
  });
});

describe('relaxLabels', () => {
  it('spreads labels to a minimum gap inside the bounds', () => {
    const out = relaxLabels([100, 101, 102, 300], 16, 0, 310);
    const sorted = [...out].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++)
      expect(sorted[i] - sorted[i - 1]).toBeGreaterThanOrEqual(16 - 1e-6);
    expect(Math.max(...out)).toBeLessThanOrEqual(310);
  });

  it('pulls labels back up when they would pass the bottom', () => {
    const out = relaxLabels([300, 301, 302], 16, 0, 305);
    expect(Math.max(...out)).toBeLessThanOrEqual(305);
    expect(Math.min(...out)).toBeCloseTo(273);
  });
});
