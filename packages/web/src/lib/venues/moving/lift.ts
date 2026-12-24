const PACE = 1.5;
const EASE = 1.1;
const DOORS = 1.6;

export interface LiftCall {
  readonly from: number;
  readonly to: number;
  readonly at: number;
}

function travelled(way: number, seconds: number): number {
  const easing = Math.min(EASE, Math.sqrt(way * EASE / PACE));
  const top = (PACE * easing) / EASE;
  const cruise = (way - top * easing) / top;
  if (seconds <= 0) return 0;
  if (seconds < easing) return (top * seconds * seconds) / (2 * easing);
  if (seconds < easing + cruise) return top * (seconds - easing / 2);
  const left = Math.max(0, easing * 2 + cruise - seconds);
  return way - (top * left * left) / (2 * easing);
}

export function liftHeight({ from, to, at }: LiftCall, clock: number): number {
  const way = Math.abs(to - from);
  return way === 0 ? to : from + Math.sign(to - from) * travelled(way, clock - at - DOORS);
}

export function liftDoors(call: LiftCall, clock: number): number {
  if (call.from === call.to) return 1;
  const since = clock - call.at;
  if (since < DOORS) return Math.max(0, 1 - since / (DOORS * 0.8));
  return Math.abs(liftHeight(call, clock) - call.to) < 1e-3 ? 1 : 0;
}

export function callLift(last: LiftCall, to: number, clock: number): LiftCall {
  return { from: liftHeight(last, clock), to, at: clock };
}

export function writeCall({ from, to }: LiftCall): string {
  return `${from.toFixed(3)}>${to}`;
}

export function readCall(note: string, at: number): LiftCall {
  const [from, to] = note.split(">").map(Number);
  return { from: from!, to: to!, at };
}
