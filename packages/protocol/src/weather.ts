export const DAY_SECONDS = 240;
export const NOON_AZIMUTH = 2.3;
const RAINY_DAYS = 1 / 8;
const RAIN = { from: 0.62 * DAY_SECONDS, pours: 76, fades: 8 } as const;
const SUNNY_RAIN = { lasts: 34, strength: 0.22 } as const;
const DRIES_IN = 60;
const RAINBOW = { lasts: 60, fades: 10 } as const;

export interface Weather {
  readonly rain: number;
  readonly wet: number;
  readonly rainbow: number;
}

function chance(day: number, seed: number): number {
  let x = (day ^ Math.imul(seed, 0x9e3779b1) ^ 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
}

const between = (value: number) => Math.min(1, Math.max(0, value));

export const daylightAt = (hour: number): number => 0.5 + 0.5 * Math.cos(hour * Math.PI * 2);

export function weatherAt(seconds: number, seed: number): Weather {
  const day = Math.floor((seconds - RAIN.from) / DAY_SECONDS);
  const luck = chance(day, seed);
  if (luck >= RAINY_DAYS) return { rain: 0, wet: 0, rainbow: 0 };
  const since = seconds - RAIN.from - day * DAY_SECONDS;
  const sunny = since - RAIN.pours;
  const after = sunny - SUNNY_RAIN.lasts;
  const strength = 0.72 + (luck / RAINY_DAYS) * 0.28;
  return {
    rain: Math.max(strength * between(Math.min(since, -sunny) / RAIN.fades), SUNNY_RAIN.strength * between(Math.min(since, -after) / RAIN.fades)),
    wet: between(Math.min(since / RAIN.fades, 1 - after / DRIES_IN)),
    rainbow: between(Math.min(sunny, RAINBOW.lasts - sunny) / RAINBOW.fades),
  };
}
