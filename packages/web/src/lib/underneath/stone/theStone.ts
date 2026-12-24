import type { Collider } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../../benchStore.ts";
import type { Gloom } from "../../elsewhere/air.ts";
import type { Air } from "../../elsewhere/elsewhere.ts";
import type { OfficeSoundEngine } from "../../soundEngine.ts";
import type { ThingHint } from "../../things/thingHands.ts";
import { ARM, collidePieces, standPiece } from "../../venues/livingVenue.ts";
import type { Ring } from "../../venues/venue.ts";
import type { Opened } from "../../venues/venuePackage.ts";
import { type Fixture, KitBatch } from "../../world/kitBatch.ts";
import { type Placement, type Stance, toWorldSpot } from "../../world/plan.ts";
import { copyOf } from "../copyOf.ts";
import { KNOCK_BEATS, TEMPO } from "../motif.ts";
import { engrave, spellName } from "./inscription.ts";
import { answerTo, LONGEST_PAUSE } from "./knocks.ts";
import { LID, TOMB } from "./sizes.ts";
import { Drone, grind, knock } from "./sounds.ts";

const FELT_WITHIN = 7;
const AT_ITS_DARKEST = 1.6;
const DEEPEST = 0.84;
const STAYS_OPEN = 90;
const SLIDES_FOR = 2.6;
const THINKS_FOR = 1.1;
const BEAT = 60 / TEMPO;
const NOTE = "underneath-stone";
const OPEN_FROM = 0.35;

const GRAVE_AIR: Air = { dark: 0.9, moon: 0.75, colour: 0.12, fog: { color: 0x10161b, from: 3, to: 42 }, ambient: { color: 0x55636c, strength: 0.34 }, edge: { color: 0x93c5fd, strength: 0.2 } };

export interface Mourner {
  readonly id: string;
  readonly name: string;
  readonly isBelow: boolean;
  readonly copy: string | null;
}

export interface StoneFrame {
  readonly feet: THREE.Vector3;
  readonly you: Mourner;
  readonly others: readonly Mourner[];
  readonly clock: number;
  readonly sounds: OfficeSoundEngine;
}

interface Offer {
  readonly verb: string;
  readonly note?: string;
  press(): void;
}

export class TheStone {
  readonly root = new THREE.Group();
  readonly colliders: readonly Collider[];
  readonly #benches: BenchStore;
  readonly #descend: (copy: string) => void;
  readonly #headstone: Placement;
  readonly #tomb: Stance;
  readonly #batch: KitBatch;
  readonly #drone = new Drone();
  readonly #due: { readonly at: number; readonly ring: Ring }[] = [];
  #inscription: { readonly text: string; readonly batch: Fixture; dispose(): void } | null = null;
  #knocks: number[] = [];
  #misses = 0;
  #closeness = 0;
  #wasOpen = false;
  #offer: Offer | null = null;

