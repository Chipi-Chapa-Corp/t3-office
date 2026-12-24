import * as THREE from "three";
import type { Kit } from "../world/kitMesh.ts";
import { dissolved } from "../world/cutaway.ts";
import { type Fixture, KitBatch } from "../world/kitBatch.ts";
import type { Troupe } from "./egg.ts";

const PLAIN = 0xffffff;
const TWINS: Readonly<Record<string, string>> = { goose_leg_left: "goose_leg", goose_leg_right: "goose_leg" };
const PIECES = [
  "almanac", "blood_stain", "box_ghost", "box_lamp", "bullet", "goose", "goose_beak_low", "goose_bell", "goose_leg_left", "goose_leg_right", "goose_neck", "goose_wing_left", "goose_wing_right",
  "raven", "red_balloon", "roof_pizza", "rune_gate", "saucer", "saucer_cow", "snitch", "snitch_wing_left", "snitch_wing_right", "soul_orb", "soul_ring", "soul_urn",
] as const;

export class PieceTroupe implements Troupe, Fixture {
  readonly root: THREE.Object3D;
  readonly #batch: KitBatch;
  readonly #shown = new Map<string, boolean>();

  constructor(kit: Kit) {
    this.#batch = new KitBatch(kit, PIECES.map((piece) => ({ asset: TWINS[piece] ?? piece, x: 0, y: 0, z: 0, rotY: 0, scale: 1 })), "street");
    this.root = this.#batch.root;
    PIECES.forEach((_, i) => this.#batch.setVisible(i, false));
  }

  show(piece: string, place: THREE.Matrix4 | null, gone = 0): void {
    const index = (PIECES as readonly string[]).indexOf(piece);
    if ((this.#shown.get(piece) ?? false) !== (place !== null)) {
      this.#shown.set(piece, place !== null);
      this.#batch.setVisible(index, place !== null);
    }
    if (!place) return;
    this.#batch.pose(index, place);
    if (gone > 0) this.#batch.signal(index, PLAIN, dissolved(gone));
  }

  dispose(): void {
    this.#batch.dispose();
  }
}
