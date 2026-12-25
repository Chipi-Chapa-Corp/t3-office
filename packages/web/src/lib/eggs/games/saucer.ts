import * as THREE from "three";
import { markPassable } from "../../physics/passable.ts";
import { above, awayFrom, type Egg, type EggFrame, type Hud, type Lot, type Spot, type Stage, type You } from "../egg.ts";
import { BEAM, CLANG, MOO, WIN } from "../sounds.ts";

const FLIES_AT = 8.2;
const HITS = 3;
const HIT_WITHIN = 2.7;
const LEAVES_FOR = 240;
const BEAM_REACH = 1.5;
const LIFTS = 4.6;
const LIFTED_TO = 4.2;
const DARK = 0.3;
const SOULS = 450;
const NAMED_WITHIN = 14;
const GREEN = [0x4dff9e, 0xd8ffe9] as const;

export class Saucer implements Egg {
  readonly offers = [];
  readonly #stage: Stage;
  readonly #lot: Lot;
  readonly #home: Spot;
  readonly #beam = markPassable(new THREE.Mesh(new THREE.ConeGeometry(BEAM_REACH, FLIES_AT, 24, 1, true), new THREE.MeshBasicMaterial({ color: GREEN[0], transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })), "light");
  readonly #seenHits = new Set<string>();
  #hits = 0;
  #goneAt = -Infinity;
  #isNear = false;
  #isHere = false;
  #hummedAt = 0;
  #cow = 0;
  #liftedAt = -Infinity;

  constructor(stage: Stage, lot: Lot, home: Spot) {
    [this.#stage, this.#lot, this.#home] = [stage, lot, home];
    stage.root.add(this.#beam);
  }

  get hud(): Hud | null {
    return this.#isHere && this.#isNear ? { title: "It is taking the cow", lines: [{ text: "Throw anything you can lift at the saucer" }], bars: [{ label: "Hull", share: 1 - this.#hits / HITS, color: "#4dff9e" }] } : null;
  }

  step({ clock, dt, night, you, flying }: EggFrame): void {
    const { troupe } = this.#stage;
    const sinceGone = clock - this.#goneAt;
    this.#isHere = night > DARK && sinceGone > LEAVES_FOR;
    const isLeaving = sinceGone < 4;
    this.#beam.visible = this.#isHere;
    if (!this.#isHere && !isLeaving) {
      troupe.show("saucer", null);
      troupe.show("saucer_cow", null);
      return;
    }
    const drift = { x: this.#home.x + Math.sin(clock * 0.4) * 1.6, z: this.#home.z + Math.cos(clock * 0.35) * 1.4 };
    const ground = this.#lot.groundAt(drift.x, drift.z);
    const escape = isLeaving ? sinceGone ** 2 * 5 : 0;
    const at = { ...drift, x: drift.x + escape, y: ground + FLIES_AT + Math.sin(clock * 1.3) * 0.3 + escape * 0.8 };
    this.#cow = isLeaving ? Math.max(0.55, this.#cow - dt * 6) : 2.6 + Math.sin(clock * 0.9) * 1.7;
    troupe.show("saucer", new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(clock) * 0.06, clock * 0.8, Math.cos(clock * 1.2) * 0.06)).setPosition(at.x, at.y, at.z));
    troupe.show("saucer_cow", new THREE.Matrix4().makeRotationFromEuler(isLeaving ? new THREE.Euler(0, 0.6, 0) : new THREE.Euler(0, clock * 0.9, Math.sin(clock * 2.1) * 0.25)).setPosition(drift.x, ground + this.#cow, drift.z));
    this.#beam.position.set(at.x, at.y - FLIES_AT / 2, at.z);
    this.#beam.material.opacity = 0.15 + 0.05 * Math.sin(clock * 5);
    this.#isNear = you !== null && awayFrom(you, at) < NAMED_WITHIN;
    if (!this.#isHere) return;
    if (this.#isNear && clock - this.#hummedAt > 3.4) {
      this.#hummedAt = clock;
      this.#stage.play(Math.random() < 0.4 ? MOO : BEAM, { ...at, y: ground + this.#cow });
    }
    for (const thing of flying) if (!this.#seenHits.has(thing.id) && Math.hypot(thing.x - at.x, thing.y - at.y, thing.z - at.z) < HIT_WITHIN) this.#take(thing.id, thing, clock, you);
    for (const id of this.#seenHits) if (!flying.some((thing) => thing.id === id)) this.#seenHits.delete(id);
    if (you && !you.isSeated && awayFrom(you, at) < BEAM_REACH) this.#lift(you, ground, clock);
  }

  #take(id: string, at: Spot, clock: number, you: You | null): void {
    this.#seenHits.add(id);
    this.#hits += 1;
    this.#stage.play(CLANG, at, 26);
    this.#stage.burst(at, 20, [0xffe44d, 0xffffff, 0xff5fd2]);
    if (this.#hits < HITS || !you) return;
    [this.#hits, this.#goneAt] = [0, clock];
    this.#stage.play(WIN, you);
    this.#stage.purse.earn(SOULS, you);
    this.#stage.say("THE COW IS FREE", "The truth is out there, and it needs a new windscreen");
  }

  #lift(you: You, ground: number, clock: number): void {
    const height = you.y - ground;
    if (height < LIFTED_TO && clock - this.#liftedAt > 0.12) {
      this.#liftedAt = clock;
      this.#stage.leap({ x: 0, y: LIFTS, z: 0 });
      this.#stage.burst(above(you, 0.4), 4, GREEN);
    } else if (height >= LIFTED_TO) {
      const heading = Math.random() * Math.PI * 2;
      this.#stage.fling({ x: Math.sin(heading) * 7, y: 3, z: Math.cos(heading) * 7 });
      this.#stage.say("RETURNED", "They kept the cow. They did not keep you");
    }
  }

  dispose(): void {
    this.#beam.geometry.dispose();
    this.#beam.material.dispose();
  }
}
