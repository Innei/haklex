export function gapPosition(id: string, side: readonly string[], other: readonly string[]): number {
  const i = side.indexOf(id);
  const at = new Map(other.map((k, j) => [k, j]));
  let before = -1;
  let after = -1;
  for (let j = i - 1; j >= 0; j--)
    if (at.has(side[j])) {
      before = j;
      break;
    }
  for (let j = i + 1; j < side.length; j++)
    if (at.has(side[j])) {
      after = j;
      break;
    }
  if (before >= 0 && after >= 0) {
    const a = at.get(side[before])!;
    const b = at.get(side[after])!;
    return a + ((b - a) * (i - before)) / (after - before);
  }
  if (before >= 0) return at.get(side[before])! + (i - before);
  if (after >= 0) return at.get(side[after])! - (after - i);
  return i;
}

export const KEY_JOIN = '\u0001';
