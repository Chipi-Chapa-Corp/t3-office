import { type Champion, type Game, type GameName, gameOf, MoonCat, MoonStep, TOWN_SEAT } from "@t3-office/protocol";
import * as THREE from "three";
import type { Skeleton } from "../people/skeleton.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { Fixture } from "../world/kitBatch.ts";
import { type Perch, type Perched, perchOn } from "../world/perches.ts";
import type { Placement } from "../world/plan.ts";
import type { ArcadeStore } from "./arcadeStore.ts";
import { MachineSounds } from "./machineSounds.ts";
import { drawMoonCat, drawMoonCatTitle, SKY } from "./moonCatScreen.ts";
import { drawMoonStep, drawMoonStepTitle, STAGE } from "./moonStepScreen.ts";
import type { Page, Pen } from "./pixels.ts";
import { poseAt } from "./poses.ts";

const SEEN_WITHIN = 11;
const TITLE_FRAMES = 6;

interface ScreenPerch extends Perch {
  readonly width: number;
  readonly lean: number;
}

const SCREENS: Readonly<Record<string, readonly [ScreenPerch]>> = {
  moon_cat_cabinet: [{ at: [0, 1.315, 0.122], width: 0.56, lean: -0.2 }],
  dance_machine: [{ at: [0, 1.47, -0.405], width: 0.92, lean: 0 }],
};
const PIXELS: Readonly<Record<GameName, { readonly width: number; readonly height: number }>> = { moon_cat: SKY, moon_step: STAGE };

export interface Visitor {
  readonly x: number;
  readonly z: number;
}

function drawGame(pen: Pen, game: Game, page: Page): void {
  if (game instanceof MoonCat) drawMoonCat(pen, game, page);
  else if (game instanceof MoonStep) drawMoonStep(pen, game, page);
}

class Machine {
  readonly id: string;
  readonly name: GameName;
  readonly x: number;
  readonly z: number;
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #sounds: MachineSounds;
  readonly #pen: Pen;
  #game: Game | null = null;
  #leaptAt = 0;
  #shown = "";

  constructor({ name, perch: { width, lean }, spot: { x, y, z, rotY } }: Perched<ScreenPerch>) {
    this.id = TOWN_SEAT + name;
    this.name = gameOf(this.id);
    [this.x, this.z] = [x, z];
    this.#sounds = new MachineSounds(this.id);
    const pixels = PIXELS[this.name];
    const canvas = Object.assign(document.createElement("canvas"), pixels);
    this.#pen = canvas.getContext("2d")!;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, (width * pixels.height) / pixels.width), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.set(lean, rotY, 0, "YXZ");
    this.mesh.visible = false;
  }

  run(store: ArcadeStore, player: string | null, champions: readonly Champion[], seconds: number, dt: number, loudness: number, sounds: OfficeSoundEngine): void {
    const live = player ? store.runAt(this.id, player) : null;
    const events = live ? live.live(dt) : 0;
    this.#game = live?.run.game ?? null;
    if (this.#game instanceof MoonCat && this.#game.climb > 0 && events) this.#leaptAt = this.#game.tick;
    this.#sounds.play(this.#game, events, loudness, sounds);
    const isTitle = !this.#game;
    const frame = isTitle || this.#game!.isOver ? `${isTitle}${Math.floor(seconds * TITLE_FRAMES)}` : String(this.#game!.tick);
    if (frame === this.#shown) return;
    this.#shown = frame;
    const page = { champions, seconds };
    if (this.#game) drawGame(this.#pen, this.#game, page);
    else (this.name === "moon_cat" ? drawMoonCatTitle : drawMoonStepTitle)(this.#pen, page);
    this.mesh.material.map!.needsUpdate = true;
  }

  rest(sounds: OfficeSoundEngine): void {
    this.#sounds.hush(sounds);
  }

  pose(skeleton: Skeleton, seconds: number): void {
    poseAt(this.name, skeleton, this.#game, this.#leaptAt, seconds);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.map!.dispose();
    this.mesh.material.dispose();
  }
}

export class Machines implements Fixture {
  readonly root = new THREE.Group();
  readonly #list: readonly Machine[];
  #seconds = 0;

  constructor(placements: readonly Placement[]) {
    this.#list = perchOn(SCREENS, placements).map((perched) => new Machine(perched));
    this.root.add(...this.#list.map(({ mesh }) => mesh));
  }

  run(store: ArcadeStore, playerAt: (machine: string) => string | null, { x, z }: Visitor, isHeard: (machine: Visitor) => boolean, dt: number, sounds: OfficeSoundEngine): void {
    this.#seconds += dt;
    store.advance(dt);
    for (const machine of this.#list) {
      const distance = Math.hypot(machine.x - x, machine.z - z);
      machine.mesh.visible = distance < SEEN_WITHIN;
      if (machine.mesh.visible) machine.run(store, playerAt(machine.id), store.championsOf(machine.name), this.#seconds, dt, isHeard(machine) ? (1 - distance / SEEN_WITHIN) ** 1.5 : 0, sounds);
      else machine.rest(sounds);
    }
  }

  pose(seat: string, skeleton: Skeleton): void {
    this.#list.find(({ id }) => id === seat)?.pose(skeleton, this.#seconds);
  }

  dispose(): void {
    for (const machine of this.#list) machine.dispose();
  }
}
