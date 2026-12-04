import type { ReactNode } from 'react';
import { useMemo } from 'react';

import type { PollDataContextValue } from './poll-data-context';
import { PollDataContext } from './poll-data-context';
import type { PollDataAdapter, PollState } from './types';

export interface PollDataProviderProps {
  adapter: PollDataAdapter;
  children: ReactNode;
  initialStates?: Record<string, PollState>;
}

export function PollDataProvider({ adapter, initialStates, children }: PollDataProviderProps) {
  const value = useMemo<PollDataContextValue>(
    () => ({ adapter, initialStates: initialStates ?? {} }),
    [adapter, initialStates],
  );
  return <PollDataContext value={value}>{children}</PollDataContext>;
}
