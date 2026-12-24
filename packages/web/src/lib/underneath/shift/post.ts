import type { Told } from "../ledger.ts";

export const TUBES = [0, 1, 2, 3] as const;
export type Tube = (typeof TUBES)[number];
export const [TRUE_TUBE, FALSE_TUBE] = [1, 2] as const;

export interface Around {
  readonly isNight: boolean;
  readonly isSomebodyBehind: boolean;
}

export type Order = "still" | "look" | "ignore" | "coffee" | "leave";

type Address = { readonly to: Tube } | { readonly claims: (around: Around) => boolean } | { readonly order: Order };

export type Slip = { readonly lines: readonly string[] } & Address;

export const SLIPS = [
  { lines: ["TO TUBE 2"], to: 1 },
  { lines: ["TO TUBE 4"], to: 3 },
  { lines: ["TO TUBE 3"], to: 2 },
  { lines: ["TO TUBE 1"], to: 0 },
  { lines: ["NOT 2  NOT 3", "NOT 4"], to: 0 },
  { lines: ["THREE TIMES", "THE LAST"], to: 2 },
  { lines: ["THE ONE", "BESIDE IT", "NOT 2"], to: 3 },
  { lines: ["THE ONE", "LEFT OVER"], to: 1 },
  { lines: ["YOU ARE", "READING THIS"], claims: () => true },
  { lines: ["IT IS NIGHT", "UPSTAIRS"], claims: ({ isNight }) => isNight },
  { lines: ["NOBODY SITS", "BEHIND YOU"], claims: ({ isSomebodyBehind }) => !isSomebodyBehind },
  { lines: ["NOBODY SITS", "BEHIND YOU"], claims: ({ isSomebodyBehind }) => !isSomebodyBehind },
  { lines: ["YOU STAND", "STILL"], order: "still" },
  { lines: ["YOU LOOK", "BEHIND YOU"], order: "look" },
  { lines: ["YOU DO NOT", "LOOK BEHIND", "YOU"], order: "ignore" },
  { lines: ["DESK 384", "SAYS THE", "COFFEE IS", "LATE AGAIN"], order: "coffee" },
  { lines: ["YOU STAY", "FOR EVER"], order: "leave" },
] as const satisfies readonly Slip[];

export const SOMEBODY_SITS_FROM = 11;
export const FIRST_CLAIM = 8;
export const FIRST_ORDER = 12;
const DONE = "slip:";
const TOOK_COFFEE = "coffee";
export const done = (slip: number): string => `${DONE}${slip}`;
export const takeCoffee = TOOK_COFFEE;

export interface Shift {
  readonly slip: number;
  readonly since: number;
  readonly hasCoffee: boolean;
  readonly isOver: boolean;
}

export function readShift(deeds: readonly Told[]): Shift {
  let [slip, since, hasCoffee] = [0, 0, false];
  for (const { what, at } of deeds) {
    if (what === done(slip)) [slip, since] = [slip + 1, at];
    else if (what === TOOK_COFFEE) hasCoffee = true;
  }
  return { slip, since, hasCoffee, isOver: slip === SLIPS.length };
}

export function tubeFor(slip: Slip, around: Around): Tube | null {
  if ("to" in slip) return slip.to;
  if ("claims" in slip) return slip.claims(around) ? TRUE_TUBE : FALSE_TUBE;
  return null;
}

export const aroundAt = (slip: number, isNight: boolean): Around => ({ isNight, isSomebodyBehind: slip >= SOMEBODY_SITS_FROM });

export interface Conduct {
  readonly speed: number;
  readonly turn: number;
  readonly dt: number;
}

export const PATIENCE = { still: 4, look: 0.6, ignore: 7 } as const;
const STILL = 0.2;
export const TOWARDS_THE_TUBES = Math.PI;
export const isLookingBehind = (turn: number): boolean => Math.cos(turn - TOWARDS_THE_TUBES) < -0.2;

export function obey(order: Order, share: number, { speed, turn, dt }: Conduct): number {
  if (order === "still") return speed < STILL ? Math.min(1, share + dt / PATIENCE.still) : 0;
  if (order === "look") return isLookingBehind(turn) ? Math.min(1, share + dt / PATIENCE.look) : 0;
  if (order === "ignore") return isLookingBehind(turn) ? 0 : Math.min(1, share + dt / PATIENCE.ignore);
  return 0;
}
