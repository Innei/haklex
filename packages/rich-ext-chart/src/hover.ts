import { useState } from 'react';

import { rowIds } from './layout';
import type { ChartSpec } from './types';

export function useRowHover(spec: ChartSpec): [number | null, (index: number | null) => void] {
  const [id, setId] = useState<string | null>(null);
  const ids = rowIds(spec);
  const index = id == null ? -1 : ids.indexOf(id);
  return [index < 0 ? null : index, (i) => setId(i == null ? null : (ids[i] ?? null))];
}

export function useRowHoverWith<T>(
  spec: ChartSpec,
): [(T & { i: number }) | null, (value: (T & { i: number }) | null) => void] {
  const [held, setHeld] = useState<(T & { id: string }) | null>(null);
  const ids = rowIds(spec);
  const index = held ? ids.indexOf(held.id) : -1;
  const value = held && index >= 0 ? ({ ...held, i: index } as T & { i: number }) : null;
  return [
    value,
    (next) => {
      if (!next) return setHeld(null);
      const { i, ...rest } = next;
      const id = ids[i];
      setHeld(id == null ? null : ({ ...rest, id } as unknown as T & { id: string }));
    },
  ];
}
