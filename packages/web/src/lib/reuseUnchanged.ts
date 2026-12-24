type Fields = Record<string, unknown>;

function reuse(previous: unknown, next: unknown): unknown {
  if (previous === next || typeof previous !== "object" || typeof next !== "object" || !previous || !next) return next;
  if (Array.isArray(previous) !== Array.isArray(next)) return next;
  const before = previous as Fields;
  const after = next as Fields;
  const keys = Object.keys(after);
  let same = keys.length === Object.keys(before).length;
  for (const key of keys) {
    after[key] = reuse(before[key], after[key]);
    same &&= after[key] === before[key] && key in before;
  }
  return same ? previous : next;
}

export function reuseUnchanged<T>(previous: T | undefined, next: T): T {
  return reuse(previous, next) as T;
}
