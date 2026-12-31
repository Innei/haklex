import { describe, expect, it } from 'vitest';

import { roundedRectangle } from './rough';
import type { BaseElement } from './types';

// The hero card of a phone sketch that came out with broken corners
// (accounting-ios whiteboard spending-structure, frame f-h2-now).
const card = {
  id: 'card',
  type: 'rectangle',
  x: 0,
  y: 0,
  width: 185,
  height: 180,
  strokeColor: '#1e1e1e',
  backgroundColor: '#ffffff',
  fillStyle: 'solid',
  strokeWidth: 1,
  strokeStyle: 'solid',
  roughness: 1,
  opacity: 100,
  seed: 1051314968,
  roundness: { type: 3 },
} as unknown as BaseElement;

function breaksInOutline(el: BaseElement): number[] {
  const outline = roundedRectangle(el, 32).sets.find((set) => set.type === 'path')!;
  const gaps: number[] = [];
  let end: [number, number] | null = null;
  for (const { op, data } of outline.ops) {
    if (op === 'move') {
      if (end) gaps.push(Math.hypot(data[0] - end[0], data[1] - end[1]));
    } else if (op === 'lineTo') {
      end = [data[0], data[1]];
    } else {
      end = [data[4], data[5]];
    }
  }
  return gaps;
}

describe('rounded rectangle outline', () => {
  it('runs as one line: every segment starts where the one before it ended', () => {
    const gaps = breaksInOutline(card);
    expect(gaps.length).toBeGreaterThan(0);
    expect(Math.max(...gaps)).toBeLessThan(0.01);
  });
});
