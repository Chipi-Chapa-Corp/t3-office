import * as THREE from "three";
import { markPassable } from "../../physics/passable.ts";
import type { Placement } from "../../world/plan.ts";
import { above, awayFrom, type Choice, type Egg, type EggFrame, type Hud, isNear, type Lot, type Offer, type Stage } from "../egg.ts";
import { RAVEN, RUNE_GATE } from "../joints.ts";
import { PORTAL_WHOOSH, RUNES, VALHEIM_HORN, WRONG } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const SIGNS = ["Fehu", "Raido", "Algiz", "Othala"] as const;
const WAYS = [
  { asset: "fountain", name: "The well of the market" },
  { asset: "telescope", name: "The tower of the priests" },
  { asset: "bandstand", name: "The hall of songs" },
  { asset: "headstone", name: "The field of the dead" },
  { asset: "poster_column", name: "The pillar of news" },
] as const;
const LENGTH = 4;
const SHOWN_FOR = 3.2;
const STAYS_OPEN = 60;
const GATE_OUT = 2.6;
const STEPS_IN = 0.8;
const COOLS_FOR = 2;
const FOUND = "ways";
const SOULS = 120;
const FORBIDDEN = new Set(["coin", "guitars", "bucket", "wateringCan", "boombox", "bicycle", "scooter", "skateboard"]);
const WEEK = 604_800;
const FLIGHT = { up: 9, out: 7, takes: 2.4, scares: 1.1, returns: 14 } as const;
const { portal, stone } = { portal: EGG_SPOTS.valheim_portal, stone: EGG_SPOTS.valheim_runestone };

export function wordFor(way: number, week: number): readonly number[] {
  let state = (week * 7919 + way * 104_729 + 13) >>> 0;
  return Array.from({ length: LENGTH }, (_, i) => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return i === 0 ? way % SIGNS.length : (state >>> 24) % SIGNS.length;
  });
}

export class Runes implements Egg {
  readonly #stage: Stage;
  readonly #portal: Placement;
  readonly #stone: Placement | undefined;
  readonly #lot: Lot;
  readonly #ways: readonly { readonly name: string; readonly gate: Placement; readonly index: number }[];
  readonly #vortices: readonly THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[];
  #offers: readonly Offer[] = [];
  #dialled: number[] = [];
  #isAtPortal = false;
  #reading: { readonly way: number; readonly since: number } | null = null;
  #next = 0;
  #open: { readonly way: number; readonly since: number } | null = null;
  #travelledAt = -Infinity;
  #clock = 0;
  #flewAt = -Infinity;

