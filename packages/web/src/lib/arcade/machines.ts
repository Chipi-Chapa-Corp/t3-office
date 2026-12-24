import { type Game, MoonCat, MoonStep, TOWN_SEAT } from "@t3-office/protocol";
import * as THREE from "three";
import type { Skeleton } from "../people/skeleton.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { Fixture } from "../world/kitBatch.ts";
import { type Perch, type Perched, perchOn } from "../world/perches.ts";
import type { Placement } from "../world/plan.ts";
import type { ArcadeStore, LiveRun } from "./arcadeStore.ts";
import type { SongName } from "./chiptune.ts";
import { MachineSounds } from "./machineSounds.ts";
import { drawMoonCat, drawMoonCatTitle, SKY } from "./moonCatScreen.ts";
import { drawMoonStep, drawMoonStepTitle, STAGE } from "./moonStepScreen.ts";
import type { Page, Pen } from "./pixels.ts";
import { poseAt } from "./poses.ts";

const SEEN_WITHIN = 11;
const TITLE_FRAMES = 6;

interface ScreenPerch extends Perch {
  readonly game: SongName;
  readonly width: number;
  readonly lean: number;
}

export const SCREENS: Readonly<Record<string, readonly [ScreenPerch]>> = {
  moon_cat_cabinet: [{ game: "moon_cat", at: [0, 1.364, 0.136], width: 0.61, lean: -0.2 }],
  dance_machine: [{ game: "moon_step", at: [0, 1.77, -0.405], width: 0.92, lean: 0 }],
};
const PIXELS: Readonly<Record<SongName, { readonly width: number; readonly height: number }>> = { moon_cat: SKY, moon_step: STAGE };
const TITLES: Readonly<Record<SongName, (pen: Pen, page: Page) => void>> = { moon_cat: drawMoonCatTitle, moon_step: drawMoonStepTitle };

export interface Visitor {
  readonly x: number;
  readonly z: number;
}

class Machine {
  readonly id: string;
  readonly name: SongName;
  readonly x: number;
  readonly z: number;
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #sounds: MachineSounds;
  readonly #pen: Pen;
  #game: Game | null = null;
  #leaptAt = 0;
  #shown = "";

  constructor({ name, perch: { game, width, lean }, spot: { x, y, z, rotY } }: Perched<ScreenPerch>) {
    this.id = TOWN_SEAT + name;
    this.name = game;
    [this.x, this.z] = [x, z];
    this.#sounds = new MachineSounds(this.id, this.name);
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

  run(live: LiveRun | null, page: Page, dt: number, sounds: OfficeSoundEngine): void {
    const events = live ? live.live(dt) : 0;
    const game = live?.run.game ?? null;
    this.#game = game;
    if (game instanceof MoonCat && game.climb > 0 && events) this.#leaptAt = game.tick;
    this.#sounds.play(game, events, sounds.at(this.mesh.position, SEEN_WITHIN), sounds);
    const frame = game && !game.isOver ? `playing ${game.tick}` : `${game ? "over" : "title"} ${Math.floor(page.seconds * TITLE_FRAMES)}`;
    if (frame === this.#shown) return;
    this.#shown = frame;
    if (game instanceof MoonCat) drawMoonCat(this.#pen, game, page);
    else if (game instanceof MoonStep) drawMoonStep(this.#pen, game, page);
    else TITLES[this.name](this.#pen, page);
    this.mesh.material.map!.needsUpdate = true;
  }

  rest(sounds: OfficeSoundEngine): void {
    this.#sounds.hush(sounds);
  }

  pose(skeleton: Skeleton, bearer: BearerBody, seconds: number): void {
    poseAt(this.name, skeleton, bearer, this.#game, this.#leaptAt, seconds);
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

  constructor(placements: readonly Placement[], place: string) {
    this.#list = perchOn(SCREENS, placements, place).map((perched) => new Machine(perched));
    for (const { mesh } of this.#list) this.root.add(mesh);
  }

  run(store: ArcadeStore, playerAt: (machine: string) => string | null, { x, z }: Visitor, dt: number, sounds: OfficeSoundEngine): void {
    this.#seconds += dt;
    for (const machine of this.#list) {
      const distance = Math.hypot(machine.x - x, machine.z - z);
      machine.mesh.visible = distance < SEEN_WITHIN;
      if (!machine.mesh.visible) {
        machine.rest(sounds);
        continue;
      }
      const player = playerAt(machine.id);
      const page = { champions: store.championsOf(machine.name), seconds: this.#seconds };
      machine.run(player ? store.runAt(machine.id, player) : null, page, dt, sounds);
    }
  }

  pose(seat: string, skeleton: Skeleton, bearer: BearerBody): void {
    this.#list.find(({ id }) => id === seat)?.pose(skeleton, bearer, this.#seconds);
  }

  dispose(): void {
    for (const machine of this.#list) machine.dispose();
  }
}
