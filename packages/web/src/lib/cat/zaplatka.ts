import { type CatPlan, catStage } from "@t3-office/protocol";
import * as THREE from "three";
import { publicAssetUrl } from "../appUrl.ts";
import type { Crowd } from "../people/crowd.ts";
import { unpackFigure } from "../people/figures.ts";
import { CAT_PACK, unpackCat } from "./catPack.ts";
import { journey } from "./journey.ts";
import { Manner } from "./manner.ts";
import { POSES } from "./poses.ts";
import { type Pose, bendCat, createBones, writeCat } from "./rig.ts";

const NEAR = 7;
const EARSHOT = 8;
const SETTLED_AFTER_MS = 2000;
const WATCHED = { from: 5, within: Math.cos(0.16) } as const;
const HEAD_HEIGHT = 0.3;

const sight = new THREE.Vector3();
const between = new THREE.Vector3();

export class Zaplatka {
  readonly root = new THREE.Object3D();
  readonly #bones = createBones();
  pose: Pose = POSES.sit;
  readonly #manner = new Manner();
  #isNear = true;
  #voice: number | null = null;

  constructor(softShadow: THREE.Texture) {
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.6), new THREE.MeshBasicMaterial({ map: softShadow, transparent: true, depthWrite: false }));
    shade.userData.floorDecal = true;
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.014;
    this.root.add(shade);
    this.root.visible = false;
  }

  async enter(crowd: Crowd): Promise<void> {
    const response = await fetch(publicAssetUrl(`/${CAT_PACK}`));
    if (!response.ok) throw new Error(`The cat answered ${response.status}`);
    const { near, far } = unpackCat(await response.arrayBuffer());
    const write = (target: Float32Array, start: number) => writeCat(target, start, this.#bones, this.root.matrixWorld);
    crowd.admit({ isSeen: () => this.root.visible && this.#isNear, write }, unpackFigure(near));
    crowd.admit({ isSeen: () => this.root.visible && !this.#isNear, write }, unpackFigure(far));
  }

  follow(plan: CatPlan, now: number): boolean {
    const { x, y, z, heading, pose } = journey(plan, now);
    this.root.visible = true;
    this.root.position.set(x, y, z);
    this.root.rotation.y = heading;
    this.pose = pose;
    const stage = catStage(plan, now);
    return stage.kind !== "resting" || stage.sinceMs < SETTLED_AFTER_MS;
  }

  hear(x: number, z: number): void {
    const { position, rotation } = this.root;
    if (Math.hypot(x - position.x, z - position.z) > EARSHOT) return;
    const bearing = Math.atan2(x - position.x, z - position.z) - rotation.y;
    this.#voice = Math.atan2(Math.sin(bearing), Math.cos(bearing));
  }

  step(camera: THREE.Camera, night: number, dt: number): void {
    this.root.updateMatrixWorld();
    between.copy(this.root.position).setY(this.root.position.y + HEAD_HEIGHT).sub(camera.position);
    const distance = between.length();
    this.#isNear = distance < NEAR;
    const isWatched = distance < WATCHED.from && between.dot(camera.getWorldDirection(sight)) > WATCHED.within * distance;
    bendCat(this.#bones, this.#manner.enliven(this.pose, { night, isWatched, voice: this.#voice }, dt));
    this.#voice = null;
  }
}
