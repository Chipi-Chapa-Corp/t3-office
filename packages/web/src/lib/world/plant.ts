import { type Bark, BARKS, BRANCH_SKIN, DRIFT_SKIN, LEAF_CORNERS, LEAF_FLEX, LEAF_KINDS, LEAF_SIZES, LEAF_SKIN, type LeafKind, MATTE_CODE, type PackedGeometry, TO_UNIT } from "./kitFormat.ts";
import { Sculptor } from "./sculptor.ts";

export type Detail = 0 | 1 | 2;

export function sizeStep(size: number): number {
  const steps = size * TO_UNIT;
  const larger = LEAF_SIZES.findIndex((known) => known >= steps);
  if (larger <= 0) return larger === 0 ? 0 : LEAF_SIZES.length - 1;
  return steps / LEAF_SIZES[larger - 1]! < LEAF_SIZES[larger]! / steps ? larger - 1 : larger;
}

export class Plant {
  readonly core = new Sculptor();
  readonly twigs = new Sculptor();
  readonly trim = new Sculptor();
  readonly #layers = [this.core, this.twigs, this.trim] as const;

  wear(bark: Bark | null, isBranch = false): void {
    for (const layer of this.#layers) layer.skin = bark === null ? 0 : BARKS[bark] + (isBranch ? BRANCH_SKIN : 0);
  }

  leaf(detail: Detail, kind: LeafKind, step: number, x: number, y: number, z: number, nx: number, ny: number, nz: number, color: number, flex: number): void {
    const size = Math.max(0, Math.min(LEAF_SIZES.length - 1, step));
    const half = LEAF_SIZES[size]!;
    const skin = LEAF_SKIN + (LEAF_KINDS.indexOf(kind) * LEAF_SIZES.length + size) * LEAF_CORNERS.length;
    const code = MATTE_CODE + 1 + detail * (LEAF_FLEX + 1) + Math.round(flex * LEAF_FLEX);
    this.#layers[detail].card(Math.round(x * TO_UNIT), Math.round(y * TO_UNIT), Math.round(z * TO_UNIT), half, nx, ny, nz, color, skin, code);
  }

  petal(x: number, y: number, z: number, color: number): void {
    this.twigs.card(Math.round(x * TO_UNIT), Math.round(y * TO_UNIT), Math.round(z * TO_UNIT), LEAF_SIZES[0], 0, 127, 0, color, DRIFT_SKIN, MATTE_CODE + 1 + LEAF_FLEX + 1);
  }

  build(): PackedGeometry {
    const parts = this.#layers.map((layer) => layer.build());
    const vertices = parts.reduce((sum, { position }) => sum + position.length, 0);
    const corners = parts.reduce((sum, { index }) => sum + index.length, 0);
    const [position, normal, tone, index] = [new Int16Array(vertices), new Int8Array(vertices), new Uint8Array(vertices), new Uint16Array(corners)];
    let [at, corner] = [0, 0];
    const ends = parts.map((part) => {
      position.set(part.position, at);
      normal.set(part.normal, at);
      tone.set(part.tone, at);
      for (let i = 0; i < part.index.length; i += 1) index[corner + i] = part.index[i]! + at / 4;
      at += part.position.length;
      corner += part.index.length;
      return { vertices: at / 4, corners: corner };
    });
    return { position, normal, tone, index, levels: [ends[1]!, ends[0]!] };
  }
}
