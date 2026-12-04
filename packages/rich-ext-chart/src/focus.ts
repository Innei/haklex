import { createContext, use } from 'react';

export interface ChartFocus {
  key: string | null;
  set: (key: string | null) => void;
}

export const ChartFocusContext = createContext<ChartFocus>({ key: null, set: () => {} });

export const useChartFocus = () => use(ChartFocusContext);

export const groupFocus = (name: string) => `group:${name}`;
export const seriesFocus = (key: string) => `series:${key}`;

export function dimmedBy(focus: string | null, own: string): boolean {
  return focus != null && focus.split(':')[0] === own.split(':')[0] && focus !== own;
}

export const flag = (on: boolean) => (on ? '' : undefined);
