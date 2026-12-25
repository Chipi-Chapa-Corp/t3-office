import type { Bench } from "@t3-office/protocol";

export const OPENS_FOR = 0.7;

export function ease(share: number): number {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
}

export function openness(note: Pick<Bench, "work" | "at"> | null, clock: number): number {
  if (!note) return 0;
  const opened = ease((clock - note.at / 1000) / OPENS_FOR);
  return note.work === "open" ? opened : 1 - opened;
}
