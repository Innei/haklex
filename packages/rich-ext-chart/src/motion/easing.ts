export type Ease = (t: number) => number;

function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const at = (u: number, a: number, b: number) => {
    const v = 1 - u;
    return 3 * v * v * u * a + 3 * v * u * u * b + u * u * u;
  };
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let u = t;
    for (let i = 0; i < 28; i++) {
      u = (lo + hi) / 2;
      if (at(u, x1, x2) < t) lo = u;
      else hi = u;
    }
    return at(u, y1, y2);
  };
}

export const EASE = bezier(0.65, 0, 0.25, 1);
export const OUT = bezier(0.2, 0, 0, 1);

export const TIMING = {
  morph: 480,
  enter: 560,
  stagger: 24,
  staggerMax: 240,
  sort: 420,
  fade: 200,
  tickOut: 240,
  tickInDelay: 120,
  tickIn: 290,
  crossfade: 200,
  rescale: 600,
} as const;
