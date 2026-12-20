import { type RefObject, useMemo } from 'react';

import type { YAxis } from '../layout';
import { TIMING } from './easing';
import type { Target } from './scene';
import { useScene } from './useScene';

export function useTicks(axis: YAxis, ref: RefObject<Element | null>) {
  const target = useMemo<Target>(
    () => ({
      groups: {
        ticks: new Map(
          axis.ticks.map((t, i) => [
            String(t),
            {
              p: { o: 1, label: axis.labels[i] },
              enter: { o: 0, label: axis.labels[i] },
              dur: 0,
              fade: { delay: TIMING.tickInDelay, dur: TIMING.tickIn },
            },
          ]),
        ),
      },
      exitTiming: { ticks: { dur: 0, fade: { dur: TIMING.tickOut } } },
    }),
    [axis],
  );
  const frame = useScene(target, ref);
  return [...(frame.ticks ?? [])].map(([key, { p }]) => ({
    key,
    value: Number(key),
    label: p.label as string,
    o: p.o as number,
  }));
}
