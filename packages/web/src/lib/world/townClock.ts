import { kitUniforms } from "./kitBatch.ts";

const MINUTE = 60_000;

function openZone(): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Kyiv", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

export function readTownTime(zone: Intl.DateTimeFormat, now: number): number {
  const [hour, minute] = zone.format(now).split(":").map(Number) as [number, number];
  return hour * 60 + minute;
}

export function hourAt(sinceNoon: number): number {
  return (12 + sinceNoon * 24) % 24;
}

export class TownClock {
  readonly #zone = openZone();
  #minute: number | null = null;

  tick(now: number): boolean {
    const minute = Math.floor(now / MINUTE);
    if (minute === this.#minute) return false;
    const wasRunning = this.#minute !== null;
    this.#minute = minute;
    kitUniforms.uClock.value = readTownTime(this.#zone, now);
    return wasRunning && kitUniforms.uClock.value % 60 === 0;
  }
}
