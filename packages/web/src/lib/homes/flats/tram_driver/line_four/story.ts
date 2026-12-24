import type { Deed as Told } from "@t3-office/protocol";
import type { Stop } from "./track.ts";

export const PASSENGERS = {
  pawn: { waits: "home", lost: "crown", lies: "sorry", wants: "depot", isStuck: false },
  thimble: { waits: "depot", lost: "needle", lies: "home", wants: "sorry", isStuck: false },
  mouse: { waits: "sorry", lost: "key", lies: "depot", wants: "home", isStuck: true },
} as const satisfies Readonly<Record<string, { readonly waits: Stop; readonly lost: string; readonly lies: Stop; readonly wants: Stop; readonly isStuck: boolean }>>;

export type Passenger = keyof typeof PASSENGERS;
export type Belonging = (typeof PASSENGERS)[Passenger]["lost"];
export const PASSENGER_NAMES = Object.keys(PASSENGERS) as Passenger[];

export type Fact = `found ${Belonging}` | `gave ${Belonging}` | `boarded ${Passenger}` | `home ${Passenger}` | "answered" | "together";
export type Whereabouts = "waiting" | "aboard" | "home";

const RINGS = 3;
const RINGS_WITHIN = 9;
export const RING = "ring";

export class Story {
  readonly #facts: ReadonlySet<string>;
  readonly answeredAt: number | null;
  readonly togetherAt: number | null;

  constructor(told: readonly Pick<Told, "what" | "at">[]) {
    this.#facts = new Set(told.map(({ what }) => what));
    const momentOf = (fact: Fact) => told.find(({ what }) => what === fact)?.at ?? null;
    const [answer, together] = [momentOf("answered"), momentOf("together")];
    this.answeredAt = answer && answer / 1000;
    this.togetherAt = together && together / 1000;
  }

  is(fact: Fact): boolean {
    return this.#facts.has(fact);
  }

  whereIs(passenger: Passenger): Whereabouts {
    return this.is(`home ${passenger}`) ? "home" : this.is(`boarded ${passenger}`) ? "aboard" : "waiting";
  }

  get arrived(): number {
    return PASSENGER_NAMES.filter((passenger) => this.is(`home ${passenger}`)).length;
  }

  get isSignalClear(): boolean {
    return this.arrived === PASSENGER_NAMES.length;
  }

  follow(stop: Stop): Fact[] {
    return PASSENGER_NAMES.flatMap((passenger): Fact[] => {
      const { waits, wants, lost, isStuck } = PASSENGERS[passenger];
      const isGiven = this.is(`gave ${lost}`);
      const where = this.whereIs(passenger);
      if (where === "waiting" && waits === stop && (!isStuck || isGiven)) return [`boarded ${passenger}`];
      return where === "aboard" && wants === stop && isGiven ? [`home ${passenger}`] : [];
    });
  }
}

export function isCalling(rings: readonly number[], clock: number): boolean {
  return rings.filter((at) => clock - at < RINGS_WITHIN).length >= RINGS;
}
