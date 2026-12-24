import * as THREE from "three";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { drawShow, FILM, FILM_SECONDS, houseLightDuring, screenLightDuring, showTime } from "./cinemaFilm.ts";
import { LENS, SCREEN } from "./cinemaHall.ts";
import { buildCinemaPosters } from "./cinemaPosters.ts";
import { CinemaScore } from "./cinemaScore.ts";
import { dimHall } from "./houseLights.ts";
import type { Fixture } from "./kitBatch.ts";
import { boundsOf, type Quad, toWorldSpot } from "./plan.ts";
import { Projector } from "./projector.ts";
import type { Shop } from "./shopPlan.ts";
import type { Lamp } from "../render/lampVolume.ts";
import { behindWalls } from "./roomLight.ts";
import type { Spot } from "./shops.ts";

const FRAMES_PER_SECOND = 12;
const SEEN_WITHIN = 14;
const HEARD_WITHIN = 15;
const THROUGH_THE_WALL = 0.2;
const UNLIT_TONE = 1;
const GLOOM = 0.2;
const SCREEN_LAMP = { strength: 4, reach: 9, ahead: 0.7 } as const;

export class Cinema implements Fixture {
  readonly root = new THREE.Group();
  readonly #hall: Quad;
  readonly #screen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #screenLamp: Omit<Lamp, "color" | "strength">;
  readonly #projector: Projector;
  readonly #posters: ReturnType<typeof buildCinemaPosters>;
  readonly #score = new CinemaScore();
  readonly #pen: CanvasRenderingContext2D;
  #time = 0;
  #shown = -1;

  constructor(readonly shop: Shop) {
    this.#hall = boundsOf(shop, [-shop.halfWidth - 0.02, shop.halfWidth + 0.02], [shop.back - 0.02, 0]);
    const canvas = Object.assign(document.createElement("canvas"), FILM);
    this.#pen = canvas.getContext("2d")!;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.#screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    const middle = new THREE.Vector3(0, SCREEN.foot + SCREEN.height / 2, shop.back + SCREEN.out);
    this.#screen.position.copy(middle);
    this.#screenLamp = { ...behindWalls(shop), ...toWorldSpot(shop, 0, middle.z + SCREEN_LAMP.ahead), y: shop.y + middle.y, reach: SCREEN_LAMP.reach };
    this.#projector = new Projector(new THREE.Vector3(...LENS), middle);
    this.#posters = buildCinemaPosters(shop);
    this.root.position.set(shop.x, shop.y, shop.z);
    this.root.rotation.y = shop.rotY;
    this.root.add(this.#screen, this.#projector.root, this.#posters.root);
  }

  get houseLight(): number {
    return houseLightDuring(this.#time);
  }

  get airLight(): number {
    return THREE.MathUtils.lerp(GLOOM, 1, this.houseLight);
  }

  get screenLamp(): Lamp {
    return { ...this.#screenLamp, color: screenLightDuring(this.#time), strength: SCREEN_LAMP.strength * (1 - this.houseLight) };
  }

  run(clock: number, { x, z }: Spot, isInside: boolean, sounds: OfficeSoundEngine): void {
    this.#time = showTime(clock);
    dimHall(this.#hall, this.houseLight, UNLIT_TONE);
    this.root.visible = Math.hypot(this.shop.x - x, this.shop.z - z) < SEEN_WITHIN;
    const distance = Math.hypot(this.#screenLamp.x - x, this.#screenLamp.z - z);
    this.#score.play(sounds, this.#time, Math.max(0, 1 - distance / HEARD_WITHIN) ** 1.5 * (isInside ? 1 : THROUGH_THE_WALL));
    if (!this.root.visible) return;
    this.#projector.shine(this.#time, screenLightDuring(this.#time), this.#time < FILM_SECONDS ? 1 - this.houseLight : 0);
    const frame = Math.floor(this.#time * FRAMES_PER_SECOND);
    if (frame === this.#shown) return;
    this.#shown = frame;
    drawShow(this.#pen, frame / FRAMES_PER_SECOND);
    this.#screen.material.map!.needsUpdate = true;
  }

  dispose(): void {
    this.#screen.geometry.dispose();
    this.#screen.material.map!.dispose();
    this.#screen.material.dispose();
    this.#projector.dispose();
    this.#posters.dispose();
  }
}