  constructor(stage: Stage, gate: Placement, runestone: Placement | undefined, lot: Lot) {
    [this.#stage, this.#portal, this.#stone, this.#lot] = [stage, gate, runestone, lot];
    this.#ways = WAYS.flatMap(({ asset, name }, index) => {
      const at = lot.find(asset);
      if (!at) return [];
      const spots = Array.from({ length: 8 }, (_, i) => at.rotY + (i * Math.PI) / 4).map((turn) => ({ ...at, x: at.x + Math.sin(turn) * GATE_OUT * 1.4, z: at.z + Math.cos(turn) * GATE_OUT * 1.4, rotY: turn }));
      const free = spots.find(({ x, z }) => lot.isFree(x, z));
      return free ? [{ name, index, gate: { ...free, y: lot.groundAt(free.x, free.z) } }] : [];
    });
    this.#vortices = [0.86, RUNE_GATE.radius].map((radius) => {
      const mesh = markPassable(new THREE.Mesh(new THREE.CircleGeometry(radius, 36), new THREE.MeshBasicMaterial({ color: 0xff7722, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })), "hologram");
      mesh.visible = false;
      stage.root.add(mesh);
      return mesh;
    });
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#isAtPortal && !this.#open ? SIGNS.map((_, rune) => ({ digit: rune + 1, press: () => this.#dial(rune) })) : [];
  }

  get hud(): Hud | null {
    if (this.#reading) {
      const { way } = this.#reading;
      return { title: this.#word(way).map((rune) => SIGNS[rune]).join("  "), lines: [{ text: this.#ways[way]!.name }, { text: "The stone does not wait for slow readers" }] };
    }
    if (this.#open) return { title: this.#ways[this.#open.way]!.name, bars: [{ label: "The way stays open", share: 1 - (this.#clock - this.#open.since) / STAYS_OPEN, color: "#ff8a3c" }] };
    return this.#isAtPortal ? { title: [...this.#dialled.map((rune) => SIGNS[rune]), ...Array.from({ length: LENGTH - this.#dialled.length }, () => "·")].join("  "), lines: SIGNS.map((sign, i) => ({ key: String(i + 1), text: sign })) } : null;
  }

  step({ clock, you }: EggFrame): void {
    this.#clock = clock;
    this.#isAtPortal = isNear(you, this.#portal, portal.reach);
    if (!this.#isAtPortal) this.#dialled = [];
    if (this.#reading && clock - this.#reading.since > SHOWN_FOR) this.#reading = null;
    if (this.#open && clock - this.#open.since > STAYS_OPEN) this.#open = null;
    const isAtStone = this.#stone !== undefined && isNear(you, this.#stone, stone.reach);
    this.#offers = this.#stone && isAtStone && !this.#reading ? [{ at: above(this.#stone, stone.up), reach: stone.reach, verb: "Read the runes", press: () => this.#read() }] : [];
    const gate = this.#open && this.#ways[this.#open.way]!.gate;
    this.#stage.troupe.show("rune_gate", gate && new THREE.Matrix4().makeRotationY(gate.rotY).setPosition(gate.x, gate.y, gate.z));
    if (this.#stone) this.#perch(this.#stone, you);
    this.#swirl(this.#vortices[0]!, gate && this.#portal, 1.36);
    this.#swirl(this.#vortices[1]!, gate, RUNE_GATE.middle[1]);
    if (!you || !gate || you.isSeated || clock - this.#travelledAt < COOLS_FOR) return;
    const [from, to] = awayFrom(you, this.#portal) < STEPS_IN ? [this.#portal, gate] : awayFrom(you, gate) < STEPS_IN ? [gate, this.#portal] : [null, null];
    if (!from || !to) return;
    this.#travelledAt = clock;
    if (you.holding && FORBIDDEN.has(you.holding.split(":")[0]!)) {
      this.#stage.play(WRONG, from);
      this.#stage.say("YOU CANNOT TELEPORT WITH METAL", "Put it down first. Odin has rules");
      return;
    }
    const out = [1, -1].map((side) => ({ x: to.x + Math.sin(to.rotY) * 1.3 * side, z: to.z + Math.cos(to.rotY) * 1.3 * side })).find(({ x, z }) => this.#lot.isFree(x, z)) ?? to;
    this.#stage.put(out);
    this.#stage.play(PORTAL_WHOOSH, from);
    this.#stage.play(PORTAL_WHOOSH, to);
    this.#stage.burst(above(to, 1.2), 24, [0xff6e1f, 0xffc857, 0xff3b1f]);
  }

  #word(way: number): readonly number[] {
    return wordFor(this.#ways[way]!.index, Math.floor(this.#clock / WEEK));
  }

  #perch(stone: Placement, you: EggFrame["you"]): void {
    if (you && awayFrom(you, stone) < FLIGHT.scares && this.#clock - this.#flewAt > FLIGHT.returns) this.#flewAt = this.#clock;
    const since = this.#clock - this.#flewAt;
    const away = THREE.MathUtils.smoothstep(Math.min(since, FLIGHT.returns - since), 0, FLIGHT.takes);
    const [, up] = RAVEN.perch;
    const nod = away > 0 ? 0 : Math.max(0, Math.sin(this.#clock * 0.9)) ** 12;
    const turn = stone.rotY + away * 5 + (away > 0 ? 0 : Math.sin(this.#clock * 0.31) * 0.5);
    const seat = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(nod * 0.35 - away * 0.3, turn, away > 0 ? Math.sin(this.#clock * 16) * 0.35 : 0, "YXZ"));
    seat.setPosition(stone.x + Math.sin(turn) * away * FLIGHT.out, stone.y + up + away * FLIGHT.up, stone.z + Math.cos(turn) * away * FLIGHT.out);
    this.#stage.troupe.show("raven", away < 1 ? seat : null);
  }

  #swirl(vortex: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>, at: Placement | null, up: number): void {
    vortex.visible = at !== null;
    if (!at) return;
    vortex.position.set(at.x, at.y + up, at.z);
    vortex.rotation.set(0, at.rotY, -this.#clock * 1.9);
    vortex.material.opacity = 0.36 + 0.14 * Math.sin(this.#clock * 4.5);
  }

  #read(): void {
    this.#reading = { way: this.#next % this.#ways.length, since: this.#clock };
    this.#next += 1;
    this.#stage.play(VALHEIM_HORN, this.#stone!);
  }

  #dial(rune: number): void {
    this.#dialled.push(rune);
    this.#stage.play(RUNES[rune]!, this.#portal);
    if (this.#dialled.length < LENGTH) return;
    const way = this.#ways.findIndex((_, i) => this.#word(i).every((sign, at) => sign === this.#dialled[at]));
    this.#dialled = [];
    if (way < 0) {
      this.#stage.play(WRONG, this.#portal);
      return this.#stage.say("NOTHING ANSWERS", "No portal bears these runes this week");
    }
    this.#open = { way, since: this.#clock };
    this.#travelledAt = this.#clock - COOLS_FOR + 0.6;
    this.#stage.play(VALHEIM_HORN, this.#portal);
    this.#stage.burst(above(this.#portal, 1.35), 30, [0xff6e1f, 0xffc857]);
    const found = (this.#stage.memory.read(FOUND) ?? "").split("");
    const { index } = this.#ways[way]!;
    if (found.includes(String(index))) return;
    this.#stage.memory.write(FOUND, [...found, index].join(""));
    this.#stage.purse.earn(SOULS, this.#portal);
    this.#stage.say("A NEW WAY", `${found.length + 1} of ${this.#ways.length} found`, "bonfire");
  }

  dispose(): void {
    for (const { geometry, material } of this.#vortices) {
      geometry.dispose();
      material.dispose();
    }
  }
}
