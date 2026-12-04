import { createContext, use } from 'react';

import type { PollDataAdapter, PollState } from './types';

export interface PollDataContextValue {
  adapter: PollDataAdapter | null;
  initialStates: Record<string, PollState>;
}

export const PollDataContext = createContext<PollDataContextValue>({
  adapter: null,
  initialStates: {},
});

export function usePollDataAdapter(): PollDataAdapter | null {
  return use(PollDataContext).adapter;
}

export function useInitialPollState(pollId: string): PollState | undefined {
  return use(PollDataContext).initialStates[pollId];
}
