import * as THREE from "three";
import { poseArm } from "../people/armPose.ts";
import { smooth } from "../people/form.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { ThingHint } from "../things/thingHands.ts";
import { LetterRack } from "./letterRack.ts";
import type { MailStore } from "./mailStore.ts";
import { OpenLetter } from "./openLetter.ts";

const WITHIN = 3;
const LOOKS_AT = 0.16;
const HINT_HEIGHT = 2.65;
const PAGE_IN_HANDS = { width: 0.2, height: 0.26, up: 1.2, ahead: 0.36, tilt: -0.5 } as const;
const RAISES = 4;

interface Reader {
  readonly page: THREE.Mesh;
  share: number;
}

export interface Eyes {
  readonly x: number;
  readonly z: number;
  readonly isFirstPerson: boolean;
}

const [hole, looks] = [new THREE.Vector3(), new THREE.Vector3()];

export class MailCorner {
  readonly root = new THREE.Group();
  readonly #rack = new LetterRack();
  readonly #store: MailStore;
  readonly #camera: THREE.PerspectiveCamera;
  readonly #paper = new THREE.MeshStandardMaterial({ color: 0xfbf5e6, roughness: 0.9 });
  readonly #sheet = new THREE.BoxGeometry(PAGE_IN_HANDS.width, PAGE_IN_HANDS.height, 0.002);
  readonly #readers = new Map<string, Reader>();
  #edition = -1;
  #letter: OpenLetter | null = null;
  #letterId: string | null = null;

  constructor(store: MailStore, camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
    this.#store = store;
    this.#camera = camera;
    this.root.add(this.#rack.root);
    store.pointAt = (clientX, clientY) => this.#letter?.pointAt(clientX, clientY, canvas) ?? null;
  }

  canTake({ x, z, isFirstPerson }: Eyes): boolean {
    const own = this.#store.letter ? null : this.#rack.ownHole;
    if (!own || Math.hypot(own.x - x, own.z - z) > WITHIN || z < own.z) return false;
    if (!isFirstPerson) return true;
    return this.#camera.getWorldDirection(looks).angleTo(hole.copy(own).sub(this.#camera.position)) < LOOKS_AT;
  }

  get hint(): ThingHint {
    const { x, z } = this.#rack.ownHole!;
    return { at: [x, HINT_HEIGHT, z], keys: [["E", "Take your letter"]] };
  }

  live(booth: { readonly worldX: number; readonly worldZ: number }, eyes: Eyes | null, night: number, dt: number): void {
    const { root } = this.#rack;
    if (root.position.x !== booth.worldX || root.position.z !== booth.worldZ) {
      root.position.set(booth.worldX, 0, booth.worldZ);
      root.updateMatrixWorld(true);
    }
    const { edition, holes, envelopes, selfId, letter } = this.#store;
    if ((letter?.id ?? null) !== this.#letterId) {
      this.#letterId = letter?.id ?? null;
      if (letter) {
        this.#discard();
        this.#letter = new OpenLetter(letter, this.#rack.ownHole ?? this.#camera.position.clone(), this.#camera);
        this.root.add(this.#letter.root);
      } else this.#letter?.close();
    }
    if (edition !== this.#edition) {
      this.#edition = edition;
      this.#rack.show(holes, selfId, envelopes.filter(({ id }) => id !== letter?.id));
    }
    this.#rack.live(eyes !== null && this.canTake(eyes), night, dt);
    this.#letter?.live(night, dt);
    if (this.#letter?.isGone) this.#discard();
  }

  pose(person: string, isReading: boolean, body: BearerBody, isHidden: boolean, dt: number): void {
    if (!isReading && !this.#readers.has(person)) return;
    const reader = this.#readers.get(person) ?? this.#giveSheet(person);
    reader.share = THREE.MathUtils.clamp(reader.share + (isReading ? dt : -dt) * RAISES, 0, 1);
    if (reader.share === 0) return this.#takeSheet(person, reader);
    const { up, ahead, width, tilt } = PAGE_IN_HANDS;
    for (const side of [-1, 1] as const) poseArm(body, side, { on: "spine", at: [side * (width / 2 + 0.01), up - 0.05, ahead], elbowOut: 0.3, palm: [-side, 0, 0.3], fold: 0.7, thumb: 0 }, smooth(0, 1, reader.share), null);
    const { spine } = body.gait;
    spine.updateWorldMatrix(true, false);
    reader.page.visible = !isHidden && reader.share > 0.7;
    reader.page.matrix.makeRotationX(tilt).setPosition(0, up, ahead).premultiply(spine.matrixWorld);
    reader.page.matrixWorld.copy(reader.page.matrix);
  }

  leave(isPresent: (person: string) => boolean): void {
    for (const [person, reader] of this.#readers) if (!isPresent(person)) this.#takeSheet(person, reader);
  }

  dispose(): void {
    this.#store.pointAt = null;
    this.#discard();
    this.#rack.dispose();
    this.#sheet.dispose();
    this.#paper.dispose();
  }

  #giveSheet(person: string): Reader {
    const reader = { page: new THREE.Mesh(this.#sheet, this.#paper), share: 0 };
    reader.page.matrixAutoUpdate = false;
    this.#readers.set(person, reader);
    this.root.add(reader.page);
    return reader;
  }

  #takeSheet(person: string, { page }: Reader): void {
    this.root.remove(page);
    this.#readers.delete(person);
  }

  #discard(): void {
    if (!this.#letter) return;
    this.root.remove(this.#letter.root);
    this.#letter.dispose();
    this.#letter = null;
  }
}
