import * as THREE from "three";
import type { BearerBody } from "../../things/bearerBody.ts";
import { reachTo } from "../../things/holding.ts";
import { KIT_UNIT } from "../../world/kitFormat.ts";
import { Kit } from "../../world/kitMesh.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Guest, LiveRoom, Moment } from "../venue.ts";
import { type Clay, heightOf, LUMP_OF_CLAY, radiusAt, readClay, shapeClay, writeClay } from "./clay.ts";
import type { Throwing } from "./potter.ts";
import { turnPot } from "./pot.ts";
import { cutOff, isOpened } from "./ownPot.ts";
import { WHEEL, WHEELS } from "./sizes.ts";
import { Ear, hertzOf, PHRASE_SECONDS, songOf, STEP_SECONDS } from "./song.ts";
import { singPot, swishClay } from "./sounds.ts";
import { CUT_OFF, followWork, LISTEN, NEW_CLAY, pressingOf, readWork, type WheelWork, writeWork } from "./wheelWork.ts";

const FULL_SPEED = 13;
const SPINS_UP = 1.6;
const HANDS_PER_SECOND = 0.5;
const SWISHES_EVERY = 0.42;
const TREMBLE = { still: 0.0008, pressed: 0.0035 } as const;
const PALM = 0.03;
const AHEAD = 0.2;
const FURTHEST = 0.5;
const SIDES = [-1, 1] as const;
const FRESH: WheelWork = { clay: LUMP_OF_CLAY, level: 0.5, pressure: 0 };

export type WheelHead = "head1" | "head2";

const spot = new THREE.Vector3();
const place = new THREE.Matrix4();
const spin = new THREE.Matrix4();

const turnWet = (clay: Clay) => turnPot({ clay, dips: [], state: "wet", heat: 0, seed: 0 });

function kitOf(clay: Clay): Kit {
  const geometry = turnWet(clay);
  const reach = FURTHEST / KIT_UNIT;
  return new Kit({ ...geometry, vertices: geometry.position.length / 4, corners: geometry.index.length, models: [{ name: "clay", start: 0, count: geometry.index.length, low: [-reach, 0, -reach], high: [reach, reach, reach], radius: reach }] });
}

export class PottersWheel {
  readonly #live: LiveRoom<WheelHead>;
  readonly #name: `wheel-${number}`;
  readonly #song: `song-${number}`;
  readonly #at: Vec;
  readonly #head: WheelHead;
  readonly #foot = new THREE.Matrix4();
  readonly #inWorld = new THREE.Matrix4();
  readonly #kit = kitOf(LUMP_OF_CLAY);
  readonly #placeClay: (place: THREE.Matrix4) => void;
  #work = FRESH;
  #speed = 0;
  #turned = 0;
  #finger: number | null = null;
  readonly #ear = new Ear();

  constructor(live: LiveRoom<WheelHead>, nth: 1 | 2) {
    this.#live = live;
    this.#name = `wheel-${nth}`;
    this.#song = `song-${nth}`;
    this.#at = WHEELS[nth - 1]!;
    this.#head = `head${nth}`;
    this.#foot.setPosition(...this.#at);
    this.#inWorld.multiplyMatrices(live.inWorld, this.#foot);
    this.#placeClay = live.sculpt(this.#kit, "clay");
  }

  sitterAmong(guests: readonly Guest[]): Guest | null {
    return guests.find(({ seat }) => seat?.startsWith(`${this.#name}-`)) ?? null;
  }

  leftAt(): number {
    return this.#live.notes.read(this.#name)?.at ?? -Infinity;
  }

  step({ dt, clock, held }: Moment, sitter: Guest | null, master: Throwing | null): void {
    if (sitter?.isYou) this.#throw(sitter, held, dt, clock);
    else this.#show(master ?? this.#follow(dt));
    this.#spin(sitter !== null || master?.isWorking === true, dt);
    const isPressed = this.#work.pressure > 0 && this.#speed > FULL_SPEED / 2;
    if (isPressed && clock % SWISHES_EVERY < dt) this.#live.play(swishClay, this.#at);
    this.#sing(clock);
  }

  reach(body: BearerBody): void {
    const { clay, level: pressedAt } = this.#work;
    const level = this.#finger ?? pressedAt;
    const height = heightOf(clay);
    const radius = radiusAt(clay, level) + PALM;
    for (const [i, side] of SIDES.entries()) {
      spot.set(side * radius * Math.cos(AHEAD), WHEEL.head + Math.max(0.03, level * height), -radius * Math.sin(AHEAD)).applyMatrix4(this.#inWorld);
      reachTo(body.arms[i]!, spot, 1, side);
    }
  }

  #follow(dt: number): WheelWork {
    const told = this.#live.notes.read(this.#name);
    return followWork(this.#work, told ? readWork(told.work) : FRESH, dt);
  }

  #songAt(clock: number): { readonly name: string; readonly clay: Clay; readonly second: number } | null {
    const sung = this.#live.notes.read(this.#song);
    const second = sung ? clock - sung.at / 1000 : Infinity;
    return sung && second < PHRASE_SECONDS ? { name: `${sung.at}`, clay: readClay(sung.work), second } : null;
  }

  #sing(clock: number): void {
    const sung = this.#songAt(clock);
    this.#finger = sung && sung.second / PHRASE_SECONDS;
    const note = sung && this.#ear.catches(sung.name, songOf(sung.clay), sung.second);
    if (note) this.#live.play(singPot(hertzOf(note.pitch), note.steps * STEP_SECONDS), this.#at);
  }

  #throw({ name }: Guest, held: ReadonlySet<string>, dt: number, clock: number): void {
    if (held.has(LISTEN) && !this.#songAt(clock)) this.#live.notes.write(this.#song, writeClay(this.#work.clay));
    const { up, out } = pressingOf(held);
    const { clay, level: from } = this.#work;
    const level = THREE.MathUtils.clamp(from + up * HANDS_PER_SECOND * dt, 0, 1);
    const isCut = held.has(CUT_OFF) && isOpened(clay);
    if (isCut) cutOff(this.#live, clay, this.#at, clock, name);
    if (isCut || held.has(NEW_CLAY)) this.#show(FRESH);
    else this.#show({ clay: up || out ? shapeClay(clay, { level, push: out, lift: (level - from) / dt }, dt) : clay, level, pressure: Math.abs(out) });
    const work = writeWork(this.#work);
    if (work !== this.#live.notes.read(this.#name)?.work) this.#live.notes.write(this.#name, work);
  }

  #show(work: WheelWork): void {
    const { clay } = this.#work;
    this.#work = work;
    if (work.clay === clay) return;
    const { position, normal, tone } = turnWet(work.clay);
    for (const [name, values] of Object.entries({ position, facing: normal, tone })) {
      const attribute = this.#kit.geometry.getAttribute(name) as THREE.BufferAttribute;
      attribute.array.set(values);
      attribute.needsUpdate = true;
    }
  }

  #spin(isWorked: boolean, dt: number): void {
    this.#speed = THREE.MathUtils.damp(this.#speed, isWorked ? FULL_SPEED : 0, SPINS_UP, dt);
    this.#turned = (this.#turned + this.#speed * dt) % (Math.PI * 2);
    place.multiplyMatrices(this.#foot, spin.makeRotationY(this.#turned));
    this.#live.pose(this.#head, place);
    const tremble = THREE.MathUtils.lerp(TREMBLE.still, TREMBLE.pressed, this.#work.pressure) * (this.#speed / FULL_SPEED);
    this.#placeClay(place.multiply(spin.makeTranslation(tremble, WHEEL.head, 0)));
  }
}
