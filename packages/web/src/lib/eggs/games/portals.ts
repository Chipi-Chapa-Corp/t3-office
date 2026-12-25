import * as THREE from "three";
import { markPassable } from "../../physics/passable.ts";
import { type Placement, toWorldSpot } from "../../world/plan.ts";
import { above, awayFrom, type Choice, type Egg, type EggFrame, type Hud, isNear, type Lot, type Offer, speedOf, type Spot, type Stage, type You } from "../egg.ts";
import { PORTAL_WHOOSH, WIN, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const PAINTS = [
  { name: "blue", rim: 0x1cb5ff, core: 0x7ce6ff },
  { name: "orange", rim: 0xff7b1c, core: 0xffb35c },
] as const;
const NOTE = "portal-";
const TESTS = "tests";
const { reach: REACH, up: UP } = EGG_SPOTS.companion_cube;
const RANGE = 45;
const AHEAD = 1.7;
const PASSES = 0.75;
const COMES_OUT = 1.05;
const COOLS_FOR = 0.35;
const CHAIN = { seconds: 2.5, gain: 0.14, most: 0.9 } as const;
const LEAPS_FROM = 15;
const LEAP = 0.55;
const FLIGHT = 3;
const SOULS = 150;

interface Portal extends Spot {
  readonly turn: number;
}

export class Portals implements Egg {
  readonly #stage: Stage;
  readonly #cube: Placement;
  readonly #lot: Lot;
  readonly #meshes: readonly THREE.Group[];
  #offers: readonly Offer[] = [];
  #isArmed = false;
  #you: You | null = null;
  #clock = 0;
  #passedAt = -Infinity;
  #chain = 0;
  #highest = 0;

  constructor(stage: Stage, cube: Placement, lot: Lot) {
    [this.#stage, this.#cube, this.#lot] = [stage, cube, lot];
    this.#meshes = PAINTS.map(({ rim, core }) => {
      const group = markPassable(new THREE.Group(), "hologram");
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 12, 48), new THREE.MeshBasicMaterial({ color: rim }));
      const inner = new THREE.Mesh(new THREE.CircleGeometry(0.66, 40), new THREE.MeshBasicMaterial({ color: core, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
      group.add(outer, inner);
      group.visible = false;
      stage.root.add(group);
      return group;
    });
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#isArmed ? PAINTS.map((_, i) => ({ digit: i + 1, press: () => this.#open(i) })) : [];
  }

  get hud(): Hud | null {
    if (!this.#isArmed) return null;
    const done = this.#done;
    return {
      title: "Aperture Science",
      lines: [
        { key: "1", text: "Open a blue portal ahead" },
        { key: "2", text: "Open an orange portal ahead" },
        { text: "Test 1: go in one, come out of the other", isDone: done >= 1 },
        { text: `Test 2: five passes in a row${done === 1 ? `, ${this.#chain} so far` : ""}`, isDone: done >= 2 },
        { text: `Test 3: speedy thing comes out ${FLIGHT} m high`, isDone: done >= 3 },
      ],
    };
  }

  get bearing(): { readonly pace: number } {
    const fading = Math.max(0, 1 - (this.#clock - this.#passedAt) / CHAIN.seconds);
    return { pace: 1 + Math.min(CHAIN.most, this.#chain * CHAIN.gain) * fading };
  }

  step({ clock, you }: EggFrame): void {
    [this.#clock, this.#you] = [clock, you];
    this.#isArmed &&= you !== null && awayFrom(you, this.#cube) < RANGE;
    this.#offers = isNear(you, this.#cube, REACH) ? [{ at: above(this.#cube, UP), reach: REACH, verb: this.#isArmed ? "Give the device back" : "Take the portal device", press: () => this.#arm() }] : [];
    const portals = PAINTS.map(({ name }) => this.#read(name));
    portals.forEach((portal, i) => {
      const mesh = this.#meshes[i]!;
      mesh.visible = portal !== null;
      if (!portal) return;
      const breathe = 1 + Math.sin(clock * 3.2 + i) * 0.025;
      mesh.position.set(portal.x, portal.y + 1.08, portal.z);
      mesh.rotation.y = portal.turn;
      mesh.scale.set(0.86 * breathe, 1.42 * breathe, 1);
    });
    if (clock - this.#passedAt > CHAIN.seconds) [this.#chain, this.#highest] = [0, 0];
    if (you?.isUp) this.#highest = Math.max(this.#highest, you.y - this.#lot.groundAt(you.x, you.z));
    if (this.#done === 2 && this.#highest > FLIGHT) this.#pass(3, "TEST 3 PASSED", "In layman's terms: speedy thing goes in, speedy thing comes out");
    const [blue, orange] = portals;
    if (!you || !blue || !orange || you.isSeated || clock - this.#passedAt < COOLS_FOR) return;
    const entered = [blue, orange].findIndex((portal) => awayFrom(portal, you) < PASSES && Math.abs(portal.y - you.y) < 2.4);
    if (entered >= 0) this.#travel(you, [blue, orange][entered]!, [orange, blue][entered]!);
  }

  get #done(): number {
    return Number(this.#stage.memory.read(TESTS));
  }

  #read(name: string): Portal | null {
    const work = this.#stage.notes.read(NOTE + name)?.work;
    if (!work) return null;
    const [dx, dz, turn] = work.split(":").map(Number) as [number, number, number];
    const [x, z] = [this.#cube.x + dx, this.#cube.z + dz];
    return { x, y: this.#lot.groundAt(x, z), z, turn };
  }

  #arm(): void {
    this.#isArmed = !this.#isArmed;
    this.#stage.play(PORTAL_WHOOSH, this.#cube);
    this.#stage.say(this.#isArmed ? "HELLO, AND AGAIN, WELCOME" : "THE CUBE WILL MISS YOU", this.#isArmed ? "Portals stay open for everybody. The cube cannot speak" : "The cake is still a lie");
  }

  #open(paint: number): void {
    const you = this.#you!;
    const at = toWorldSpot({ x: you.x, z: you.z, rotY: you.turn }, 0, AHEAD);
    const isBlocked = [0.4, 0.8, 1].some((share) => !this.#lot.isFree(you.x + (at.x - you.x) * share, you.z + (at.z - you.z) * share));
    if (isBlocked) return this.#stage.play(WRONG, you);
    const { name, rim, core } = PAINTS[paint]!;
    this.#stage.notes.write(NOTE + name, [at.x - this.#cube.x, at.z - this.#cube.z, you.turn].map((part) => part.toFixed(2)).join(":"));
    this.#stage.play(PORTAL_WHOOSH, { ...at, y: you.y });
    this.#stage.burst({ ...at, y: you.y + 1 }, 16, [rim, core]);
  }

  #travel(you: You, from: Portal, to: Portal): void {
    const speed = speedOf(you);
    const side = Math.sign((you.vx || 0) * Math.sin(from.turn) + (you.vz || 0) * Math.cos(from.turn)) || 1;
    const out = toWorldSpot({ x: to.x, z: to.z, rotY: to.turn }, 0, COMES_OUT * side);
    const exit = this.#lot.isFree(out.x, out.z) ? out : toWorldSpot({ x: to.x, z: to.z, rotY: to.turn }, 0, -COMES_OUT * side);
    this.#passedAt = this.#clock;
    this.#chain += 1;
    this.#stage.put(exit);
    if (speed > LEAPS_FROM) this.#stage.leap({ x: Math.sin(to.turn) * side * speed, y: speed * LEAP, z: Math.cos(to.turn) * side * speed });
    this.#stage.play(PORTAL_WHOOSH, from);
    this.#stage.play(PORTAL_WHOOSH, to);
    this.#stage.burst(above(to, 1), 14, PAINTS.map(({ rim }) => rim));
    if (this.#done === 0) this.#pass(1, "TEST 1 PASSED", "Now you're thinking with portals");
    else if (this.#done === 1 && this.#chain >= 5) this.#pass(2, "TEST 2 PASSED", "Momentum, a function of mass and velocity, is conserved");
  }

  #pass(test: number, title: string, subtitle: string): void {
    this.#stage.memory.write(TESTS, String(test));
    this.#stage.play(WIN, this.#you!);
    this.#stage.purse.earn(SOULS * test, this.#you!);
    this.#stage.say(title, subtitle);
  }

  dispose(): void {
    for (const mesh of this.#meshes) for (const part of mesh.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}
