import * as THREE from "three";
import type { Kit } from "../../world/kitMesh.ts";
import { KitBatch } from "../../world/kitBatch.ts";
import type { PlacingWorld } from "../placing.ts";
import { KNOT, ROPE_LENGTH } from "../kinds/tugRope.ts";
import type { Rope } from "../thingStage.ts";

const PIECES = 20;
const FLAG = PIECES;
const ROUND = 0.014;
const COILS = 0.16;
const HUMS = { pace: 46, size: 0.012 } as const;
const STILL = 1e-4;
const UP = new THREE.Vector3(0, 1, 0);
const matrix = new THREE.Matrix4();
const size = new THREE.Matrix4();

export function hang(from: THREE.Vector3, to: THREE.Vector3, { groundAt }: Pick<PlacingWorld, "groundAt">, hum: number): THREE.Vector3[] {
  const span = from.distanceTo(to);
  const spare = Math.max(0, ROPE_LENGTH - span);
  const sag = Math.sqrt((3 * span * spare) / 8);
  const aside = to.clone().sub(from).cross(UP).normalize();
  return Array.from({ length: PIECES + 1 }, (_, i) => {
    const share = i / PIECES;
    const belly = 4 * share * (1 - share);
    const at = from.clone().lerp(to, share);
    const floor = groundAt(at.x, at.z) + ROUND;
    at.y -= sag * belly;
    const lies = Math.min(1, Math.max(0, floor - at.y) * 4);
    at.y = Math.max(at.y, floor) + (spare === 0 ? hum * belly : 0);
    return at.addScaledVector(aside, Math.sin(share * Math.PI * 5) * COILS * lies * Math.min(1, spare));
  });
}

interface Laid {
  readonly batch: KitBatch;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
}

export class Ropes {
  readonly root = new THREE.Group();
  readonly #laid = new Map<string, Laid>();
  #kit: Kit | null = null;

  lay(ropes: readonly Rope[], kit: Kit, world: Pick<PlacingWorld, "groundAt">, now: number): boolean {
    if (kit !== this.#kit) this.#clear();
    this.#kit = kit;
    let hasMoved = false;
    for (const { ids: [id], ends } of ropes) {
      const [from, to] = ends.map((end) => new THREE.Vector3(...KNOT).applyMatrix4(end)) as [THREE.Vector3, THREE.Vector3];
      const laid = this.#laid.get(id) ?? this.#add(id, kit);
      const isTaut = from.distanceTo(to) >= ROPE_LENGTH;
      if (!isTaut && laid.from.distanceTo(from) < STILL && laid.to.distanceTo(to) < STILL) continue;
      laid.from.copy(from);
      laid.to.copy(to);
      hasMoved = true;
      const spots = hang(from, to, world, Math.sin(now * HUMS.pace) * HUMS.size);
      for (let i = 0; i < PIECES; i += 1) {
        const [start, end] = [spots[i]!, spots[i + 1]!];
        matrix.lookAt(end, start, UP).multiply(size.makeScale(1, 1, start.distanceTo(end))).setPosition(start);
        laid.batch.pose(i, matrix);
      }
      laid.batch.pose(FLAG, matrix.lookAt(to, from, UP).setPosition(spots[PIECES / 2]!));
    }
    return hasMoved;
  }

  dispose(): void {
    this.#clear();
  }

  #add(id: string, kit: Kit): Laid {
    const lay = (asset: string) => ({ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 });
    const laid = { batch: new KitBatch(kit, [...Array.from({ length: PIECES }, () => lay("tug_rope#strand")), lay("tug_rope#flag")], "street"), from: new THREE.Vector3(Infinity), to: new THREE.Vector3(Infinity) };
    this.#laid.set(id, laid);
    this.root.add(laid.batch.root);
    return laid;
  }

  #clear(): void {
    for (const { batch } of this.#laid.values()) {
      this.root.remove(batch.root);
      batch.dispose();
    }
    this.#laid.clear();
  }
}
