import * as THREE from "three";
import { type BearerBody, foldFingers, graspWithArm } from "../../things/bearerBody.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Deed, Guest, LiveRoom, Moment } from "../venue.ts";
import { sinceOf } from "./clockwork.ts";
import { setDown, several, Showing } from "./stage.ts";

export const FOODS = ["flakes", "lettuce", "seeds", "comb"] as const;
export type Handful = (typeof FOODS)[number] | "pebble" | "hamster";

const NAMES: Readonly<Record<(typeof FOODS)[number], string>> = { flakes: "fish flakes", lettuce: "a lettuce", seeds: "a jar of seeds", comb: "the soft brush" };
const SHELVED: Readonly<Record<(typeof FOODS)[number], Vec>> = { flakes: [-4.58, 0.975, -0.85], lettuce: [-4.58, 0.96, -1.25], seeds: [-4.58, 0.975, -1.65], comb: [-4.58, 0.975, -2.05] };
const SIDES = [-1, 1] as const;
const MOST_CARRIERS = 8;
const DROP: Readonly<Record<Handful, number>> = { flakes: 0.06, lettuce: 0.03, seeds: 0.06, comb: 0, pebble: 0.01, hamster: 0.01 };
const HELD_FOR = 1800;
const PALM = { ahead: 0.4, up: 1.12 } as const;
const CUP = { inward: 0.15, low: -0.34, ahead: 0.34, fold: 0.3, palms: SIDES.map((side) => new THREE.Vector3(-side * 0.8, 0.6, 0).normalize()), fingers: new THREE.Vector3(0, 0.15, 1).normalize() } as const;
const IN_HAND = ["flakes", "lettuce", "seeds", "comb", "pebble"] as const;
const TINTS: Readonly<Record<(typeof IN_HAND)[number], number>> = { flakes: 0x2f7fb0, lettuce: 0xffffff, seeds: 0xffffff, comb: 0xffffff, pebble: 0x9fd8c8 };
const isHandful = (work: string): work is Handful => work === "hamster" || IN_HAND.some((kind) => kind === work);

export const ON_THE_BAR = FOODS.map((asset) => ({ asset, at: SHELVED[asset], turn: Math.PI / 2, tint: TINTS[asset] }));
export const CARRIED = Object.assign({}, ...IN_HAND.map((asset) => several(MOST_CARRIERS, `held_${asset}`, () => ({ asset, tint: TINTS[asset] }))));

const [target, right, left] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

function cupHands({ arms, scale }: BearerBody): void {
  for (const [i, side] of SIDES.entries()) {
    const arm = arms[i]!;
    graspWithArm(arm, side, { at: target.set(-side * CUP.inward, CUP.low, CUP.ahead).divideScalar(scale), palm: CUP.palms[i]!, fingers: CUP.fingers });
    foldFingers(arm, side, CUP.fold);
  }
}

const noteOf = (id: string) => `hand-${[...id].reduce((key, letter) => (Math.imul(key, 31) + letter.charCodeAt(0)) >>> 0, 7).toString(36)}`;

export class Hands {
  readonly #room: LiveRoom;
  readonly #showing: Showing;
  readonly #palms = new Map<string, Vec>();
  #you: Guest | null = null;
  #clock = 0;

  constructor(room: LiveRoom) {
    this.#room = room;
    this.#showing = new Showing(room);
  }

  get you(): Guest | null {
    return this.#you;
  }

  get yours(): Handful | null {
    return this.#you && this.heldBy(this.#you);
  }

  heldBy({ id }: Guest): Handful | null {
    const note = this.#room.notes.read(noteOf(id));
    return note && isHandful(note.work) && sinceOf(note, this.#clock) < HELD_FOR ? note.work : null;
  }

  palmOf({ id, at: [x, up, z], facing }: Guest): Vec {
    return this.#palms.get(id) ?? [x - Math.sin(facing) * PALM.ahead, up + PALM.up, z - Math.cos(facing) * PALM.ahead];
  }

  fill(handful: Handful): void {
    this.#room.notes.write(noteOf(this.#you!.id), handful);
  }

  empty(): void {
    this.#room.notes.write(noteOf(this.#you!.id), "");
  }

  offer(deed: Deed): void {
    this.#room.offer(deed);
  }

  step({ guests, clock }: Moment): void {
    this.#clock = clock;
    this.#you = guests.find(({ isYou }) => isYou) ?? null;
    const holding = guests.slice(0, MOST_CARRIERS).map((guest) => ({ guest, handful: this.heldBy(guest) }));
    for (let i = 0; i < MOST_CARRIERS; i += 1) {
      const carrier = holding[i];
      for (const kind of IN_HAND) this.#showing.set(`held_${kind}_${i}`, carrier?.handful === kind);
      if (!carrier) continue;
      const { guest, handful } = carrier;
      if (!handful) {
        this.#palms.delete(guest.id);
        continue;
      }
      this.#room.bend(guest, ({ rightHand, leftHand }, bearer) => {
        cupHands(bearer);
        const [x, up, z] = this.#room.inRoom(rightHand.getWorldPosition(right).add(leftHand.getWorldPosition(left)).multiplyScalar(0.5));
        this.#palms.set(guest.id, [x, up - DROP[handful], z]);
      });
      if (handful !== "hamster") setDown(this.#room, `held_${handful}_${i}`, this.palmOf(guest), [0, guest.facing + Math.PI, 0]);
    }
    if (this.#you && !this.#you.seat) this.#serve(this.yours);
  }

  #serve(yours: Handful | null): void {
    if (yours === "hamster" || yours === "pebble") return;
    for (const kind of FOODS) {
      if (yours === kind) this.offer({ at: SHELVED[kind], verb: `Put back ${NAMES[kind]}`, press: () => this.empty() });
      else this.offer({ at: SHELVED[kind], verb: `Take ${NAMES[kind]}`, press: () => this.fill(kind) });
    }
  }
}
