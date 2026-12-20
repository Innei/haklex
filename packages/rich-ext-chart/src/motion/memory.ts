import { useState } from 'react';

/** `value` as it was before it last changed, or null before the first change. */
export function usePrevious<T>(value: T): T | null {
  const [seen, setSeen] = useState<{ now: T; before: T | null }>({ now: value, before: null });
  if (seen.now !== value) {
    setSeen({ now: value, before: seen.now });
    return seen.now;
  }
  return seen.before;
}

type Domain = readonly [number, number];

/** The axis domain on screen, for buildYAxis to keep while new data still fits it. */
export function useHeldDomain(): [Domain | null, (domain: Domain) => void] {
  const [held, setHeld] = useState<Domain | null>(null);
  const hold = (domain: Domain) => {
    if (!held || held[0] !== domain[0] || held[1] !== domain[1]) setHeld(domain);
  };
  return [held, hold];
}
