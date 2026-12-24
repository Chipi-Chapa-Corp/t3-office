import * as THREE from "three";
import { drawFilm, FILM } from "./cinemaFilm.ts";
import { SCREEN } from "./cinemaHall.ts";
import type { Fixture } from "./kitBatch.ts";
import { toWorldSpot } from "./plan.ts";
import type { Shop } from "./shopPlan.ts";
import type { Spot } from "./shops.ts";

const FRAMES_PER_SECOND = 12;
const SEEN_WITHIN = 14;

export class CinemaScreen implements Fixture {
  readonly root: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  readonly #pen: CanvasRenderingContext2D;
  #shown = -1;

  constructor(shop: Shop) {
    const canvas = Object.assign(document.createElement("canvas"), FILM);
    this.#pen = canvas.getContext("2d")!;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.root = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.width, SCREEN.height), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    const { x, z } = toWorldSpot(shop, 0, shop.back + SCREEN.out);
    this.root.position.set(x, shop.y + SCREEN.foot + SCREEN.height / 2, z);
    this.root.rotation.y = shop.rotY;
  }

  playFor({ x, z }: Spot): void {
    const { position, material } = this.root;
    this.root.visible = Math.hypot(position.x - x, position.z - z) < SEEN_WITHIN;
    if (!this.root.visible) return;
    const frame = Math.floor((Date.now() / 1000) * FRAMES_PER_SECOND);
    if (frame === this.#shown) return;
    this.#shown = frame;
    drawFilm(this.#pen, frame / FRAMES_PER_SECOND);
    material.map!.needsUpdate = true;
  }

  dispose(): void {
    this.root.geometry.dispose();
    this.root.material.map!.dispose();
    this.root.material.dispose();
  }
}
