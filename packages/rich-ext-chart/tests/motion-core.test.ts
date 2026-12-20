import { describe, expect, it } from 'vitest';

import { motionDomain, niceTicks } from '../src/motion/domain';
import { EASE, OUT } from '../src/motion/easing';
import { interpolatePath, resample } from '../src/motion/path';
import { sameTarget, Scene, type Target } from '../src/motion/scene';

const item = (p: Record<string, number>, extra = {}) => ({ p, ...extra });
const target = (
  groups: Record<string, [string, ReturnType<typeof item>][]>,
  extra: Partial<Target> = {},
): Target => ({
  groups: Object.fromEntries(Object.entries(groups).map(([g, list]) => [g, new Map(list)])),
  ...extra,
});

describe('easing', () => {
  it('starts at 0, ends at 1 and stays inside', () => {
    for (const e of [EASE, OUT]) {
      expect(e(0)).toBe(0);
      expect(e(1)).toBe(1);
      expect(e(0.5)).toBeGreaterThan(0);
      expect(e(0.5)).toBeLessThan(1);
    }
    expect(OUT(0.2)).toBeGreaterThan(EASE(0.2));
  });
});

describe('motionDomain', () => {
  it('keeps the current domain while new data fits and fills at least 60% of it', () => {
    expect(motionDomain([10, 70], { current: [0, 100] })).toEqual([0, 100]);
    expect(motionDomain([10, 50], { current: [0, 100] })).not.toEqual([0, 100]);
    expect(motionDomain([10, 120], { current: [0, 100] })).not.toEqual([0, 100]);
  });
  it('rounds out to the nearest of 1, 2, 2.5 or 5 steps without adding empty headroom', () => {
    expect(motionDomain([0, 100])).toEqual([0, 100]);
    expect(motionDomain([0, 98])).toEqual([0, 100]);
    expect(motionDomain([0, 48])).toEqual([0, 50]);
    expect(motionDomain([0, 1])).toEqual([0, 1]);
    expect(motionDomain([0, 200])).toEqual([0, 200]);
    expect(motionDomain([0, 1000])).toEqual([0, 1000]);
    expect(niceTicks(0, 100)).toEqual([0, 25, 50, 75, 100]);
  });
  it('all-negative data gets no positive band above zero', () => {
    expect(motionDomain([-100, -20])).toEqual([-100, 0]);
  });
});

describe('paths', () => {
  it('interpolates same-shaped paths number by number', () => {
    const f = interpolatePath('M0,0L10,10', 'M0,20L10,30');
    expect(f(0.5)).toBe('M0,10L10,20');
    expect(f(1)).toBe('M0,20L10,30');
  });
  it('resamples paths with different point counts to the same count', () => {
    const f = interpolatePath('M0,0L100,0', 'M0,10L50,20L100,10');
    const mid = f(0.5);
    expect(mid.startsWith('M0,5')).toBe(true);
    expect(mid.endsWith('100,5')).toBe(true);
  });
  it('resample spreads points evenly along x', () => {
    expect(
      resample(
        [
          [0, 0],
          [10, 10],
        ],
        3,
      ),
    ).toEqual([
      [0, 0],
      [5, 5],
      [10, 10],
    ]);
  });
});

describe('Scene', () => {
  it('moves kept items from where they are, enters new ones from their enter props and removes leaving ones at the end', () => {
    const s = new Scene();
    s.jump(
      target({
        bars: [
          ['a', item({ h: 10 })],
          ['b', item({ h: 20 })],
        ],
      }),
    );
    const total = s.start(
      target({
        bars: [
          ['a', item({ h: 30 })],
          ['c', item({ h: 40 }, { enter: { h: 0 } })],
        ],
      }),
      1,
    );
    expect(total).toBe(480);
    s.at(240);
    const mid = s.shown.bars;
    expect(mid.get('a')!.p.h).toBeCloseTo(10 + 20 * EASE(0.5));
    expect(mid.get('c')!.p.h).toBeCloseTo(40 * EASE(0.5));
    expect(mid.get('b')!.leaving).toBe(true);
    expect(s.at(480)).toBe(true);
    expect([...s.shown.bars.keys()].sort()).toEqual(['a', 'c']);
  });

  it('a new target mid-move starts from the in-between values', () => {
    const s = new Scene();
    s.jump(target({ g: [['a', item({ x: 0 })]] }));
    s.start(target({ g: [['a', item({ x: 100 })]] }));
    s.at(240);
    const halfway = s.shown.g.get('a')!.p.x as number;
    s.start(target({ g: [['a', item({ x: 0 })]] }));
    expect(s.shown.g.get('a')!.p.x).toBeCloseTo(halfway);
  });

  it('scales every duration', () => {
    const s = new Scene();
    s.jump(target({ g: [['a', item({ x: 0 })]] }));
    expect(s.start(target({ g: [['a', item({ x: 1 })]] }), 1.5)).toBe(720);
  });

  it('sends leaving items to the exit the target lays out', () => {
    const s = new Scene();
    s.jump(target({ g: [['a', item({ x: 10, o: 1 })]] }));
    s.start(
      target(
        { g: [] },
        { exits: { g: (_k, p) => ({ ...p, x: 50, o: 0 }) }, exitTiming: { g: { dur: 100 } } },
      ),
    );
    s.at(100);
    expect(s.shown.g?.get('a')).toBeUndefined();
  });

  it('sameTarget tells equal targets apart from changed ones', () => {
    const a = target({ g: [['a', item({ x: 1 })]] });
    expect(sameTarget(a, target({ g: [['a', item({ x: 1 })]] }))).toBe(true);
    expect(sameTarget(a, target({ g: [['a', item({ x: 2 })]] }))).toBe(false);
    expect(sameTarget(a, target({ g: [['b', item({ x: 1 })]] }))).toBe(false);
  });
});
