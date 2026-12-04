import { useState } from 'react';

interface KeyList {
  ids: number[];
  next: number;
}

function fit(list: KeyList, count: number): KeyList {
  if (list.ids.length >= count) return { ...list, ids: list.ids.slice(0, count) };
  const added = Array.from({ length: count - list.ids.length }, (_, i) => list.next + i);
  return { ids: [...list.ids, ...added], next: list.next + added.length };
}

/**
 * React keys for positional items that carry no identity of their own (spec rows, series).
 * Call `remove`/`append` alongside the matching edit so keys follow their items; any other
 * length change is absorbed at the end of the list.
 */
export function useStableKeys(count: number) {
  const [list, setList] = useState<KeyList>(() => fit({ ids: [], next: 0 }, count));
  let current = list;
  if (list.ids.length !== count) {
    current = fit(list, count);
    setList(current);
  }
  return {
    keys: current.ids,
    remove: (index: number) =>
      setList((prev) => ({ ...prev, ids: prev.ids.filter((_, i) => i !== index) })),
    append: () => setList((prev) => ({ ids: [...prev.ids, prev.next], next: prev.next + 1 })),
  };
}
