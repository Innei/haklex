export interface KeyedItem<T> {
  item: T;
  key: string;
}

/**
 * Pairs each item with a React key built from a content-derived base.
 * Items sharing a base are told apart by their occurrence count among that base.
 */
export function withOccurrenceKeys<T>(
  items: readonly T[],
  getBase: (item: T) => string,
): KeyedItem<T>[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = getBase(item);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { item, key: `${base}#${count}` };
  });
}
