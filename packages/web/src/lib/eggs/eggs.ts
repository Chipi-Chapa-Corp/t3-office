import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import type { Offer as Offered } from "../offers/offer.ts";
import type { Opened } from "../venues/venuePackage.ts";
import { type Building, toWorldSpot } from "../world/plan.ts";
import { type Banner, type BannerKind, type Bearing, type Egg, type EggFrame, type Fx, type Hud, isNear, type Lot, type Memory, type Offer, type Outside, type Spot, type Stage, UPRIGHT, type You } from "./egg.ts";
import { Bonfire } from "./games/bonfire.ts";
import { Cheat } from "./games/cheat.ts";
import { Chocolates } from "./games/chocolates.ts";
import { Debate } from "./games/debate.ts";
import { Drain } from "./games/drain.ts";
import { Exchange } from "./games/exchange.ts";
import { Goose } from "./games/goose.ts";
import { Lodge } from "./games/lodge.ts";
import { LonelyBench } from "./games/lonelyBench.ts";
import { Monolith } from "./games/monolith.ts";
import { OnFire } from "./games/onFire.ts";
import { PoliceBox } from "./games/policeBox.ts";
import { Portals } from "./games/portals.ts";
import { RedPill } from "./games/redPill.ts";
import { Runes } from "./games/runes.ts";
import { Safe } from "./games/safe.ts";
import { Saucer } from "./games/saucer.ts";
import { School } from "./games/school.ts";
import { Swamp } from "./games/swamp.ts";
import { TimeMachine } from "./games/timeMachine.ts";
import { Trooper } from "./games/trooper.ts";
import { Urn } from "./games/urn.ts";
import { SoulPurse } from "./purse.ts";
import { WASTED } from "./sounds.ts";
import { PieceTroupe } from "./troupe.ts";

const BANNER_SECONDS: Readonly<Record<BannerKind, number>> = { bonfire: 3.6, wasted: 2.8, cheat: 3.6, toast: 4.2 };
const FELL_SECONDS = 2.4;
const NOTES = "egg-";
const AROUND_THE_POND = 1.35;
const PIZZA = { across: 0.15, out: -0.35, storey: 3.05, up: 1.12 } as const;
const NOTHING: Fx = { matrix: 0, golden: 0, wasted: 0, chaos: 0 };

export interface Grounds {
  readonly lot: Lot;
  readonly pond: Spot & { readonly r: number } | null;
  readonly buildings: readonly Building[];
}

export class Eggs {
  readonly root = new THREE.Group();
  readonly #outside: Outside;
  readonly #troupe: PieceTroupe;
  readonly #purse: SoulPurse;
  readonly #eggs: readonly Egg[];
  readonly #cheat: Cheat;
  #banner: (Banner & { readonly until: number }) | null = null;
  #said = 0;
  #clock = 0;
  #fellAt = -Infinity;
  #you: You | null = null;

