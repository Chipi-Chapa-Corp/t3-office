export interface Quad {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

export interface Disc {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

export interface Placement {
  readonly asset: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotY: number;
  readonly scale: number | readonly [number, number, number];
  readonly roll?: number;
  readonly pitch?: number;
  readonly tint?: number;
  readonly isShadowless?: boolean;
}

export type BuildingKind = "shop" | "civic" | "cinema" | "tower" | "far" | "mural";

export type HouseStyle = "terrace" | "boulevard" | "canal" | "painted" | "deco" | "loft" | "timber";

export interface Building {
  readonly kind: BuildingKind;
  readonly x: number;
  readonly z: number;
  readonly rotY: number;
  readonly w: number;
  readonly d: number;
  readonly floors: number;
  readonly seed: number;
  readonly color: number;
  readonly wall: "brick" | "stucco" | "stone" | "curtain" | "clapboard";
  readonly style: HouseStyle;
  readonly roof: "flat" | "mansard" | "gable" | "step" | "bell" | "crown";
  readonly sign: number;
}

export interface Glow {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly color: number;
  readonly strength: number;
  readonly clip?: Quad;
}

export type SurfaceKind =
  | "flat"
  | "lawn"
  | "asphalt"
  | "pavers"
  | "herringbone"
  | "gravel"
  | "oak"
  | "tile"
  | "arcade"
  | "rug"
  | "deck"
  | "water"
  | "soil"
  | "checker"
  | "court"
  | "skate";

export interface GroundPainter {
  rect(q: Quad, y: number, kind: SurfaceKind, color: number, curb?: number): void;
  disc(x: number, z: number, rx: number, rz: number, y: number, kind: SurfaceKind, color: number, wobble?: number, turn?: number): void;
  path(points: readonly (readonly [number, number])[], width: number, y: number, kind: SurfaceKind, color: number): void;
  strip(near: readonly (readonly [number, number])[], far: readonly (readonly [number, number])[], y: number, kind: SurfaceKind, color: number, curb?: number): void;
  field(q: Quad, steps: number, heightAt: (x: number, z: number) => number, kind: SurfaceKind, color: number): void;
}

export const SHRUBS: ReadonlySet<string> = new Set(["bush_a", "bush_b", "hydrangea", "dogwood", "hedge"]);

export const UNPAINTED: GroundPainter = { rect() {}, disc() {}, path() {}, strip() {}, field() {} };

export function inQuad(q: Quad, x: number, z: number, pad = 0): boolean {
  return x >= q.x0 - pad && x <= q.x1 + pad && z >= q.z0 - pad && z <= q.z1 + pad;
}
