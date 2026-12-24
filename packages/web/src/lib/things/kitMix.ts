import * as THREE from "three";
import { KitBatch, type KitSetting } from "../world/kitBatch.ts";
import type { Kit } from "../world/kitMesh.ts";
import type { Placement } from "../world/plan.ts";

const OF = "__";

export interface PackedAsset {
  readonly pack: string;
  readonly asset: string;
}

export const inPack = (pack: string, asset: string): string => (pack === "" ? asset : pack + OF + asset);

export function unpacked(name: string): PackedAsset {
  const at = name.indexOf(OF);
  return at < 0 ? { pack: "", asset: name } : { pack: name.slice(0, at), asset: name.slice(at + OF.length) };
}

export class KitMix {
  readonly root = new THREE.Group();
  readonly #batches: readonly KitBatch[];
  readonly #slots = new Map<number, { readonly batch: KitBatch; readonly index: number }>();

  constructor(kitOf: (pack: string) => Kit | null, placements: readonly Placement[], setting: KitSetting) {
    const all = placements.map((placement, slot) => ({ placement, slot, ...unpacked(placement.asset) }));
    this.#batches = [...new Set(all.map(({ pack }) => pack))].flatMap((pack) => {
      const kit = kitOf(pack);
      if (!kit) return [];
      const ours = all.filter((one) => one.pack === pack);
      const batch = new KitBatch(kit, ours.map(({ placement, asset }) => ({ ...placement, asset })), setting);
      ours.forEach(({ slot }, index) => this.#slots.set(slot, { batch, index }));
      return [batch];
    });
    for (const { root } of this.#batches) this.root.add(root);
  }

  setVisible(slot: number, isVisible: boolean): void {
    const found = this.#slots.get(slot);
    found?.batch.setVisible(found.index, isVisible);
  }

  pose(slot: number, place: THREE.Matrix4): void {
    const found = this.#slots.get(slot);
    found?.batch.pose(found.index, place);
  }

  shine(slot: number, strength: number): void {
    const found = this.#slots.get(slot);
    found?.batch.shine(found.index, strength);
  }

  dispose(): void {
    for (const batch of this.#batches) batch.dispose();
  }
}
