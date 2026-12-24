export function copyOf(person: string): string {
  let [low, high] = [0x811c9dc5, 0x1b873593];
  for (const letter of person) {
    low = Math.imul(low ^ letter.codePointAt(0)!, 0x01000193) >>> 0;
    high = Math.imul(high ^ low, 0x5bd1e995) >>> 0;
  }
  return low.toString(36) + high.toString(36);
}
