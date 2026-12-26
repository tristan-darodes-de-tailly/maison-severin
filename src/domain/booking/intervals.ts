/**
 * Arithmétique d'intervalles semi-ouverts `[start, end)`, en millisecondes.
 * Deux intervalles qui se touchent ne se chevauchent pas : un rendez-vous peut
 * commencer à la minute où le précédent se termine.
 */
export interface Interval {
  start: number;
  end: number;
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function contains(outer: Interval, inner: Interval): boolean {
  return outer.start <= inner.start && inner.end <= outer.end;
}

/** Trie, retire les intervalles vides et fusionne ceux qui se touchent. */
export function merge(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals
    .filter((interval) => interval.start < interval.end)
    .sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const last = merged.at(-1);
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

export function intersect(a: readonly Interval[], b: readonly Interval[]): Interval[] {
  const right = merge(b);
  return merge(a).flatMap((left) =>
    right
      .map((other) => ({
        start: Math.max(left.start, other.start),
        end: Math.min(left.end, other.end),
      }))
      .filter((interval) => interval.start < interval.end),
  );
}

export function subtract(from: readonly Interval[], removed: readonly Interval[]): Interval[] {
  let remaining = merge(from);
  for (const hole of merge(removed)) {
    remaining = remaining.flatMap((interval) => {
      if (!overlaps(interval, hole)) return [interval];
      return [
        { start: interval.start, end: hole.start },
        { start: hole.end, end: interval.end },
      ].filter((piece) => piece.start < piece.end);
    });
  }
  return remaining;
}