  constructor({ kit, solids }: Opened<unknown>, headstone: Placement, benches: BenchStore, descend: (copy: string) => void) {
    this.#benches = benches;
    this.#descend = descend;
    this.#headstone = headstone;
    this.#tomb = { ...toWorldSpot(headstone, 0, TOMB.fromStone), y: headstone.y, rotY: headstone.rotY };
    const pieces = [{ asset: "tomb", at: [0, 0, 0] }, { asset: "tomb_lid", at: [0, TOMB.height, 0] }] as const;
    this.#batch = new KitBatch(kit, pieces.map((piece) => ({ ...standPiece(this.#tomb, piece), isShadowless: false })), "street");
    this.colliders = collidePieces(this.#tomb, [pieces[0]], solids);
    this.root.add(this.#batch.root);
    this.root.userData.staticWorld = true;
  }

  get gloom(): Gloom {
    return { air: GRAVE_AIR, share: this.#closeness * DEEPEST };
  }

  step({ feet, you, others, clock, sounds }: StoneFrame): void {
    const away = Math.hypot(feet.x - this.#tomb.x, feet.z - this.#tomb.z);
    this.#closeness = 1 - THREE.MathUtils.smoothstep(away, AT_ITS_DARKEST, FELT_WITHIN);
    if (this.#closeness > 0 && !this.#drone.isSounding) sounds.play(this.#drone.ring, 1);
    if (this.#drone.isSounding) {
      if (this.#closeness > 0) this.#drone.sound(this.#closeness);
      else this.#drone.hush();
    }
    this.#write(spellName(you.name), new Date(clock * 1000));
    const loudness = Math.max(0, 1 - away / 20);
    for (const due of this.#due.filter(({ at }) => at <= clock)) {
      sounds.play(due.ring, loudness);
      this.#due.splice(this.#due.indexOf(due), 1);
    }
    const opening = this.#benches.get(NOTE);
    const openFor = opening ? clock - opening.at / 1000 : Infinity;
    const isOpen = openFor < STAYS_OPEN;
    if (isOpen !== this.#wasOpen && loudness > 0) sounds.play(grind(SLIDES_FOR), loudness);
    this.#wasOpen = isOpen;
    const share = isOpen ? THREE.MathUtils.smootherstep(openFor, OPEN_FROM, SLIDES_FOR) : 1 - THREE.MathUtils.smootherstep(openFor - STAYS_OPEN, 0, SLIDES_FOR);
    this.#batch.move(1, standPiece(this.#tomb, { asset: "tomb_lid", at: [0, TOMB.height, LID.slide * share] }));
    if (this.#knocks.length > 0 && clock - this.#knocks.at(-1)! > LONGEST_PAUSE) this.#knocks = [];
    this.#offer = away > ARM + TOMB.length / 2 ? null : share === 1 && opening ? this.#downTo(opening.work, others) : { verb: "Knock", press: () => this.#knock(you.id, clock) };
  }

  deedNear(): (Offer & { readonly away: number; readonly hint: ThingHint }) | null {
    if (!this.#offer) return null;
    const { x, z } = toWorldSpot(this.#tomb, 0, 0);
    return { ...this.#offer, away: 0, hint: { at: [x, this.#tomb.y + TOMB.height + 0.75, z], keys: [["E", this.#offer.verb]] } };
  }

  dispose(): void {
    if (this.#drone.isSounding) this.#drone.hush();
    this.#batch.dispose();
    this.#inscription?.dispose();
  }

  #downTo(copy: string, others: readonly Mourner[]): Offer {
    const friend = others.find((other) => other.isBelow && other.copy === copy);
    return { verb: friend ? `Go down after ${friend.name}` : "Go down", press: () => this.#descend(copy) };
  }

  #knock(id: string, clock: number): void {
    this.#knocks = [...this.#knocks, clock].slice(-3);
    this.#due.push({ at: clock, ring: knock(2, 0.7) });
    const answer = answerTo(this.#knocks, this.#misses);
    if (answer === "listens") return;
    this.#knocks = [];
    if (answer === "opens") {
      this.#misses = 0;
      this.#benches.work(NOTE, copyOf(id));
      return;
    }
    this.#misses += 1;
    for (const beat of KNOCK_BEATS) this.#due.push({ at: clock + THINKS_FOR + beat * BEAT, ring: knock(1, 1) });
  }

  #write(name: string, today: Date): void {
    const date = [today.getDate(), today.getMonth() + 1, today.getFullYear()].map((part) => String(part).padStart(2, "0")).join("/");
    const text = `${name} ${date}`;
    if (this.#inscription?.text === text) return;
    if (this.#inscription) this.root.remove(this.#inscription.batch.root);
    this.#inscription?.dispose();
    const kit = engrave(name, date);
    const batch = new KitBatch(kit, [{ ...this.#headstone, asset: "inscription", isShadowless: true }], "street");
    this.#inscription = {
      text,
      batch,
      dispose() {
        batch.dispose();
        kit.geometry.dispose();
      },
    };
    this.root.add(batch.root);
    this.root.updateMatrixWorld(true);
  }
}
