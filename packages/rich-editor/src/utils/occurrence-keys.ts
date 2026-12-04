/**
 * Content-derived React keys for items without their own identity: each value is
 * suffixed with how many identical values precede it, so duplicates stay unique and
 * unchanged items keep their key when others are inserted or removed around them.
 */
export function occurrenceKeys(values: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return values.map((value) => {
    const occurrence = seen.get(value) ?? 0;
    seen.set(value, occurrence + 1);
    return `${occurrence}:${value}`;
  });
}