  constructor({ kit }: Pick<Opened<unknown>, "kit">, { lot, pond, buildings }: Grounds, benches: BenchStore, memory: Memory, outside: Outside) {
    this.#outside = outside;
    this.#troupe = new PieceTroupe(kit);
    this.#purse = new SoulPurse(memory, () => outside);
    this.root.add(this.#troupe.root);
    const stage: Stage = {
      ...outside,
      notes: { read: (name) => benches.get(NOTES + name), write: (name, note) => benches.work(NOTES + name, note) },
      memory,
      purse: this.#purse,
      troupe: this.#troupe,
      root: this.root,
      say: (title, subtitle, kind = "toast") => this.#say(title, subtitle, kind),
    };
    const at = <T>(asset: string, open: (place: NonNullable<ReturnType<Lot["find"]>>) => T): T[] => {
      const place = lot.find(asset);
      return place ? [open(place)] : [];
    };
    const barn = buildings.find(({ kind }) => kind === "barn");
    const pizzeria = buildings.find(({ kind, sign, floors }) => kind === "shop" && sign >= 0 && floors <= 3);
    this.#cheat = new Cheat(stage);
    this.#eggs = [
      this.#cheat,
      ...at("dark_souls_bonfire", (fire) => new Bonfire(stage, fire)),
      ...at("deadlock_urn", (altar) => new Urn(stage, altar, lot)),
      ...at("deadlock_trooper", (trooper) => new Trooper(stage, trooper)),
      ...at("pulp_briefcase", (briefcase) => new Safe(stage, briefcase, (luck) => (this.#purse.luck = luck))),
      ...at("platform_934", (wall) => new School(stage, lot, wall, lot.find("sorting_hat_stand"))),
      ...at("companion_cube", (cube) => new Portals(stage, cube, lot)),
      ...at("matrix_pills", (tray) => new RedPill(stage, tray, lot)),
      new Exchange(stage, lot.find("stonks_board"), lot.find("doge_shrine")),
      ...at("shrek_outhouse", (outhouse) => new Swamp(stage, outhouse)),
      ...at("this_is_fine_dog", (dog) => new OnFire(stage, dog)),
      ...at("change_my_mind_desk", (desk) => new Debate(stage, desk)),
      ...at("forrest_gump_case", (box) => new Chocolates(stage, box)),
      ...at("sad_keanu_snack", (snack) => new LonelyBench(stage, snack)),
      ...at("red_balloon_grate", (grate) => new Drain(stage, grate, lot)),
      ...at("monolith_2001", (slab) => new Monolith(stage, slab)),
      ...at("valheim_portal", (gate) => new Runes(stage, gate, lot.find("valheim_runestone"), lot)),
      ...at("twin_peaks_sign", (sign) => new Lodge(stage, sign, lot.find("twin_peaks_log"), lot.find("twin_peaks_shrine"))),
      ...at("tardis", (box) => new PoliceBox(stage, box, lot)),
      ...at("skid_marks", (home) => new TimeMachine(stage, home, lot)),
      ...(pond ? [new Goose(stage, lot, pond, pond.r + AROUND_THE_POND)] : []),
      ...(barn ? [new Saucer(stage, lot, { x: barn.x, y: 0, z: barn.z - barn.d * 0.5 })] : []),
    ];
    if (pizzeria) {
      const { x, z } = toWorldSpot(pizzeria, pizzeria.w * PIZZA.across, pizzeria.d * PIZZA.out);
      this.#troupe.show("roof_pizza", new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.12, pizzeria.rotY, 0.05)).setPosition(x, pizzeria.floors * PIZZA.storey + PIZZA.up, z));
    }
  }

  get banner(): Banner | null {
    return this.#banner;
  }

  get hud(): Hud | null {
    return this.#eggs.map(({ hud }) => hud ?? null).findLast((hud) => hud !== null) ?? null;
  }

  get fx(): Fx {
    const fell = Math.max(0, 1 - (this.#clock - this.#fellAt) / FELL_SECONDS);
    return this.#eggs.reduce<Fx>((all, { fx = {} }) => ({ matrix: Math.max(all.matrix, fx.matrix ?? 0), golden: Math.max(all.golden, fx.golden ?? 0), wasted: Math.max(all.wasted, fx.wasted ?? 0), chaos: Math.max(all.chaos, fx.chaos ?? 0) }), { ...NOTHING, wasted: fell });
  }

  get bearing(): Bearing {
    return this.#eggs.reduce<Bearing>((all, { bearing = {} }) => ({ head: all.head * (bearing.head ?? 1), pace: all.pace * (bearing.pace ?? 1), gravity: all.gravity * (bearing.gravity ?? 1), hours: (all.hours + (bearing.hours ?? 0)) % 1 }), UPRIGHT);
  }

  step(frame: EggFrame): void {
    this.#clock = frame.clock;
    this.#you = frame.you;
    if (this.#banner && frame.clock > this.#banner.until) this.#banner = null;
    for (const egg of this.#eggs) egg.step(frame);
  }

  offerNear({ isForGifts }: { readonly isForGifts: boolean }): Offered | null {
    const you = this.#you;
    if (!you || you.isSeated) return null;
    const away = ({ at }: Offer) => Math.hypot(at.x - you.x, at.z - you.z);
    const nearest = this.#eggs.flatMap(({ offers }) => offers).filter(({ at, reach, isGift = false }) => isGift === isForGifts && isNear(you, { ...at, y: you.y }, reach)).toSorted((a, b) => away(a) - away(b))[0];
    return nearest ? { label: { at: [nearest.at.x, nearest.at.y, nearest.at.z], keys: [["E", nearest.verb]] }, press: () => nearest.press() } : null;
  }

  press(code: string): boolean {
    this.#cheat.type(code);
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
    const choice = this.#eggs.flatMap(({ choices = [] }) => choices).findLast(({ digit: each, isAtWheel = false }) => each === Number(digit) && isAtWheel === (this.#you?.isSeated ?? false));
    choice?.press();
    return choice !== undefined;
  }

  fell(why: string | null): void {
    this.#fellAt = this.#clock;
    if (why !== null) {
      if (this.#you) this.#outside.play(WASTED, this.#you);
      this.#say("WASTED", why, "wasted");
    }
    for (const egg of this.#eggs) egg.fell?.();
  }

  dispose(): void {
    for (const egg of this.#eggs) egg.dispose?.();
    this.#troupe.dispose();
    this.root.clear();
  }

  #say(title: string, subtitle: string, kind: BannerKind): void {
    this.#said += 1;
    this.#banner = { id: this.#said, kind, title, subtitle, until: this.#clock + BANNER_SECONDS[kind] };
  }
}
