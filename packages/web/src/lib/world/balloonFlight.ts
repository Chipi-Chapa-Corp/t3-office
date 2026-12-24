export const TOP = 25;
const RISE = 26;
const HOVER = 45;
const FALL = 28;
const PUFF = { every: 4.5, lasts: 1.6 } as const;
const PULL = 1.8;
const DRIFT = { side: 1.6, ahead: 1.1, tilt: 0.035 } as const;

export interface Flight {
  readonly launched: number;
  readonly lowered: number;
  readonly pulled: number;
}

export interface Pose {
  readonly side: number;
  readonly ahead: number;
  readonly lift: number;
  readonly roll: number;
  readonly pitch: number;
}

export const MOORED: Flight = { launched: 0, lowered: 0, pulled: 0 };
const ON_THE_GROUND: Pose = { side: 0, ahead: 0, lift: 0, roll: 0, pitch: 0 };

const ease = (share: number) => {
  const t = Math.min(1, Math.max(0, share));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const burst = (since: number, lasts: number) => (since < 0 || since > lasts ? 0 : Math.min(1, since / 0.12, (lasts - since) / 0.35));

function sinksFrom({ launched, lowered }: Flight): number {
  return lowered > 0 ? lowered : launched + RISE + HOVER;
}

export function landsAt(flight: Flight): number {
  return flight.launched > 0 ? sinksFrom(flight) + FALL : 0;
}

export function isFlying(flight: Flight, now: number): boolean {
  return now < landsAt(flight);
}

export function agreeOn(flights: readonly Flight[], now: number): Flight {
  const latest = flights.toSorted((a, b) => a.launched - b.launched).reduce(
    (known, { launched, lowered, pulled }) =>
      launched < landsAt(known)
        ? { launched: known.launched, lowered: Math.min(known.lowered || lowered, lowered || known.lowered), pulled: Math.max(known.pulled, pulled) }
        : { launched, lowered, pulled },
    MOORED,
  );
  return isFlying(latest, now) ? latest : MOORED;
}

export function poseIn(flight: Flight, now: number): Pose {
  if (!isFlying(flight, now)) return ON_THE_GROUND;
  const height = ease((now - flight.launched) / RISE) - ease((now - sinksFrom(flight)) / FALL);
  const t = now % 3600;
  return {
    side: height * DRIFT.side * Math.sin(t * 0.31),
    ahead: height * DRIFT.ahead * Math.sin(t * 0.23 + 1),
    lift: height * TOP,
    roll: height * DRIFT.tilt * Math.sin(t * 0.62),
    pitch: height * DRIFT.tilt * Math.sin(t * 0.49 + 2),
  };
}

export function flameIn(flight: Flight, now: number): number {
  const age = now - flight.launched;
  const puff = isFlying(flight, now) && age < RISE ? burst(age % PUFF.every, PUFF.lasts) : 0;
  return Math.max(puff, burst(now - flight.pulled, PULL));
}

export function isWaitingForCord(flight: Flight, now: number): boolean {
  return !isFlying(flight, now) || (now > flight.launched + RISE && now < sinksFrom(flight));
}

export function pullCord(flight: Flight, now: number): Flight {
  if (!isFlying(flight, now)) return { launched: now, lowered: 0, pulled: now };
  return { ...flight, lowered: isWaitingForCord(flight, now) ? now : flight.lowered, pulled: now };
}
