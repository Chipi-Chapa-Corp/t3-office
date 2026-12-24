import * as THREE from "three";
import { LENS_AT } from "./kinds/instantCamera.ts";
import { specOf } from "./catalog.ts";
import type { Carriage } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

const FLASH_FIRST = 0.07;
const TOO_LATE = 1;
const FIELD_OF_VIEW = 58;
const NEAR = 0.06;
const SIZE = 256;
const QUALITY = 0.78;
const CURTAIN = { inset: "0", position: "absolute", background: "white", pointerEvents: "none", zIndex: "6" } as const;

const at = new THREE.Vector3();
const ahead = new THREE.Vector3();

function dropCurtain(stage: HTMLElement): void {
  const curtain = document.createElement("div");
  Object.assign(curtain.style, CURTAIN);
  stage.append(curtain);
  curtain.animate({ opacity: [1, 1, 0] }, { duration: 420, easing: "ease-out" }).finished.finally(() => curtain.remove());
}

export class Darkroom {
  readonly #store: ThingStore;
  readonly #carriageOf: (avatarId: string, id: string) => Carriage | null;
  #lastShot = "";

  constructor(store: ThingStore, carriageOf: (avatarId: string, id: string) => Carriage | null) {
    this.#store = store;
    this.#carriageOf = carriageOf;
  }

  look(avatarId: string, camera: THREE.PerspectiveCamera): boolean {
    const held = this.#store.heldBy(avatarId);
    if (!held || specOf(held.id)?.use.type !== "snap") return false;
    const shot = `${held.id} ${held.step}`;
    const seconds = this.#store.secondsSinceStep(held.id);
    const carriage = this.#carriageOf(avatarId, held.id);
    if (!carriage || shot === this.#lastShot || seconds < FLASH_FIRST || seconds > TOO_LATE) return false;
    this.#lastShot = shot;
    camera.position.set(...LENS_AT).applyMatrix4(carriage.matrix);
    camera.lookAt(at.copy(camera.position).add(ahead.set(0, 0, 1).transformDirection(carriage.matrix)));
    camera.fov = FIELD_OF_VIEW;
    camera.near = NEAR;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return true;
  }

  async expose(canvas: HTMLCanvasElement): Promise<string> {
    const film = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
    const side = Math.min(canvas.width, canvas.height);
    film.getContext("2d")!.drawImage(canvas, (canvas.width - side) / 2, (canvas.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    dropCurtain(canvas.parentElement!);
    const jpeg = await new Promise<Blob | null>((resolve) => film.toBlob(resolve, "image/jpeg", QUALITY));
    const bytes = new Uint8Array(await jpeg!.arrayBuffer());
    return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
  }
}
