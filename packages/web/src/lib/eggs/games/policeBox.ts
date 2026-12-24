import type { Placement } from "../../world/plan.ts";
import { above, type Choice, type Egg, type EggFrame, type Hud, isNear, type Lot, type Offer, type Stage, type You } from "../egg.ts";
import { CRACKLE, TARDIS_VWORP, TILL, WIN, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.tardis;
const LEVERS = ["Helmic regulator", "Zigzag plotter", "Gravitic anomaliser", "The one that goes ding"] as const;
const PORTS = [
  { asset: "telescope", name: "The top of the church tower" },
  { asset: "bandstand", name: "A concert, some time ago" },
  { asset: "fountain", name: "The market, five minutes from now" },
  { asset: "dark_souls_bonfire", name: "The end of an age of fire" },
] as const;
const FAULTS = 9;
const SLOWEST = 2;
const QUICKER = 0.13;
const MOST_MISSES = 3;
const SOULS = 260;
const BLUES = [0x4cb8ff, 0xd8f5ff, 0x1a5cb8] as const;

interface Flight {
  readonly port: number;
  fixed: number;
  missed: number;
  fault: number;
  faultAt: number;
  wheezedAt: number;
}

export class PoliceBox implements Egg {
  readonly #stage: Stage;
  readonly #box: Placement;
  readonly #lot: Lot;
  #offers: readonly Offer[] = [];
  #isChoosing = false;
  #flight: Flight | null = null;
  #clock = 0;
  #you: You | null = null;

  constructor(stage: Stage, box: Placement, lot: Lot) {
    [this.#stage, this.#box, this.#lot] = [stage, box, lot];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    if (this.#flight) return LEVERS.map((_, i) => ({ digit: i + 1, press: () => this.#pull(i) }));
    return this.#isChoosing ? PORTS.map((_, i) => ({ digit: i + 1, press: () => this.#depart(i) })) : [];
  }

  get hud(): Hud | null {
    if (this.#flight) {
      const { fault, faultAt, fixed, missed } = this.#flight;
      return {
        title: LEVERS[fault]!,
        lines: LEVERS.map((name, i) => ({ key: String(i + 1), text: name })),
        bars: [
          { label: "Before it blows", share: 1 - (this.#clock - faultAt) / this.#patience, color: "#ffb35c" },
          { label: "Through the vortex", share: fixed / FAULTS, color: "#4cb8ff" },
          { label: "Shields", share: 1 - missed / MOST_MISSES, color: "#d8f5ff" },
        ],
      };
    }
    return this.#isChoosing ? { title: "All of time and space. Where do you want to start?", lines: PORTS.map(({ name }, i) => ({ key: String(i + 1), text: name })) } : null;
  }

  get fx(): { readonly chaos: number } {
    return { chaos: this.#flight ? 0.35 : 0 };
  }

  step({ clock, you }: EggFrame): void {
    [this.#clock, this.#you] = [clock, you];
    const isHere = isNear(you, this.#box, REACH);
    if (!isHere) [this.#isChoosing, this.#flight] = [false, null];
    this.#offers = isHere && !this.#isChoosing && !this.#flight ? [{ at: above(this.#box, UP), reach: REACH, verb: "Take the controls", press: () => (this.#isChoosing = true) }] : [];
    const flight = this.#flight;
    if (!flight) return;
    if (clock - flight.wheezedAt > 2.1) {
      flight.wheezedAt = clock;
      this.#stage.play(TARDIS_VWORP, this.#box);
      this.#stage.burst(above(this.#box, 2.4), 6, BLUES);
    }
    if (clock - flight.faultAt > this.#patience) this.#miss(flight);
  }

  get #patience(): number {
    return SLOWEST - this.#flight!.fixed * QUICKER;
  }

  #depart(port: number): void {
    this.#isChoosing = false;
    this.#flight = { port, fixed: 0, missed: 0, fault: 0, faultAt: this.#clock, wheezedAt: -Infinity };
    this.#breakNext(this.#flight);
  }

  #breakNext(flight: Flight): void {
    flight.fault = (flight.fault + 1 + Math.floor(Math.random() * (LEVERS.length - 1))) % LEVERS.length;
    flight.faultAt = this.#clock;
    this.#stage.play(CRACKLE, this.#box);
  }

  #pull(lever: number): void {
    const flight = this.#flight!;
    if (lever !== flight.fault) return this.#miss(flight);
    flight.fixed += 1;
    this.#stage.play(TILL, this.#box);
    if (flight.fixed < FAULTS) return this.#breakNext(flight);
    this.#land(flight.port);
    this.#stage.play(WIN, this.#box);
    this.#stage.purse.earn(SOULS, this.#box);
    this.#stage.say("IT'S BIGGER ON THE INSIDE", `${PORTS[flight.port]!.name}. Allons-y!`);
  }

  #miss(flight: Flight): void {
    flight.missed += 1;
    this.#stage.play(WRONG, this.#box);
    if (flight.missed < MOST_MISSES) return this.#breakNext(flight);
    this.#land((flight.port + 1 + Math.floor(Math.random() * (PORTS.length - 1))) % PORTS.length);
    this.#stage.fling({ x: 2, y: 3, z: 2 });
    this.#stage.say("NOT WHERE YOU WANTED TO GO", "But perhaps where you needed to be");
  }

  #land(port: number): void {
    this.#flight = null;
    const at = this.#lot.find(PORTS[port]!.asset) ?? this.#box;
    const turns = Array.from({ length: 10 }, (_, i) => at.rotY + (i * Math.PI) / 5);
    const spot = turns.map((turn) => ({ x: at.x + Math.sin(turn) * 2.6, z: at.z + Math.cos(turn) * 2.6 })).find(({ x, z }) => this.#lot.isFree(x, z)) ?? this.#you!;
    const landed = { ...spot, y: this.#lot.groundAt(spot.x, spot.z) };
    this.#stage.put(spot);
    this.#stage.play(TARDIS_VWORP, landed);
    this.#stage.burst(above(landed, 1.2), 26, BLUES);
  }
}
