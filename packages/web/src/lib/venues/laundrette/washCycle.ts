export const CYCLE = { fill: 3, wash: 16, rinse: 20, spin: 30, end: 33 } as const;
const SLOW = 2 * Math.PI * 0.55;
const FAST = 2 * Math.PI * 2.6;
const REVERSES = 4;
const SWING = SLOW * (REVERSES / Math.PI);

export type Phase = "filling" | "washing" | "rinsing" | "spinning" | "slowing" | "done";

export function phaseAt(seconds: number): Phase {
  if (seconds < CYCLE.fill) return "filling";
  if (seconds < CYCLE.wash) return "washing";
  if (seconds < CYCLE.rinse) return "rinsing";
  if (seconds < CYCLE.spin) return "spinning";
  return seconds < CYCLE.end ? "slowing" : "done";
}

function swayed(seconds: number): number {
  return SWING * (1 - Math.cos((seconds * Math.PI) / REVERSES));
}

export function drumAngle(seconds: number): number {
  const rolled = swayed(Math.min(seconds, CYCLE.rinse));
  if (seconds <= CYCLE.rinse) return rolled;
  const spinning = CYCLE.spin - CYCLE.rinse;
  const t = Math.min(seconds, CYCLE.spin) - CYCLE.rinse;
  const sped = rolled + (FAST * t * t) / (2 * spinning);
  if (seconds <= CYCLE.spin) return sped;
  const slowing = CYCLE.end - CYCLE.spin;
  const s = Math.min(seconds, CYCLE.end) - CYCLE.spin;
  return sped + FAST * (s - (s * s) / (2 * slowing));
}

export function pressAt(seconds: number): number {
  const rise = Math.min(1, Math.max(0, (seconds - CYCLE.rinse) / 2.5));
  const fall = Math.min(1, Math.max(0, (CYCLE.end - seconds) / 1.5));
  return Math.min(rise, fall);
}

export function foamAt(seconds: number, soap: number): number {
  const rise = Math.min(1, Math.max(0, (seconds - CYCLE.fill) / 9));
  const fall = Math.min(1, Math.max(0, (CYCLE.rinse + 2 - seconds) / 5));
  return Math.min(rise, fall) * soap;
}

export function rattleAt(seconds: number): number {
  return phaseAt(seconds) === "spinning" ? ((seconds - CYCLE.rinse) / (CYCLE.spin - CYCLE.rinse)) ** 2 : 0;
}
