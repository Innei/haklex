import { createContext } from 'react';

export interface MotionClock {
  cancel: (id: number) => void;
  frame: (callback: () => void) => number;
  now: () => number;
}

export interface MotionSettings {
  clock: MotionClock;
  enabled: boolean;
  scale: number;
  /** Whether `el` is drawn: a chart hidden by the wide/compact container query must not animate. */
  visible: (el: Element | null) => boolean;
}

export type ChartMotion = false | { scale?: number };

const browserClock: MotionClock = {
  now: () => performance.now(),
  frame: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
};

const drawn = (el: Element | null) => !el || el.getBoundingClientRect().width > 0;

export const DEFAULT_MOTION: MotionSettings = {
  clock: browserClock,
  enabled: true,
  scale: 1,
  visible: drawn,
};

export function motionSettings(motion: ChartMotion | undefined): MotionSettings {
  if (motion === false) return { ...DEFAULT_MOTION, enabled: false };
  return { ...DEFAULT_MOTION, scale: motion?.scale ?? 1 };
}

export const MotionContext = createContext<MotionSettings>(DEFAULT_MOTION);
