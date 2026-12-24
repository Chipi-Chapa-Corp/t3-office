import * as THREE from "three";
import type { Placement } from "../../world/plan.ts";
import { BOX, LONGEST_FLIGHT, type Port, PORTS, readParting, readSighting, type Sighting } from "../box/ports.ts";
import { above, type Egg, type EggFrame, isNear, type Lot, type Offer, type Spot, type Stage } from "../egg.ts";
import { TARDIS_VWORP } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const { reach: REACH, up: UP } = EGG_SPOTS.tardis;
const READY_WITHIN = 14;
const BLUES = [0x4cb8ff, 0xd8f5ff, 0x1a5cb8] as const;
const LAMP_UP = 2.83;
const WHEEZES_EVERY = 2.1;
const FAINTEST = 0.7;
const SOULS = { first: 120, more: 60 } as const;
const RINGS = [1.9, 2.6, 3.4, 4.4, 5.6, 7, 8.5] as const;
const TURNS = 12;
const HAUNTS_FOR = 9;
const GHOST = 0.35;
const ENTERED = "box-entered";

export function landingAt(lot: Lot, { asset }: (typeof PORTS)[Port]): Pick<Spot, "x" | "z"> | null {
  const at = lot.find(asset);
  if (!at) return null;
  const spots = RINGS.flatMap((away) => Array.from({ length: TURNS }, (_, i) => at.rotY + (i * Math.PI * 2) / TURNS).map((turn) => ({ x: at.x + Math.sin(turn) * away, z: at.z + Math.cos(turn) * away })));
  return spots.find(({ x, z }) => lot.isFree(x, z)) ?? null;
}

export class PoliceBox implements Egg {
  readonly #stage: Stage;
  readonly #box: Placement;
  readonly #lot: Lot;
  #offers: readonly Offer[] = [];
  #isEntering = false;
  #wheezedAt = -Infinity;
  #gone = 0;
  #haunting: { readonly at: Spot; readonly since: number } | null = null;

  constructor(stage: Stage, box: Placement, lot: Lot) {
    [this.#stage, this.#box, this.#lot] = [stage, box, lot];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  step({ clock, you }: EggFrame): void {
    const { beyond, memory } = this.#stage;
    const sighting = this.#sighting;
    const isUp = sighting !== null && sighting.isUp && clock - sighting.since < LONGEST_FLIGHT;
    this.#flicker(isUp, clock);
    this.#haunt(sighting, clock);
    this.#offers = [];
    if (!you) return;
    const word = beyond.takeFarewell(BOX.place);
    if (word !== null) return this.#arrive(word, clock);
    if (isNear(you, this.#box, READY_WITHIN)) beyond.prepare(BOX.place);
    const isHere = isNear(you, this.#box, REACH);
    this.#isEntering &&= isHere;
    if (this.#isEntering) return beyond.enter(BOX.place, BOX.copy);
    if (!isHere) return;
    const enter = () => {
      memory.write(ENTERED, String(clock));
      this.#isEntering = true;
    };
    this.#offers = [{ at: above(this.#box, UP), reach: REACH, verb: isUp ? "Jump aboard, it is leaving" : "Step inside", press: enter }];
  }

  get #sighting(): Sighting | null {
    const note = this.#stage.beyond.readNote(BOX, BOX.flightNote)?.work ?? "";
    return note === "" ? null : readSighting(note);
  }

  #flicker(isUp: boolean, clock: number): void {
    const wave = 0.5 - 0.5 * Math.cos((clock / WHEEZES_EVERY) * Math.PI * 2);
    const gone = isUp ? wave * FAINTEST : 0;
    if (gone !== this.#gone) this.#stage.fade(this.#box, gone);
    this.#gone = gone;
    this.#stage.troupe.show("box_lamp", isUp && wave < 0.5 ? new THREE.Matrix4().setPosition(this.#box.x, this.#box.y + LAMP_UP, this.#box.z) : null);
    if (!isUp || clock - this.#wheezedAt < WHEEZES_EVERY) return;
    this.#wheezedAt = clock;
    this.#stage.play(TARDIS_VWORP, this.#box);
  }

  #haunt(sighting: Sighting | null, clock: number): void {
    if (sighting && !sighting.isUp && clock - sighting.since < HAUNTS_FOR && this.#haunting?.since !== sighting.since) {
      const spot = landingAt(this.#lot, PORTS[sighting.port]!);
      if (spot) this.#appear(spot, sighting.since);
    }
    const age = this.#haunting ? (clock - this.#haunting.since) / HAUNTS_FOR : 1;
    if (!this.#haunting || age >= 1) return this.#stage.troupe.show("box_ghost", null);
    const { x, y, z } = this.#haunting.at;
    this.#stage.troupe.show("box_ghost", new THREE.Matrix4().makeRotationY(this.#box.rotY).setPosition(x, y, z), 1 - Math.sin(age * Math.PI) * (1 - GHOST));
  }

  #appear({ x, z }: Pick<Spot, "x" | "z">, since: number): void {
    const at = { x, y: this.#lot.groundAt(x, z), z };
    this.#haunting = { at, since };
    this.#stage.play(TARDIS_VWORP, at);
  }

  #arrive(word: string, clock: number): void {
    const stage = this.#stage;
    const { port, isCrash, wins } = readParting(word);
    const { name } = PORTS[port]!;
    const spot = landingAt(this.#lot, PORTS[port]!);
    if (!spot) return;
    stage.put(spot);
    this.#appear(spot, clock);
    const at = this.#haunting!.at;
    stage.burst(above(at, 1.2), 26, BLUES);
    if (isCrash) {
      stage.fling({ x: 2, y: 3, z: 2 });
      return stage.say("NOT WHERE YOU WANTED TO GO", "But perhaps where you needed to be");
    }
    const entered = Number(stage.memory.read(ENTERED));
    const souls = wins.reduce((sum, landed, i) => (landed > entered ? sum + SOULS.first + SOULS.more * i : sum), 0);
    if (souls === 0) return stage.say("SOMEBODY MOVED THE BOX", name);
    stage.purse.earn(souls, at);
    stage.say("IT IS BIGGER ON THE INSIDE", `${name}. Allons-y!`);
  }
}
