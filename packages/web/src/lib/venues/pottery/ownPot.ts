import type { LyingWare, Ware } from "../../things/wares.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { LiveRoom } from "../venue.ts";
import { type Clay, heightOf } from "./clay.ts";
import { GLAZES } from "./glazes.ts";
import { clayIn, dipsOf, isRaw, namePot, NOTE_THROWN, noteDipped, noteFired, POT, seedOf, SEEDS } from "./making.ts";
import { formOf } from "./potter.ts";
import { KILN, KILN_AT, RACK } from "./sizes.ts";
import { swishClay } from "./sounds.ts";

export interface Places {
  readonly tubs: readonly Vec[];
  readonly racks: readonly Vec[];
}

const [ASIDE, BACK, APART] = [0.66, -0.5, 0.32];
const OPENED = 0.3;
const DIPS = [{ from: 0.08, to: 1 }, { from: 0.55, to: 1 }, { from: 0.8, to: 1 }] as const;
const SHELF = 0.024;
const HEADROOM = RACK.boards[2] - RACK.boards[1] - SHELF;
const IN_KILN = [-0.3, 0, 0.3].flatMap((x) => KILN.shelves.map((up): Vec => [KILN_AT[0] + x, KILN_AT[1] + up + SHELF, KILN_AT[2] + KILN.stand]));
const KILN_HEADROOM = KILN.shelves[1] - KILN.shelves[0] - SHELF;
const MOUTH: Vec = [KILN_AT[0], 1, KILN_AT[2] + KILN.radius];
const FIREBOX: Vec = [KILN_AT[0] + KILN.radius + 0.1, 0.6, KILN_AT[2]];
const TAKEN = 0.12;
const SAMPLES = 16;

const samples = Array.from({ length: SAMPLES }, (_, i): Ware => ({ id: namePot(formOf(i * 5 + 1), i * 37), made: [] }));
const isAt = (spot: Vec) => ({ at }: LyingWare) => Math.hypot(at[0] - spot[0], at[1] - spot[1], at[2] - spot[2]) < TAKEN;
const isInKiln = ({ at }: LyingWare) => Math.hypot(at[0] - KILN_AT[0], at[2] - KILN_AT[2]) < KILN.radius;
const newestFirst = (a: Ware, b: Ware) => b.made.at(-1)!.at - a.made.at(-1)!.at;

export function shelve(kept: readonly Ware[], racks: readonly Vec[]): { readonly id: string; readonly at: Vec }[] {
  const free = [...racks];
  const top = Math.max(...racks.map(([, up]) => up));
  return [...kept.toSorted(newestFirst), ...samples].flatMap(({ id }) => {
    const isTall = heightOf(clayIn(id)) > HEADROOM;
    const place = free.findIndex(([, up]) => up === top || !isTall);
    return place < 0 ? [] : [{ id, at: free.splice(place, 1)[0]! }];
  });
}

export const isOpened = ({ raised }: Clay): boolean => raised > OPENED;

export function cutOff({ wares, play }: LiveRoom, clay: Clay, [across, up, out]: Vec, clock: number): void {
  const lying = wares.lying(POT);
  const beside = [0, 1, 2].map((nth): Vec => [across + ASIDE, up, out + BACK - nth * APART]);
  const at = beside.find((spot) => !lying.some(isAt(spot))) ?? beside[0]!;
  wares.make({ id: namePot(clay, Math.floor(clock * 10) % SEEDS), what: NOTE_THROWN, isKept: false }, at);
  play(swishClay, at);
}

export class PotShelves {
  readonly #live: LiveRoom;
  readonly #places: Places;
  #shown: string | null = null;

  constructor(live: LiveRoom, { tubs, racks }: Places) {
    this.#live = live;
    this.#places = { tubs, racks };
  }

  step({ isLoadable, isFireable }: { readonly isLoadable: boolean; readonly isFireable: boolean }): void {
    const { wares } = this.#live;
    const held = wares.held(POT);
    if (held && isRaw(held.made)) this.#offerWork(held, isLoadable);
    if (isFireable) this.#offerFire();
    this.#fillRacks();
  }

  #offerWork({ id, made }: Ware, isLoadable: boolean): void {
    const { wares, offer, play } = this.#live;
    const dip = DIPS[dipsOf(made).length];
    if (dip) {
      for (const [glaze, at] of this.#places.tubs.entries()) {
        const press = () => {
          wares.make({ id, what: noteDipped({ glaze, ...dip }), isKept: false }, at);
          play(swishClay, at);
        };
        offer({ at, verb: `Dip it in ${GLAZES[glaze]!.name}`, isWithHeld: true, press });
      }
    }
    const lying = wares.lying(POT);
    const isTall = heightOf(clayIn(id)) > KILN_HEADROOM;
    const free = IN_KILN.find((spot) => (!isTall || spot[1] > KILN.shelves[2]) && !lying.some(isAt(spot)));
    if (free && isLoadable) offer({ at: MOUTH, verb: "Put it in the kiln", isWithHeld: true, press: () => wares.put(id, free) });
  }

  #offerFire(): void {
    const { wares, notes, offer } = this.#live;
    const press = () => {
      notes.write("kiln", "fire");
      for (const { id, made, at } of wares.lying(POT).filter(isInKiln)) if (isRaw(made)) wares.make({ id, what: noteFired(seedOf(id), dipsOf(made)), isKept: true }, at);
    };
    offer({ at: FIREBOX, verb: "Fire the kiln", press });
  }

  #fillRacks(): void {
    const kept = this.#live.wares.kept(POT);
    const shown = kept.map(({ id }) => id).toSorted().join();
    if (shown === this.#shown) return;
    this.#shown = shown;
    this.#live.wares.display(shelve(kept, this.#places.racks));
  }
}
