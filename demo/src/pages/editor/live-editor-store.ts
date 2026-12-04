import type { SerializedEditorState } from 'lexical';
import { useState } from 'react';

export interface LiveEditorState {
  get: () => SerializedEditorState;
  set: (state: SerializedEditorState) => void;
  subscribe: (listener: () => void) => () => void;
}

function createLiveEditorState(initial: SerializedEditorState): LiveEditorState {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (state) => {
      if (state === current) return;
      current = state;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useLiveEditorState(initial: SerializedEditorState): LiveEditorState {
  const [store] = useState(() => createLiveEditorState(initial));
  return store;
}
