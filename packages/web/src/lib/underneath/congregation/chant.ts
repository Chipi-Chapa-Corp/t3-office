export const BEATS_PER_PHRASE = 16;
export const STANDS_UNTIL = 4;
export const TURNS_FROM = 13;
const GRACE = 0.6;
const STILL = 0.25;
const AWAY_FROM_THE_ORGAN = Math.PI / 2;
const NOTICED_IN = 1.1;
const FORGOTTEN_IN = 5;
const BARE_HEADED = 3;

export type Office = "stand" | "walk" | "turn";

export function officeAt(beat: number): Office {
  const at = ((beat % BEATS_PER_PHRASE) + BEATS_PER_PHRASE) % BEATS_PER_PHRASE;
  return at < STANDS_UNTIL ? "stand" : at < TURNS_FROM ? "walk" : "turn";
}

export interface Bearing {
  readonly beat: number;
  readonly speed: number;
  readonly turn: number;
  readonly isRobed: boolean;
}

export function isInTime({ beat, speed, turn, isRobed }: Bearing): boolean {
  if (!isRobed) return false;
  const [now, before] = [officeAt(beat), officeAt(beat - GRACE)];
  if (now !== before) return true;
  const facesOrgan = Math.cos(turn - Math.PI) > Math.cos(AWAY_FROM_THE_ORGAN);
  if (now === "walk") return true;
  return speed < STILL && (now === "stand" || facesOrgan);
}

export function suspect(suspicion: number, bearing: Bearing, dt: number): number {
  const change = isInTime(bearing) ? -dt / FORGOTTEN_IN : (dt / NOTICED_IN) * (bearing.isRobed ? 1 : 1 / BARE_HEADED);
  return Math.min(1, Math.max(0, suspicion + change));
}
